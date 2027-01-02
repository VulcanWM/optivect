import "server-only";
import { randomUUID } from "node:crypto";
import { and, count, eq, isNull, isNotNull } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { allocations, formSubmissions, objective, projects, type Project } from "@/db/schema";
import { activeTier } from "@/db/entitlements";
import { confirmedAllocation, optimiserInput } from "@/db/optimiser";
import { openProjectSchema } from "@/db/validation";
import { fonts, radii, finalSchema, resume } from "@/app/dashboard/projects/_wizard/model";
import { ownedProjectFilter } from "./access";
import { allocate } from "./optimisation";

export const transitions = {
	draft: "collecting",
	collecting: "closed",
	closed: "allocated",
	allocated: "published",
	published: null,
} as const satisfies Record<Project["status"], Project["status"] | null>;

const change = z.discriminatedUnion("to", [
	z.strictObject({ to: z.literal("collecting") }),
	z.strictObject({ to: z.literal("closed") }),
	z.strictObject({ to: z.literal("allocated"), objective: z.enum(objective.enumValues) }),
	z.strictObject({ to: z.literal("published") }),
]);

export class LifecycleError extends Error {}

export function configured(project: Project) {
	const result = openProjectSchema({ fonts, maxRadius: radii.Rounded }).safeParse(project);
	if (
		!result.success ||
		!project.expectedParticipants ||
		project.minimumPreferences !== project.maximumPreferences
	)
		return false;
	const radius = result.data.styling.borderRadius;
	if (radius !== undefined && !Object.values<number>(radii).includes(radius)) return false;
	return (
		finalSchema.safeParse(resume(project)).success &&
		(!project.automaticPreferences ||
			project.minimumPreferences === Math.min(5, project.activities.length))
	);
}

export function totalPlaces(project: Project) {
	return project.activities.reduce((sum, item) => sum + item.capacity, 0);
}

type Transaction = Parameters<Parameters<typeof db.transaction>[0]>[0];
async function withOwnedLock<T>(
	id: string,
	operation: (tx: Transaction, project: Project) => Promise<T>,
	lock: "share" | "update" = "update",
) {
	const owned = await ownedProjectFilter(id);
	return db.transaction(async (tx) => {
		const [project] = await tx.select().from(projects).where(owned).for(lock);
		if (!project) throw new LifecycleError("Project unavailable.");

		return operation(tx, project);
	});
}

export async function withEntitlement<T>(
	id: string,
	operation: (tx: Transaction, project: Project, limit: number) => Promise<T>,
	lock: "share" | "update" = "update",
) {
	return withOwnedLock(
		id,
		async (tx, project) => {
			const tier = await activeTier(tx, project);
			if (!tier) throw new LifecycleError("This project requires an active purchase.");
			return operation(tx, project, tier.limit);
		},
		lock,
	);
}

function checkRevision(project: Project, revision: string) {
	if (project.draftRevision !== revision)
		throw new LifecycleError("The project changed. Refresh before continuing.");
}

export const previousStage = {
	draft: null,
	collecting: "draft",
	closed: "collecting",
	allocated: "closed",
	published: "allocated",
} as const;

async function currentInputs(tx: Transaction, project: Project, limit: number) {
	const id = project.id;
	if (!configured(project)) throw new LifecycleError("Check the project configuration.");
	const submissions = await tx
		.select({ id: formSubmissions.id, preferences: formSubmissions.preferences })
		.from(formSubmissions)
		.where(eq(formSubmissions.projectId, id))
		.orderBy(formSubmissions.id);
	if (submissions.length > limit)
		throw new LifecycleError("Submission count exceeds the project limit.");
	const snapshot = {
		activities: project.activities.map(({ id, name, capacity }) => ({
			id,
			name,
			capacity,
		})),
		preferences: Object.fromEntries(submissions.map((s) => [s.id, s.preferences])),
	};

	if (submissions.some((row) => row.preferences.length !== project.minimumPreferences))
		throw new LifecycleError("A response has an invalid preference count.");
	return snapshot;
}

export async function transitionProject(id: string, input: unknown, revision?: string) {
	const parsed = change.safeParse(input);
	if (!parsed.success) throw new LifecycleError("Invalid project action.");
	return move(id, parsed.data, false, revision);
}

export async function reverseProject(id: string, to: unknown, revision: string) {
	const target = z.enum(["draft", "collecting", "closed", "allocated"]).safeParse(to);
	if (!target.success || !revision) throw new LifecycleError("Invalid backwards action.");
	return move(id, { to: target.data }, true, revision);
}

async function move(
	id: string,
	action: { to: Project["status"]; objective?: (typeof objective.enumValues)[number] },
	back: boolean,
	revision?: string,
) {
	return withEntitlement(id, async (tx, project, limit) => {
		if (revision !== undefined) checkRevision(project, revision);
		if ((back ? previousStage : transitions)[project.status] !== action.to)
			throw new LifecycleError("The project stage has changed. Refresh before continuing.");
		let selected = project.selectedAllocationId;
		const discard = project.status === "allocated" && back ? selected : null;
		switch (action.to) {
			case "draft": {
				const [response] = await tx
					.select({ id: formSubmissions.id })
					.from(formSubmissions)
					.where(eq(formSubmissions.projectId, id))
					.limit(1);
				if (response)
					throw new LifecycleError("Cannot return to draft with existing submissions.");
				break;
			}
			case "collecting":
				if (!configured(project))
					throw new LifecycleError(
						"Complete the project configuration before opening.",
					);

				if (totalPlaces(project) < limit)
					throw new LifecycleError(
						"Provide at least " + limit + " activity places before opening.",
					);
				break;
			case "closed":
				selected = null;
				// Submission inserts hold the same project lock until commit.
				break;
			case "allocated": {
				if (back) break;
				if (!action.objective) throw new LifecycleError("Choose an objective.");
				const snapshot = await currentInputs(tx, project, limit);
				const { choices, capacities, preferences } = optimiserInput(snapshot);
				const result = allocate(choices, capacities, preferences, action.objective);
				// Closed inputs cannot change while we hold the project lock.
				const [run] = await tx
					.insert(allocations)
					.values(confirmedAllocation(id, snapshot, snapshot, result))
					.returning({ id: allocations.id });
				selected = run.id;
				break;
			}
			case "published": {
				if (!selected)
					throw new LifecycleError("Choose an allocation before publishing.");

				const [run] = await tx
					.select()
					.from(allocations)
					.where(and(eq(allocations.projectId, id), eq(allocations.id, selected)));
				const current = await currentInputs(tx, project, limit);
				try {
					confirmedAllocation(id, run.inputSnapshot, current, {
						objective: run.objective,
						totalCost: Number(run.totalCost),
						allocations: run.assignments,
						statistics: run.statistics,
					});
				} catch {
					throw new LifecycleError(
						"The allocation is stale or invalid. Discard it and run optimisation again.",
					);
				}
				break;
			}
		}
		await tx
			.update(projects)
			.set({
				status: action.to,
				draftRevision: randomUUID(),
				selectedAllocationId: selected,
				publishedAt: action.to === "published" ? new Date() : null,
			})
			.where(
				and(
					eq(projects.id, id),
					eq(projects.userId, project.userId),
					eq(projects.status, project.status),
				),
			);
		if (discard)
			await tx
				.delete(allocations)
				.where(and(eq(allocations.projectId, id), eq(allocations.id, discard)));
		return action.to;
	});
}

export async function exportResults(id: string) {
	return withEntitlement(id, async (tx, p) => {
		if (!p.selectedAllocationId || !["allocated", "published"].includes(p.status))
			throw new LifecycleError("Results are unavailable.");
		const [result] = await tx
			.select({
				assignments: allocations.assignments,
				statistics: allocations.statistics,
				objective: allocations.objective,
			})
			.from(allocations)
			.where(
				and(eq(allocations.projectId, id), eq(allocations.id, p.selectedAllocationId)),
			);
		if (!result) throw new LifecycleError("Results are unavailable.");
		return {
			projectId: id,
			activities: p.activities.map(({ id, name }) => ({ id, name })),
			...result,
		};
	});
}

const capacitiesSchema = z.array(
	z.strictObject({
		id: z.uuid(),
		capacity: z.int().min(0).max(2147483647),
	}),
);

export async function adjustCapacities(id: string, revision: string, input: unknown) {
	return withEntitlement(id, async (tx, project) => {
		checkRevision(project, revision);
		if (project.status !== "closed" || project.selectedAllocationId)
			throw new LifecycleError("Close submissions and discard any allocation first.");
		const parsed = capacitiesSchema.safeParse(input);
		if (
			!parsed.success ||
			parsed.data.length !== project.activities.length ||
			project.activities.some((item, index) => parsed.data[index].id !== item.id)
		)
			throw new LifecycleError(
				"Provide one non-negative whole capacity per existing activity.",
			);
		const activities = project.activities.map((item, index) => ({
			...item,
			capacity: parsed.data[index].capacity,
		}));
		const updated = { ...project, activities };
		const [usage] = await tx
			.select({ total: count() })
			.from(formSubmissions)
			.where(eq(formSubmissions.projectId, id));
		if (!configured(updated) || totalPlaces(updated) < usage.total)
			throw new LifecycleError(
				"Check the configuration and provide at least " +
					usage.total +
					" places for existing responses.",
			);
		await tx
			.update(projects)
			.set({ activities, draftRevision: randomUUID() })
			.where(eq(projects.id, id));
	});
}

export async function deleteProject(id: string, revision: string, name: unknown) {
	return withOwnedLock(id, async (tx, project) => {
		checkRevision(project, revision);
		if (name !== project.name) throw new LifecycleError("Enter the exact project name.");
		// Keep the FK target for receipts and reserve the UUID against delayed wizard retries.
		await tx
			.update(projects)
			.set({
				deletedAt: new Date(),
				publishedAt: null,
				selectedAllocationId: null,
				draftRevision: randomUUID(),
				name: "",
				description: null,
				activities: [],
				customFields: [],
				styling: {},
				expectedParticipants: null,
				minimumPreferences: 1,
				maximumPreferences: null,
				automaticPreferences: false,
				draftStep: 1,
			})
			.where(eq(projects.id, id));
		await tx.delete(allocations).where(eq(allocations.projectId, id));
		await tx.delete(formSubmissions).where(eq(formSubmissions.projectId, id));
	});
}

// Participant reads must check publication on every request. Never return the whole run.
export async function participantResult(id: string, tokenHash: string) {
	const [result] = await db
		.select({ submission: formSubmissions.id, assignments: allocations.assignments })
		.from(projects)
		.innerJoin(
			allocations,
			and(
				eq(allocations.projectId, projects.id),
				eq(allocations.id, projects.selectedAllocationId),
			),
		)
		.innerJoin(formSubmissions, eq(formSubmissions.projectId, projects.id))
		.where(
			and(
				eq(projects.id, id),
				isNull(projects.deletedAt),
				eq(projects.status, "published"),
				isNotNull(projects.publishedAt),
				eq(formSubmissions.resultsTokenHash, tokenHash),
			),
		);
	return result?.assignments[result.submission] ?? null;
}

export function canRemoveSubmission(project: Project) {
	return (
		(project.status === "collecting" || project.status === "closed") &&
		!project.selectedAllocationId
	);
}

export async function removeSubmission(id: string, revision: string, submissionId: string) {
	return withEntitlement(id, async (tx, project) => {
		checkRevision(project, revision);
		if (!canRemoveSubmission(project))
			throw new LifecycleError(
				"Remove responses only while collecting or closed. Discard any selected allocation first.",
			);
		if (!z.uuid().safeParse(submissionId).success)
			throw new LifecycleError("Invalid response reference.");
		// The participant link resolves through this row. Deleting it also revokes access.
		const [removed] = await tx
			.delete(formSubmissions)
			.where(and(eq(formSubmissions.projectId, id), eq(formSubmissions.id, submissionId)))
			.returning({ id: formSubmissions.id });
		if (!removed) throw new LifecycleError("This response is no longer available.");
		await tx.update(projects).set({ draftRevision: randomUUID() }).where(eq(projects.id, id));
	});
}

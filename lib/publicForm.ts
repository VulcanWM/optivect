import "server-only";
import { createHash } from "node:crypto";
import { and, eq, isNull, count } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { projects, users, formSubmissions, type Project } from "@/db/schema";
import { activeTier } from "@/db/entitlements";
import { resume } from "@/app/dashboard/projects/_wizard/model";
import { configured, participantResult } from "./lifecycle";
import type { ParticipantDraft } from "./participant";

export function publicDraft(project: Project): ParticipantDraft {
	const { name, description, activities, customFields, theme, preference } = resume(project);
	return {
		name,
		description,
		theme,
		preference,
		activities: activities.map(({ id, name, description }) => ({ id, name, description })),
		customFields: customFields.map(({ id, name, description, type, required }) => ({
			id,
			name,
			description,
			type,
			required,
		})),
	};
}

export const displayOrganiser = (name: string | null) =>
	name?.trim() && !name.includes("@") ? name.trim() : "the event organiser";

export async function loadForm(id: string) {
	if (!z.uuid().safeParse(id).success) return "unavailable";
	const [row] = await db
		.select({ project: projects, organiser: users.name })
		.from(projects)
		.innerJoin(users, eq(users.id, projects.userId))
		.where(and(eq(projects.id, id), isNull(projects.deletedAt)));
	if (!row) return "unavailable";
	const { project, organiser } = row;
	const tier = await activeTier(db, project);
	if (!tier) return "unavailable";
	if (project.status === "draft") return "waiting";
	if (project.status !== "collecting") return "closed";
	if (!configured(project)) return "unavailable";
	const [usage] = await db
		.select({ total: count() })
		.from(formSubmissions)
		.where(eq(formSubmissions.projectId, id));
	if (usage.total >= tier.limit) return "full";
	return { draft: publicDraft(project), organiser: displayOrganiser(organiser) };
}

export const tokenSchema = z.string().regex(/^[a-f0-9]{64}$/);
export const tokenHash = (token: string) => createHash("sha256").update(token).digest("hex");

export async function resultFor(token: string) {
	if (!tokenSchema.safeParse(token).success) return null;
	const hash = tokenHash(token);
	const [row] = await db
		.select({ id: projects.id, activities: projects.activities })
		.from(formSubmissions)
		.innerJoin(projects, eq(projects.id, formSubmissions.projectId))
		.where(and(eq(formSubmissions.resultsTokenHash, hash), isNull(projects.deletedAt)));
	if (!row) return null;
	const assigned = await participantResult(row.id, hash);
	return { activity: row.activities.find((a) => a.id === assigned)?.name ?? null };
}

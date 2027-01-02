import "server-only";

import { and, count, eq, isNull, max } from "drizzle-orm";

import { db } from "@/db";
import { projects, formSubmissions, allocations } from "@/db/schema";
import { requireOrganiser } from "@/lib/access";

export async function loadProjects() {
	const organiser = await requireOrganiser();

	// The selected allocation is unique, so it cannot multiply submission rows.
	const rows = await db
		.select({
			id: projects.id,
			name: projects.name,
			status: projects.status,
			limit: projects.participantLimit,
			count: count(formSubmissions.id),
			created: projects.createdAt,
			updated: projects.updatedAt,
			submitted: max(formSubmissions.createdAt),
			allocated: allocations.createdAt,
			published: projects.publishedAt,
		})
		.from(projects)
		.leftJoin(formSubmissions, eq(formSubmissions.projectId, projects.id))
		.leftJoin(allocations, eq(allocations.id, projects.selectedAllocationId))
		.where(and(eq(projects.userId, organiser.id), isNull(projects.deletedAt)))
		.groupBy(projects.id, allocations.createdAt);

	return rows.map(
		({
			id,
			name,
			status,
			limit,
			count,
			created,
			updated,
			submitted,
			allocated,
			published,
		}) => {
			const events = [
				["Published", published],
				["Allocated", allocated],
				["Submission", submitted],
				["Created", created],
				["Updated", updated],
			] as const;

			let activity = "Created";
			let timestamp = -Infinity;

			for (const [label, date] of events) {
				if (date && date.getTime() > timestamp) {
					activity = label;
					timestamp = date.getTime();
				}
			}

			return { id, name, status, limit, count, activity, timestamp };
		},
	);
}

export type ProjectRow = Awaited<ReturnType<typeof loadProjects>>[number];

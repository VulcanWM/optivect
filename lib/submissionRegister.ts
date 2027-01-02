import "server-only";
import { and, desc, eq, inArray, sql } from "drizzle-orm";
import { z } from "zod";
import { formSubmissions as submissions, type Project } from "@/db/schema";
import { canRemoveSubmission, withEntitlement } from "./lifecycle";

const filters = z.strictObject({
	search: z.string().max(2000).default(""),
	first: z.union([z.uuid(), z.literal("")]).default(""),
	oldest: z.boolean().default(false),
	page: z.int().positive().default(1),
});
export type Filters = z.output<typeof filters>;
const pageSize = 20;

function reference(id: string) {
	return "R-" + id.replaceAll("-", "").slice(0, 12).toUpperCase();
}

export function demandFor(activities: Project["activities"], rows: { preferences: string[] }[]) {
	const totals = new Map(
		activities.map(({ id, name, capacity }) => [
			id,
			{ id, name, capacity, first: 0, topThree: 0, total: 0 },
		]),
	);
	for (const row of rows)
		row.preferences.forEach((id, i) => {
			const entry = totals.get(id);
			if (!entry) return;
			if (i === 0) entry.first++;
			if (i < 3) entry.topThree++;
			entry.total++;
		});
	return Array.from(totals.values());
}

const columns = {
	id: submissions.id,
	created: submissions.createdAt,
	preferences: submissions.preferences,
};
const order = [desc(submissions.createdAt), desc(submissions.id)];

export async function submissionRegister(id: string, input: unknown = {}) {
	const filter = filters.parse(input);
	return withEntitlement(
		id,
		async (tx, project, limit) => {
			const search = filter.search.trim().toLowerCase();
			// Keep long answers in PostgreSQL until their page is requested. Search values only.
			const index = await tx
				.select({
					...columns,
					matches: search
						? sql<boolean>`exists (
 select 1 from jsonb_each_text(${submissions.customAnswers}) answer
 where strpos(lower(answer.value),lower(${search})) > 0
 )`
						: sql<boolean>`true`,
				})
				.from(submissions)
				.where(eq(submissions.projectId, id))
				.orderBy(...order);
			const matching = index.filter(
				(row) =>
					(!filter.first || row.preferences[0] === filter.first) &&
					(row.matches || reference(row.id).toLowerCase().includes(search)),
			);
			if (filter.oldest) matching.reverse();
			const pages = Math.max(1, Math.ceil(matching.length / pageSize));
			const page = Math.min(filter.page, pages);
			const slice = matching.slice((page - 1) * pageSize, page * pageSize);
			const answers = slice.length
				? await tx
						.select({ id: submissions.id, answers: submissions.customAnswers })
						.from(submissions)
						.where(
							and(
								eq(submissions.projectId, id),
								inArray(
									submissions.id,
									slice.map((row) => row.id),
								),
							),
						)
				: [];
			const byId = new Map(answers.map(({ id, answers }) => [id, answers]));
			const questions = project.customFields.map((field) => field.name);
			const names = new Map(project.activities.map((a) => [a.id, a.name]));
			return {
				id,
				name: project.name,
				status: project.status,
				limit,
				revision: project.draftRevision,
				removable: canRemoveSubmission(project),
				questions,
				demand: demandFor(project.activities, index),
				total: index.length,
				matched: matching.length,
				page,
				pages,
				rows: slice.map(({ id, preferences, created }) => ({
					id,
					reference: reference(id),
					created: created.toISOString(),
					answers: project.customFields.map((field) => byId.get(id)?.[field.id] ?? ""),
					preferences: preferences.map((key) => names.get(key) ?? "Unknown activity"),
				})),
			};
		},
		"share",
	);
}
export type Register = Awaited<ReturnType<typeof submissionRegister>>;

// Quote every cell and neutralise formula prefixes, even after leading whitespace.
function cell(text: string) {
	const safe = /^[\s\p{Cc}\p{Cf}]*[=+@\-＝＋＠－]|^[\t\r\n]/u.test(text) ? "'" + text : text;
	return '"' + safe.replaceAll('"', '""') + '"';
}

export async function submissionCsv(id: string) {
	const { project, rows } = await withEntitlement(
		id,
		async (tx, project) => ({
			project,
			rows: await tx
				.select({ ...columns, answers: submissions.customAnswers })
				.from(submissions)
				.where(eq(submissions.projectId, id))
				.orderBy(...order),
		}),
		"share",
	);
	const names = new Map(project.activities.map((a) => [a.id, a.name]));
	const ranks = Array.from({ length: project.maximumPreferences ?? 0 }, (_, i) => i);
	const table = [
		[
			"Submission reference",
			"Submitted (UTC)",
			...project.customFields.map((q) => q.name),
			...ranks.map((i) => "Preference " + (i + 1)),
		],
		...rows.map((row) => [
			reference(row.id),
			row.created.toISOString(),
			...project.customFields.map((q) => row.answers[q.id] ?? ""),
			...ranks.map((i) => names.get(row.preferences[i]) ?? ""),
		]),
	];
	return "\ufeff" + table.map((row) => row.map(cell).join(",")).join("\r\n") + "\r\n";
}

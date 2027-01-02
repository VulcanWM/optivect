"use server";

import { and, eq, notExists } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { db } from "@/db";
import { projects, formSubmissions } from "@/db/schema";
import { requireOrganiser, ownedProjectFilter } from "@/lib/access";
import { command, projectValues } from "./model";

export async function saveDraft(input: unknown) {
	const user = await requireOrganiser();
	const parsed = command.safeParse(input);
	if (!parsed.success) return { error: "Check your project details and highlighted fields." };
	const { id, revision, next, step, final, draft } = parsed.data;
	const owned = await ownedProjectFilter(id);
	const editable = and(
		owned,
		eq(projects.status, "draft"),
		notExists(
			db
				.select({ id: formSubmissions.id })
				.from(formSubmissions)
				.where(eq(formSubmissions.projectId, id)),
		),
	);
	const result = { id: projects.id };
	try {
		const values = { ...projectValues(draft, final), draftStep: step, draftRevision: next };
		// A removal can invalidate a previously saved override. Keep it visible
		// for correction, but never accept a newly supplied out-of-range count.
		const unattainable =
			draft.preference !== null && Number(draft.preference) > draft.activities.length;
		if (unattainable && !revision) return { error: "Check your preference count." };
		const retainOverride = unattainable
			? and(
					eq(projects.automaticPreferences, false),
					eq(projects.minimumPreferences, values.minimumPreferences),
					eq(projects.maximumPreferences, values.maximumPreferences),
				)
			: undefined;
		const rows = revision
			? await db
					.update(projects)
					.set(values)
					.where(and(editable, eq(projects.draftRevision, revision), retainOverride))
					.returning(result)
			: await db
					.insert(projects)
					.values({ ...values, id, userId: user.id })
					.onConflictDoNothing({ target: projects.id })
					.returning(result);
		// A lost response may cause the identical mutation to be retried.
		if (!rows.length) {
			const [replay] = await db
				.select(result)
				.from(projects)
				.where(and(editable, eq(projects.draftRevision, next)))
				.limit(1);
			if (!replay)
				return {
					error: "This draft changed elsewhere or is no longer editable. Copy your edits before reopening it.",
				};
		}
	} catch {
		return { error: "Could not save your draft. Your edits are still here." };
	}
	revalidatePath("/dashboard", "layout");
	return { revision: next };
}

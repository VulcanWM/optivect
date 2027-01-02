import { isDeepStrictEqual } from "node:util";
import { count, eq, and, isNull } from "drizzle-orm";
import type { PgDatabase, PgQueryResultHKT } from "drizzle-orm/pg-core";

import { activeTier } from "./entitlements";
import { formSubmissions, projects } from "./schema";
import {
	openProjectSchema,
	submissionSchema,
	type StylePolicy,
	type AnswerLimits,
} from "./validation";

// Every live submission must use this transaction. Project updates take
// the same row lock, so closing and accepting a submission are serialised.
export async function insertSubmission<
	Q extends PgQueryResultHKT,
	S extends Record<string, unknown>,
>(
	db: PgDatabase<Q, S>,
	projectId: string,
	input: unknown,
	resultsTokenHash: string,
	policy: { style: StylePolicy; limits: AnswerLimits },
) {
	if (!resultsTokenHash.trim()) throw Error("Missing result token hash");

	return db.transaction(
		async (tx) => {
			const [project] = await tx
				.select()
				.from(projects)
				.where(and(eq(projects.id, projectId), isNull(projects.deletedAt)))
				.for("update");

			if (!project) throw Error("Project is not accepting submissions");

			// The unique token hash identifies one logical request, even after the last
			// place is taken or collection closes before the response reaches the browser.
			const [previous] = await tx
				.select({
					id: formSubmissions.id,
					preferences: formSubmissions.preferences,
					customAnswers: formSubmissions.customAnswers,
				})
				.from(formSubmissions)
				.where(
					and(
						eq(formSubmissions.projectId, projectId),
						eq(formSubmissions.resultsTokenHash, resultsTokenHash),
					),
				);
			if (previous) {
				const { id, ...saved } = previous;
				if (!isDeepStrictEqual(input, saved)) throw Error("Submission already recorded");
				return { id };
			}
			const tier = project.status === "collecting" ? await activeTier(tx, project) : null;
			if (!tier) throw Error("Project is not accepting submissions");

			const config = openProjectSchema(policy.style).parse(project);
			if (config.minimumPreferences !== config.maximumPreferences)
				throw Error("Project is not accepting submissions");
			const answers = submissionSchema(config, policy.limits).parse(input);

			const [usage] = await tx
				.select({ total: count() })
				.from(formSubmissions)
				.where(eq(formSubmissions.projectId, projectId));

			if (usage.total >= tier.limit) throw Error("Participant limit reached");

			const [created] = await tx
				.insert(formSubmissions)
				.values({ ...answers, projectId, resultsTokenHash })
				.returning({ id: formSubmissions.id });

			return created;
		},
		{ isolationLevel: "read committed" },
	);
}

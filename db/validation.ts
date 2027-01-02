import { z } from "zod";
import type { AllocationStatistics } from "@/lib/optimisation";

// Canonical keys prevent the same PostgreSQL UUID from appearing under two spellings.
const id = z.uuid().refine((s) => s === s.toLowerCase(), "Use lowercase UUIDs");
const count = z.int().nonnegative();
const positive = z.int().positive().max(2147483647);

const name = z.string().refine((s) => s.trim().length > 0, "Name must not be blank");

const item = { id, name, description: z.string().nullable().optional() };
const activity = z.strictObject({ ...item, capacity: count });

const field = z.strictObject({
	...item,
	type: z.enum(["short", "long"]),
	required: z.boolean(),
});

export type Activity = z.infer<typeof activity>;
export type CustomField = z.infer<typeof field>;

function uniqueItems<T extends { id: string; name: string }>(items: T[]) {
	return (
		new Set(items.map((i) => i.id)).size === items.length &&
		new Set(items.map((i) => i.name)).size === items.length
	);
}

export const activitiesSchema = z
	.array(activity)
	.refine(uniqueItems, "Activities require unique IDs and names");

export const fieldsSchema = z
	.array(field)
	.refine(uniqueItems, "Fields require unique IDs and names");

const hex = z.string().regex(/^#[0-9a-fA-F]{6}$/);

const style = z.strictObject({
	primaryColor: hex.optional(),
	textColor: hex.optional(),
	backgroundColor: hex.optional(),
	fontFamily: name.optional(),
	borderRadius: z.number().nonnegative().optional(),
});

export type Styling = z.infer<typeof style>;

// No product defaults for customisation or field limits are assumed here.
export type StylePolicy = { fonts: readonly string[]; maxRadius: number };

export function projectSchema(policy: StylePolicy) {
	return z
		.object({
			name: z.string(),
			description: z.string().nullable().optional(),

			activities: activitiesSchema.default([]),
			customFields: fieldsSchema.default([]),

			styling: style
				.refine(
					(s) =>
						(s.fontFamily === undefined || policy.fonts.includes(s.fontFamily)) &&
						(s.borderRadius === undefined || s.borderRadius <= policy.maxRadius),
					"Unsupported font or border radius",
				)
				.default({}),

			minimumPreferences: positive.default(1),
			maximumPreferences: positive.nullable().default(null),
			participantLimit: positive.nullable().default(null),
		})
		.refine(
			(p) => p.maximumPreferences === null || p.maximumPreferences >= p.minimumPreferences,
			"Maximum preferences below minimum",
		);
}

export function openProjectSchema(policy: StylePolicy) {
	return projectSchema(policy).refine(
		(p) =>
			p.name.trim() !== "" &&
			p.maximumPreferences !== null &&
			p.maximumPreferences <= p.activities.length,
		"Opening requires a title and attainable preference bounds",
	);
}

export const answersSchema = z.record(id, z.string());
export type CustomAnswers = z.infer<typeof answersSchema>;

const ranked = z
	.array(id)
	.min(1)
	.refine((ids) => new Set(ids).size === ids.length, "Duplicate preference");

export type AnswerLimits = Record<CustomField["type"], number>;

export function submissionSchema(
	project: z.infer<ReturnType<typeof projectSchema>>,
	limits: AnswerLimits,
) {
	const ids = new Set(project.activities.map((a) => a.id));
	const fields = new Map(project.customFields.map((f) => [f.id, f]));

	return z
		.strictObject({
			preferences: ranked.refine(
				(row) =>
					project.maximumPreferences !== null &&
					row.length >= project.minimumPreferences &&
					row.length <= project.maximumPreferences &&
					row.every((i) => ids.has(i)),
				"Check preference count and activity IDs",
			),
			customAnswers: answersSchema.default({}),
		})
		.superRefine(({ customAnswers }, ctx) => {
			for (const key of Object.keys(customAnswers)) {
				if (!fields.has(key))
					ctx.addIssue({
						code: "custom",
						path: ["customAnswers", key],
						message: "Unknown field",
					});
			}

			for (const f of project.customFields) {
				const value = customAnswers[f.id] ?? "";
				const limit = limits[f.type];

				if (
					!Number.isSafeInteger(limit) ||
					limit < 1 ||
					Array.from(value).length > limit ||
					value.includes("\0") ||
					(f.type === "short" && /[\r\n]/.test(value)) ||
					(f.required && !value.trim())
				)
					ctx.addIssue({
						code: "custom",
						path: ["customAnswers", f.id],
						message: "Check required answer and configured character limit",
					});
			}
		});
}

export const assignmentsSchema = z.record(id, id);
export type Assignments = z.infer<typeof assignmentsSchema>;

export const statisticsSchema = z
	.strictObject({
		totalParticipants: count,
		firstChoices: count,
		topTwoChoices: count,
		topThreeChoices: count,
		averageRank: z.number().nonnegative(),
		worstRank: count,
		rankDistribution: z.array(count),
	})
	.refine((s) => {
		const h = s.rankDistribution;
		const total = h.reduce((n, v) => n + v, 0);
		const sum = h.reduce((n, v, i) => n + v * (i + 1), 0);
		const first = h[0] ?? 0,
			two = first + (h[1] ?? 0);

		return (
			total === s.totalParticipants &&
			s.firstChoices === first &&
			s.topTwoChoices === two &&
			s.topThreeChoices === two + (h[2] ?? 0) &&
			s.averageRank === (total ? sum / total : 0) &&
			s.worstRank === h.reduce((max, n, i) => (n ? i + 1 : max), 0)
		);
	}, "Statistics do not match the rank distribution") satisfies z.ZodType<AllocationStatistics>;

export const snapshotSchema = z
	.strictObject({
		activities: z
			.array(activity.omit({ description: true }))
			.refine(uniqueItems, "Duplicate snapshot ID or name"),
		preferences: z.record(id, ranked),
	})
	.refine((s) => {
		const ids = new Set(s.activities.map((a) => a.id));

		return Object.values(s.preferences).every((row) => row.every((i) => ids.has(i)));
	}, "Unknown activity in snapshot");

export type InputSnapshot = z.infer<typeof snapshotSchema>;

import { z } from "zod";
import type { Project } from "../../../../db/schema";
import { projectSchema, openProjectSchema } from "../../../../db/validation";

export const steps = [
	"Project details",
	"Activities",
	"Preferences",
	"Custom fields",
	"Appearance",
	"Review",
];
export const fonts = ["Optivect", "Georgia", "Arial", "Verdana", "Courier New"] as const;
export const radii = { Square: 0, Subtle: 4, Rounded: 16 };
const colour = z.string().regex(/^#[0-9a-fA-F]{6}$/);
const themeSchema = z.strictObject({
	background: colour,
	text: colour,
	accent: colour,
	font: z.enum(fonts),
	border: z.enum(["Square", "Subtle", "Rounded"]),
});
export type Theme = z.infer<typeof themeSchema>;
export const defaults: Theme = {
	background: "#F5F2E8",
	text: "#203A30",
	accent: "#254939",
	font: "Optivect",
	border: "Subtle",
};

const text = z.string().refine((v) => !v.includes("\0"), "Remove invalid characters.");
const name = text.refine((v) => !!v.trim(), "Enter a name.");
const integer = z
	.string()
	.regex(/^\d+$/)
	.refine((v) => Number(v) <= 2147483647);
const positive = integer.refine((v) => Number(v) > 0);
const row = { id: z.uuid().lowercase(), name, description: text };
export const detailsSchema = z.strictObject({
	name,
	description: text,
	expectedParticipants: positive,
});
const activitySchema = z.strictObject({ ...row, capacity: integer });
const questionSchema = z.strictObject({
	...row,
	type: z.enum(["short", "long"]),
	required: z.boolean(),
});
const shape = z.strictObject({
	...detailsSchema.shape,
	activities: z.array(activitySchema),
	customFields: z.array(questionSchema),
	theme: themeSchema,
	preference: positive.nullable(),
});
export type Draft = z.infer<typeof shape>;
export type Activity = Draft["activities"][number];
export type Question = Draft["customFields"][number];

export function emptyDraft(): Draft {
	return {
		name: "",
		description: "",
		expectedParticipants: "",
		activities: [],
		customFields: [],
		preference: null,
		theme: defaults,
	};
}

export function resume(p: Project): Draft {
	const s = p.styling;
	const border = (Object.keys(radii) as (keyof typeof radii)[]).find(
		(k) => radii[k] === s.borderRadius,
	);
	return {
		name: p.name,
		description: p.description ?? "",
		expectedParticipants: p.expectedParticipants?.toString() ?? "",
		activities: p.activities.map((a) => ({
			...a,
			capacity: String(a.capacity),
			description: a.description ?? "",
		})),
		customFields: p.customFields.map((q) => ({ ...q, description: q.description ?? "" })),
		preference:
			p.automaticPreferences || p.maximumPreferences === null
				? null
				: String(p.maximumPreferences),
		theme: {
			background: s.backgroundColor ?? defaults.background,
			text: s.textColor ?? defaults.text,
			accent: s.primaryColor ?? defaults.accent,
			font: fonts.find((f) => f === s.fontFamily) ?? defaults.font,
			border: border ?? defaults.border,
		},
	};
}
export const exact = (draft: Pick<Draft, "preference"> & { activities: readonly unknown[] }) =>
	draft.preference === null ? Math.min(5, draft.activities.length) : Number(draft.preference);
export function capacity(d: Draft) {
	if (d.activities.some((a) => !integer.safeParse(a.capacity).success)) return null;
	const sum = d.activities.reduce((n, a) => n + Number(a.capacity), 0);
	return Number.isSafeInteger(sum) ? sum : null;
}
export function reorder<T>(rows: T[], from: number, to: number) {
	if (from < 0 || from >= rows.length || to < 0 || to >= rows.length) return rows;
	const next = rows.slice();
	next.splice(to, 0, ...next.splice(from, 1));
	return next;
}
function duplicate(rows: { name: string; id: string }[]) {
	return (
		new Set(rows.map((x) => x.name.trim())).size !== rows.length ||
		new Set(rows.map((x) => x.id)).size !== rows.length
	);
}
export function issues(d: Draft) {
	const errors: Record<number, string> = {};
	if (!d.name.trim()) errors[1] = "Enter a project name.";
	else if (!positive.safeParse(d.expectedParticipants).success)
		errors[1] = "Enter a positive whole number of expected participants.";
	if (!d.activities.length) errors[2] = "Add at least one activity.";
	else if (d.activities.some((x) => !x.name.trim())) errors[2] = "Name every activity.";
	else if (duplicate(d.activities)) errors[2] = "Use a different name for each activity.";
	else if (capacity(d) === null)
		errors[2] = "Use non-negative whole numbers for all capacities.";
	if (
		!d.activities.length ||
		exact(d) < 1 ||
		exact(d) > d.activities.length ||
		!Number.isInteger(exact(d))
	)
		errors[3] = d.activities.length
			? "Choose between 1 and " + d.activities.length + " preferences."
			: "Add activities before setting preferences.";
	if (d.customFields.some((q) => !q.name.trim()))
		errors[4] = "Enter a name for every question.";
	else if (duplicate(d.customFields)) errors[4] = "Use a different name for each question.";
	if (!themeSchema.safeParse(d.theme).success)
		errors[5] = "Check the form colours, font and border.";
	return errors;
}
export function canSave(d: Draft) {
	const errors = issues(d);
	return (
		!errors[1] &&
		(!d.activities.length || !errors[2]) &&
		(d.preference === null || positive.safeParse(d.preference).success) &&
		!errors[4] &&
		!errors[5]
	);
}
const policy = { fonts, maxRadius: 16 };
// Empty registers and temporarily unattainable overrides are allowed in drafts.
// PostgreSQL requires a positive minimum, even before the first activity exists.
export const draftSchema = shape.refine(canSave, "Correct the invalid fields before saving.");
export const finalSchema = draftSchema.refine(
	(d) => !Object.keys(issues(d)).length,
	"Complete the missing steps.",
);
export function projectValues(d: Draft, final: boolean) {
	const { theme } = d;
	const count = exact(d) || 1;
	const parse = final ? openProjectSchema(policy) : projectSchema(policy);
	const config = parse.parse({
		name: d.name,
		description: d.description || null,
		activities: d.activities.map((a) => ({ ...a, capacity: Number(a.capacity) })),
		customFields: d.customFields,
		minimumPreferences: count,
		maximumPreferences: count,
		styling: {
			primaryColor: theme.accent,
			backgroundColor: theme.background,
			textColor: theme.text,
			fontFamily: theme.font,
			borderRadius: radii[theme.border],
		},
	});
	return {
		name: config.name,
		description: config.description,
		activities: config.activities,
		customFields: config.customFields,
		minimumPreferences: count,
		maximumPreferences: count,
		styling: config.styling,
		expectedParticipants: Number(d.expectedParticipants),
		automaticPreferences: d.preference === null,
	};
}
export const command = z
	.strictObject({
		id: z.uuid().lowercase(),
		revision: z.uuid().nullable(),
		next: z.uuidv4(),
		step: z.int().min(1).max(6),
		final: z.boolean(),
		draft: draftSchema,
	})
	.refine(
		(v) =>
			v.revision !== v.next &&
			(!v.final ||
				(v.step === 6 && !!v.revision && finalSchema.safeParse(v.draft).success)),
	);
export type Command = z.infer<typeof command>;

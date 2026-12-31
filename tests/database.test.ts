import { expect, it } from "vitest";
import { randomUUID } from "node:crypto";

import { allocate } from "../lib/optimisation";
import { objective } from "../db/schema";
import { optimiserInput, confirmedAllocation } from "../db/optimiser";
import {
	activitiesSchema,
	fieldsSchema,
	openProjectSchema,
	projectSchema,
	snapshotSchema,
	submissionSchema,
	statisticsSchema,
} from "../db/validation";

const [a, b, p, q, f, projectId] = Array.from({ length: 6 }, () =>
	randomUUID(),
);

const activities = [
	{ id: a, name: "Robotics", capacity: 1 },
	{ id: b, name: "Music", capacity: 1 },
];

const field = { id: f, name: "Name", type: "short", required: true };
const style = { fonts: ["Inter"], maxRadius: 8 };

const project = {
	name: "Workshop",
	activities,
	maximumPreferences: 2,
	customFields: [field],
};

const open = openProjectSchema(style);
const submission = submissionSchema(open.parse(project), {
	short: 5,
	long: 12,
});

const valid = { preferences: [b, a], customAnswers: { [f]: "Ada" } };
const snapshot = { activities, preferences: { [p]: [a, b], [q]: [a] } };

it.each([-1, 1.5, NaN, Infinity, "1", null, Number.MAX_SAFE_INTEGER + 1])(
	"rejects capacity %s",
	(capacity) => {
		expect(
			activitiesSchema.safeParse([{ ...activities[0], capacity }]).success,
		).toBe(false);
	},
);

it("accepts zero capacity and rejects duplicate names, IDs and malformed IDs", () => {
	expect(
		activitiesSchema.parse([{ ...activities[0], capacity: 0 }])[0].capacity,
	).toBe(0);

	for (const patch of [
		{ id: a },
		{ name: "Robotics" },
		{ id: "short" },
		{ name: " " },
	])
		expect(() =>
			activitiesSchema.parse([activities[0], { ...activities[1], ...patch }]),
		).toThrow();
});

it("keeps drafts editable and checks opening bounds", () => {
	expect(projectSchema(style).parse({ name: "" }).activities).toEqual([]);

	for (const patch of [
		{ name: "" },
		{ minimumPreferences: 0 },
		{ maximumPreferences: null },
		{ maximumPreferences: 3 },
		{ minimumPreferences: 2, maximumPreferences: 1 },
		{ participantLimit: 0 },
	])
		expect(() => open.parse({ ...project, ...patch })).toThrow();
});

it("allows only configured styling", () => {
	expect(
		open.parse({
			...project,
			styling: {
				primaryColor: "#285743",
				fontFamily: "Inter",
				borderRadius: 4,
			},
		}),
	).toBeTruthy();

	for (const styling of [
		{ primaryColor: "url(x)" },
		{ css: "*{}" },
		{ fontFamily: "unknown" },
		{ borderRadius: 9 },
		{ borderRadius: -1 },
	])
		expect(() => open.parse({ ...project, styling })).toThrow();
});

it("rejects malformed and repeated fields", () => {
	for (const patch of [
		{ id: "field" },
		{ name: " " },
		{ required: "true" },
		{ type: "email" },
		{ description: 2 },
	]) {
		expect(() => fieldsSchema.parse([{ ...field, ...patch }])).toThrow();
	}

	for (const patch of [{ name: "Next" }, { id: randomUUID() }])
		expect(() => fieldsSchema.parse([field, { ...field, ...patch }])).toThrow();
});

it("rejects unranked, duplicate, missing and out-of-range preferences", () => {
	expect(submission.parse(valid)).toEqual(valid);

	for (const preferences of [[], [a, a], [randomUUID()], undefined, [b, "bad"]])
		expect(() => submission.parse({ ...valid, preferences })).toThrow();

	const exact = submissionSchema(
		open.parse({ ...project, minimumPreferences: 2 }),
		{ short: 5, long: 12 },
	);
	expect(() => exact.parse({ ...valid, preferences: [a] })).toThrow();

	const one = submissionSchema(
		open.parse({ ...project, maximumPreferences: 1 }),
		{ short: 5, long: 12 },
	);
	expect(() => one.parse(valid)).toThrow();
});

it("enforces field IDs, answer types, required flags and supplied limits", () => {
	for (const customAnswers of [
		{},
		{ [f]: 1 },
		{ [f]: " " },
		{ [f]: "abcdef" },
		{ [f]: "Ada", [a]: "extra" },
	])
		expect(() => submission.parse({ ...valid, customAnswers })).toThrow();
});

it.each(objective.enumValues)("round trips %s via stable IDs", (goal) => {
	const { choices, capacities, preferences } = optimiserInput(snapshot);
	const result = allocate(choices, capacities, preferences, goal);

	const row = confirmedAllocation(
		projectId,
		snapshot,
		structuredClone(snapshot),
		result,
	);

	expect(row.assignments).toEqual({ [p]: b, [q]: a });
	expect(row.totalCost).toBe(BigInt(result.totalCost));
	expect(row.statistics.averageRank).toBe(1.5);
});

it("rejects personal data, stale inputs and inconsistent results", () => {
	const input = optimiserInput(snapshot);
	const r = allocate(input.choices, input.capacities, input.preferences);

	for (const extra of [{ customAnswers: {} }, { resultsTokenHash: "secret" }])
		expect(() => snapshotSchema.parse({ ...snapshot, ...extra })).toThrow();

	expect(() =>
		snapshotSchema.parse({ ...snapshot, preferences: { [p]: [randomUUID()] } }),
	).toThrow();

	expect(() =>
		confirmedAllocation(
			projectId,
			snapshot,
			{ ...snapshot, activities: [...activities].reverse() },
			r,
		),
	).toThrow(/changed/);

	for (const allocations of [
		{ [p]: a },
		{ [p]: a, [q]: a },
		{ [p]: b, [q]: b },
	])
		expect(() =>
			confirmedAllocation(projectId, snapshot, snapshot, { ...r, allocations }),
		).toThrow();

	expect(() =>
		confirmedAllocation(projectId, snapshot, snapshot, { ...r, totalCost: 20 }),
	).toThrow(/cost/);

	expect(() =>
		statisticsSchema.parse({ ...r.statistics, worstRank: 5 }),
	).toThrow();
});

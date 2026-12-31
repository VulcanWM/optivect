import { isDeepStrictEqual } from "node:util";

import {
	calculateCost,
	calculateStatistics,
	type AllocationResult,
} from "../lib/optimisation";
import {
	assignmentsSchema,
	snapshotSchema,
	statisticsSchema,
	type InputSnapshot,
} from "./validation";
import { objective, type NewAllocation } from "./schema";

export function optimiserInput(input: InputSnapshot) {
	const snapshot = snapshotSchema.parse(input);
	const choices = snapshot.activities.map((a) => a.id);
	const positions = new Map(choices.map((id, i) => [id, i]));
	const capacities = snapshot.activities.map((a) => a.capacity);

	const preferences = Object.fromEntries(
		Object.entries(snapshot.preferences).map(([person, row]) => [
			person,
			row.map((id) => positions.get(id)!),
		]),
	);

	return { choices, capacities, preferences };
}

// Re-read the closed project's snapshot under lock before confirming a run.
export function confirmedAllocation(
	projectId: string,
	original: InputSnapshot,
	current: InputSnapshot,
	result: AllocationResult,
): NewAllocation {
	const snapshot = snapshotSchema.parse(original);

	if (!isDeepStrictEqual(snapshot, snapshotSchema.parse(current)))
		throw Error("Inputs changed. Re-run the allocation.");

	if (!objective.enumValues.includes(result.objective))
		throw Error("Unknown objective");

	const assignments = assignmentsSchema.parse(result.allocations);
	const { choices, capacities, preferences } = optimiserInput(snapshot);

	if (Object.keys(assignments).length !== Object.keys(preferences).length)
		throw Error("Incorrect assignment count");

	let cost = 0;

	for (const [person, row] of Object.entries(preferences)) {
		const index = choices.indexOf(assignments[person]);
		const rank = row.indexOf(index);

		if (rank < 0) throw Error("Missing or unranked assignment");
		if (--capacities[index] < 0) throw Error("Activity over capacity");

		cost += calculateCost(rank, result.objective);
	}

	if (!Number.isSafeInteger(cost) || cost !== result.totalCost)
		throw Error("Incorrect objective cost");

	const statistics = statisticsSchema.parse(result.statistics);

	if (
		!isDeepStrictEqual(
			statistics,
			calculateStatistics(choices, preferences, assignments),
		)
	)
		throw Error("Incorrect statistics");

	return {
		projectId,
		objective: result.objective,
		totalCost: BigInt(cost),
		assignments,
		statistics,
		inputSnapshot: snapshot,
	};
}

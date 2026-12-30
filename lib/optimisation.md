# Workshop allocation

Import `allocate`, `Objective`, `AllocationResult` and `AllocationStatistics` from `lib/optimisation.ts`. Exports marked internal support unit testing and assume validated data.

```ts
import { allocate } from "./lib/optimisation";

const result = allocate(
  ["Robotics", "Design"],
  [1, 1],
  { Ada: [0, 1], Ben: [0] },
  "maximise_first_choice"
);
// Ada gets Design, Ben gets Robotics. Cost 1, average rank 1.5.
```

## Inputs

- `choices` is an array of unique non-blank activity names. Names are compared exactly, including case and whitespace.
- `capacities` has one non-negative safe integer per activity in the same order. Zero closes an activity.
- `preferences` is a plain object or null-prototype record. Own enumerable string keys identify participants. Use computed keys such as `{ ["__proto__"]: [0] }` or `Object.fromEntries` to preserve special names. Each value is an ordered array of distinct integer indices from zero to one less than the number of activities. Only listed activities are eligible. Arrays must have no holes.
- An empty ranking is valid but makes complete assignment impossible. No participants gives an empty result, including when there are no activities.
- The optional objective defaults to `maximise_first_choice`. All objectives require a complete allocation. Equal optima need not have identical placements.

## Costs

For zero-based position p, the optimiser minimises the sum of these costs.

| Objective | Cost per participant |
| --- | --- |
| maximise_first_choice | 0 for p = 0, otherwise 1 |
| maximise_top_two | 0 for p < 2, otherwise 1 |
| maximise_top_three | 0 for p < 3, otherwise 1 |
| minimise_average_rank | p |
| minimise_squared_rank | p² |

For a fixed positive participant count, minimising the sum of positions also minimises the average one-based rank. Squared cost uses the position before adding one.

## Success

The synchronous result contains `objective`, `totalCost`, `allocations` and `statistics`. Allocations is a null-prototype record from each participant ID to one ranked activity name. Use `Object.hasOwn` or `Object.entries`. Capacity, eligibility, completeness and cost are checked before statistics are computed.

Statistics include `totalParticipants`, cumulative counts `firstChoices`, `topTwoChoices` and `topThreeChoices`, one-based `averageRank` and `worstRank`, and `rankDistribution`. Bin i counts assignments at rank i + 1, including zero bins through the number of activities. With no participants, all counts, costs and ranks are zero.

## Errors

- `InvalidAllocationInputError` extends TypeError and identifies malformed input before graph construction.
- `InfeasibleAllocationError` means valid inputs cannot place everyone under the capacities and rankings. Its message is `No feasible allocation exists`.
- `AllocationInvariantError` indicates an inconsistent assignment or a cost outside safe integer arithmetic. Treat it as an internal failure.

No error returns a partial allocation. Callers can distinguish cases with `instanceof`.

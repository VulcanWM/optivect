# Allocation checks

Run `npm test` for all checks. To replay one input, run `npm test -- -t "seed 41000 "`. Test names include the objective. Failures include the input, seed and exhaustive costs. No tests are marked as expected failures.

Vitest imports the TypeScript optimiser directly. Unit tests import internal helpers from the same file. The benchmark uses Node.js native TypeScript stripping (Node 22.14 or compatible). See [the allocation contract](../lib/optimisation.md).

The reference solver enumerates legal assignments for 1–7 people and 1–5 activities. Each case is seeded independently. Duplicate datasets are skipped. It minimises the number outside rank 1, 2 or 3, the sum of zero-based positions, or the sum of squared zero-based positions. For fixed participant count, minimising the sum of positions minimises mean rank. Squaring one-based ranks would change the objective. Statistics use one-based ranks. Ties can yield any optimum.

The validation suite specifies explicit rejection of malformed input, separate from infeasibility. Activity names are assumed unique because the returned allocation uses names. An empty ballot is infeasible. Zero participants give an empty solution. Participant identifiers must survive as own keys.

Run `npm run benchmark` separately. Each cell times one allocation after warmup, excluding generation and compilation. Spread cases offer about 25% spare capacity and short lists. Popular cases have exact capacity and target two popular choices. Both profiles include a feasible fallback for each person. Compare repeated runs on the same machine before drawing performance conclusions.

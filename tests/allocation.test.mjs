import { it, expect } from "vitest";
import { allocate } from "../lib/optimisation.ts";
import { objectives, dataset } from "./data.mjs";
import { verify } from "./check.mjs";
import { exhaustive } from "./reference.mjs";

const scenarios = [
  ["distinct first choices", [1, 1, 1], [[0, 2], [1], [2, 1]]],
  [
    "competition and mixed lengths",
    [1, 2, 1],
    [[0, 1, 2], [0, 1], [0, 2], [1]],
  ],
  ["forced two-step reassignment", [1, 1, 1], [[0, 1], [1, 2], [0]]],
  ["unequal capacities", [3, 1, 2], [[0], [0], [0, 1], [0, 1], [1, 2], [2]]],
  [
    "ties across permutations",
    [1, 1],
    [
      [0, 1],
      [0, 1],
    ],
  ],
  ["zero seats force rank five", [0, 0, 0, 0, 1], [[0, 1, 2, 3, 4]]],
  [
    "spare places",
    [1, 5, 2],
    [
      [0, 1],
      [0, 2],
    ],
  ],
  ["no people", [1, 2], []],
  ["empty problem", [], []],
  ["no activities", [], [[]], false],
  ["empty ballot", [3], [[], [0]], false],
  ["total shortage", [1, 1], [[0, 1], [0, 1], [1]], false],
  [
    "subset bottleneck with surplus",
    [1, 1, 5],
    [[0, 1], [1, 0], [0, 1], [2]],
    false,
  ],
  ["all places closed", [0], [[0]], false],
];
for (const [name, capacity, lists, feasible = true] of scenarios) {
  const data = dataset(capacity, lists);
  const best = exhaustive(data);
  for (const goal of objectives)
    it(name + " / " + goal + " " + JSON.stringify(data), () => {
      expect(best !== null).toBe(feasible);
      verify(data, goal, best);
    });
}
it("defaults to maximising first choices", () => {
  expect(allocate(["A"], [1], { alice: [0] }).objective).toBe(
    "maximise_first_choice",
  );
});
it("preserves arbitrary participant IDs including __proto__", () => {
  const data = {
    choices: ["A"],
    capacities: [1],
    preferences: { ["__proto__"]: [0] },
  };
  verify(data, objectives[0], exhaustive(data));
});

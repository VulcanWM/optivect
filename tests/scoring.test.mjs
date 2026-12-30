import { it, expect } from "vitest";
import { calculateCost, calculateStatistics } from "../lib/optimisation.ts";

for (const [objective, costs] of Object.entries({
  maximise_first_choice: [0, 1, 1, 1, 1, 1],
  maximise_top_two: [0, 0, 1, 1, 1, 1],
  maximise_top_three: [0, 0, 0, 1, 1, 1],
  minimise_average_rank: [0, 1, 2, 3, 4, 5],
  minimise_squared_rank: [0, 1, 4, 9, 16, 25],
})) {
  it("zero-based costs for " + objective, () => {
    expect(costs.map((_, index) => calculateCost(index, objective))).toEqual(
      costs,
    );
  });
}
it("statistics count one-based ranks including empty bins", () => {
  expect(
    calculateStatistics(
      ["A", "B", "C", "D", "E"],
      { a: [1], b: [3, 0], c: [2, 3, 0, 1], d: [1, 0, 2, 3] },
      { a: "B", b: "A", c: "B", d: "D" },
    ),
  ).toEqual({
    totalParticipants: 4,
    firstChoices: 1,
    topTwoChoices: 2,
    topThreeChoices: 2,
    averageRank: 2.75,
    worstRank: 4,
    rankDistribution: [1, 1, 0, 2, 0],
  });
});
it("no participants produce zero statistics", () => {
  expect(calculateStatistics(["A", "B"], {}, {})).toEqual({
    totalParticipants: 0,
    firstChoices: 0,
    topTwoChoices: 0,
    topThreeChoices: 0,
    averageRank: 0,
    worstRank: 0,
    rankDistribution: [0, 0],
  });
});

import { expect } from "vitest";
import { allocate } from "../lib/optimisation.ts";

// Reconstruct all statistics from the returned names; never trust totalCost
// or the reported ranks as evidence that an assignment is legal or optimal.
export function verify(data, goal, optima) {
  const { choices, capacities, preferences } = data;
  const call = () =>
    allocate(
      choices.slice(),
      capacities.slice(),
      structuredClone(preferences),
      goal,
    );
  if (optima === null) {
    expect(call).toThrow(/^No feasible allocation exists$/);
    return;
  }
  const result = call();
  expect(result.objective).toBe(goal);
  const people = Object.keys(preferences);
  expect(Object.keys(result.allocations).sort()).toEqual([...people].sort());
  const usage = choices.map(() => 0);
  const hist = choices.map(() => 0);
  const ranks = people.map((person) => {
    const group = choices.indexOf(result.allocations[person]);
    expect(group, person + " unknown activity").toBeGreaterThanOrEqual(0);
    expect(++usage[group], choices[group] + " capacity").toBeLessThanOrEqual(
      capacities[group],
    );
    const index = preferences[person].indexOf(group);
    expect(index, person + " unranked activity").toBeGreaterThanOrEqual(0);
    hist[index]++;
    return index + 1;
  });
  const count = (k) => hist.slice(0, k).reduce((a, b) => a + b, 0);
  const n = people.length;
  const sum = ranks.reduce((s, r) => s + r, 0);
  expect(result.statistics).toStrictEqual({
    totalParticipants: n,
    firstChoices: count(1),
    topTwoChoices: count(2),
    topThreeChoices: count(3),
    averageRank: n ? sum / n : 0,
    worstRank: Math.max(0, ...ranks),
    rankDistribution: hist,
  });
  const actual = {
    maximise_first_choice: n - count(1),
    maximise_top_two: n - count(2),
    maximise_top_three: n - count(3),
    minimise_average_rank: sum - n,
    minimise_squared_rank: hist.reduce((s, c, i) => s + c * i ** 2, 0),
  }[goal];
  expect(result.totalCost, "reported vs reconstructed cost").toBe(actual);
  expect(actual, "reconstructed vs exhaustive minimum").toBe(optima[goal]);
}

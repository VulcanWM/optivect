import { it, expect } from "vitest";
import {
  allocate,
  InvalidAllocationInputError,
  InfeasibleAllocationError,
} from "../lib/optimisation.ts";

it("preserves all participant names as own keys without prototype collisions", () => {
  const ids = [
    "__proto__",
    "toString",
    "constructor",
    "hasOwnProperty",
    "",
    "0",
    "李",
  ];
  const prefs = Object.create(null);
  for (const id of ids) prefs[id] = [0];
  const { allocations, statistics } = allocate(
    ["__proto__"],
    [ids.length],
    prefs,
  );
  expect(Object.getPrototypeOf(allocations)).toBeNull();
  expect(Object.keys(allocations).sort()).toEqual([...ids].sort());
  for (const id of ids) expect(allocations[id]).toBe("__proto__");
  expect(statistics.firstChoices).toBe(ids.length);
});
for (const [label, ...args] of [
  ["null activities", null, [], {}],
  ["blank activity", ["  "], [1], {}],
  ["numeric name", [3], [1], {}],
  ["sparse names", Array(1), [1], {}],
  ["non-array capacities", ["A"], null, {}],
  ["sparse capacities", ["A"], Array(1), {}],
  ["unsafe capacity", ["A"], [Number.MAX_SAFE_INTEGER + 1], {}],
  ["null record", [], [], null],
  ["array as record", [], [], []],
  ["map as record", [], [], new Map()],
  ["symbol as ID", [], [], { [Symbol("id")]: [] }],
  ["non-array ranking", ["A"], [1], { x: null }],
  ["sparse ranking", ["A"], [1], { x: Array(1) }],
  ["string index", ["A"], [1], { x: ["0"] }],
  ["invalid ballot even if already short", ["A"], [0], { x: [], y: [1] }],
  ["null objective", ["A"], [1], { x: [0] }, null],
]) {
  it("rejects " + label + " " + JSON.stringify(args), () => {
    expect(() => allocate(...args)).toThrow(InvalidAllocationInputError);
  });
}
it("distinguishes valid but impossible ballots from malformed data", () => {
  expect(() => allocate(["A", "B"], [1, 2], { x: [0], y: [0] })).toThrow(
    InfeasibleAllocationError,
  );
  expect(() => allocate(["A"], [1], { x: [] })).toThrow(
    InfeasibleAllocationError,
  );
});

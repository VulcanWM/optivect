import { it, expect } from "vitest";
import { allocate } from "../lib/optimisation.ts";

// Malformed data must fail explicitly. A graph indexing crash or a capacity
// shortage report is not an input-validation error.
const invalid = [
  ["negative index", ["A"], [1], { x: [-1] }],
  ["index equal to activity count", ["A"], [1], { x: [1] }],
  ["out of bounds index", ["A"], [1], { x: [9] }],
  ["fractional index", ["A"], [1], { x: [0.5] }],
  ["duplicate ranking", ["A"], [1], { x: [0, 0] }],
  ["ambiguous activity names", ["A", "A"], [1, 1], { x: [1] }],
  ["missing capacity", ["A", "B"], [1], { x: [0] }],
  ["extra capacity", ["A"], [1, 2], { x: [0] }],
  ["negative capacity", ["A", "B"], [-1, 1], { x: [1] }],
  ["noninteger seats allow split flow", ["A", "B"], [0.5, 0.5], { x: [0, 1] }],
  ["NaN capacity", ["A", "B"], [NaN, 1], { x: [1] }],
  ["infinite capacity", ["A"], [Infinity], { x: [0] }],
  ["unknown objective", ["A"], [1], { x: [0] }, "unknown"],
];
for (const [name, ...args] of invalid) {
  const input = JSON.stringify(args, (_, v) =>
    typeof v === "number" && !Number.isFinite(v) ? String(v) : v,
  );
  it(name + " " + input, () => {
    expect(() => allocate(...args)).toThrow(
      /invalid|range|capacity|capacities|integer|duplicate|rank|preference|objective|activity|activities|choice|finite|unique|length mismatch/i,
    );
  });
}

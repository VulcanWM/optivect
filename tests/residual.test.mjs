import { it, expect } from "vitest";
import { addEdge, bellmanFord, minCostMaxFlow } from "../lib/optimisation.ts";

const graph = (n) => Array.from({ length: n }, () => []);
it("pairs parallel and antiparallel edges by adjacency index", () => {
  const g = graph(3);
  addEdge(g, 2, 1, 3, 1);
  addEdge(g, 0, 1, 2, 4);
  addEdge(g, 0, 1, 1, 7);
  addEdge(g, 1, 0, 5);
  expect(g[0][0]).toEqual({ to: 1, capacity: 2, reverse: 1, cost: 4 });
  expect(g[1][1]).toEqual({ to: 0, capacity: 0, reverse: 0, cost: -4 });
  expect(g[1][3].cost).toBe(0);
  g.forEach((row, i) =>
    row.forEach((edge, k) => {
      const reverse = g[edge.to][edge.reverse];
      expect(reverse.to).toBe(i);
      expect(reverse.reverse).toBe(k);
      expect(reverse.cost + edge.cost).toBe(0);
      expect(Math.min(reverse.capacity, edge.capacity)).toBe(0);
    }),
  );
});
it("ignores exhausted edges and unreachable components", () => {
  const g = graph(4);
  addEdge(g, 0, 1, 1);
  addEdge(g, 1, 3, 0, -8);
  addEdge(g, 2, 3, 1, -9);
  expect(bellmanFord(g, 0, 3)).toBeNull();
  expect(minCostMaxFlow(g, 0, 3)).toEqual({ flow: 0, cost: 0 });
});
it("selects the cheapest parallel edge and reconstructs the path", () => {
  const g = graph(3);
  addEdge(g, 0, 2, 1, 8);
  addEdge(g, 0, 1, 1, 7);
  addEdge(g, 0, 1, 1, 2);
  addEdge(g, 1, 2, 1, 1);
  expect(bellmanFord(g, 0, 2)).toEqual([
    null,
    { node: 0, edge: 2 },
    { node: 1, edge: 2 },
  ]);
});
it("augments by bottleneck and prices every unit, then stops", () => {
  const g = graph(3);
  addEdge(g, 0, 1, 5, 2);
  addEdge(g, 1, 2, 3, 4);
  expect(minCostMaxFlow(g, 0, 2)).toEqual({ flow: 3, cost: 18 });
  expect(g.map((row) => row.map((e) => e.capacity))).toEqual([
    [2],
    [3, 0],
    [3],
  ]);
  expect(minCostMaxFlow(g, 0, 2)).toEqual({ flow: 0, cost: 0 });
});
it("finds a negative reverse edge on a later relaxation pass and refunds its cost", () => {
  // First send A to X. Adding B creates a cheaper B-X-A-Y route
  // (5 - 4 + 6) than sending B directly to Y (8).
  const g = graph(6);
  addEdge(g, 0, 1, 1);
  addEdge(g, 1, 3, 1, 4);
  addEdge(g, 1, 4, 1, 6);
  addEdge(g, 3, 5, 1);
  addEdge(g, 4, 5, 1);
  expect(minCostMaxFlow(g, 0, 5)).toEqual({ flow: 1, cost: 4 });
  addEdge(g, 0, 2, 1);
  addEdge(g, 2, 3, 1, 5);
  addEdge(g, 2, 4, 1, 8);
  const path = bellmanFord(g, 0, 5);
  expect(path.map((p) => p?.node ?? null)).toEqual([null, 3, 0, 2, 1, 4]);
  expect(g[3][path[1].edge]).toMatchObject({ capacity: 1, cost: -4 });
  expect(minCostMaxFlow(g, 0, 5)).toEqual({ flow: 1, cost: 7 });
  expect(g[1].slice(1).map((e) => e.capacity)).toEqual([1, 0]);
  expect(g[2].slice(1).map((e) => e.capacity)).toEqual([0, 1]);
  expect(g[3][0].capacity).toBe(0);
});

import { performance } from "node:perf_hooks";
import { allocate } from "../lib/optimisation.ts";
import { objectives, randomInt, shuffle, dataset } from "../tests/data.mjs";

function makeCase(n, popular) {
  const seed = 88000 + 2 * n + Number(popular),
    int = randomInt(seed);
  const m = Math.max(4, Math.ceil(Math.sqrt(n) * (popular ? 1.5 : 1)));
  const ids = Array.from({ length: m }, (_, i) => i);
  const capacities = ids.map(() => 0);
  const lists = Array.from({ length: n }, (_, i) => {
    // A reserved fallback per participant guarantees feasibility even at 100% load.
    const fallback = i % m;
    capacities[fallback]++;
    const others = shuffle(
      ids.filter((g) => g !== fallback),
      int,
    );
    if (!popular)
      return shuffle([fallback, ...others.slice(0, 1 + int(3))], int);
    const favourites = [0, 1].filter((g) => g !== fallback);
    return [
      ...favourites,
      ...others.filter((g) => g > 1).slice(0, int(7) + 3),
      fallback,
    ];
  });
  if (!popular) for (let i = 0; i < Math.ceil(n / 4); i++) capacities[int(m)]++;
  return { seed, ...dataset(capacities, lists) };
}
function run(data, objective) {
  const start = performance.now();
  const result = allocate(
    data.choices,
    data.capacities,
    data.preferences,
    objective,
  );
  const elapsed = performance.now() - start;
  if (
    Object.keys(result.allocations).length !==
    Object.keys(data.preferences).length
  )
    throw Error("Incomplete benchmark seed " + data.seed);
  return elapsed;
}
console.log(
  process.version,
  process.platform,
  process.arch,
  "milliseconds per allocation, single measured call after warmup",
);
console.log(
  [
    "people",
    "profile",
    "seed",
    "activities",
    "ranks",
    "places",
    ...objectives,
  ].join("\t"),
);
for (const goal of objectives) run(makeCase(50, true), goal);
for (const n of [10, 50, 100, 250, 500, 1000]) {
  for (const popular of [false, true]) {
    const data = makeCase(n, popular);
    const lengths = Object.values(data.preferences).map((row) => row.length);
    console.log(
      [
        n,
        popular ? "popular" : "spread",
        data.seed,
        data.choices.length,
        Math.min(...lengths) + "–" + Math.max(...lengths),
        data.capacities.reduce((a, b) => a + b),
        ...objectives.map((goal) => run(data, goal).toFixed(2)),
      ].join("\t"),
    );
  }
}

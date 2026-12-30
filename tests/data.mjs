export const objectives = [
  "maximise_first_choice",
  "maximise_top_two",
  "maximise_top_three",
  "minimise_average_rank",
  "minimise_squared_rank",
];

// Mulberry32. Each case has a separate seed so it can be replayed in isolation.
export function randomInt(seed) {
  return (limit) => {
    let t = (seed = (seed + 0x6d2b79f5) >>> 0);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return Math.floor((((t ^ (t >>> 14)) >>> 0) * limit) / 4294967296);
  };
}
export function shuffle(items, int) {
  const result = [...items];
  for (let i = result.length - 1; i > 0; i--) {
    const j = int(i + 1);
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}
export function dataset(capacities, lists) {
  return {
    choices: capacities.map((_, i) => "A" + i),
    capacities,
    preferences: Object.fromEntries(lists.map((list, i) => ["P" + i, list])),
  };
}
export function small(seed) {
  const int = randomInt(seed);
  const n = 1 + int(7),
    m = 1 + int(5);
  const ids = Array.from({ length: m }, (_, i) => i);
  const mode = seed % 4;
  const lists = Array.from({ length: n }, () => {
    const order = shuffle(ids, int);
    if (mode === 1 && int(5) !== 0)
      order.unshift(...order.splice(order.indexOf(0), 1));
    return order.slice(0, mode === 2 ? m : 1 + int(m));
  });
  const cap = Array(m).fill(0);
  if (mode === 0) {
    // Construct a feasible witness, retaining arbitrary preferences.
    for (const row of lists) cap[row[int(row.length)]]++;
  } else {
    const total = mode === 1 ? n : mode === 2 ? n + int(3) : int(n + m + 1);
    for (let i = 0; i < total; i++) cap[int(m)]++;
  }
  return dataset(cap, lists);
}

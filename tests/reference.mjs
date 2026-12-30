// Enumerate all complete feasible assignments once. No residual graph,
// production helpers, or objective-specific pruning. Return optima, not a witness.
export function exhaustive({ preferences, capacities }) {
  const rows = Object.values(preferences);
  const left = capacities.slice();
  const ranks = [];
  let best = null;
  function visit() {
    if (ranks.length === rows.length) {
      const scores = [
        ranks.filter((r) => r > 1).length,
        ranks.filter((r) => r > 2).length,
        ranks.filter((r) => r > 3).length,
        ranks.reduce((s, r) => s + r - 1, 0),
        ranks.reduce((s, r) => s + (r - 1) * (r - 1), 0),
      ];
      if (!best) best = scores;
      else
        for (let i = 0; i < scores.length; i++)
          best[i] = Math.min(best[i], scores[i]);
      return;
    }
    const row = rows[ranks.length];
    for (let pos = 0; pos < row.length; pos++) {
      const id = row[pos];
      if (left[id] === 0) continue;
      left[id]--;
      ranks.push(pos + 1);
      visit();
      ranks.pop();
      left[id]++;
    }
  }
  visit();
  return (
    best && {
      maximise_first_choice: best[0],
      maximise_top_two: best[1],
      maximise_top_three: best[2],
      minimise_average_rank: best[3],
      minimise_squared_rank: best[4],
    }
  );
}

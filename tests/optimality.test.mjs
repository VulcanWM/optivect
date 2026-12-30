import { it } from "vitest";
import { small, objectives } from "./data.mjs";
import { verify } from "./check.mjs";
import { exhaustive } from "./reference.mjs";

const seen = new Set();
for (let seed = 41000; seen.size < 1000; seed++) {
  if (seed > 51000) throw Error("Insufficient distinct cases");
  const data = small(seed);
  const key = JSON.stringify(data);
  if (seen.has(key)) continue;
  seen.add(key);
  const best = exhaustive(data);
  for (const goal of objectives) {
    it(
      "seed " + seed + " " + goal + " " + (best ? "feasible" : "infeasible"),
      () => {
        try {
          verify(data, goal, best);
        } catch (error) {
          error.message += "\n" + JSON.stringify({ seed, goal, data, best });
          throw error;
        }
      },
    );
  }
}

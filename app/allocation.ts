export const names = ["Ada", "Ben", "Cleo", "Dev", "Eli", "Fay"];
export const groups = ["Robotics", "Music", "Design"];
export const choices = [
    [0, 2],
    [1, 0],
    [2, 1],
    [0, 1],
    [1, 2],
    [0, 2],
];

// Exhaustive search is small for this illustrative instance (2^6 leaves).
export function solve(cap: number[], balanced: boolean) {
    let best = Infinity;
    const result: { assignment: number[]; first: number; used: number[] } | null =
        search();

    function search() {
        let winner = null as {
            assignment: number[];
            first: number;
            used: number[];
        } | null;

        const used = [0, 0, 0],
            path: number[] = [];

        function visit(i: number, first: number) {
            if (i === choices.length) {
                // Minimise squared group sizes, breaking ties by first choices.
                const score =
                    (balanced
                        ? used.reduce((s, n) => s + n * n, 0) * (names.length + 1)
                        : 0) - first;

                if (score < best) {
                    best = score;
                    winner = { assignment: [...path], first, used: [...used] };
                }
                return;
            }

            choices[i].forEach((g, r) => {
                if (used[g] >= cap[g]) return;
                used[g]++;
                path.push(g);
                visit(i + 1, first + Number(r === 0));
                path.pop();
                used[g]--;
            });
        }

        visit(0, 0);
        return winner;
    }

    return result;
}
"use client";
import Link from "next/link";
import { useState } from "react";
import { choices, groups, names, solve, type Style } from "./model";
import Diagram from "./Diagram";
const heads = {
  a: (
    <>
      Activity allocation,
      <br />
      <em>optimised.</em>
    </>
  ),
  b: (
    <>
      A better way to organise <em>complexity.</em>
    </>
  ),
  c: (
    <>
      Six people. Three workshops.
      <br /> <em>Who goes where?</em>
    </>
  ),
  d: (
    <>
      Find your
      <br />
      <em>orbit.</em>
    </>
  ),
};
export default function Concept({ kind: k }: { kind: Style }) {
  const [cap, setCap] = useState([2, 2, 2]);
  const [balance, setBalance] = useState(false);
  const [solved, setSolved] = useState(true);
  const [focus, setFocus] = useState<number | null>(null);
  const result = solved ? solve(cap, balance) : null;
  const seats = cap.reduce((a, b) => a + b);
  const run = (
    <button
      className="primary"
      onClick={() => {
        setSolved(!solved);
        document.getElementById("demo")?.scrollIntoView({ block: "nearest" });
      }}
    >
      {solved ? "Show preferences" : "Optimise allocation"} <span>→</span>
    </button>
  );
  const intro = (
    <article>
      <small>
        {
          {
            a: "[ 01 ]   Mathematical optimisation",
            b: "Mathematical optimisation",
            c: "Interactive example",
            d: "01 / Workshop allocation",
          }[k]
        }
      </small>
      <h1>{heads[k]}</h1>
      <p>
        Optivect assigns each person to one workshop using their ranked choices
        and the places available.
      </p>
      <div className="actions">
        {run}
        <a href="#settings">Edit example ↓</a>
      </div>
    </article>
  );
  const graph = (
    <figure id="demo">
      <figcaption>
        <span>{k === "b" ? "Fig. 01  —  " : ""}Workshop example</span>
        <span>
          {result ? "● Optimised" : solved ? "No solution" : "Ranked choices"}
        </span>
      </figcaption>
      <Diagram kind={k} cap={cap} assigned={result?.assignment} focus={focus} />
      <div className="stats" aria-live="polite">
        {result ? (
          <>
            <span>
              <b>6/6</b> assigned
            </span>
            <span>
              <b>{result.first}/6</b> first choices
            </span>
            <span>
              <b>{((12 - result.first) / 6).toFixed(2)}</b> mean rank
            </span>
          </>
        ) : solved ? (
          <span>
            {seats < 6
              ? "Only " + seats + " places for six people. Add more places."
              : "Some people only chose workshops that are full. Increase capacity in those workshops."}
          </span>
        ) : (
          <span>
            Each person ranked two workshops. Stronger lines show first choices.
          </span>
        )}
      </div>
    </figure>
  );
  return (
    <main className={"study " + k}>
      <div className="wrap">
        <nav>
          <Link className="brand" href="/concepts">
            <span>{{ a: "[↗]", b: "∿", c: "◒", d: "✳" }[k]}</span> optivect
          </Link>
          <Link href="/concepts">All concepts</Link>
          <a href="#method">How it works</a>
          <a className="edit" href="#settings">
            Try the demo ↘
          </a>
        </nav>
        <section className="hero">
          {k === "d" ? (
            <>
              {graph}
              {intro}
            </>
          ) : (
            <>
              {intro}
              {graph}
            </>
          )}
        </section>
        <section id="settings">
          <div>
            <small>Sample data / 06 people</small>
            <h2>Try a different allocation</h2>
            <p>
              Increase Robotics to three places to see how the objective affects
              the result.
            </p>
            <div className="fields">
              {groups.map((g, j) => (
                <label key={g}>
                  {g}
                  <select
                    value={cap[j]}
                    onChange={(e) => {
                      setCap(
                        cap.map((n, i) =>
                          j === i ? Number(e.target.value) : n,
                        ),
                      );
                      setSolved(false);
                    }}
                  >
                    {[0, 1, 2, 3, 4, 5, 6].map((n) => (
                      <option key={n} value={n}>
                        {n} seats
                      </option>
                    ))}
                  </select>
                </label>
              ))}
            </div>
            <label>
              Objective
              <select
                value={Number(balance)}
                onChange={(e) => {
                  setBalance(e.target.value === "1");
                  setSolved(false);
                }}
              >
                <option value="0">Maximise first choices</option>
                <option value="1">Balance group sizes</option>
              </select>
            </label>
            <div className="actions">
              {run}
              <button
                onClick={() => {
                  setCap([2, 2, 2]);
                  setBalance(false);
                  setSolved(true);
                }}
              >
                Reset
              </button>
            </div>
          </div>
          <table>
            <caption aria-live="polite">
              {result
                ? result.first + " of 6 received their first choice"
                : solved
                  ? "No complete allocation. Check capacity and choices."
                  : "Ready to optimise"}
            </caption>
            <thead>
              <tr>
                {["Person", "First", "Second", "Assigned"].map((t) => (
                  <th key={t}>{t}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {names.map((n, i) => (
                <tr
                  key={n}
                  onMouseEnter={() => setFocus(i)}
                  onMouseLeave={() => setFocus(null)}
                >
                  <td>
                    {k === "a" ? "P0" + (i + 1) + " " : ""}
                    {n}
                  </td>
                  {choices[i].map((j) => (
                    <td key={j}>{groups[j]}</td>
                  ))}
                  <td>{result ? groups[result.assignment[i]] : "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
        <section id="method">
          <h2>How it works</h2>
          <p>
            This example checks all 64 combinations of ranked choices. It
            discards any that exceed a workshop’s capacity. Solid lines show
            assignments and dashed lines show alternatives.
          </p>
          <p>
            Choose the most first choices or the most even group sizes. For
            equally balanced groups, more first choices win. Remaining ties
            follow the order of people and choices above. A mean rank of 1 means
            everyone got their first choice.
          </p>
        </section>
      </div>
    </main>
  );
}

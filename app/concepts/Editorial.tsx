"use client";
import Link from "next/link";
import { useState, useEffect } from "react";
import Plates, { type Variant } from "./Plates";
import { groups, names, choices, solve } from "./model";
import "./editorial.css";
const headings = {
  b1: (
    <>
      Workshop places,
      <br />
      <i>thoughtfully</i>
      <br />
      assigned.
    </>
  ),
  b2: (
    <>
      Many choices.
      <br />
      <i>One allocation.</i>
    </>
  ),
  b3: (
    <>
      From competing
      <br />
      choices to <i>order.</i>
    </>
  ),
};
export default function Editorial({ v }: { v: Variant }) {
  const [cap, setCap] = useState([2, 2, 2]);
  const [balanced, setBalanced] = useState(false);
  const [phase, setPhase] = useState<"choices" | "playing" | "done">(
    v === "b3" ? "playing" : "done",
  );
  useEffect(() => {
    if (phase !== "playing") return;
    const id = setTimeout(
      () => setPhase("done"),
      matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : 1250,
    );
    return () => clearTimeout(id);
  }, [phase]);
  const done = phase === "done";
  const result = done ? solve(cap, balanced) : null;
  const seats = cap.reduce((a, b) => a + b);
  function run() {
    setPhase(v === "b3" ? "playing" : "done");
    document.getElementById("example")?.scrollIntoView({ block: "nearest" });
  }
  const error =
    seats < 6
      ? "Only " + seats + " places for six people. Increase capacity."
      : "The available places don’t match everyone’s choices. Adjust workshop capacities.";
  const status = result
    ? "Optimised"
    : done
      ? "No allocation"
      : phase === "playing"
        ? "Comparing choices"
        : "Preferences";
  return (
    <main className={"edition " + v}>
      <div className="folio">
        <nav>
          <Link className="signature" href="/concepts">
            <svg aria-hidden="true" viewBox="0 0 42 42">
              {[0, 35, 70].map((a) => (
                <ellipse
                  key={a}
                  cx="21"
                  cy="21"
                  rx="10"
                  ry="20"
                  transform={"rotate(" + a + " 21 21)"}
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.6"
                />
              ))}
            </svg>
            optivect
          </Link>
          <Link href="/concepts">All concepts</Link>
          <a href="#principle">How it works</a>
          <a href="#inputs">Edit example ↘</a>
        </nav>
        <section className="spread">
          <article>
            <small>Workshop allocation</small>
            <h1>{headings[v]}</h1>
            <p>
              Optivect uses mathematical optimisation to assign each person to
              one workshop, respecting ranked preferences and available places.
            </p>
            <div className="tools">
              <button
                className="ink"
                onClick={() => {
                  if (phase === "playing") setPhase("done");
                  else if (done && v !== "b3") setPhase("choices");
                  else run();
                }}
              >
                {phase === "playing"
                  ? "Skip animation"
                  : done
                    ? v === "b3"
                      ? "Replay allocation"
                      : "Show preferences"
                    : "Optimise allocation"}{" "}
                <span>→</span>
              </button>
              {v === "b3" && done ? (
                <button onClick={() => setPhase("choices")}>
                  View choices
                </button>
              ) : (
                <a href="#inputs">Change capacity ↓</a>
              )}
            </div>
          </article>
          <figure id="example">
            <figcaption>
              <span>Fig. 0{v[1]}　/　Sample workshops</span>
              <span>{status}</span>
            </figcaption>
            <Plates v={v} cap={cap} assignment={result?.assignment} />
            <div className="figures" aria-live="polite">
              {result ? (
                <>
                  <span>
                    <b>{result.assignment.length}/6</b>Assigned
                  </span>
                  <span>
                    <b>{result.first}/6</b>First choices
                  </span>
                  <span>
                    <b>{((12 - result.first) / 6).toFixed(2)}</b>Mean rank
                  </span>
                </>
              ) : done ? (
                error
              ) : (
                "Each person chose two workshops. Longer dashes show first choices."
              )}
            </div>
          </figure>
        </section>
        <section id="inputs">
          <div>
            <small>Interactive example</small>
            <h2>Change the constraints</h2>
            <p>Try three Robotics places, then compare the two objectives.</p>
            <div className="fields">
              {groups.map((g, j) => (
                <label key={g}>
                  {g}
                  <select
                    value={cap[j]}
                    onChange={(e) => {
                      setCap(
                        cap.map((n, i) =>
                          i === j ? Number(e.target.value) : n,
                        ),
                      );
                      setPhase("choices");
                    }}
                  >
                    {[0, 1, 2, 3, 4, 5, 6].map((n) => (
                      <option value={n} key={n}>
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
                value={Number(balanced)}
                onChange={(e) => {
                  setBalanced(e.target.value === "1");
                  setPhase("choices");
                }}
              >
                <option value="0">Maximise first choices</option>
                <option value="1">Balance group sizes</option>
              </select>
            </label>
            <div className="tools">
              <button className="ink" onClick={run}>
                Optimise allocation →
              </button>
              <button
                onClick={() => {
                  setCap([2, 2, 2]);
                  setBalanced(false);
                  setPhase("done");
                }}
              >
                Reset
              </button>
            </div>
          </div>
          <table>
            <caption>{done && !result ? error : status}</caption>
            <thead>
              <tr>
                {["Person", "First", "Second", "Assigned"].map((t) => (
                  <th key={t}>{t}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {names.map((n, i) => (
                <tr key={n}>
                  <td>{n}</td>
                  {choices[i].map((g) => (
                    <td key={g}>{groups[g]}</td>
                  ))}
                  <td>{result ? groups[result.assignment[i]] : "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
        <section id="principle">
          <h2>How it works</h2>
          <p>
            Each person ranks two acceptable workshops. Optivect checks all 64
            combinations and rules out any that exceed capacity. It then
            maximises first choices or balances group sizes, using first choices
            to break a tie. A mean rank of 1 means everyone got their first
            choice.
          </p>
        </section>
      </div>
    </main>
  );
}

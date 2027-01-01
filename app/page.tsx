import { solve, groups } from "./allocation";
import { Example } from "./Example";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import { currentOrganiser, signInUrl } from "../lib/access";
import "./landing.css";

async function RedirectOrganiser() {
	if (await currentOrganiser()) redirect("/dashboard");

	return null;
}

function Comparison() {
  const seats = [3, 2, 2];
  return (
    <table className="compare">
      <caption>Example / one extra Robotics place</caption>
      <thead>
        <tr>
          <th scope="col">Workshop</th>
          <th scope="col">First choices</th>
          <th scope="col">Even groups</th>
        </tr>
      </thead>
      <tbody>
        {groups.map((g, j) => (
          <tr key={g}>
            <th scope="row">{g}</th>
            {[false, true].map((balance) => {
              const count = solve(seats, balance)!.used[j];
              return (
                <td key={String(balance)} className={"hue" + j}>
                  <span className="sr-only">
                    {count} of {seats[j]} places filled
                  </span>
                  <span aria-hidden="true">
                    {Array.from({ length: seats[j] }, (_, n) => (
                      <span key={n} className={n < count ? "filled" : ""} />
                    ))}
                  </span>
                </td>
              );
            })}
          </tr>
        ))}
      </tbody>
    </table>
  );
}
function Signature() {
  return (
    <a href="#top" className="wordmark" aria-label="Optivect home">
      <svg viewBox="0 0 44 44" aria-hidden="true">
        {[0, 36, 72].map((a) => (
          <ellipse
            key={a}
            cx="22"
            cy="22"
            rx="10"
            ry="20"
            transform={"rotate(" + a + " 22 22)"}
            fill="none"
            stroke="currentColor"
            strokeWidth="1.65"
          />
        ))}
      </svg>
      optivect
    </a>
  );
}
const steps = [
  [
    "Collect preferences",
    "Share a form where participants rank the workshops they would attend, or import their choices from a CSV file.",
  ],
  [
    "Set the limits",
    "Enter the number of places in each workshop. Leave unranked activities off that person’s list of possible assignments.",
  ],
  [
    "Optimise the allocation",
    "Choose what to prioritise. If everyone can’t be placed, review the constraints before changing any assignments.",
  ],
  [
    "Review and export",
    "Inspect individual placements and overall results. Check manual changes against the same limits before exporting a CSV.",
  ],
];
export default function Home() {
  return (
    <div className="landing" id="top">
      <a className="jump" href="#main">
        Skip to content
      </a>
			<Suspense fallback={null}>
				<RedirectOrganiser />
			</Suspense>
			<header className="measure">
        <Signature />
        <nav aria-label="Main navigation">
          <a href="#workflow">How it works</a>
          <a href="#organisers">Who it’s for</a>
          <a href="#quality">Results</a>
					<a className="outline" href={signInUrl}>Sign in ↗</a>
        </nav>
      </header>
      <main id="main">
        <Example />
        <section id="workflow" className="measure spread-row chapter">
          <div>
            <div className="kicker">How it works</div>
            <h2>
              From a list of choices
              <br />
              to a <i>workshop register.</i>
            </h2>
            <p>
              The planned organiser workflow keeps preferences, limits and final
              placements together.
            </p>
          </div>
          <ol>
            {steps.map(([title, text], i) => (
              <li key={title}>
                <span className="serial">0{i + 1}</span>
                <div>
                  <h3>{title}</h3>
                  <p>{text}</p>
                </div>
              </li>
            ))}
          </ol>
        </section>
        <section id="organisers" className="wash">
          <div className="measure chapter">
            <div className="kicker">Who it’s for</div>
            <h2>
              One activity per person.
              <br />
              <i>Different kinds of events.</i>
            </h2>
            <dl>
              {[
                [
                  "Educational events",
                  "Place pupils in subject tasters while keeping practical classes within lab capacity.",
                ],
                [
                  "Summer schools",
                  "Match students to an afternoon elective using the alternatives they’ve said they would attend.",
                ],
                [
                  "University societies",
                  "Allocate members to parallel skills sessions when equipment limits the size of each group.",
                ],
              ].map(([title, text]) => (
                <div key={title}>
                  <dt>{title}</dt>
                  <dd>{text}</dd>
                </div>
              ))}
            </dl>
          </div>
        </section>
        <section className="measure chapter spread-row" id="quality">
          <div>
            <div className="kicker">Reading the results</div>
            <h2>
              What makes a<br />
              <i>good allocation?</i>
            </h2>
            <p>
              Everyone needs one acceptable place. After that, the best outcome
              depends on what matters most for your event.
            </p>
            <Comparison />
          </div>
          <div>
            <h3>First choices or even groups?</h3>
            <p>
              With three Robotics places and two each in Music and Design,
              maximising first choices fills Robotics. Balancing group sizes
              puts two people in each workshop, so one person gets a second
              choice.
            </p>
            <h3>Look beyond the average</h3>
            <p>
              Mean rank is the average position of the assigned workshops on
              people’s lists. A score of 1 means everyone got their first
              choice. Check individual placements too, especially when several
              solutions score equally.
            </p>
            <a href="#demo" className="textlink">
              Compare both objectives →
            </a>
          </div>
        </section>
        <section className="close">
          <div className="measure">
            <h2>
              What if you had
              <br />
              <i>one more place?</i>
            </h2>
					<a className="solid" href={signInUrl}>Get started ↗</a>
          </div>
        </section>
      </main>
      <footer className="measure">
        <Signature />
        <a href="#top">Back to top ↑</a>
      </footer>
    </div>
  );
}

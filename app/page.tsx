import { solve, groups } from "./allocation";
import { Example } from "./Example";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import { currentOrganiser, signInUrl } from "../lib/access";
import { activityColours } from "./palette";

async function RedirectOrganiser() {
	if (await currentOrganiser()) redirect("/dashboard");

	return null;
}

const markerShapes = [
	"mx-0.75 size-3.5 rounded-full",
	"mx-0.75 size-3.5 rounded-[1px]",
	"mx-1.25 size-3 rotate-45",
];

function Comparison() {
	const seats = [3, 2, 2];
	return (
		<table className="data-table mt-8 text-[clamp(12px,1vw,15px)] [&_:is(td,th):not(:first-child)]:text-center">
			<caption className="figure-label pb-4 text-left">
				Example / one extra Robotics place
			</caption>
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
								<td key={String(balance)} className={activityColours[j]}>
									<span className="sr-only">
										{count} of {seats[j]} places filled
									</span>
									<span aria-hidden="true">
										{Array.from({ length: seats[j] }, (_, n) => (
											<span
												key={n}
												className={`inline-block border border-current ${markerShapes[j]} ${n < count ? "bg-current" : ""}`}
											/>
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
		<a
			href="#top"
			className="wordmark text-4xl/none hover:no-underline! mobile:gap-1.25 mobile:text-3xl/none"
			aria-label="Optivect home"
		>
			<svg className="mt-1 w-9.75 mobile:w-7.75" viewBox="0 0 44 44" aria-hidden="true">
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
		<div className="optivect bg-ivory leading-[1.6]" id="top">
			<a className="absolute -top-25 bg-ivory p-3 focus:top-0" href="#main">
				Skip to content
			</a>
			<Suspense fallback={null}>
				<RedirectOrganiser />
			</Suspense>
			<header className="measure flex h-[clamp(76px,10svh,100px)] items-center justify-between gap-6 border-b border-rule mobile:gap-4 mobile:text-note">
				<Signature />
				<nav
					className="flex items-center gap-nav text-control"
					aria-label="Main navigation"
				>
					<a className="mobile:hidden" href="#workflow">
						How it works
					</a>
					<a className="mobile:hidden" href="#organisers">
						Who it’s for
					</a>
					<a className="stacked:hidden" href="#quality">
						Results
					</a>
					<a className="action action-outline hover:no-underline!" href={signInUrl}>
						Sign in ↗
					</a>
				</nav>
			</header>
			<main id="main">
				<Example />
				<section id="workflow" className="measure spread items-start py-section">
					<div>
						<div className="eyebrow">How it works</div>
						<h2 className="section-title">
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
							<li
								className="grid grid-cols-[10%_1fr] border-t border-rule py-6 last:pb-0"
								key={title}
							>
								<span className="figure-label pt-1.75">0{i + 1}</span>
								<div>
									<h3 className="subheading">{title}</h3>
									<p>{text}</p>
								</div>
							</li>
						))}
					</ol>
				</section>
				<section id="organisers" className="bg-tint">
					<div className="measure py-section">
						<div className="eyebrow">Who it’s for</div>
						<h2 className="section-title">
							One activity per person.
							<br />
							<i>Different kinds of events.</i>
						</h2>
						<dl className="mt-12">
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
								<div
									className="grid grid-cols-[49%_51%] items-baseline border-t border-rule py-6 stacked:grid-cols-1"
									key={title}
								>
									<dt className="subheading">{title}</dt>
									<dd className="max-w-[60ch] text-pretty text-copy">{text}</dd>
								</div>
							))}
						</dl>
					</div>
				</section>
				<section className="measure spread items-start py-section" id="quality">
					<div>
						<div className="eyebrow">Reading the results</div>
						<h2 className="section-title">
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
						<h3 className="subheading">First choices or even groups?</h3>
						<p>
							With three Robotics places and two each in Music and Design,
							maximising first choices fills Robotics. Balancing group sizes puts
							two people in each workshop, so one person gets a second choice.
						</p>
						<h3 className="subheading mt-8">Look beyond the average</h3>
						<p>
							Mean rank is the average position of the assigned workshops on
							people’s lists. A score of 1 means everyone got their first choice.
							Check individual placements too, especially when several solutions
							score equally.
						</p>
						<a
							href="#demo"
							className="mt-8 inline-block underline underline-offset-5"
						>
							Compare both objectives →
						</a>
					</div>
				</section>
				<section className="bg-forest py-16 text-ivory mobile:pt-10 mobile:pb-15">
					<div className="measure flex items-center justify-between gap-6 stacked:flex-col stacked:items-start">
						<h2 className="section-title">
							What if you had
							<br />
							<i className="text-pale">one more place?</i>
						</h2>
						<a
							className="action action-primary bg-ivory text-forest hover:bg-tint hover:text-forest hover:no-underline!"
							href={signInUrl}
						>
							Get started ↗
						</a>
					</div>
				</section>
			</main>
			<footer className="measure flex items-center justify-between gap-nav py-8 text-control">
				<Signature />
				<a href="#top">Back to top ↑</a>
			</footer>
		</div>
	);
}

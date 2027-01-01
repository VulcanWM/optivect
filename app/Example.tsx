"use client";
import { activityColours } from "./palette";
import { useState } from "react";
import { names, groups, choices, solve } from "./allocation";

const initial = [2, 2, 2];
type Result = ReturnType<typeof solve>;
function shortage(cap: number[]) {
	const total = cap.reduce((a, b) => a + b, 0);
	if (total < names.length)
		return `Capacity is ${total} for six people. Add ${6 - total} more ${total === 5 ? "place" : "places"} to cover the shortfall.`;
	for (let j = 0; j < groups.length; j++) {
		const others = choices.filter((c) => !c.includes(j)).length;
		if (total - cap[j] < others)
			return (
				others +
				" people didn’t choose " +
				groups[j] +
				". They need " +
				others +
				" places between " +
				groups.filter((_, i) => i !== j).join(" and ") +
				", which together have capacity for " +
				(total - cap[j]) +
				"."
			);
	}
	return "No complete allocation is possible with these choices and capacities.";
}
function Metrics({ result, cap }: { result: Result; cap: number[] }) {
	if (!result)
		return (
			<p className="text-rust">
				<strong>No complete allocation.</strong> {shortage(cap)}
			</p>
		);
	const ranks = result.assignment.map((g, i) => choices[i].indexOf(g) + 1);
	return (
		<dl className="grid grid-cols-3">
			{[
				["Assigned", ranks.length + "/" + names.length],
				["First choices", result.first + "/" + names.length],
				["Mean rank", (ranks.reduce((s, n) => s + n, 0) / ranks.length).toFixed(2)],
			].map(([label, value]) => (
				<div
					key={label}
					className="flex flex-col-reverse gap-1 border-l border-rule pl-4 mobile:pl-2"
				>
					<dt className="font-ui text-control leading-[1.4] tracking-normal mobile:text-note">
						{label}
					</dt>
					<dd className="font-display text-metric leading-[1.1] tracking-[-0.05em]">
						{value}
					</dd>
				</div>
			))}
		</dl>
	);
}
function Graph({ result, cap }: { result: Result; cap: number[] }) {
	const [replay, setReplay] = useState(0);
	const [preferences, setPreferences] = useState(false);
	const solved = result && !preferences ? result : null;
	return (
		<figure className="min-w-0 scroll-m-6 [&_button]:py-2.25" id="graph">
			<figcaption className="figure-label flex items-center justify-between gap-6 border-b border-rule pb-2.5 mobile:gap-1.5">
				<span>Fig. 01　/　Workshop example</span>
				<button
					className="font-ui text-note leading-[1.4] tracking-normal disabled:cursor-default! disabled:opacity-50"
					type="button"
					disabled={!result}
					onClick={() => {
						setPreferences(false);
						setReplay((n) => n + 1);
					}}
					aria-label="Replay allocation animation"
				>
					↻ Replay
				</button>
			</figcaption>
			<svg
				key={replay}
				role="img"
				aria-label={names
					.map(
						(name, i) =>
							name +
							" — " +
							(solved
								? groups[solved.assignment[i]]
								: choices[i].map((g) => groups[g]).join(" then ")),
					)
					.join(". ")}
				viewBox="0 0 540 358"
				className="mx-auto my-[2.5svh] w-full max-h-[46svh] fill-current font-display text-data leading-[normal] short-screen:my-[1.5svh] short-screen:max-h-[43svh] stacked:my-5 stacked:max-h-none"
			>
				{names.map((name, i) =>
					choices[i].map((g, r) => {
						const y = 34 + i * 58,
							w = 63 + 116 * g;
						return (
							<path
								key={name + g}
								className={`${activityColours[g]} ${solved ? "opacity-0 motion-safe:animate-release" : ""}`}
								fill="none"
								stroke="currentColor"
								strokeWidth={r ? 1.5 : 2.3}
								strokeDasharray={r ? "2 6" : "9 5"}
								d={`M86 ${y} C220 ${y} 250 ${w} 380 ${w}`}
							/>
						);
					}),
				)}
				{solved?.assignment.map((g, i) => {
					const y = 34 + i * 58,
						w = 63 + 116 * g;
					const curve = `M86 ${y} C220 ${y} 250 ${w} 380 ${w}`;
					return (
						<g
							className={`${activityColours[g]} motion-safe:[stroke-dasharray:1] motion-safe:animate-draw`}
							key={names[i]}
							style={{ animationDelay: 470 + i * 95 + "ms" }}
							fill="none"
							stroke="currentColor"
							strokeLinecap="round"
						>
							<path
								pathLength="1"
								d={curve}
								stroke="var(--color-ivory)"
								strokeWidth="12"
							/>
							<path pathLength="1" d={curve} strokeWidth="4" />
							<path
								pathLength="1"
								d={`M86 ${y} C220 ${y + 7} 250 ${w + 7} 380 ${w}`}
								strokeWidth="1.2"
							/>
						</g>
					);
				})}
				{names.map((name, i) => (
					<g key={name} transform={`translate(86 ${34 + i * 58})`}>
						<text textAnchor="end" x="-20" y="7">
							{name}
						</text>
						<circle
							r="7"
							className={
								solved
									? `motion-safe:animate-appear ${activityColours[solved.assignment[i]]}`
									: ""
							}
							fill="currentColor"
						/>
						{solved && (
							<text
								className="font-ui text-control motion-safe:animate-appear mobile:text-lg/[normal]"
								y="-10"
								x="15"
							>
								{choices[i][0] === solved.assignment[i] ? "1st" : "2nd"}
							</text>
						)}
					</g>
				))}
				{groups.map((group, j) => (
					<g
						key={group}
						className={activityColours[j]}
						fill="currentColor"
						transform={`translate(380 ${63 + j * 116})`}
					>
						<g stroke="var(--color-ivory)" strokeWidth="3">
							{j === 0 ? (
								<circle r="14" />
							) : j === 1 ? (
								<rect x="-13" y="-13" width="26" height="26" />
							) : (
								<path d="M0 -18L18 0 0 18 -18 0Z" />
							)}
						</g>
						<text x="27" y="-3" fontSize="25">
							{group}
						</text>
						<text
							className="font-ui text-base/[normal] mobile:text-lg/[normal]"
							x="27"
							y="21"
						>
							{solved ? solved.used[j] + " / " + cap[j] : cap[j] + " places"}
						</text>
					</g>
				))}
			</svg>
			<div className="min-h-24 border-t border-rule pt-5 short-screen:min-h-20.5 short-screen:pt-3.5 mobile:min-h-20.5">
				{preferences && result ? (
					<p>Long dashes show first choices. Short dashes show second choices.</p>
				) : (
					<Metrics result={result} cap={cap} />
				)}
			</div>
			<div className="mt-2 flex items-center justify-between gap-6 text-note leading-[1.4] text-copy">
				<span>Illustrative data</span>
				{result ? (
					<button
						aria-pressed={preferences}
						onClick={() => setPreferences(!preferences)}
					>
						{preferences ? "Show assignments" : "Show preferences"} ⇄
					</button>
				) : (
					<a href="#demo">Edit capacity ↓</a>
				)}
			</div>
		</figure>
	);
}
export function Example() {
	const [cap, setCap] = useState(initial);
	const [balanced, setBalanced] = useState(false);
	const [run, setRun] = useState(0);
	const result = solve(cap, balanced);
	return (
		<>
			<section className="measure spread min-h-[89svh] items-center pt-[4svh] pb-[6svh] short-screen:py-[2svh] stacked:min-h-auto stacked:py-14">
				<div>
					<div className="eyebrow">Workshop allocation</div>
					<h1 className="my-7 text-hero short-screen:my-4.5 stacked:text-hero-small mobile:my-5">
						Many choices.
						<br />
						<i>One allocation.</i>
					</h1>
					<p className="max-w-[43ch] text-intro stacked:max-w-[52ch] mobile:text-base/[1.6]">
						Optivect matches each person to one workshop using their ranked choices
						and available places. See who got their first choice and who took an
						alternative.
					</p>
					<div className="actions">
						<a className="action action-primary hover:no-underline!" href="#demo">
							Explore the demo <span aria-hidden="true">↓</span>
						</a>
						<a href="#workflow">How it works ↘</a>
					</div>
				</div>
				<Graph key={cap.join("-") + balanced + run} cap={cap} result={result} />
			</section>
			<section className="bg-tint">
				<div className="measure spread items-center py-section">
					<div>
						<div className="eyebrow">The allocation problem</div>
						<h2 className="section-title">
							Three first choices.
							<br />
							<i>Two places.</i>
						</h2>
						<p>
							Move Ada out of Robotics and Design might fill up. Move Dev instead
							and you have to check Music. One change in a spreadsheet can ripple
							through the whole list.
						</p>
					</div>
					<div className="mobile:[&>div]:text-control [&_p]:mt-6">
						<div className="figure-label">Example / first choices vs places</div>
						{groups.map((name, j) => (
							<div
								key={name}
								className="grid grid-cols-[34%_1fr_auto] items-center border-b border-rule py-4.25"
							>
								<strong
									className={`font-display text-2xl/[normal] font-normal mobile:text-lg/[normal] ${activityColours[j]}`}
								>
									{name}
								</strong>
								<span>
									{names.filter((_, i) => choices[i][0] === j).join(" · ")}
								</span>
								<b className="font-display text-2xl/[normal] font-normal mobile:text-lg/[normal]">
									{choices.filter((c) => c[0] === j).length} / {initial[j]}
								</b>
							</div>
						))}
						<p>
							Optivect checks the choices together. In this example, Fay can take
							her second choice, Design, while everyone else keeps their first.
						</p>
					</div>
				</div>
			</section>
			<section
				className="measure spread items-start border-b border-rule py-section"
				id="demo"
			>
				<div>
					<div className="eyebrow">Interactive demo</div>
					<h2 className="section-title">
						Change a limit.
						<br />
						<i>See who moves.</i>
					</h2>
					<p>
						Try adding a third place in Robotics. Then switch objectives to see how
						the assignments change.
					</p>
					<fieldset className="mt-8 min-w-0">
						<legend className="figure-label">Workshop capacity</legend>
						<div className="flex gap-3 mobile:gap-1.5">
							{groups.map((g, j) => (
								<label
									key={g}
									className={`mt-4 block flex-1 text-control ${activityColours[j]}`}
								>
									{g}
									<select
										className="capacity-select"
										value={cap[j]}
										onChange={(e) =>
											setCap(
												cap.map((n, i) =>
													i === j ? Number(e.target.value) : n,
												),
											)
										}
									>
										{[0, 1, 2, 3, 4, 5, 6].map((n) => (
											<option key={n} value={n}>
												{n} {n === 1 ? "place" : "places"}
											</option>
										))}
									</select>
								</label>
							))}
						</div>
					</fieldset>
					<label className="mt-4 block text-control">
						Optimisation objective
						<select
							className="capacity-select"
							value={Number(balanced)}
							onChange={(e) => setBalanced(e.target.value === "1")}
						>
							<option value="0">Maximise first choices</option>
							<option value="1">Balance group sizes</option>
						</select>
					</label>
					<div className="actions">
						<a
							href="#graph"
							onClick={() => setRun((n) => n + 1)}
							className="action action-primary hover:no-underline!"
						>
							View allocation graph ↑
						</a>
						<button
							onClick={() => {
								setCap(initial);
								setBalanced(false);
							}}
						>
							Reset example
						</button>
					</div>
				</div>
				<div>
					<table className="data-table text-table mobile:text-note">
						<caption className="figure-label pb-4 text-left">
							Sample participants · Live allocation
						</caption>
						<thead>
							<tr>
								{["Person", "First", "Second", "Assigned"].map((h) => (
									<th key={h} scope="col">
										{h}
									</th>
								))}
							</tr>
						</thead>
						<tbody>
							{names.map((name, i) => (
								<tr key={name}>
									<th scope="row">{name}</th>
									{choices[i].map((g) => (
										<td key={g}>{groups[g]}</td>
									))}
									<td
										className={
											result ? activityColours[result.assignment[i]] : ""
										}
									>
										{result ? groups[result.assignment[i]] : "—"}
									</td>
								</tr>
							))}
						</tbody>
					</table>
					<div className="my-6" role="status" aria-atomic="true">
						<Metrics result={result} cap={cap} />
					</div>
					<p className="max-w-[64ch] text-control">
						This example checks all 64 combinations. Equally balanced groups are
						compared by first choices. Remaining ties follow the order of participants
						and their choices above.
					</p>
				</div>
			</section>
		</>
	);
}

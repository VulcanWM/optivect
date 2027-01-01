"use client";

import Link from "next/link";
import { useState } from "react";

import { activityColours } from "../palette";
import type { ProjectRow } from "./loadProjects";
import { filterProjects, stageOrder, stages, sorts, type Filter, type Sort } from "./register";

const dateFormat = new Intl.DateTimeFormat("en-GB", {
	day: "numeric",
	month: "short",
	year: "numeric",
	timeZone: "UTC",
});

function NewProject() {
	return (
		<Link
			className="action bg-forest text-ivory gap-2.25 px-5.25 py-3 font-medium hover:no-underline"
			href="/dashboard/projects/new"
		>
			<span className="text-[19px] leading-none" aria-hidden="true">
				＋
			</span>
			New project
		</Link>
	);
}

function Illustration() {
	return (
		<svg
			className="w-full max-w-[450px]"
			viewBox="0 0 330 178"
			role="img"
			aria-label="Six participants matched to three workshops"
		>
			{[0, 1, 2, 0, 1, 2].map((g, i) => {
				const y = 19 + 28 * i,
					w = 33 + 56 * g;
				const d = `M18 ${y}C143 ${y} 185 ${w} 310 ${w}`;
				return (
					<g key={i} className={activityColours[g]} fill="currentColor">
						<circle r="5" cx="18" cy={y} />
						<path d={d} stroke="var(--color-ivory)" strokeWidth="8" fill="none" />
						<path d={d} stroke="currentColor" strokeWidth="2.5" fill="none" />
					</g>
				);
			})}
			<circle className="text-ocean" fill="currentColor" r="10" cx="310" cy="33" />
			<rect
				className="text-rust"
				fill="currentColor"
				width="18"
				height="18"
				x="301"
				y="80"
			/>
			<path className="text-lagoon" fill="currentColor" d="M310 132l13 13-13 13-13-13z" />
		</svg>
	);
}

function FirstProject() {
	return (
		<>
			<div className="grid grid-cols-[1fr_42%] items-center gap-[8%] border-t border-rule py-16 px-[5%] tablet:flex tablet:flex-col tablet:gap-8 tablet:py-8 tablet:px-2.5">
				<div>
					<div className="eyebrow">Your first allocation</div>
					<h2 className="my-4 text-panel">
						Start with <i>one project.</i>
					</h2>
					<p className="mb-6.5 text-[17px]">
						Set up your activities, collect ranked preferences and match each
						participant to a place.
					</p>
					<NewProject />
				</div>
				<Illustration />
			</div>
			<ol className="grid grid-cols-3 border-t border-rule py-7 gap-5.5 font-display text-data leading-[normal] tablet:grid-cols-1 narrow:text-[19px]">
				{[
					"Set activities and capacities",
					"Collect ranked choices",
					"Review the allocation",
				].map((step, i) => (
					<li key={step}>
						<span className="register-label block pt-1.75 mb-3 tablet:inline-block tablet:mr-5">
							0{i + 1}
						</span>
						{step}
					</li>
				))}
			</ol>
		</>
	);
}

const stageColours = {
	draft: "text-draft [&>span]:border [&>span]:bg-transparent",
	collecting: "text-lagoon",
	closed: "text-rust [&>span]:rounded-none",
	allocated: "text-ocean [&>span]:rounded-none [&>span]:rotate-45",
	published:
		"text-forest [&>span]:size-1.5 [&>span]:ml-0.5 [&>span]:shadow-[0_0_0_1px_var(--color-ivory),0_0_0_2px_currentColor]",
};

function Row({ project: p }: { project: ProjectRow }) {
	const { label, action } = stages[p.status];
	const date = new Date(p.timestamp);

	return (
		<li>
			<Link
				className="register-columns group hover:no-underline hover:bg-tint tablet:grid-cols-[minmax(0,1fr)_auto_auto] tablet:py-4 tablet:gap-x-4.5 tablet:gap-y-2.5 narrow:grid-cols-[minmax(0,1fr)_auto] narrow:gap-2.5"
				href={`/dashboard/projects/${p.id}${p.status === "draft" ? "/edit" : ""}`}
				prefetch={false}
			>
				<span className="font-display text-[23px] leading-[1.16] tracking-subhead wrap-anywhere compact:text-[20px] tablet:col-span-2 narrow:col-start-1 narrow:col-end-2 group-hover:underline group-focus-visible:underline underline-offset-4">
					{p.name.trim() || "Untitled project"}
				</span>
				<span
					className={
						"flex items-center gap-2 text-note font-medium tablet:justify-self-end " +
						stageColours[p.status]
					}
				>
					<span className="size-2 bg-current rounded-full" aria-hidden="true" />
					{label}
				</span>
				<span className="font-label text-note leading-[normal] text-copy narrow:row-start-2">
					<span className="sr-only">Submissions and limit </span>
					<b className="text-forest font-semibold">{p.count}</b> /{" "}
					{p.limit ?? "not set"}
					{p.limit !== null && (
						<progress
							className="mt-2 block h-0.75 w-full max-w-[125px] appearance-none border-0 bg-track accent-sage compact:w-[85%]"
							aria-hidden="true"
							value={p.count}
							max={p.limit}
						/>
					)}
				</span>
				<time
					className="text-copy text-note leading-[1.5] narrow:col-span-full narrow:text-xs/[1.5]"
					dateTime={date.toISOString()}
					title={date.toUTCString()}
				>
					{p.activity} {dateFormat.format(date)}
				</time>
				<span className="justify-self-end whitespace-nowrap font-semibold text-control text-forest compact:text-note narrow:row-start-2 narrow:col-start-2">
					{action}{" "}
					<span className="ml-1.5" aria-hidden="true">
						→
					</span>
				</span>
			</Link>
		</li>
	);
}

export function Rows({ visible, clear }: { visible: ProjectRow[]; clear: () => void }) {
	if (!visible.length)
		return (
			<div className="text-center py-20 border-t border-rule">
				<h2 className="text-[32px] mb-6">No matching projects</h2>
				<button className="action action-outline hover:no-underline" onClick={clear}>
					Clear filters
				</button>
			</div>
		);

	return (
		<>
			<div
				className="register-columns register-label border-t tablet:hidden [&>:last-child]:justify-self-end"
				aria-hidden="true"
			>
				<span>Project name</span>
				<span>Stage</span>
				<span>Submissions / limit</span>
				<span>Last activity</span>
				<span>Next step</span>
			</div>
			<ul className="tablet:border-t border-rule" aria-label="Projects">
				{visible.map((p) => (
					<Row key={p.id} project={p} />
				))}
			</ul>
		</>
	);
}

export default function Register({ projects }: { projects: ProjectRow[] }) {
	const [stage, setStage] = useState<Filter>("all");
	const [query, setQuery] = useState("");
	const [sort, setSort] = useState<Sort>("Last activity");
	const visible = filterProjects(projects, query, stage, sort);
	const filters: Filter[] = ["all", ...stageOrder];

	return (
		<>
			<div className="flex items-center justify-between mt-[clamp(30px,4.6vh,62px)] mb-8 gap-4 narrow:my-6.5 narrow:grid narrow:grid-cols-[1fr_auto] narrow:gap-3 narrow:[&>div]:contents narrow:[&>a]:p-2.5 narrow:[&>a]:gap-1 narrow:[&>a]:text-note">
				<div>
					<h1 className="text-register mb-2 narrow:text-[38px] narrow:mb-0">
						Projects
					</h1>
					<p className="narrow:row-start-2 narrow:col-span-full narrow:text-note">
						Manage your allocation projects.
					</p>
				</div>
				{projects.length > 0 && <NewProject />}
			</div>

			{!projects.length ? (
				<FirstProject />
			) : (
				<>
					<div className="flex items-center justify-between gap-4.5 flex-wrap pb-4 narrow:gap-3.5">
						<div
							className="flex flex-wrap items-center self-stretch gap-[clamp(10px,1.5vw,30px)] narrow:gap-x-4 narrow:gap-y-1"
							role="group"
							aria-label="Filter by stage"
						>
							{filters.map((s) => (
								<button
									className="text-left border-b-2 border-transparent py-2.25 text-copy aria-pressed:text-ink aria-pressed:border-current aria-pressed:font-semibold narrow:py-1.75"
									key={s}
									aria-pressed={stage === s}
									onClick={() => setStage(s)}
								>
									{s === "all" ? "All" : stages[s].label}{" "}
									<span className="ml-0.75 font-label text-caption font-normal leading-[normal] text-sage">
										{s === "all"
											? projects.length
											: projects.filter((p) => p.status === s).length}
									</span>
								</button>
							))}
						</div>
						<div className="flex flex-wrap items-center gap-2.5 tablet:w-full">
							<label className="register-control flex flex-1 items-center gap-2.5 focus-within:outline-2 focus-within:outline-ocean tablet:min-w-0">
								<svg
									className="w-4 stroke-current fill-none stroke-[1.6]"
									viewBox="0 0 20 20"
									aria-hidden="true"
								>
									<circle cx="8" cy="8" r="6" />
									<path d="M12 12l6 6" />
								</svg>
								<input
									className="w-[clamp(130px,13vw,225px)] focus-visible:outline-none! tablet:w-full tablet:min-w-0 tablet:text-base/[normal]"
									type="search"
									aria-label="Search projects"
									placeholder="Search projects"
									value={query}
									onChange={(e) => setQuery(e.target.value)}
								/>
							</label>
							<select
								className="register-control pr-1.5 hover:bg-tint"
								aria-label="Sort projects"
								value={sort}
								onChange={(e) => setSort(e.target.value as Sort)}
							>
								{sorts.map((s) => (
									<option key={s}>{s}</option>
								))}
							</select>
						</div>
					</div>

					<Rows
						visible={visible}
						clear={() => {
							setStage("all");
							setQuery("");
						}}
					/>
					<div className="mt-5 mb-8.75 text-copy text-note" role="status">
						{visible.length} of {projects.length}{" "}
						{projects.length === 1 ? "project" : "projects"}
					</div>
				</>
			)}
		</>
	);
}

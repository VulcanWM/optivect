"use client";

import Link from "next/link";
import { useState, useRef, useTransition } from "react";
import type { Register, Filters } from "@/lib/submissionRegister";
import { stages } from "../../../register";
import { findResponses, removeResponse } from "./actions";

type Row = Register["rows"][number];
const initialFilters: Filters = { search: "", first: "", oldest: false, page: 1 };
const date = new Intl.DateTimeFormat("en-GB", {
	day: "numeric",
	month: "short",
	year: "numeric",
	hour: "2-digit",
	minute: "2-digit",
	timeZone: "UTC",
});
const format = (value: string) => date.format(new Date(value));

function Demand({ activities }: { activities: Register["demand"] }) {
	return (
		<details open className="border-y border-rule py-4">
			<summary className="cursor-pointer font-display text-2xl">
				Activity demand <span className="ml-2 register-label">All responses</span>
			</summary>
			<div
				className="mt-4 max-h-80 overflow-auto"
				tabIndex={0}
				role="region"
				aria-label="Demand for each activity"
			>
				<table className="w-full text-right text-note">
					<thead className="sticky top-0 bg-ivory register-label">
						<tr>
							<th className="pb-2 text-left">Activity</th>
							<th className="px-1 pb-2">Places</th>
							<th className="px-1 pb-2">First</th>
							<th className="px-1 pb-2">Top 3</th>
							<th className="pb-2">All ranks</th>
						</tr>
					</thead>
					<tbody>
						{activities.map((a) => {
							const over = a.first > a.capacity;
							const scale = Math.max(a.first, a.capacity, 1);
							return (
								<tr key={a.id} className="border-t border-rule">
									<th scope="row" className="py-2 pr-3 text-left font-normal">
										<div className="grid items-center gap-2 sm:grid-cols-2 sm:gap-6">
											<span className="wrap-anywhere">{a.name}</span>
											<span
												className="relative block h-1.5 bg-track"
												aria-hidden="true"
											>
												<span
													className={
														"block h-full " +
														(over ? "bg-rust" : "bg-lagoon")
													}
													style={{
														width: (100 * a.first) / scale + "%",
													}}
												/>
												<span
													className="absolute -top-1 h-3.5 border-l border-forest"
													style={{
														left: (100 * a.capacity) / scale + "%",
													}}
												/>
											</span>
										</div>
									</th>
									<td>{a.capacity}</td>
									<td className={over ? "font-semibold text-rust" : ""}>
										{a.first}
										{over && (
											<span className="block text-xs">
												+{a.first - a.capacity} over
											</span>
										)}
									</td>
									<td>{a.topThree}</td>
									<td>{a.total}</td>
								</tr>
							);
						})}
					</tbody>
				</table>
			</div>
			<div className="mt-3 text-note text-copy">
				Each bar compares first choices with the capacity marker. An oversubscribed
				activity can still fit into a feasible allocation through lower-ranked choices.
			</div>
		</details>
	);
}

function Inspect({ row, data, close }: { row: Row; data: Register; close: () => void }) {
	const dialog = useRef<HTMLDialogElement>(null);
	const [pending, start] = useTransition();
	const [message, setMessage] = useState("");
	return (
		<dialog
			ref={(node) => {
				dialog.current = node;
				if (node && !node.open) node.showModal();
			}}
			onClose={close}
			onCancel={(e) => {
				if (pending) e.preventDefault();
			}}
			aria-labelledby="response-title"
			className="fixed inset-0 m-auto max-h-[90dvh] w-xl max-w-[94vw] overflow-y-auto bg-ivory px-6 pb-6 text-ink backdrop:bg-ink/45"
		>
			<div className="sticky top-0 flex items-center justify-between gap-3 border-b border-rule bg-ivory py-4">
				<h2 className="text-2xl" id="response-title">
					{row.reference}
				</h2>
				<button
					type="button"
					disabled={pending}
					onClick={() => dialog.current?.close()}
					className="underline"
				>
					Close ×
				</button>
			</div>
			<p className="mt-3 text-note">Submitted {format(row.created)} UTC</p>
			<dl className="my-6 space-y-4 wrap-anywhere">
				{data.questions.map((question, i) => (
					<div key={i}>
						<dt className="register-label">{question}</dt>
						<dd className="mt-1 whitespace-pre-wrap">
							{row.answers[i] || "No answer"}
						</dd>
					</div>
				))}
			</dl>
			<h3 className="text-2xl">Ranked preferences</h3>
			<ol className="mt-3 list-decimal space-y-1 pl-6 wrap-anywhere">
				{row.preferences.map((name, i) => (
					<li key={i}>{name}</li>
				))}
			</ol>
			{data.removable ? (
				<details className="mt-7 border-t border-rule pt-4">
					<summary className="cursor-pointer font-semibold text-rust">
						Remove submission
					</summary>
					<form
						className="mt-4 space-y-4"
						onSubmit={(e) => {
							e.preventDefault();
							const form = new FormData(e.currentTarget);
							start(async () => {
								try {
									setMessage(
										await removeResponse(
											data.id,
											data.revision,
											row.id,
											form,
										),
									);
								} catch {
									setMessage(
										"Couldn’t confirm removal. Refresh the register before retrying.",
									);
								}
							});
						}}
					>
						<p>
							This permanently deletes this participant’s answers and rankings and
							revokes their private results link. Other responses will be kept.
						</p>
						<label className="flex items-center gap-2">
							<input required type="checkbox" name="confirm" value="yes" />
							Permanently remove {row.reference}
						</label>
						<button
							className="action border-rust px-4 py-2 text-rust"
							disabled={pending}
						>
							{pending ? "Removing…" : "Confirm removal"}
						</button>
						{message && <p role="alert">{message}</p>}
					</form>
				</details>
			) : (
				<p className="mt-6 border-t border-rule pt-4">
					Responses are locked. Removal requires collecting or closed status with no
					selected allocation.
				</p>
			)}
		</dialog>
	);
}

export default function Responses({ initial }: { initial: Register }) {
	const [data, setData] = useState(initial);
	const [filters, setFilters] = useState(initialFilters);
	const [term, setTerm] = useState("");
	const [selected, select] = useState<Row | null>(null);
	const [pending, start] = useTransition();
	const [error, setError] = useState("");
	function load(next: Filters) {
		setError("");
		start(async () => {
			try {
				const page = await findResponses(data.id, next);
				setFilters({ ...next, page: page.page });
				setData(page);
			} catch {
				setError("Couldn’t update the register. Refresh the page to try again.");
			}
		});
	}
	function reset() {
		setTerm("");
		load(initialFilters);
	}
	const base = "/dashboard/projects/" + data.id;
	return (
		<section className="py-9">
			<Link className="text-copy wrap-anywhere" href={base}>
				← {data.name}
			</Link>
			<div className="my-7 flex flex-wrap items-end justify-between gap-5">
				<div>
					<h1 className="text-register narrow:text-[38px]">Submissions</h1>
					<div className="mt-3 text-copy">
						{stages[data.status].label} · {data.total} of {data.limit} responses{" "}
						{data.total >= data.limit && (
							<strong className="text-rust"> · Limit reached</strong>
						)}
					</div>
				</div>
				{data.total > 0 && (
					<a className="action action-primary" href={base + "/submissions/export"}>
						Export all responses (CSV) ↓
					</a>
				)}
			</div>
			{!data.total ? (
				<div className="border-t border-rule py-12">
					<h2 className="mb-3 text-panel">No submissions yet</h2>
					<p>
						{data.status === "collecting"
							? "Share the participant form from your project page to collect responses."
							: "Responses will appear here when participants submit the form."}
					</p>
				</div>
			) : (
				<>
					<Demand activities={data.demand} />
					<form
						onSubmit={(event) => {
							event.preventDefault();
							load({ ...filters, search: term, page: 1 });
						}}
					>
						<fieldset
							disabled={pending}
							className="my-6 flex min-w-0 flex-wrap items-end gap-3"
						>
							<label className="min-w-0 grow">
								<span className="register-label">Search responses</span>
								<input
									className="register-control mt-1 block w-full"
									type="search"
									placeholder="Reference or answer"
									value={term}
									maxLength={2000}
									onChange={(e) => setTerm(e.target.value)}
								/>
							</label>
							<button className="action action-outline h-10">Search</button>
							<label className="min-w-0 max-w-full narrow:w-full">
								<span className="register-label">First choice</span>
								<select
									className="register-control mt-1 block w-full sm:max-w-64"
									value={filters.first}
									onChange={(e) =>
										load({
											...filters,
											first: e.target.value,
											search: term,
											page: 1,
										})
									}
								>
									<option value="">All activities</option>
									{data.demand.map((a) => (
										<option key={a.id} value={a.id}>
											{a.name}
										</option>
									))}
								</select>
							</label>
							<label>
								<span className="register-label">Submitted</span>
								<select
									className="register-control mt-1 block"
									value={filters.oldest ? "old" : "new"}
									onChange={(e) =>
										load({
											...filters,
											oldest: e.target.value === "old",
											search: term,
											page: 1,
										})
									}
								>
									<option value="new">Newest first</option>
									<option value="old">Oldest first</option>
								</select>
							</label>
							<button className="h-10 px-2 underline" type="button" onClick={reset}>
								Reset
							</button>
						</fieldset>
					</form>
					{error && (
						<p role="alert" className="mb-4 text-rust">
							{error}
						</p>
					)}
					<div className="mb-3 text-note text-copy" role="status">
						{pending
							? "Updating…"
							: data.matched +
								" matching responses · Select a reference to inspect"}
					</div>
					{!data.matched ? (
						<div className="border-t border-rule py-10">
							<h2 className="mb-3 text-panel">No matching responses</h2>
							<button onClick={reset} disabled={pending} className="underline">
								Clear filters
							</button>
						</div>
					) : (
						<div
							role="region"
							tabIndex={0}
							aria-label="Submission register"
							className="overflow-auto border-t border-rule"
							aria-busy={pending}
						>
							<table className="w-full text-left text-note">
								<thead className="register-label">
									<tr className="[&>th]:py-3 [&>th]:pr-6">
										<th className="sticky left-0 bg-ivory">Reference</th>
										{data.questions.map((q, i) => (
											<th key={i}>
												<div className="w-44 wrap-anywhere">{q}</div>
											</th>
										))}
										<th>Ranked preferences</th>
										<th>Submitted (UTC)</th>
									</tr>
								</thead>
								<tbody>
									{data.rows.map((row) => (
										<tr
											key={row.id}
											className="group border-t border-rule hover:bg-tint [&>td]:py-3 [&>td]:pr-6"
										>
											<th
												scope="row"
												className="sticky left-0 bg-ivory pr-4 group-hover:bg-tint"
											>
												<button
													disabled={pending}
													onClick={() => select(row)}
													className="py-3 font-label whitespace-nowrap underline underline-offset-4"
												>
													{row.reference}
												</button>
											</th>
											{row.answers.map((a, i) => (
												<td key={i}>
													<div className="line-clamp-2 w-44 wrap-anywhere">
														{a || "—"}
													</div>
												</td>
											))}
											<td>
												<div className="line-clamp-2 min-w-56 wrap-anywhere">
													{row.preferences
														.map((name, i) => i + 1 + ". " + name)
														.join(" · ")}
												</div>
											</td>
											<td className="whitespace-nowrap">
												{format(row.created)}
											</td>
										</tr>
									))}
								</tbody>
							</table>
						</div>
					)}
					{data.pages > 1 && (
						<nav
							aria-label="Response pages"
							className="mt-4 flex items-center justify-between border-t border-rule pt-4"
						>
							<button
								className="action action-outline disabled:opacity-40"
								disabled={pending || data.page === 1}
								onClick={() => load({ ...filters, page: data.page - 1 })}
							>
								Previous
							</button>
							<span>
								{data.page} / {data.pages}
							</span>
							<button
								className="action action-outline disabled:opacity-40"
								disabled={pending || data.page === data.pages}
								onClick={() => load({ ...filters, page: data.page + 1 })}
							>
								Next
							</button>
						</nav>
					)}
				</>
			)}
			{selected && <Inspect row={selected} data={data} close={() => select(null)} />}
		</section>
	);
}

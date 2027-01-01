import { useState } from "react";
import { capacity, type Draft, type Activity, type Question, reorder } from "./model";
import { label, outline, field } from "./styles";

type Props = { draft: Draft; change: (patch: Partial<Draft>) => void };
const number = (i: number) => String(i + 1).padStart(2, "0");
const compactButton =
	"grid size-8 shrink-0 place-items-center rounded-control hover:bg-mist hover:no-underline aria-disabled:cursor-default! aria-disabled:opacity-25 mobile:size-10";
const cell =
	"min-w-0 w-full border border-rule bg-white/40 px-2 py-1.5 hover:border-input focus:bg-white/60 aria-invalid:border-rust mobile:border-rule mobile:text-base";
const columns =
	"grid grid-cols-[2rem_minmax(0,1fr)_minmax(0,1.5fr)_5.5rem_6rem] items-center gap-2";

export function Capacity({ draft }: { draft: Draft }) {
	const items = draft.activities;
	const total = capacity(draft);
	const invalid = total === null;
	const expected = Number(draft.expectedParticipants);
	const missing = expected - (total ?? 0);
	return (
		<div aria-live="polite" className="mb-5">
			<div className="grid grid-cols-3 divide-x divide-rule border-y border-rule bg-tint py-3">
				{[
					[items.length, "Activities"],
					[invalid ? "—" : total, "Available places"],
					[expected, "Expected participants"],
				].map(([value, name], i) => (
					<div key={name} className="px-[6%]">
						<div
							className={
								"font-display text-3xl wrap-anywhere mobile:text-xl " +
								(i === 1 && missing > 0 ? "text-rust" : "")
							}
						>
							{value}
						</div>
						<div className={label}>{name}</div>
					</div>
				))}
			</div>
			<div
				className={
					missing > 0 || invalid
						? "mt-3 border-l-2 border-rust bg-rust/5 px-3 py-2 text-rust"
						: "mt-3 border-l-2 border-lagoon bg-tint px-3 py-2 text-lagoon"
				}
			>
				{invalid ? (
					"Enter a non-negative whole number for each capacity."
				) : missing > 0 ? (
					<>
						<strong>
							{missing} {missing === 1 ? "place" : "places"} short.
						</strong>{" "}
						Increase capacity to cover {expected} participants.
					</>
				) : (
					"Enough places overall. Ranked choices may still prevent a complete allocation."
				)}
			</div>
		</div>
	);
}

function Order({
	items,
	index,
	onMove,
}: {
	items: (Activity | Question)[];
	index: number;
	onMove: (n: number) => void;
}) {
	const [message, setMessage] = useState("");
	const title = items[index].name || "row " + (index + 1);
	return (
		<>
			{[-1, 1].map((delta) => (
				<button
					key={delta}
					className={compactButton}
					aria-label={"Move " + title + (delta < 0 ? " up" : " down")}
					aria-disabled={!items[index + delta]}
					onClick={(e) => {
						if (!items[index + delta]) return;
						const button = e.currentTarget;
						onMove(index + delta);
						setMessage(title + " moved to position " + (index + delta + 1));
						requestAnimationFrame(() => {
							button.focus();
							button.scrollIntoView({ block: "nearest" });
						});
					}}
				>
					{delta < 0 ? "↑" : "↓"}
				</button>
			))}
			<span role="status" className="sr-only">
				{message}
			</span>
		</>
	);
}
function focus(id: string) {
	requestAnimationFrame(() => {
		const node = document.getElementById(id);
		node?.focus();
		node?.scrollIntoView({ block: "center" });
	});
}
export function Activities({ draft, change }: Props) {
	const items = draft.activities;
	const update = (activities: Activity[]) => change({ activities });
	const patch = (row: Activity, values: Partial<Activity>) =>
		update(items.map((x) => (x.id === row.id ? { ...x, ...values } : x)));
	function add() {
		const id = crypto.randomUUID();
		update([...items, { id, name: "", description: "", capacity: "0" }]);
		focus(id);
	}
	return (
		<>
			<Capacity draft={draft} />
			<div className="mb-3 flex flex-wrap items-center justify-between gap-2">
				<h2 className="text-data">Activity register</h2>
				<button id="addActivity" className={outline} onClick={add}>
					＋ Add activity
				</button>
			</div>
			<div className={columns + " " + label + " border-t border-rule py-2 compact:hidden"}>
				<span>#</span>
				<span>Activity</span>
				<span>Description · optional</span>
				<span>Capacity</span>
			</div>
			{!items.length && (
				<div className="border-y border-rule py-8 text-copy">
					Add your first activity and set the number of places available.
				</div>
			)}
			{items.map((row, i) => (
				<div
					key={row.id}
					className={
						columns +
						" border-b border-rule py-1 focus-within:bg-tint compact:grid-cols-[minmax(0,1fr)_6rem] compact:py-4"
					}
				>
					<span className={label + " compact:hidden"}>{number(i)}</span>
					<label>
						<span className="hidden compact:block">Activity {i + 1}</span>
						<input
							id={row.id}
							className={cell + " font-display text-[17px]"}
							aria-label={"Activity name " + (i + 1)}
							required
							aria-invalid={!row.name.trim()}
							placeholder="Activity name"
							value={row.name}
							onChange={(e) => patch(row, { name: e.target.value })}
						/>
					</label>
					<label className="compact:col-span-full compact:row-start-2">
						<span className="hidden compact:block">Description</span>
						<input
							aria-label={"Description " + (i + 1)}
							className={cell + " text-copy"}
							value={row.description}
							placeholder="Optional description"
							onChange={(e) => patch(row, { description: e.target.value })}
						/>
					</label>
					<label>
						<span className="hidden compact:block">Capacity</span>
						<input
							type="number"
							required
							min="0"
							step="1"
							aria-label={"Capacity " + (i + 1)}
							aria-invalid={
								!/^\d+$/.test(row.capacity) || Number(row.capacity) > 2147483647
							}
							className={cell + " font-label"}
							value={row.capacity}
							onChange={(e) => patch(row, { capacity: e.target.value })}
						/>
					</label>
					<div className="flex items-center compact:col-span-full">
						<Order
							items={items}
							index={i}
							onMove={(j) => update(reorder(items, i, j))}
						/>
						<button
							className={compactButton + " text-rust"}
							aria-label={"Remove " + (row.name || "activity " + (i + 1))}
							onClick={() => {
								update(items.filter((x) => x.id !== row.id));
								focus((items[i + 1] ?? items[i - 1])?.id ?? "addActivity");
							}}
						>
							×
						</button>
					</div>
				</div>
			))}
		</>
	);
}

export function Questions({
	draft,
	change,
	selected,
	select,
}: Props & { selected?: string; select: (id: string) => void }) {
	const items = draft.customFields;
	const row = items.find((x) => x.id === selected);
	const update = (customFields: Question[]) => change({ customFields });
	const patch = (values: Partial<Question>) =>
		update(items.map((x) => (x === row ? { ...x, ...values } : x)));
	function add() {
		const id = crypto.randomUUID();
		update([...items, { id, name: "", description: "", type: "short", required: false }]);
		select(id);
		focus("questionName");
	}
	return (
		<div className="min-w-0">
			<div className="mb-3 flex flex-wrap items-center justify-between gap-2">
				<h2 className="text-data">Questions ({items.length})</h2>
				<button id="addQuestion" className={outline} onClick={add}>
					＋ Add question
				</button>
			</div>
			<div className="max-h-96 overflow-y-auto border-t border-rule">
				{items.map((q, i) => (
					<div
						key={q.id}
						className={
							"flex items-center border-b border-rule " +
							(q === row ? "bg-mist" : "hover:bg-tint")
						}
					>
						<button
							id={q.id}
							aria-pressed={q === row}
							className="flex min-w-0 flex-1 items-center gap-3 px-2 py-3 text-left hover:no-underline"
							onClick={() => {
								select(q.id);
								focus("questionName");
							}}
						>
							<span className={label + " mobile:hidden"}>{number(i)}</span>
							<span className="flex-1 truncate">
								{q.name || "Untitled question"}
							</span>
							<span className="text-note text-copy">
								<span className="mobile:hidden">
									{q.type === "long" ? "Long" : "Short"} ·{" "}
								</span>
								{q.required ? "Req." : "Opt."}
							</span>
						</button>
						<Order
							items={items}
							index={i}
							onMove={(j) => update(reorder(items, i, j))}
						/>
					</div>
				))}
			</div>
			{row && (
				<div className="mt-4 space-y-4 bg-tint p-5 mobile:p-4">
					<div className="flex items-center justify-between gap-3">
						<span className={label}>Edit question</span>
						<button
							className="py-1 text-rust"
							onClick={() => {
								const next = items.filter((x) => x !== row);
								update(next);
								const id =
									next[Math.min(items.indexOf(row), next.length - 1)]?.id;
								select(id ?? "");
								focus(id ?? "addQuestion");
							}}
						>
							Remove
						</button>
					</div>
					<label className="block">
						Question name *
						<input
							id="questionName"
							className={field}
							required
							aria-invalid={!row.name.trim()}
							value={row.name}
							onChange={(e) => patch({ name: e.target.value })}
						/>
					</label>
					<label className="block">
						Description (optional)
						<textarea
							rows={2}
							className={field}
							value={row.description}
							onChange={(e) => patch({ description: e.target.value })}
						/>
					</label>
					<label className="block">
						Answer type
						<select
							className={field}
							value={row.type}
							onChange={(e) =>
								patch({ type: e.target.value === "short" ? "short" : "long" })
							}
						>
							<option value="short">Short answer</option>
							<option value="long">Long answer</option>
						</select>
					</label>
					<label className="flex items-center gap-3">
						<input
							type="checkbox"
							className="size-5 accent-forest"
							checked={row.required}
							onChange={(e) => patch({ required: e.target.checked })}
						/>
						Required
					</label>
				</div>
			)}
		</div>
	);
}

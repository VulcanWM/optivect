"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { saveDraft } from "./actions";
import { draftSaver, type Status } from "./saver";
import { type Draft, steps, exact, issues, canSave } from "./model";
import { Activities, Questions, Capacity } from "./Register";
import { Preview, Sheet, Appearance } from "./Preview";
import { field, label, outline, primary } from "./styles";

type Props = { initial: Draft; id: string; revision: string | null; start: number };

function Review({ draft, go }: { draft: Draft; go: (step: number) => void }) {
	const errors = issues(draft);
	const { theme } = draft;
	const summaries = [
		<div key="details">
			<strong>{draft.name}</strong> · {draft.expectedParticipants} expected
			<div className="whitespace-pre-line">{draft.description}</div>
		</div>,
		<div key="activities">
			<Capacity draft={draft} />
			{draft.activities.map((a, i) => (
				<div key={a.id} className="flex justify-between gap-4 border-b border-rule py-2">
					<span>
						{i + 1}. {a.name}
						<span className="block text-note text-copy">{a.description}</span>
					</span>
					<strong>{a.capacity}</strong>
				</div>
			))}
		</div>,
		<div key="preferences">
			Rank exactly {exact(draft)} of {draft.activities.length} activities. Restricting
			choices can make an allocation infeasible.
		</div>,
		<div key="fields">
			{!draft.customFields.length && "No extra questions."}
			{draft.customFields.map((q, i) => (
				<div key={q.id} className="py-1">
					{i + 1}. {q.name} · {q.type} answer · {q.required ? "Required" : "Optional"}
					<div className="text-copy">{q.description}</div>
				</div>
			))}
		</div>,
		<div key="style">
			{theme.font} · {theme.border} borders
			<div>
				Background {theme.background} · Text {theme.text} · Accent {theme.accent}
			</div>
		</div>,
	];
	return (
		<div className="wrap-anywhere">
			{summaries.map((summary, i) => (
				<section key={steps[i]} className="space-y-4 border-t border-rule py-5">
					<div className="flex items-center justify-between">
						<h2 className="text-data">{steps[i]}</h2>
						<button
							className={outline}
							aria-label={"Edit " + steps[i]}
							onClick={() => go(i + 1)}
						>
							Edit ↗
						</button>
					</div>
					{errors[i + 1] && <div className="text-rust">{errors[i + 1]}</div>}
					{summary}
				</section>
			))}
		</div>
	);
}

const intros = [
	"Give your project a name and estimate attendance. This estimate doesn’t set a submission limit.",
	"Define activities and the number of places available.",
	"Participants must rank exactly this many different activities.",
	"Ask only what you need. Add name or email questions yourself if needed.",
	"Customise the participant form. Your dashboard stays the same.",
	"Check the configuration. Saving keeps this project in draft and closed to submissions.",
];

export default function Wizard({ initial, id: initialId, revision, start }: Props) {
	const router = useRouter();
	const [id] = useState(initialId);
	const [draft, setDraft] = useState(initial);
	const [step, setStep] = useState(start);
	const [status, setStatus] = useState<Status>(revision ? "Saved" : "Unsaved");
	const [error, setError] = useState("");
	const [attempted, setAttempted] = useState(false);
	const [busy, setBusy] = useState(false);
	const [selected, select] = useState(initial.customFields[0]?.id);
	const [sheet, setSheet] = useState(false);
	const heading = useRef<HTMLHeadingElement>(null);
	const lock = useRef(false);
	const interrupted = useRef<{ target: number | string; final: boolean } | null>(null);
	const [invalidCount, setInvalidCount] = useState(false);
	const [saver] = useState(() =>
		draftSaver(id, revision, saveDraft, (status, message) => {
			setStatus(status);
			setError(message ?? "");
		}),
	);
	const errors = issues(draft);
	const complete = !Object.keys(errors).length;
	const fresh = revision === null;
	const split = step === 4 || step === 5;
	function change(patch: Partial<Draft>) {
		const next = { ...draft, ...patch };
		interrupted.current = null;
		const invalid =
			patch.preference !== undefined && next.preference !== null && !!issues(next)[3];
		setInvalidCount(invalid);
		setDraft(next);
		saver.edit(next, step, !fresh && !invalid && canSave(next));
	}
	async function navigate(target: number | string, final = false) {
		if (lock.current) return;
		setAttempted(true);
		if (fresh && typeof target === "string" && (!saver.dirty() || !canSave(draft))) {
			if (!saver.dirty() || window.confirm("Discard these incomplete details and leave?"))
				router.push(target);
			return;
		}
		if (invalidCount || !canSave(draft) || (final && !complete)) {
			setError(
				errors[step] ||
					Object.values(errors)[0] ||
					"Correct the highlighted fields first.",
			);
			return;
		}
		lock.current = true;
		setBusy(true);
		const next = typeof target === "number" ? target : step;
		if (typeof target === "number" || final || fresh) saver.edit(draft, next, false, final);
		if (!(await saver.flush())) {
			interrupted.current = { target, final };
			lock.current = false;
			setBusy(false);
			return;
		}
		interrupted.current = null;
		if (typeof target === "string") {
			router.replace(target);
			return;
		}
		if (fresh) {
			router.replace("/dashboard/projects/" + id + "/edit");
			return;
		}
		setStep(next);
		setSheet(false);
		setAttempted(false);
		setBusy(false);
		lock.current = false;
		requestAnimationFrame(() => {
			heading.current?.focus({ preventScroll: true });
			window.scrollTo(0, 0);
		});
	}
	useEffect(() => {
		// Browser history cannot wait for an asynchronous navigation guard.
		const flushPending = () => {
			if (!fresh && !lock.current && saver.dirty() && !invalidCount && canSave(draft))
				void saver.flush();
		};
		const hide = () => {
			if (document.visibilityState === "hidden") flushPending();
		};
		const warn = (event: BeforeUnloadEvent) => {
			if (saver.dirty()) {
				event.preventDefault();
				event.returnValue = true;
			}
		};
		// The dashboard's shared Projects and Account links also leave this editor.
		const leave = (event: MouseEvent) => {
			if (event.button || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey)
				return;
			const link = event.target instanceof Element ? event.target.closest("a") : null;
			if (
				!link ||
				link.origin !== location.origin ||
				!link.pathname.startsWith("/dashboard")
			)
				return;
			event.preventDefault();
			event.stopPropagation();
			void navigate(link.pathname);
		};
		window.addEventListener("popstate", flushPending, true);
		document.addEventListener("visibilitychange", hide);
		window.addEventListener("beforeunload", warn);
		document.addEventListener("click", leave, true);
		return () => {
			window.removeEventListener("popstate", flushPending, true);
			document.removeEventListener("visibilitychange", hide);
			window.removeEventListener("beforeunload", warn);
			document.removeEventListener("click", leave, true);
		};
	});
	useEffect(() => () => saver.dispose(), [saver]);
	const preview = <Preview draft={draft} selected={step === 4 ? selected : undefined} />;
	function retry() {
		const failed = interrupted.current;
		if (failed) void navigate(failed.target, failed.final);
		else void saver.flush();
	}
	const stepLabel = (n: number) =>
		n === step
			? "Current"
			: n === 6 || (n > 1 && fresh) || errors[n]
				? "Incomplete"
				: "Complete";
	const go = (n: number) => {
		if (n !== step) void navigate(n);
	};
	return (
		<div className="pb-6 [&_input]:scroll-mt-16 [&_textarea]:scroll-mt-16 [&_button]:scroll-mt-16 [&_select]:scroll-mt-16 [&_input]:scroll-mb-36 [&_button]:scroll-mb-36 [&_textarea]:scroll-mb-36 [&_select]:scroll-mb-36">
			<div className="flex items-center justify-between gap-3 border-b border-rule py-4">
				<div className="flex min-w-0 items-center gap-3">
					<span className="text-copy">Projects</span> /{" "}
					{fresh ? (
						<strong className="truncate">{draft.name || "New project"}</strong>
					) : (
						<button
							type="button"
							disabled={busy}
							className="truncate font-semibold underline underline-offset-4"
							onClick={() => navigate("/dashboard/projects/" + id)}
						>
							{draft.name || "Project settings"} ↗
						</button>
					)}
				</div>
				<button
					disabled={busy}
					className="shrink-0 py-2"
					onClick={() => navigate("/dashboard")}
				>
					{fresh && !canSave(draft) ? "Exit" : "Save & exit"} ↗
				</button>
			</div>
			<fieldset
				disabled={busy}
				className="grid min-w-0 grid-cols-[190px_minmax(0,1fr)] gap-8 compact:block"
			>
				<aside className="bg-tint px-3 py-7 compact:hidden">
					<nav
						aria-label="Project setup"
						className="sticky top-6 max-h-[80dvh] space-y-1 overflow-y-auto"
					>
						<div className={label + " mb-5"}>Project setup</div>
						{steps.map((name, i) => {
							const n = i + 1;
							const active = n === step;
							const state = stepLabel(n);
							return (
								<button
									key={name}
									aria-current={active ? "step" : undefined}
									disabled={fresh && n !== 1}
									className={
										"flex w-full items-center gap-2 border-l-2 px-3 py-3 text-note hover:no-underline enabled:hover:bg-mist disabled:cursor-default! disabled:text-draft " +
										(active
											? "border-forest bg-mist font-semibold"
											: "border-transparent")
									}
									onClick={() => go(n)}
								>
									<span
										aria-hidden
										className={
											"grid size-6 place-items-center rounded-full border text-caption " +
											(active
												? "border-forest bg-forest text-ivory"
												: "border-rule")
										}
									>
										{state === "Complete" ? "✓" : n}
									</span>
									{name}
									<span className="sr-only"> · {state}</span>
								</button>
							);
						})}
						<div className="mt-8 border-t border-rule pt-4 text-note text-copy">
							{fresh
								? "Continue to create your draft."
								: "Draft · Not accepting submissions"}
						</div>
					</nav>
				</aside>
				<div className="min-w-0">
					<select
						aria-label="Project setup step"
						className={field + " sticky top-0 z-10 mt-5 hidden compact:block"}
						value={step}
						onChange={(e) => go(Number(e.target.value))}
					>
						{steps.map((name, i) => (
							<option key={name} disabled={fresh && !!i} value={i + 1}>
								{i + 1} / 6 · {name} · {stepLabel(i + 1)}
							</option>
						))}
					</select>
					<div className="my-6">
						<h1 tabIndex={-1} ref={heading} className="text-panel focus:outline-none">
							{steps[step - 1]}
						</h1>
						<div className="mt-2 text-copy">{intros[step - 1]}</div>
					</div>
					{errors[step] &&
						(attempted || (status === "Unsaved" && !fresh) || step === 3) && (
							<div role="alert" className="mb-4 text-rust">
								{errors[step]}
							</div>
						)}
					{step === 1 && (
						<div className="max-w-xl space-y-6">
							<label className="block">
								Project name *
								<input
									required
									className={field}
									value={draft.name}
									onChange={(e) => change({ name: e.target.value })}
								/>
							</label>
							<label className="block">
								Description (optional)
								<textarea
									rows={4}
									className={field}
									value={draft.description}
									onChange={(e) => change({ description: e.target.value })}
								/>
							</label>
							<label className="block">
								Expected participants *
								<input
									required
									className={field + " max-w-48"}
									type="number"
									min={1}
									step={1}
									value={draft.expectedParticipants}
									onChange={(e) =>
										change({ expectedParticipants: e.target.value })
									}
								/>
							</label>
						</div>
					)}
					{step === 2 && (
						<>
							<Activities draft={draft} change={change} />
							{draft.preference !== null && errors[3] && (
								<div className="mt-4 text-rust">
									Your required preference count is now out of range.{" "}
									<button className="underline" onClick={() => go(3)}>
										Edit preferences
									</button>
								</div>
							)}
						</>
					)}
					{step === 3 && (
						<div className="max-w-xl space-y-5">
							<label className="block">
								Required preferences *
								<input
									type="number"
									className={field + " max-w-40"}
									min={1}
									max={draft.activities.length}
									step={1}
									required
									aria-invalid={!!errors[3]}
									disabled={!draft.activities.length}
									value={draft.preference ?? (exact(draft) || "")}
									onChange={(e) => change({ preference: e.target.value })}
								/>
							</label>
							<div>
								{draft.preference === null ? (
									"Automatic · Up to five, based on your activity count."
								) : (
									<button
										className="underline"
										onClick={() => change({ preference: null })}
									>
										Use default ({Math.min(5, draft.activities.length)})
									</button>
								)}
							</div>
							<div className="border-l-2 border-rust bg-rust/5 p-4 text-rust">
								Restricting preferences can make allocation infeasible, even when
								there are enough places.
							</div>
						</div>
					)}
					{split && (
						<>
							<button
								className={outline + " mb-4 hidden compact:flex"}
								onClick={() => setSheet(true)}
							>
								Preview form ↗
							</button>
							<div className="grid grid-cols-2 items-start gap-6 compact:block">
								{step === 4 ? (
									<Questions
										draft={draft}
										change={change}
										selected={selected}
										select={select}
									/>
								) : (
									<Appearance
										theme={draft.theme}
										update={(theme) => change({ theme })}
									/>
								)}
								<div className="sticky top-4 min-w-0 compact:hidden">
									{preview}
								</div>
							</div>
							{sheet && (
								<Sheet title="Participant preview" close={() => setSheet(false)}>
									{preview}
								</Sheet>
							)}
						</>
					)}
					{step === 6 && <Review draft={draft} go={go} />}
					<div className="sticky bottom-0 z-10 mt-8 max-h-[35dvh] overflow-y-auto flex flex-wrap items-center justify-between gap-2 border-t border-rule bg-ivory py-3">
						{step > 1 ? (
							<button className={outline} onClick={() => go(step - 1)}>
								← Back
							</button>
						) : (
							<span className={label}>Step 1 / 6</span>
						)}
						<div
							className="text-center text-note mobile:order-first mobile:w-full"
							role="status"
						>
							{status}
							{error && <span className="ml-2 text-rust">{error}</span>}
							{status === "Save failed" && (
								<button className="ml-2 underline" onClick={retry}>
									Retry
								</button>
							)}
						</div>
						<button
							className={primary + " disabled:cursor-default! disabled:opacity-50"}
							disabled={(step === 6 && !complete) || (step === 3 && !!errors[3])}
							onClick={() =>
								step === 6
									? navigate("/dashboard/projects/" + id + "/tiers", true)
									: go(step + 1)
							}
						>
							{step === 6 ? "Save completed draft" : "Continue →"}
						</button>
					</div>
				</div>
			</fieldset>
		</div>
	);
}

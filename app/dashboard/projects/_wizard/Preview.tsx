"use client";
import { useState, useRef, useEffect, type ReactNode } from "react";
import { type Draft, type Theme, defaults, radii, fonts, exact } from "./model";
import { answerLimits, type ParticipantDraft } from "@/lib/participant";
import { label, outline, field, toggle } from "./styles";
function contrast(a: string, b: string) {
	function luminance(hex: string) {
		const [r, g, b] = [1, 3, 5]
			.map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
			.map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
		return 0.2126 * r + 0.7152 * g + 0.0722 * b;
	}
	const x = luminance(a),
		y = luminance(b);
	return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
}

export function Appearance({ theme, update }: { theme: Theme; update: (value: Theme) => void }) {
	const colours = { background: "Background", text: "Text", accent: "Accent / buttons" };
	return (
		<div className="space-y-6">
			<fieldset>
				<legend className={label}>Form colours</legend>
				<div>
					{(Object.keys(colours) as (keyof typeof colours)[]).map((key) => (
						<label
							key={key}
							className="flex flex-wrap items-center justify-between gap-2 border-b border-rule py-3"
						>
							{colours[key]}
							<span className="flex items-center gap-2 font-label text-note">
								<input
									type="color"
									aria-label={colours[key]}
									className="size-9 cursor-pointer"
									value={theme[key]}
									onChange={(e) =>
										update({ ...theme, [key]: e.target.value.toUpperCase() })
									}
								/>
								{theme[key]}
							</span>
						</label>
					))}
				</div>
				{contrast(theme.text, theme.background) < 4.5 && (
					<div role="status" className="mt-2 text-rust">
						Low text contrast. Choose a lighter or darker text colour.
					</div>
				)}
				{Math.min(
					contrast(theme.accent, theme.background),
					contrast(theme.accent, "#ffffff"),
				) < 4.5 && (
					<div role="status" className="mt-2 text-rust">
						Low accent contrast. Check the form labels and button.
					</div>
				)}
			</fieldset>
			<label className="block">
				Font family
				<select
					className={field}
					value={theme.font}
					onChange={(e) => update({ ...theme, font: e.target.value as Theme["font"] })}
				>
					<option value="Optivect">Optivect default · Serif + sans</option>
					{fonts.slice(1).map((f) => (
						<option key={f}>{f}</option>
					))}
				</select>
			</label>
			<fieldset>
				<legend className="mb-2">Border styling</legend>
				<div className="grid grid-cols-3 gap-2">
					{(Object.keys(radii) as Theme["border"][]).map((name) => (
						<button
							key={name}
							aria-pressed={theme.border === name}
							className="flex flex-col items-center gap-2 border border-rule py-3 text-note aria-pressed:border-forest aria-pressed:bg-mist hover:bg-tint"
							onClick={() => update({ ...theme, border: name })}
						>
							<span
								className="h-5 w-10 border border-current"
								style={{ borderRadius: radii[name] }}
							/>
							{name}
						</button>
					))}
				</div>
			</fieldset>
			<button className="underline underline-offset-4" onClick={() => update(defaults)}>
				↺ Reset to defaults
			</button>
		</div>
	);
}

export function Sheet({
	title,
	children,
	close,
}: {
	title: string;
	children: ReactNode;
	close: () => void;
}) {
	return (
		<dialog
			ref={(node) => {
				if (node && !node.open) node.showModal();
			}}
			aria-label={title}
			onCancel={close}
			className="fixed inset-0 m-auto max-h-[92dvh] w-3xl max-w-[96vw] bg-ivory p-5 text-ink backdrop:bg-ink/45 mobile:mt-auto mobile:mb-0 mobile:max-w-full"
		>
			<div className="mb-4 flex items-center justify-between border-b border-rule pb-3">
				<span className={label}>{title}</span>
				<button className={outline} onClick={close}>
					Done ×
				</button>
			</div>
			{children}
		</dialog>
	);
}

// Only the public wrapper supplies a live submit control.
export function ParticipantForm({
	draft,
	mobile = false,
	organiser,
	live,
}: {
	draft: ParticipantDraft;
	mobile?: boolean;
	organiser?: string;
	live?: { pending: boolean; error: string };
}) {
	const { activities, theme, customFields: questions } = draft;
	const [ranks, setRanks] = useState<string[]>([]);
	const radius = radii[theme.border];
	const labelColor =
		contrast(theme.accent, theme.background) >= 4.5 ? theme.accent : theme.text;
	const font = theme.font === "Optivect" ? "Arial" : theme.font;
	const input = {
		borderRadius: radius,
		borderColor: theme.text + "70",
		accentColor: theme.accent,
	};
	const box =
		"mt-1.5 block w-full min-w-0 border bg-transparent px-3 py-2.5 placeholder:text-current/55";
	const count = exact(draft) <= activities.length ? exact(draft) : 0;
	const ranked = Array.from({ length: count }, (_, i) =>
		activities.some((a) => a.id === ranks[i]) ? ranks[i] : "",
	);
	const ranking = (
		<fieldset className="min-w-0 space-y-2">
			<legend className="mb-1 font-semibold">
				{count
					? "Rank exactly " + count + (count === 1 ? " activity *" : " activities *")
					: activities.length
						? "Adjust the number of required preferences"
						: "Add activities to enable ranking"}
			</legend>
			{count > 0 && (
				<p className="text-note">
					Start with your first choice. Clear a selection to move it to another rank.
				</p>
			)}
			{activities.some((a) => a.description) && (
				<details className="text-note">
					<summary className="cursor-pointer underline underline-offset-4">
						Activity descriptions
					</summary>
					<dl className="space-y-2 py-2">
						{activities.map((a) => (
							<div key={a.id}>
								<dt className="font-semibold">{a.name}</dt>
								<dd>{a.description}</dd>
							</div>
						))}
					</dl>
				</details>
			)}
			{ranked.map((id, i) => (
				<div key={i}>
					<label className="flex items-center gap-3">
						<span style={{ color: labelColor }}>{i + 1}</span>
						<select
							required
							name="preferences"
							className={box}
							style={{
								...input,
								backgroundColor: theme.background,
								color: theme.text,
							}}
							aria-label={"Preference " + (i + 1)}
							value={id}
							onChange={(e) =>
								setRanks(ranked.map((v, j) => (i === j ? e.target.value : v)))
							}
						>
							<option value="">Choose an activity</option>
							{activities.map((a) => (
								<option
									key={a.id}
									value={a.id}
									disabled={ranked.includes(a.id) && id !== a.id}
								>
									{a.name || "Untitled activity"}
								</option>
							))}
						</select>
					</label>
					<div className="ml-5 text-note">
						{activities.find((a) => a.id === id)?.description}
					</div>
				</div>
			))}
		</fieldset>
	);
	const questionsView = questions.map((q) => {
		const limit = answerLimits[q.type];
		const props = {
			name: q.id,
			required: q.required,
			className: box,
			style: input,
			placeholder: "Your answer",
			onInput: ({
				currentTarget: control,
			}: {
				currentTarget: HTMLInputElement | HTMLTextAreaElement;
			}) => {
				const tooLong = Array.from(control.value).length > limit;
				control.setCustomValidity(
					tooLong
						? "Use at most " + limit + " characters."
						: q.required && !control.value.trim()
							? "Please answer this question."
							: "",
				);
			},
		};
		return (
			<label key={q.id} className="block" data-question={q.id}>
				<strong>{q.name || "Untitled question"}</strong>
				{q.required && <span style={{ color: labelColor }}> *</span>}
				{q.description && <span className="mt-1 block text-note">{q.description}</span>}
				<span className="block text-note">Up to {limit} characters</span>
				{q.type === "long" ? <textarea {...props} rows={3} /> : <input {...props} />}
			</label>
		);
	});
	const Heading = live ? "h1" : "div";
	return (
		<div
			className={
				"space-y-5 wrap-anywhere [&_p]:text-inherit [&_:focus-visible]:outline-2 [&_:focus-visible]:outline-offset-2 " +
				(mobile ? "p-4" : "p-[6%]")
			}
			style={{
				backgroundColor: theme.background,
				color: theme.text,
				fontFamily: font,
			}}
		>
			<div className="border-t-4 pt-5" style={{ borderColor: theme.accent }}>
				<Heading
					className="mb-2 text-[1.9em] leading-tight tracking-subhead"
					style={{
						fontFamily: theme.font === "Optivect" ? "Georgia" : font,
					}}
				>
					{draft.name || "Untitled project"}
				</Heading>
				{organiser && <p className="mb-3 text-note">Organised by {organiser}</p>}
				<p className="whitespace-pre-line">{draft.description}</p>
				<p className="mt-3 text-note">* Required</p>
			</div>

			{questionsView}
			{ranking}

			{live?.error && (
				<p role="alert" className="border-l-2 pl-3 font-semibold">
					{live.error}
				</p>
			)}
			<button
				type={live ? "submit" : "button"}
				disabled={!live || live.pending}
				className="w-full p-3 disabled:cursor-default!"
				style={{
					backgroundColor: theme.accent,
					borderRadius: radius,
					color: contrast(theme.accent, "#ffffff") >= 4.5 ? "white" : "black",
				}}
			>
				{live?.pending ? "Submitting…" : "Submit preferences"}
			</button>
		</div>
	);
}

export function Preview({ draft, selected }: { draft: Draft; selected?: string }) {
	const form = useRef<HTMLDivElement>(null);
	useEffect(() => {
		const viewport = form.current;
		if (!viewport || !selected) return;
		const question = viewport.querySelector<HTMLElement>(
			'[data-question="' + selected + '"]',
		);
		if (question) {
			const top =
				question.getBoundingClientRect().top - viewport.getBoundingClientRect().top;
			if (top < 0 || top + question.offsetHeight > viewport.clientHeight)
				viewport.scrollTop += top - 24;
		}
	}, [selected]);
	const [mobile, setMobile] = useState(false);
	return (
		<section
			aria-label="Participant preview"
			className="min-w-0 border border-rule bg-mist/60 p-3 sm:p-4"
		>
			<div className="mb-3 flex flex-wrap items-center justify-between gap-2">
				<span className="flex items-center gap-2 font-semibold">
					<span className="size-2 rounded-full bg-lagoon" />
					Participant preview
				</span>
				<div className="border border-rule bg-ivory">
					{["Desktop", "Mobile"].map((v, i) => (
						<button
							key={v}
							className={toggle}
							aria-pressed={mobile === !!i}
							onClick={() => setMobile(!!i)}
						>
							{v}
						</button>
					))}
				</div>
			</div>
			<div
				className={
					mobile
						? "mx-auto max-w-[min(340px,90%)] rounded-3xl border-4 border-ink overflow-hidden"
						: "border border-rule"
				}
			>
				<div
					ref={form}
					tabIndex={0}
					aria-label="Sample participant form"
					className="max-h-[min(62dvh,calc(100dvh-15rem))] overflow-y-auto overscroll-contain"
				>
					<ParticipantForm draft={draft} mobile={mobile} />
				</div>
			</div>
			<div className="mt-3 text-note text-copy">
				{draft.customFields.length}{" "}
				{draft.customFields.length === 1 ? "question" : "questions"} ·{" "}
				{exact(draft) > draft.activities.length
					? "Check preferences"
					: exact(draft) +
						(exact(draft) === 1 ? " ranked choice" : " ranked choices")}{" "}
				· Preview only
			</div>
		</section>
	);
}

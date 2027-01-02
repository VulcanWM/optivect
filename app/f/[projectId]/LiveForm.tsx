"use client";
import { useRef, useState, type FormEvent } from "react";
import { ParticipantForm } from "@/app/dashboard/projects/_wizard/Preview";
import { privateToken, type ParticipantDraft } from "@/lib/participant";

export default function LiveForm({
	id,
	draft,
	organiser,
}: {
	id: string;
	draft: ParticipantDraft;
	organiser: string;
}) {
	const token = useRef("");
	const sending = useRef(false);
	const [pending, setPending] = useState(false);
	const [error, setError] = useState("");
	async function send(event: FormEvent<HTMLFormElement>) {
		event.preventDefault();
		if (sending.current) return;
		const data = new FormData(event.currentTarget);
		sending.current = true;
		setPending(true);
		setError("");
		try {
			token.current ||= privateToken();
			const response = await fetch("/f/" + id + "/submit", {
				method: "POST",
				credentials: "omit",
				headers: { "Content-Type": "application/json" },
				signal: AbortSignal.timeout(30000),
				body: JSON.stringify({
					token: token.current,
					website: data.get("website"),
					preferences: data.getAll("preferences"),
					customAnswers: Object.fromEntries(
						draft.customFields.map((q) => [q.id, data.get(q.id)]),
					),
				}),
			});
			const result = await response.json();
			if (response.ok && result.ok) {
				location.replace(
					"/results/" + token.current + (result.alreadySaved ? "#original" : "#saved"),
				);
				return;
			}
			setError(result.error || "Please check your answers and retry.");
		} catch {
			setError("We couldn’t confirm your response. Check your connection and retry here.");
		}
		sending.current = false;
		setPending(false);
	}
	return (
		<form method="post" onSubmit={send}>
			<input hidden name="website" autoComplete="off" tabIndex={-1} defaultValue="" />
			<fieldset disabled={pending} className="min-w-0">
				<ParticipantForm draft={draft} organiser={organiser} live={{ pending, error }} />
			</fieldset>
		</form>
	);
}

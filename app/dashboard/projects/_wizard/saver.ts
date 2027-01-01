import type { Command, Draft } from "./model";

export type SaveResult = { error: string } | { revision: string };
export type Status = "Unsaved" | "Saving…" | "Saved" | "Save failed";

// Snapshot each edit and serialize writes. Retain an unacknowledged request
// verbatim so retrying a lost creation response cannot insert a second row.
export function draftSaver(
	id: string,
	revision: string | null,
	write: (request: Command) => Promise<SaveResult>,
	report: (state: Status, error?: string) => void,
) {
	let pending: Command | null = null;
	let dirty = false;
	let requested = false;
	let running: Promise<boolean> | undefined;
	let timer: ReturnType<typeof setTimeout> | undefined;
	let latest: { draft: Draft; step: number; final: boolean };
	function edit(draft: Draft, step: number, autosave: boolean, final = false) {
		clearTimeout(timer);
		latest = { draft, step, final };
		dirty = true;
		requested = false;
		report("Unsaved");
		if (autosave) timer = setTimeout(flush, 650);
	}
	async function drain() {
		while (pending || (dirty && requested)) {
			if (!pending) {
				pending = { ...latest, id, revision, next: crypto.randomUUID() };
				dirty = false;
				requested = false;
			}
			report("Saving…");
			try {
				const response = await write(pending);
				if ("error" in response) {
					pending = null;
					dirty = true;
					report("Save failed", response.error);
					return false;
				}
				revision = response.revision;
				pending = null;
			} catch {
				report("Save failed", "Connection interrupted. Retry to confirm the last save.");
				return false;
			}
		}
		report(dirty ? "Unsaved" : "Saved");
		return true;
	}
	function flush() {
		clearTimeout(timer);
		requested = true;
		if (!running)
			running = drain().finally(() => {
				running = undefined;
			});
		return running;
	}
	return { edit, flush, dirty: () => dirty || !!pending, dispose: () => clearTimeout(timer) };
}

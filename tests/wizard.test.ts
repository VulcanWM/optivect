import { afterAll, afterEach, beforeAll, expect, it, vi } from "vitest";
import { randomUUID } from "node:crypto";
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { eq } from "drizzle-orm";
import { projects, users } from "../db/schema";
import {
	capacity,
	command,
	draftSchema,
	emptyDraft,
	exact,
	finalSchema,
	issues,
	projectValues,
	reorder,
	resume,
	steps,
	type Command,
	type Draft,
} from "../app/dashboard/projects/_wizard/model";
import { draftSaver } from "../app/dashboard/projects/_wizard/saver";

const client = new PGlite();
const db = drizzle(client);
const owner = randomUUID(),
	other = randomUUID();
const { session } = vi.hoisted(() => ({ session: vi.fn() }));
vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("next/server", () => ({ connection: async () => {} }));
vi.mock("next/navigation", () => ({
	redirect: () => {
		throw Error("redirect");
	},
	notFound: () => {
		throw Error("not found");
	},
}));
vi.mock("next-auth", () => ({ getServerSession: session }));
vi.mock("../db", () => ({ db }));
vi.mock("../lib/auth", () => ({ auth: { secret: "local" } }));
let save: typeof import("../app/dashboard/projects/_wizard/actions").saveDraft;
beforeAll(async () => {
	await migrate(db, { migrationsFolder: "./drizzle" });
	await db.insert(users).values([
		{ id: owner, email: "owner@example.test" },
		{ id: other, email: "other@example.test" },
	]);
	save = (await import("../app/dashboard/projects/_wizard/actions")).saveDraft;
}, 30000);
afterAll(() => client.close());
afterEach(() => vi.useRealTimers());

const details = { ...emptyDraft(), name: "Spring", expectedParticipants: "12" };
const activity = (name: string) => ({
	id: randomUUID(),
	description: "Workshop",
	name,
	capacity: "3",
});
const question = (name: string) => ({
	id: randomUUID(),
	description: "Optional",
	name,
	type: "short" as const,
	required: false,
});
const draft: Draft = {
	...details,
	activities: [activity("Robotics"), activity("Music")],
	customFields: [question("Group"), question("Notes")],
};
const create = (): Command => ({
	id: randomUUID(),
	revision: null,
	next: randomUUID(),
	draft: details,
	step: 2,
	final: false,
});
async function read(id: string) {
	const [p] = await db.select().from(projects).where(eq(projects.id, id));
	return p;
}

it("persists one creation per UUID across simultaneous retries and resumes ordered edits", async () => {
	session.mockResolvedValue({ user: { id: owner } });
	const first = create();
	expect(await Promise.all([save(first), save(first)])).toEqual([
		{ revision: first.next },
		{ revision: first.next },
	]);
	expect(await db.select().from(projects).where(eq(projects.id, first.id))).toHaveLength(1);
	expect(await read(first.id)).toMatchObject({
		userId: owner,
		expectedParticipants: 12,
		participantLimit: null,
		status: "draft",
		draftStep: 2,
	});
	let revision = first.next;
	const edited: Draft = {
		...draft,
		activities: reorder(draft.activities, 0, 1),
		customFields: reorder(draft.customFields, 1, 0),
		preference: "1",
		theme: { ...draft.theme, font: "Verdana", border: "Rounded" },
	};
	for (const step of [3, 4, 5, 6, 1, 2, 6]) {
		const next = randomUUID();
		expect(
			await save({ ...first, step, draft: edited, revision, next, final: step === 6 }),
		).toEqual({ revision: next });
		const stored = await read(first.id);
		expect(stored).toMatchObject({
			draftStep: step,
			status: "draft",
			minimumPreferences: 1,
			maximumPreferences: 1,
			automaticPreferences: false,
		});
		expect(resume(stored)).toEqual(edited);
		revision = next;
	}
	expect(await save({ ...first, revision: first.next, next: randomUUID() })).toHaveProperty(
		"error",
	);
	expect((await read(first.id)).draftRevision).toBe(revision);
});
it("rejects unauthenticated, foreign, non-draft and untrusted writes", async () => {
	const first = create();
	session.mockResolvedValue(null);
	await expect(save(first)).rejects.toThrow("redirect");
	session.mockResolvedValue({ user: { id: owner } });
	expect(await save({ ...first, userId: other })).toHaveProperty("error");
	expect(
		await save({
			...first,
			draft: { ...details, theme: { ...details.theme, font: "unlisted" } },
		}),
	).toHaveProperty("error");
	await save(first);
	const edit = { ...first, revision: first.next, next: randomUUID(), draft };
	session.mockResolvedValue({ user: { id: other } });
	expect(await save(edit)).toHaveProperty("error");
	expect(await save(first)).toHaveProperty("error");
	session.mockResolvedValue({ user: { id: owner } });
	await db.update(projects).set({ status: "closed" }).where(eq(projects.id, first.id));
	expect(await save(edit)).toHaveProperty("error");
	expect((await read(first.id)).activities).toEqual([]);
});
it("accepts incomplete drafts but never confirms them, and allows capacity shortfalls", () => {
	expect(draftSchema.safeParse(details).success).toBe(true);
	expect(finalSchema.safeParse(details).success).toBe(false);
	expect(finalSchema.safeParse(draft).success).toBe(true);
	expect(finalSchema.safeParse({ ...draft, customFields: [] }).success).toBe(true);
	expect(capacity(draft)).toBe(6);
	expect(steps).toHaveLength(6);
	for (const step of [0, 7, 2.2])
		expect(command.safeParse({ ...create(), step }).success).toBe(false);
});
it("tracks the default and retains an invalid override after removal until corrected", () => {
	const many = {
		...draft,
		activities: Array.from({ length: 7 }, (_, i) => activity(String(i))),
	};
	expect(exact(many)).toBe(5);
	const rows = reorder(many.activities, 6, 0);
	expect(rows[0].id).toBe(many.activities[6].id);
	const smaller = { ...draft, activities: [{ ...rows[0], name: "Renamed", capacity: "0" }] };
	expect(capacity(smaller)).toBe(0);
	expect(exact(smaller)).toBe(1);
	expect(issues({ ...smaller, preference: "2" })[3]).toBeTruthy();
	expect(finalSchema.safeParse({ ...smaller, preference: "2" }).success).toBe(false);
	for (const pref of ["1", "2"])
		expect(projectValues({ ...draft, preference: pref }, true)).toMatchObject({
			minimumPreferences: +pref,
			maximumPreferences: +pref,
		});
});
it.each(["0", "-1", "3", "1.2", ""])(
	"refuses invalid exact preference %s at completion",
	(preference) => {
		expect(finalSchema.safeParse({ ...draft, preference }).success).toBe(false);
	},
);
it("rejects malformed rows, duplicate IDs, invalid details and unsupported styling", () => {
	for (const key of ["activities", "customFields"] as const) {
		const row = draft[key][0];
		for (const rows of [
			[row, { ...row, name: "New" }],
			[row, { ...row, id: randomUUID() }],
			[{ ...row, name: " " }],
		])
			expect(draftSchema.safeParse({ ...draft, [key]: rows }).success).toBe(false);
	}
	for (const patch of [
		{ name: "  " },
		{ expectedParticipants: "0" },
		{ expectedParticipants: "1.5" },
		{ activities: [{ ...activity("A"), capacity: "-1" }] },
		{ customFields: [{ ...question("Test"), type: "file" }] },
	])
		expect(draftSchema.safeParse({ ...draft, ...patch }).success).toBe(false);
	for (const patch of [
		{ accent: "red" },
		{ text: "#00" },
		{ font: "unknown" },
		{ border: "200" },
	])
		expect(
			draftSchema.safeParse({ ...draft, theme: { ...draft.theme, ...patch } }).success,
		).toBe(false);
});
it("debounces typing, flushes before navigation and chains revisions in order", async () => {
	vi.useFakeTimers();
	const calls: Command[] = [];
	let finish!: () => void;
	const gate = new Promise<void>((resolve) => {
		finish = resolve;
	});
	const saver = draftSaver(
		randomUUID(),
		randomUUID(),
		async (c) => {
			calls.push(c);
			await gate;
			return { revision: c.next };
		},
		vi.fn(),
	);
	saver.edit(details, 2, true);
	saver.edit(draft, 2, true);
	await vi.advanceTimersByTimeAsync(649);
	expect(calls).toHaveLength(0);
	await vi.advanceTimersByTimeAsync(1);
	expect(calls).toHaveLength(1);
	saver.edit({ ...draft, name: "Latest" }, 3, true);
	const flushed = saver.flush();
	expect(calls).toHaveLength(1);
	finish();
	expect(await flushed).toBe(true);
	expect(calls[1]).toMatchObject({
		revision: calls[0].next,
		step: 3,
		draft: { name: "Latest" },
	});
	expect(saver.dirty()).toBe(false);
});
it("retries the same lost request and keeps edits following a failed save", async () => {
	const write = vi
		.fn(async (c: Command) => ({ revision: c.next }))
		.mockRejectedValueOnce(Error("offline"));
	const report = vi.fn();
	const saver = draftSaver(randomUUID(), null, write, report);
	saver.edit(details, 2, false);
	expect(await saver.flush()).toBe(false);
	expect(saver.dirty()).toBe(true);
	expect(report.mock.calls.at(-1)?.[0]).toBe("Save failed");
	saver.edit(draft, 3, false);
	expect(await saver.flush()).toBe(true);
	expect(write.mock.calls[0]).toEqual(write.mock.calls[1]);
	expect(write.mock.calls[2][0].draft).toEqual(draft);
	expect(report).toHaveBeenLastCalledWith("Saved");
});

it("retains a previously valid exact override after removal but rejects new out-of-range values", async () => {
	session.mockResolvedValue({ user: { id: owner } });
	const first = { ...create(), draft: { ...draft, preference: "2" } };
	expect(await save(first)).toEqual({ revision: first.next });
	const reduced = {
		...first,
		revision: first.next,
		next: randomUUID(),
		draft: { ...first.draft, activities: first.draft.activities.slice(0, 1) },
	};
	expect(await save(reduced)).toEqual({ revision: reduced.next });
	const change = { ...reduced, revision: reduced.next, next: randomUUID() };
	expect(await save({ ...change, draft: { ...change.draft, preference: "3" } })).toHaveProperty(
		"error",
	);
	expect(await save({ ...change, final: true, step: 6 })).toHaveProperty("error");
	expect(
		await save({
			...change,
			final: true,
			step: 6,
			draft: { ...change.draft, preference: null },
		}),
	).toEqual({ revision: change.next });
	expect(await read(first.id)).toMatchObject({
		automaticPreferences: true,
		minimumPreferences: 1,
		maximumPreferences: 1,
	});
});

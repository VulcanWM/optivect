import { randomUUID, createHash } from "node:crypto";
import { beforeAll, afterAll, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { eq } from "drizzle-orm";
import { formSubmissions, projects, users } from "../db/schema";
import { simulatePurchase } from "./purchase";
import { privateToken, answerLimits } from "../lib/participant";
import { ParticipantForm } from "../app/dashboard/projects/_wizard/Preview";

const client = new PGlite();
const db = drizzle(client);
const owner = randomUUID();
vi.mock("server-only", () => ({}));
vi.mock("../db", () => ({ db }));
vi.mock("../lib/access", () => ({ ownedProjectFilter: (id: string) => eq(projects.id, id) }));

const first = randomUUID(),
	second = randomUUID(),
	short = randomUUID(),
	long = randomUUID();
let api: typeof import("../lib/publicForm");
let service: typeof import("../lib/lifecycle");
let POST: typeof import("../app/f/[projectId]/submit/route").POST;
beforeAll(async () => {
	await migrate(db, { migrationsFolder: "./drizzle" });
	await db.insert(users).values({ id: owner, name: "Sam Patel", email: "private@example.org" });
	api = await import("../lib/publicForm");
	service = await import("../lib/lifecycle");
	POST = (await import("../app/f/[projectId]/submit/route")).POST;
}, 30000);
afterAll(() => client.close());

async function create(open = true, paid = true) {
	const [project] = await db
		.insert(projects)
		.values({
			name: "Summer workshops",
			userId: owner,
			description: "Pick your workshops",
			expectedParticipants: 19,
			minimumPreferences: 2,
			maximumPreferences: 2,
			activities: [
				{ id: first, name: "Electronics", description: "Build a radio", capacity: 25 },
				{ id: second, name: "Design", capacity: 10 },
			],
			customFields: [
				{
					id: short,
					name: "Group",
					type: "short",
					required: true,
					description: "Enter your group",
				},
				{ id: long, name: "Anything else?", type: "long", required: false },
			],
			styling: { primaryColor: "#003366", fontFamily: "Georgia", borderRadius: 16 },
		})
		.returning();
	if (paid) await simulatePurchase(client, project.id);
	if (open) await service.transitionProject(project.id, { to: "collecting" });
	return project.id;
}

function send(projectId: string, override: Record<string, unknown> = {}) {
	const body = {
		token: privateToken(),
		website: "",
		preferences: [second, first],
		customAnswers: { [short]: "Blue" },
		...override,
	};
	return POST(
		new Request("https://example.test/f/" + projectId + "/submit", {
			method: "POST",
			headers: { "content-type": "application/json" },
			body: JSON.stringify(body),
		}),
		{ params: Promise.resolve({ projectId }) },
	);
}
const rows = (id: string) =>
	db.select().from(formSubmissions).where(eq(formSubmissions.projectId, id));

it("renders saved styling and ordered public fields without private details or preview submission", async () => {
	const id = await create();
	const info = await api.loadForm(id);
	if (typeof info === "string") throw Error(info);
	expect(JSON.stringify(info)).not.toMatch(
		/capacity|payment|participantLimit|expectedParticipants|private@|userId|draftRevision/,
	);
	expect(api.displayOrganiser("private@example.org")).not.toContain("@");
	const preview = renderToStaticMarkup(<ParticipantForm {...info} />);
	expect(preview).toMatch(/type="button" disabled/);
	expect(preview).not.toContain("<form");
	const page = (await import("../app/f/[projectId]/page")).default;
	const html = renderToStaticMarkup(await page({ params: Promise.resolve({ projectId: id }) }));
	for (const text of [
		"Summer workshops",
		"Pick your workshops",
		"Sam Patel",
		"Build a radio",
		"Georgia",
		"#003366",
		"16px",
		"Enter your group",
		"Preference 1",
		"Preference 2",
		'type="submit"',
	])
		expect(html).toContain(text);
	expect(html.indexOf(short)).toBeLessThan(html.indexOf(long));
	expect(html).toContain('<textarea name="' + long + '"');
	expect(html).not.toContain("Preference 3");
	expect(await rows(id)).toHaveLength(0);
});

it("rejects incomplete, duplicate, unknown and excess preferences and invalid custom answers", async () => {
	const id = await create();
	for (const preferences of [
		[],
		[first],
		[first, first],
		[first, randomUUID()],
		[first, second, randomUUID()],
		["Design", "Electronics"],
	])
		expect((await send(id, { preferences })).status).toBe(400);
	for (const customAnswers of [
		{},
		{ [short]: "  " },
		{ [short]: "a\nb" },
		{ [short]: "a".repeat(answerLimits.short + 1) },
		{ [short]: "ok", [long]: "b".repeat(answerLimits.long + 1) },
		{ [short]: "ok", [randomUUID()]: "forged" },
	])
		expect((await send(id, { customAnswers })).status).toBe(400);
	for (const input of [
		{ website: "spam" },
		{ token: "invalid" },
		{ participantLimit: 500 },
		{ website: "a".repeat(530000) },
	])
		expect((await send(id, input)).status).toBe(400);
	expect(await rows(id)).toHaveLength(0);
	const customAnswers = {
		[short]: "🎵".repeat(answerLimits.short),
		[long]: "Details\nSecond line",
	};
	expect((await send(id, { customAnswers })).status).toBe(200);
	expect((await rows(id))[0]).toMatchObject({ customAnswers, preferences: [second, first] });
});

it("retries idempotently, including after closure, and stores only the private token digest", async () => {
	const id = await create(),
		token = privateToken();
	expect(token).toMatch(/^[a-f0-9]{64}$/);
	expect(privateToken()).not.toBe(token);
	const attempts = await Promise.all([send(id, { token }), send(id, { token })]);
	for (const result of attempts) expect(await result.json()).toEqual({ ok: true });
	await service.transitionProject(id, { to: "closed" });
	expect((await send(id, { token })).status).toBe(200);
	expect(await (await send(id, { token, preferences: [first, second] })).json()).toEqual({
		ok: true,
		alreadySaved: true,
	});
	const saved = await rows(id);
	expect(saved).toHaveLength(1);
	expect(saved[0]).toMatchObject({
		preferences: [second, first],
		customAnswers: { [short]: "Blue" },
		resultsTokenHash: createHash("sha256").update(token).digest("hex"),
	});
	expect(JSON.stringify(saved)).not.toContain(token);
});

it("does not expose results until published or after unpublishing and scopes each link", async () => {
	const id = await create(),
		a = privateToken(),
		b = privateToken();
	await send(id, { token: a });
	await send(id, { token: b, preferences: [first, second] });
	expect(await api.resultFor(privateToken())).toBeNull();
	expect(await api.resultFor("invalid")).toBeNull();
	expect(await api.resultFor(a)).toEqual({ activity: null });
	await service.transitionProject(id, { to: "closed" });
	await service.transitionProject(id, { to: "allocated", objective: "maximise_first_choice" });
	expect(await api.resultFor(a)).toEqual({ activity: null });
	await service.transitionProject(id, { to: "published" });
	expect(await api.resultFor(a)).toEqual({ activity: "Design" });
	expect(await api.resultFor(b)).toEqual({ activity: "Electronics" });
	const revision = async () =>
		(await db.select().from(projects).where(eq(projects.id, id)))[0].draftRevision;
	await service.reverseProject(id, "allocated", await revision());
	expect(await api.resultFor(b)).toEqual({ activity: null });
	await service.deleteProject(id, await revision(), "Summer workshops");
	expect(await api.resultFor(a)).toBeNull();
	expect(await api.loadForm(id)).toBe("unavailable");
	expect((await send(id)).status).toBe(409);
});

it("distinguishes public availability without returning private configuration", async () => {
	const draft = await create(false),
		unpaid = await create(false, false);
	expect(await api.loadForm(draft)).toBe("waiting");
	await db.update(projects).set({ status: "collecting" }).where(eq(projects.id, unpaid));
	for (const id of [unpaid, randomUUID(), "bad-id"])
		expect(await api.loadForm(id)).toBe("unavailable");
	for (const id of [unpaid, draft]) expect((await send(id)).status).toBe(409);
	const id = await create();
	const [, attempt] = await Promise.all([
		service.transitionProject(id, { to: "closed" }),
		send(id),
	]);
	expect(await api.loadForm(id)).toBe("closed");
	expect((await send(id)).status).toBe(409);
	expect(await rows(id)).toHaveLength(attempt.ok ? 1 : 0);
});

it("serialises contenders for the final place and recognises the winner’s retry", async () => {
	const id = await create();
	for (let i = 0; i < 24; i++) expect((await send(id)).ok).toBe(true);
	const keys = [privateToken(), privateToken()];
	const attempts = await Promise.all(keys.map((token) => send(id, { token })));
	expect(attempts.map((r) => r.status).sort()).toEqual([200, 409]);
	expect(await api.loadForm(id)).toBe("full");
	expect((await send(id, { token: keys[attempts.findIndex((r) => r.ok)] })).ok).toBe(true);
	expect(await rows(id)).toHaveLength(25);
});

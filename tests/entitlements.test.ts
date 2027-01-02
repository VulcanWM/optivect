import { randomUUID } from "node:crypto";
import { it, expect, vi, beforeAll, afterAll, beforeEach } from "vitest";
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { eq } from "drizzle-orm";
import {
	allocations,
	formSubmissions,
	payments,
	projects,
	users,
	type NewProject,
	type NewPayment,
} from "../db/schema";
import { activeTier } from "../db/entitlements";
import { insertSubmission } from "../db/submissions";
import { tiers, recommendTier, price } from "../lib/pricing";
import { simulatePurchase } from "./purchase";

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
vi.mock("../lib/auth", () => ({ auth: { secret: "test" } }));
let service: typeof import("../lib/lifecycle");
beforeAll(async () => {
	await migrate(db, { migrationsFolder: "./drizzle" });
	await db.insert(users).values([
		{ id: owner, email: "owner@example.test" },
		{ id: other, email: "other@example.test" },
	]);
	service = await import("../lib/lifecycle");
}, 30000);
beforeEach(() => {
	session.mockResolvedValue({ user: { id: owner } });
});
afterAll(() => client.close());

const activity = { id: randomUUID(), name: "Robotics", capacity: 25 };
const create = async (extra: Partial<NewProject> = {}) => {
	const [p] = await db
		.insert(projects)
		.values({
			userId: owner,
			name: "Spring",
			expectedParticipants: 20,
			maximumPreferences: 1,
			activities: [activity],
			...extra,
		})
		.returning();
	return p;
};
const read = async (id: string) =>
	(await db.select().from(projects).where(eq(projects.id, id)))[0];
const submit = (id: string) =>
	insertSubmission(db, id, { preferences: [activity.id] }, randomUUID(), {
		style: { fonts: [], maxRadius: 0 },
		limits: { short: 25, long: 256 },
	});
const actions = [
	{ to: "collecting" },
	{ to: "closed" },
	{ to: "allocated", objective: "maximise_first_choice" },
	{ to: "published" },
];

it("uses the specified one-time prices and integer pence", () => {
	expect(tiers.map((t) => [t.name, t.limit, t.pence, price(t)])).toEqual([
		["Small", 25, 499, "£4.99"],
		["Standard", 100, 999, "£9.99"],
		["Large", 250, 1999, "£19.99"],
		["Professional", 500, 3499, "£34.99"],
		["Scale", 1000, 5999, "£59.99"],
	]);
});
it("recommends the cheapest suitable tier across every boundary", () => {
	for (const [i, tier] of tiers.entries()) {
		expect(recommendTier(tier.limit)).toBe(tier);
		expect(recommendTier(tier.limit + 1)).toBe(tiers[i + 1]);
	}
	expect(recommendTier(1)).toBe(tiers[0]);
	for (const bad of [-2, 0, 2.5, NaN, 1001]) expect(recommendTier(bad)).toBeUndefined();
});
it("prevents unpaid transitions, submissions and exports even for existing later stages", async () => {
	for (const status of ["draft", "collecting", "closed", "allocated", "published"] as const) {
		const p = await create({ status });
		for (const action of actions)
			await expect(service.transitionProject(p.id, action)).rejects.toThrow(/purchase/);
		await expect(submit(p.id)).rejects.toThrow(/not accepting/);
		await expect(service.exportResults(p.id)).rejects.toThrow(/purchase/);
		expect((await read(p.id)).status).toBe(status);
	}
});
it("does not trust a paid flag or an unmatched, pending or malformed purchase", async () => {
	const p = await create({ paymentStatus: "paid", participantLimit: 25, tierType: "small" });
	const otherProject = await create();
	await simulatePurchase(client, otherProject.id);
	expect(await activeTier(db, p)).toBeNull();
	const valid = await simulatePurchase(client, p.id);
	const bad: Partial<NewPayment>[] = [
		{ type: "upgrade" },
		{ type: "refund" },
		{ amount: 498 },
		{ currency: "USD" },
		{ completedAt: null },
		{ paymentReference: " " },
		{ paymentReference: null },
		{ status: "pending" },
		{ status: "failed" },
		{ participantLimit: 24 },
		{ tierType: "standard" },
	];
	for (const patch of bad) {
		await db
			.update(payments)
			.set({ ...valid, ...patch })
			.where(eq(payments.id, valid.id));
		expect(await activeTier(db, p)).toBeNull();
	}
	await db.update(payments).set(valid).where(eq(payments.id, valid.id));
	expect(await activeTier(db, p)).toEqual(tiers[0]);
	for (const patch of [
		{ paymentStatus: "refunded" as const },
		{ participantLimit: 100 },
		{ tierType: "unknown" },
	])
		expect(await activeTier(db, { ...p, ...patch })).toBeNull();
});
it("rejects forged wizard fields, unauthenticated operations and cross-owner requests", async () => {
	const p = await create();
	const { saveDraft } = await import("../app/dashboard/projects/_wizard/actions");
	const { resume } = await import("../app/dashboard/projects/_wizard/model");
	const cmd = {
		id: p.id,
		revision: p.draftRevision,
		next: randomUUID(),
		step: 6,
		draft: resume(p),
		final: true,
	};
	for (const patch of [
		{ paymentStatus: "paid" },
		{ tierType: "scale" },
		{ participantLimit: 1000 },
		{ status: "collecting" },
	]) {
		expect(await saveDraft({ ...cmd, ...patch })).toHaveProperty("error");
		expect(await saveDraft({ ...cmd, draft: { ...cmd.draft, ...patch } })).toHaveProperty(
			"error",
		);
	}
	expect(await read(p.id)).toMatchObject({
		paymentStatus: "unpaid",
		participantLimit: null,
		tierType: null,
	});
	await simulatePurchase(client, p.id);
	await expect(
		service.transitionProject(p.id, { to: "collecting", paymentStatus: "paid" }),
	).rejects.toThrow(/Invalid/);
	for (const user of [null, { user: { id: other } }]) {
		session.mockResolvedValue(user);
		await expect(service.transitionProject(p.id, actions[0])).rejects.toThrow();
		await expect(service.exportResults(p.id)).rejects.toThrow();
	}
	expect((await read(p.id)).status).toBe("draft");
});
it("requires a valid exact count and capacity for the full purchased limit", async () => {
	for (const patch of [
		{ name: " " },
		{ expectedParticipants: null },
		{ maximumPreferences: 2 },
		{ activities: [] },
		{ styling: { fontFamily: "unknown" } },
		{ activities: [{ ...activity, capacity: 24 }] },
	]) {
		const p = await create(patch);
		await simulatePurchase(client, p.id);
		await expect(service.transitionProject(p.id, actions[0])).rejects.toThrow(
			/configuration|places/,
		);
	}
	const p = await create();
	await simulatePurchase(client, p.id, tiers[1]);
	await expect(service.transitionProject(p.id, actions[0])).rejects.toThrow(/100/);
});
it("serialises the last place, closes submissions, allocates and publishes exactly once", async () => {
	const p = await create();
	const receipt = await simulatePurchase(client, p.id);
	expect(await read(p.id)).toMatchObject({
		expectedParticipants: 20,
		participantLimit: 25,
		status: "draft",
	});
	await expect(submit(p.id)).rejects.toThrow(/not accepting/);
	for (const action of actions) {
		for (const invalid of actions.filter((x) => x !== action))
			await expect(service.transitionProject(p.id, invalid)).rejects.toThrow(/stage/);
		await service.transitionProject(p.id, action);
		expect((await read(p.id)).status).toBe(action.to);
		await expect(service.transitionProject(p.id, action)).rejects.toThrow(/stage/);
		if (action.to === "collecting") {
			for (let i = 0; i < 24; i++) await submit(p.id);
			const results = await Promise.allSettled([submit(p.id), submit(p.id)]);
			expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
			await expect(submit(p.id)).rejects.toThrow(/limit reached/);
		}
		if (action.to === "closed") {
			await expect(submit(p.id)).rejects.toThrow(/not accepting/);
			await expect(service.exportResults(p.id)).rejects.toThrow(/unavailable/);
		}
		if (action.to === "allocated")
			expect(Object.keys((await service.exportResults(p.id)).assignments)).toHaveLength(25);
	}
	expect((await read(p.id)).publishedAt).toBeInstanceOf(Date);
	expect((await service.exportResults(p.id)).statistics.firstChoices).toBe(25);
	await db.update(payments).set({ status: "failed" }).where(eq(payments.id, receipt.id));
	await expect(service.exportResults(p.id)).rejects.toThrow(/purchase/);
});

it("leaves the project closed if ranked choices cannot produce an allocation", async () => {
	const p = await create({
		activities: [
			{ ...activity, capacity: 1 },
			{ ...activity, id: randomUUID(), name: "Design", capacity: 24 },
		],
	});
	await simulatePurchase(client, p.id);
	await service.transitionProject(p.id, actions[0]);
	await submit(p.id);
	await submit(p.id);
	await service.transitionProject(p.id, actions[1]);
	await expect(service.transitionProject(p.id, actions[2])).rejects.toBeInstanceOf(
		(await import("../lib/optimisation")).InfeasibleAllocationError,
	);
	expect(await read(p.id)).toMatchObject({
		status: "closed",
		selectedAllocationId: null,
		publishedAt: null,
	});
});

async function collecting() {
	const { id } = await create();
	await simulatePurchase(client, id);
	await service.transitionProject(id, actions[0]);
	return id;
}
const responses = (id: string) =>
	db.select().from(formSubmissions).where(eq(formSubmissions.projectId, id));
const runs = (id: string) => db.select().from(allocations).where(eq(allocations.projectId, id));
const receipts = (id: string) => db.select().from(payments).where(eq(payments.projectId, id));
const back = async (id: string, to: string) =>
	service.reverseProject(id, to, (await read(id)).draftRevision);

it("returns only an empty collection to draft, retains its purchase and rejects stale tabs", async () => {
	const id = await collecting();
	const original = await read(id);
	const history = await receipts(id);
	for (const target of ["closed", "allocated", "published", "collecting"])
		await expect(back(id, target)).rejects.toThrow();
	await back(id, "draft");
	await expect(submit(id)).rejects.toThrow(/not accepting/);
	expect(await read(id)).toMatchObject({
		status: "draft",
		paymentStatus: "paid",
		participantLimit: 25,
		tierType: "small",
	});
	expect(await receipts(id)).toEqual(history);
	await service.transitionProject(id, actions[0]);
	await expect(service.reverseProject(id, "draft", original.draftRevision)).rejects.toThrow(
		/changed/,
	);
	await submit(id);
	await expect(back(id, "draft")).rejects.toThrow(/existing submissions/);
});

it("serialises a submission against returning to draft and simultaneous close requests", async () => {
	const id = await collecting();
	const rev = (await read(id)).draftRevision;
	const result = await Promise.allSettled([
		submit(id),
		service.reverseProject(id, "draft", rev),
	]);
	expect(result.filter((r) => r.status === "fulfilled")).toHaveLength(1);
	const draft = (await read(id)).status === "draft";
	expect(await responses(id)).toHaveLength(draft ? 0 : 1);
	if (draft) await service.transitionProject(id, actions[0]);
	const revision = (await read(id)).draftRevision;
	const close = () => service.transitionProject(id, actions[1], revision);
	const [first, second, late] = await Promise.allSettled([close(), close(), submit(id)]);
	expect([first, second].filter((r) => r.status === "fulfilled")).toHaveLength(1);
	expect(await responses(id)).toHaveLength(
		(draft ? 0 : 1) + Number(late.status === "fulfilled"),
	);
	await expect(submit(id)).rejects.toThrow(/not accepting/);
});

it("preserves full collections on reopen and checks configuration and entitlement again", async () => {
	const id = await collecting();
	for (let i = 0; i < 25; i++) await submit(id);
	const original = await responses(id);
	await service.transitionProject(id, actions[1]);
	await db.update(projects).set({ name: "" }).where(eq(projects.id, id));
	await expect(back(id, "collecting")).rejects.toThrow(/configuration/);
	await expect(service.transitionProject(id, actions[2])).rejects.toThrow(/configuration/);
	await db
		.update(projects)
		.set({ name: "Spring", paymentStatus: "unpaid" })
		.where(eq(projects.id, id));
	await expect(back(id, "collecting")).rejects.toThrow(/purchase/);
	await db.update(projects).set({ paymentStatus: "paid" }).where(eq(projects.id, id));
	await back(id, "collecting");
	await expect(submit(id)).rejects.toThrow(/limit reached/);
	expect(await responses(id)).toEqual(original);
});

it("checks capacity-only edits and blocks stale runs while allowing a fresh allocation", async () => {
	const id = await collecting();
	await submit(id);
	const edit = async (input: unknown) =>
		service.adjustCapacities(id, (await read(id)).draftRevision, input);
	const item = { id: activity.id, capacity: 1 };
	await expect(edit([item])).rejects.toThrow(/Close/);
	await service.transitionProject(id, actions[1]);
	for (const bad of [
		[],
		[activity],
		[{ ...item, id: randomUUID() }],
		[item, item],
		...[0, -1, 0.5].map((capacity) => [{ ...item, capacity }]),
	])
		await expect(edit(bad)).rejects.toThrow();
	await edit([item]);
	expect((await read(id)).activities).toEqual([{ ...activity, capacity: 1 }]);
	await expect(back(id, "collecting")).rejects.toThrow(/places/);
	await service.transitionProject(id, actions[2]);
	await expect(edit([item])).rejects.toThrow(/Close/);
	await db
		.update(projects)
		.set({ activities: [activity] })
		.where(eq(projects.id, id));
	await expect(service.transitionProject(id, actions[3])).rejects.toThrow(/stale/);
	await back(id, "closed");
	expect(await runs(id)).toHaveLength(0);
	expect((await read(id)).selectedAllocationId).toBeNull();
	expect((await responses(id))[0].preferences).toEqual([activity.id]);
	await service.transitionProject(id, actions[2]);
	await service.transitionProject(id, actions[3]);
});

it("unpublishes immediately and republishes the same private results", async () => {
	const id = await collecting();
	await submit(id);
	const token = (await responses(id))[0].resultsTokenHash;
	for (const action of actions.slice(1)) await service.transitionProject(id, action);
	const original = await runs(id);
	expect(await service.participantResult(id, token)).toBe(activity.id);
	expect(await service.participantResult(id, randomUUID())).toBeNull();
	await expect(back(id, "closed")).rejects.toThrow(/stage/);
	await back(id, "allocated");
	expect(await service.participantResult(id, token)).toBeNull();
	expect(await read(id)).toMatchObject({
		publishedAt: null,
		selectedAllocationId: original[0].id,
	});
	await service.transitionProject(id, actions[3]);
	expect(await runs(id)).toEqual(original);
	expect(await service.participantResult(id, token)).toBe(activity.id);
});

it.each([true, false])(
	"erases project data, preserves receipts and denies replay (paid=%s)",
	async (paid) => {
		const id = paid ? await collecting() : (await create()).id;
		if (paid) {
			await submit(id);
			for (const action of actions.slice(1)) await service.transitionProject(id, action);
		}
		const p = await read(id);
		const history = await receipts(id);
		const remove = () => service.deleteProject(id, p.draftRevision, p.name);
		for (const user of [null, { user: { id: other } }]) {
			session.mockResolvedValue(user);
			await expect(remove()).rejects.toThrow();
		}
		session.mockResolvedValue({ user: { id: owner } });
		await expect(service.deleteProject(id, p.draftRevision, p.name + " ")).rejects.toThrow(
			/exact/,
		);
		await expect(service.deleteProject(id, randomUUID(), p.name)).rejects.toThrow(/changed/);
		expect(await read(id)).toEqual(p);
		const token = (await responses(id))[0]?.resultsTokenHash;
		await remove();
		await expect(remove()).rejects.toThrow(/unavailable/);
		const { loadProjects } = await import("../app/dashboard/loadProjects");
		expect((await loadProjects()).some((row) => row.id === id)).toBe(false);
		const { requireOwnedProject } = await import("../lib/access");
		await expect(requireOwnedProject(id)).rejects.toThrow(/not found/);
		expect(await read(id)).toMatchObject({
			deletedAt: expect.any(Date),
			name: "",
			selectedAllocationId: null,
			activities: [],
			customFields: [],
			styling: {},
		});
		expect(await runs(id)).toEqual([]);
		expect(await responses(id)).toEqual([]);
		expect(await receipts(id)).toEqual(history);
		if (token) expect(await service.participantResult(id, token)).toBeNull();
		await expect(submit(id)).rejects.toThrow(/not accepting/);
		await expect(service.exportResults(id)).rejects.toThrow(/unavailable/);
	},
);

it("rolls back deletion if response removal fails", async () => {
	const id = await collecting();
	await submit(id);
	for (const action of actions.slice(1)) await service.transitionProject(id, action);
	const p = await read(id);
	await client.exec(
		"CREATE TABLE test_blocker AS SELECT id FROM form_submissions LIMIT 0; ALTER TABLE test_blocker ADD FOREIGN KEY(id) REFERENCES form_submissions(id)",
	);
	try {
		await client.query(
			"INSERT INTO test_blocker SELECT id FROM form_submissions WHERE project_id=$1",
			[id],
		);
		await expect(service.deleteProject(id, p.draftRevision, p.name)).rejects.toThrow();
		expect(await read(id)).toEqual(p);
		expect(await runs(id)).toHaveLength(1);
		expect(await responses(id)).toHaveLength(1);
	} finally {
		await client.exec("DROP TABLE test_blocker");
	}
});

it("paginates only the owned responses, searches values and references, and keeps demand unfiltered", async () => {
	const { submissionRegister, submissionCsv } = await import("../lib/submissionRegister");
	const q = randomUUID(),
		optional = randomUUID();
	const art = { id: randomUUID(), name: '+Illustration, "大阪"', capacity: 0 };
	const { id } = await create({
		activities: [activity, art],
		minimumPreferences: 2,
		maximumPreferences: 2,
		customFields: [
			{ id: q, name: "=Notes", type: "long", required: true },
			{ id: optional, name: "Team", type: "short", required: false },
		],
	});
	await simulatePurchase(client, id);
	await service.transitionProject(id, actions[0]);
	expect((await submissionRegister(id)).rows).toEqual([]);
	const foreign = await collecting();
	await submit(foreign);
	const note = 'Málaga, "北"\nNew line';
	const stamp = Date.UTC(2026, 1, 1);
	const data = Array.from({ length: 22 }, (_, i) => ({
		projectId: id,
		preferences: i === 0 ? [art.id, activity.id] : [activity.id, art.id],
		customAnswers: {
			[q]: i === 0 ? note : "Group " + i,
			[optional]: i === 0 ? "  @SUM(1)" : "",
		},
		createdAt: new Date(stamp + i * 1000),
		resultsTokenHash: randomUUID(),
	}));
	await db.insert(formSubmissions).values(data);
	const page = await submissionRegister(id);
	expect(page).toMatchObject({
		total: 22,
		pages: 2,
		questions: ["=Notes", "Team"],
		removable: true,
	});
	expect(page.rows).toHaveLength(20);
	expect(page.rows[0].answers).toEqual(["Group 21", ""]);
	expect(page.demand[1]).toMatchObject({ first: 1, topThree: 22, total: 22, capacity: 0 });
	const last = await submissionRegister(id, { page: 2 });
	expect(last.rows).toHaveLength(2);
	const original = last.rows[1];
	expect(original.preferences).toEqual([art.name, activity.name]);
	expect((await submissionRegister(id, { oldest: true })).rows[0]).toEqual(original);
	for (const input of [
		{ first: art.id },
		{ search: "nEw LiNe" },
		{ search: original.reference.toLowerCase() },
	]) {
		const result = await submissionRegister(id, input);
		expect(result.rows).toEqual([original]);
		expect(result.demand).toEqual(page.demand);
	}
	expect((await submissionRegister(id, { search: "%", first: activity.id })).matched).toBe(0);
	const csv = await submissionCsv(id);
	expect(csv).toContain(
		'"Submission reference","Submitted (UTC)","\'=Notes","Team","Preference 1","Preference 2"',
	);
	expect(csv).toContain(
		'"Málaga, ""北""\nNew line","\'  @SUM(1)","\'+Illustration, ""大阪""","Robotics"',
	);
	expect(csv).toContain(original.reference);
	expect(csv).toContain(new Date(stamp).toISOString());
	expect(csv).not.toContain(art.id);
	for (const response of data) {
		expect(JSON.stringify(page)).not.toContain(response.resultsTokenHash);
		expect(csv).not.toContain(response.resultsTokenHash);
	}
	const { GET } = await import("../app/dashboard/projects/[id]/submissions/export/route");
	const download = await GET(new Request("https://example.test"), {
		params: Promise.resolve({ id }),
	});
	expect(download.headers.get("cache-control")).toContain("no-store");
	expect(download.headers.get("content-disposition")).toContain("attachment");
});

it("counts top three separately from all appearances, including unused activities", async () => {
	const { demandFor } = await import("../lib/submissionRegister");
	const all = ["A", "B", "C", "D", "E"].map((id) => ({ id, name: id, capacity: 1 }));
	const demand = demandFor(all, [
		{ preferences: ["A", "B", "C", "D"] },
		{ preferences: ["A", "D", "B", "C"] },
	]);
	expect(demand[0]).toMatchObject({ first: 2, topThree: 2, total: 2 });
	expect(demand[3]).toMatchObject({ first: 0, topThree: 1, total: 2 });
	expect(demand[4]).toMatchObject({ first: 0, topThree: 0, total: 0 });
});

it("requires explicit confirmation, restores a full place and revokes only the removed result", async () => {
	const { submissionRegister } = await import("../lib/submissionRegister");
	const { removeResponse } = await import("../app/dashboard/projects/[id]/submissions/actions");
	const { tokenHash, resultFor } = await import("../lib/publicForm");
	const id = await collecting();
	const token = "a".repeat(64);
	const response = await insertSubmission(
		db,
		id,
		{ preferences: [activity.id] },
		tokenHash(token),
		{
			style: { fonts: [], maxRadius: 0 },
			limits: { short: 25, long: 256 },
		},
	);
	for (let i = 0; i < 24; i++) await submit(id);
	const before = await responses(id);
	const page = await submissionRegister(id);
	expect(page.questions).toEqual([]);
	expect(page.total).toBe(page.limit);
	const form = new FormData();
	expect(await removeResponse(id, page.revision, response.id, form)).toMatch(/Confirm/);
	expect(await resultFor(token)).toEqual({ activity: null });
	form.set("confirm", "yes");
	expect(await removeResponse(id, page.revision, response.id, form)).toBe("");
	expect(await resultFor(token)).toBeNull();
	expect(await responses(id)).toEqual(before.filter((item) => item.id !== response.id));
	expect((await submissionRegister(id)).total).toBe(24);
	await submit(id);
	expect((await submissionRegister(id)).total).toBe(25);
});

it("prevents cross-project, cross-user, unpaid, deleted and unauthenticated register operations", async () => {
	const { submissionRegister, submissionCsv } = await import("../lib/submissionRegister");
	const id = await collecting(),
		different = await collecting();
	const item = await submit(id);
	const revision = (await read(id)).draftRevision;
	await expect(
		service.removeSubmission(different, (await read(different)).draftRevision, item.id),
	).rejects.toThrow();
	const denied = async () => {
		await expect(submissionRegister(id)).rejects.toThrow();
		await expect(submissionCsv(id)).rejects.toThrow();
		await expect(service.removeSubmission(id, revision, item.id)).rejects.toThrow();
	};
	for (const user of [null, { user: { id: other } }]) {
		session.mockResolvedValue(user);
		await denied();
	}
	session.mockResolvedValue({ user: { id: owner } });
	await db.update(projects).set({ paymentStatus: "unpaid" }).where(eq(projects.id, id));
	await denied();
	expect(await responses(id)).toHaveLength(1);
	await service.deleteProject(id, revision, "Spring");
	await denied();
});

it("locks allocation inputs, rejects stale removal and permits removal after discarding", async () => {
	const { submissionRegister } = await import("../lib/submissionRegister");
	const id = await collecting();
	const item = await submit(id);
	const rev = async () => (await read(id)).draftRevision;
	const old = await rev();
	await service.transitionProject(id, actions[1]);
	await expect(service.removeSubmission(id, old, item.id)).rejects.toThrow(/changed/);
	for (const action of actions.slice(2)) {
		await service.transitionProject(id, action);
		expect((await submissionRegister(id)).removable).toBe(false);
		await expect(service.removeSubmission(id, await rev(), item.id)).rejects.toThrow(
			/Discard/,
		);
		expect(await responses(id)).toHaveLength(1);
	}
	await back(id, "allocated");
	await back(id, "closed");
	await service.removeSubmission(id, await rev(), item.id);
	expect(await responses(id)).toHaveLength(0);
	await back(id, "collecting");
	await back(id, "draft");
	await expect(service.removeSubmission(id, await rev(), item.id)).rejects.toThrow(
		/collecting/,
	);
});

it("serialises simultaneous removal and optimisation against the same revision", async () => {
	const id = await collecting();
	const item = await submit(id);
	await submit(id);
	await service.transitionProject(id, actions[1]);
	const rev = (await read(id)).draftRevision;
	const attempts = await Promise.allSettled([
		service.removeSubmission(id, rev, item.id),
		service.transitionProject(id, actions[2], rev),
	]);
	expect(attempts.filter((a) => a.status === "fulfilled")).toHaveLength(1);
	const allocated = (await read(id)).status === "allocated";
	expect(await responses(id)).toHaveLength(allocated ? 2 : 1);
	expect(await runs(id)).toHaveLength(allocated ? 1 : 0);
});

it("renders empty, full and filtered submission registers without exposing the results credential", async () => {
	const { createElement } = await import("react");
	const { renderToStaticMarkup } = await import("react-dom/server");
	const { default: Responses } = await import(
		"../app/dashboard/projects/[id]/submissions/Responses"
	);
	const { submissionRegister } = await import("../lib/submissionRegister");
	const id = await collecting();
	const render = async (search = "") =>
		renderToStaticMarkup(
			createElement(Responses, { initial: await submissionRegister(id, { search }) }),
		);
	expect(await render()).toContain("No submissions yet");
	const token = randomUUID();
	await db.insert(formSubmissions).values(
		Array.from({ length: 25 }, (_, i) => ({
			projectId: id,
			preferences: [activity.id],
			resultsTokenHash: i ? randomUUID() : token,
		})),
	);
	const html = await render();
	for (const label of [
		"Robotics",
		"Limit reached",
		"Ranked preferences",
		"Submitted (UTC)",
		"Export all responses",
		"Next",
		"Activity demand",
	])
		expect(html).toContain(label);
	expect(html).not.toContain(token);
	expect(await render("nonexistent")).toContain("No matching responses");
});

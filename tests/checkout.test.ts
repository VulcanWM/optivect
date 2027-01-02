import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, beforeEach, expect, it, vi } from "vitest";
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { eq } from "drizzle-orm";
import Stripe from "stripe";
import { projects, payments, users } from "../db/schema";
import { activeTier } from "../db/entitlements";
import { tiers } from "../lib/pricing";

const { session } = vi.hoisted(() => ({ session: vi.fn() }));
vi.mock("server-only", () => ({}));
vi.mock("next/server", () => ({ connection: async () => {} }));
vi.mock("next-auth", () => ({ getServerSession: session }));
vi.mock("next/navigation", () => ({
	redirect: () => {
		throw Error("redirect");
	},
	notFound: () => {
		throw Error("not found");
	},
}));
vi.mock("../lib/auth", () => ({ auth: { secret: "local" } }));
vi.mock("../db", () => ({ db }));
const local = new PGlite();
const db = drizzle(local);
const owner = randomUUID();
const webhookSecret = "whsec_" + randomUUID();
const sessions = new Map<string, Stripe.Checkout.Session>();
const create = vi.fn(
	async (params: Stripe.Checkout.SessionCreateParams, opts: Stripe.RequestOptions) => {
		const id = "cs_test_" + params.client_reference_id!.replaceAll("-", "");
		if (!opts.idempotencyKey) throw Error("Expected idempotency key");
		const amount = params.line_items![0].price_data!.unit_amount!;
		const data = {
			id,
			object: "checkout.session",
			url: "https://checkout.stripe.com/c/pay/" + id,
			mode: "payment",
			status: "open",
			payment_status: "unpaid",
			currency: "gbp",
			livemode: false,
			metadata: params.metadata,
			client_reference_id: params.client_reference_id,
			amount_total: amount,
			amount_subtotal: amount,
			line_items: {
				has_more: false,
				data: [
					{
						currency: "gbp",
						amount_total: amount,
						quantity: 1,
						price: { unit_amount: amount, currency: "gbp", type: "one_time" },
					},
				],
			},
		} as unknown as Stripe.Checkout.Session;
		if (!sessions.has(id)) sessions.set(id, data);
		return sessions.get(id)!;
	},
);
const retrieve = vi.fn(async (id: string) => sessions.get(id)!);
const expire = vi.fn(async (id: string) => {
	const s = sessions.get(id)!;
	s.status = "expired";
	return s;
});
let start: typeof import("../lib/checkout").startCheckout;
let reconcile: typeof import("../lib/fulfilment").reconcile;
let post: typeof import("../app/api/stripe/webhook/route").POST;
let sdk: Stripe;
let realFactory: typeof import("../lib/stripe").testStripe;

beforeAll(async () => {
	await migrate(db, { migrationsFolder: "./drizzle" });
	await db.insert(users).values({ id: owner, email: "stripe@example.test" });
	vi.stubEnv("STRIPE_SECRET_KEY", "sk_test_" + randomUUID());
	vi.stubEnv("STRIPE_WEBHOOK_SECRET", webhookSecret);
	vi.stubEnv("NEXTAUTH_URL", "http://localhost:3000");
	const provider = await import("../lib/stripe");
	realFactory = provider.testStripe;
	const instance = realFactory();
	sdk = instance.client;
	Object.assign(sdk.checkout.sessions, { create, retrieve, expire });
	vi.spyOn(provider, "testStripe").mockReturnValue(instance);
	start = (await import("../lib/checkout")).startCheckout;
	reconcile = (await import("../lib/fulfilment")).reconcile;
	post = (await import("../app/api/stripe/webhook/route")).POST;
}, 30000);
beforeEach(() => {
	vi.clearAllMocks();
	session.mockResolvedValue({ user: { id: owner } });
});
afterAll(async () => {
	vi.restoreAllMocks();
	vi.unstubAllEnvs();
	await local.close();
});

async function project() {
	const [p] = await db
		.insert(projects)
		.values({
			userId: owner,
			name: "Workshop",
			expectedParticipants: 80,
			activities: [{ id: randomUUID(), name: "Art", capacity: 100 }],
			maximumPreferences: 1,
		})
		.returning();
	return { projectId: p.id, tier: "standard" };
}
const read = async (id: string) =>
	(await db.select().from(projects).where(eq(projects.id, id)))[0];
const attempts = async (id: string) =>
	db.select().from(payments).where(eq(payments.projectId, id));
async function checkout() {
	const input = await project();
	await start(input);
	const [p] = await attempts(input.projectId);
	return { input, p, s: sessions.get(p.paymentReference!)! };
}
function pay(s: Stripe.Checkout.Session) {
	s.status = "complete";
	s.payment_status = "paid";
	s.payment_intent = {
		status: "succeeded",
		amount: 999,
		amount_received: 999,
		currency: "gbp",
		livemode: false,
	} as Stripe.PaymentIntent;
}
function notify(s: Stripe.Checkout.Session, type = "checkout.session.completed", tamper = false) {
	const payload = JSON.stringify({
		id: "evt_" + randomUUID(),
		livemode: false,
		type,
		data: { object: s },
	});
	const signature = sdk.webhooks.generateTestHeaderString({ payload, secret: webhookSecret });
	return post(
		new Request("http://localhost/api/stripe/webhook", {
			method: "POST",
			headers: { "stripe-signature": signature },
			body: payload + (tamper ? " " : ""),
		}),
	);
}
it("rejects live and missing secrets", () => {
	const previous = process.env.STRIPE_SECRET_KEY;
	try {
		for (const key of ["sk_live_invalid", "rk_live_invalid", ""]) {
			vi.stubEnv("STRIPE_SECRET_KEY", key);
			expect(realFactory).toThrow(/not configured/);
		}
	} finally {
		vi.stubEnv("STRIPE_SECRET_KEY", previous);
	}
});
it("accepts only owner requests for eligible configured drafts, never client prices or limits", async () => {
	const input = await project();
	for (const patch of [
		{ tier: "unknown" },
		{ tier: "small" },
		{ amount: 1 },
		{ participantLimit: 999 },
	])
		await expect(start({ ...input, ...patch })).rejects.toThrow();
	session.mockResolvedValueOnce(null);
	await expect(start(input)).rejects.toThrow("redirect");
	session.mockResolvedValueOnce({ user: { id: randomUUID() } });
	await expect(start(input)).rejects.toThrow();
	await db.update(projects).set({ activities: [] }).where(eq(projects.id, input.projectId));
	await expect(start(input)).rejects.toThrow();
	expect(create).not.toHaveBeenCalled();
	expect(await attempts(input.projectId)).toHaveLength(0);
});
it("reserves a single server-priced GBP purchase across retries and concurrent requests", async () => {
	const input = await project();
	const urls = await Promise.all([start(input), start(input)]);
	expect(urls[0]).toBe(urls[1]);
	const rows = await attempts(input.projectId);
	expect(rows).toHaveLength(1);
	expect(rows[0]).toMatchObject({
		amount: 999,
		currency: "GBP",
		participantLimit: 100,
		status: "pending",
	});
	expect(create.mock.calls[0][0]).toMatchObject({
		managed_payments: { enabled: false },
		mode: "payment",
		line_items: [{ quantity: 1, price_data: { currency: "gbp", unit_amount: 999 } }],
		metadata: { projectId: input.projectId, tier: "standard", limit: "100" },
	});
	expect(new Set(create.mock.calls.map(([, o]) => o.idempotencyKey)).size).toBe(1);
	expect(await start(input)).toEqual(urls[0]);
	expect((await read(input.projectId)).paymentStatus).toBe("unpaid");
});
it("resumes a cancelled session, expires it before switching tiers and retries expired attempts", async () => {
	const { input, s } = await checkout();
	expect(await start(input)).toBe(s.url);
	const large = { ...input, tier: "large" };
	await start(large);
	expect(expire).toHaveBeenCalledWith(s.id);
	expect((await attempts(input.projectId)).filter((p) => p.status === "pending")).toHaveLength(
		1,
	);
	const pending = (await attempts(input.projectId)).find((p) => p.status === "pending")!;
	const open = sessions.get(pending.paymentReference!)!;
	open.status = "expired";
	expect((await notify(open, "checkout.session.expired")).status).toBe(200);
	expect(await start(large)).not.toBe(open.url);
});
it("rejects missing, invalid and live signatures or sessions before Stripe retrieval", async () => {
	const { s } = await checkout();
	expect((await post(new Request("http://localhost", { method: "POST" }))).status).toBe(400);
	expect((await notify(s, undefined, true)).status).toBe(400);
	expect((await notify({ ...s, livemode: true })).status).toBe(400);
	expect(retrieve).not.toHaveBeenCalled();
});
it("does not fulfil based on redirect or event content, and allows retry after payment failure", async () => {
	const { input, s } = await checkout();
	await reconcile(sdk, s.id);
	const forged = { ...s };
	pay(forged);
	await notify(forged);
	s.status = "complete";
	await notify(s);
	expect((await read(input.projectId)).paymentStatus).toBe("unpaid");
	expect((await attempts(input.projectId))[0].status).toBe("pending");
	await notify(s, "checkout.session.async_payment_failed");
	expect((await attempts(input.projectId))[0].status).toBe("failed");
	expect(await start(input)).not.toBe(s.url);
});
it("fails closed on incorrect provider amounts, currency, tier, project, limits, live sessions and items", async () => {
	const { input, s } = await checkout();
	pay(s);
	const metadata = s.metadata!;
	for (const patch of [
		{ livemode: true },
		{ mode: "subscription" },
		{ amount_total: 1 },
		{ amount_subtotal: 1 },
		{ currency: "usd" },
		{ client_reference_id: randomUUID() },
		{ payment_intent: null },
		{ line_items: null },
		...["tier", "projectId", "paymentId", "limit", "pence"].map((key) => ({
			metadata: { ...metadata, [key]: "wrong" },
		})),
	]) {
		sessions.set(s.id, { ...s, ...patch } as Stripe.Checkout.Session);
		expect((await notify(s)).status).toBe(500);
	}
	expect((await read(input.projectId)).paymentStatus).toBe("unpaid");
});
it("fulfils once under concurrent delivery and retains the quoted price across catalogue changes", async () => {
	const { input, s } = await checkout();
	pay(s);
	const previous = tiers[1].pence;
	try {
		Object.assign(tiers[1], { pence: 1299 });
		const responses = await Promise.all([
			notify(s),
			notify(s, "checkout.session.async_payment_succeeded"),
		]);
		expect(responses.map((r) => r.status)).toEqual([200, 200]);
		const [completed] = await attempts(input.projectId);
		expect(completed).toMatchObject({ status: "completed", amount: 999 });
		await notify(s);
		expect(await attempts(input.projectId)).toEqual([completed]);
		const current = await read(input.projectId);
		expect(current).toMatchObject({
			status: "draft",
			paymentStatus: "paid",
			participantLimit: 100,
			expectedParticipants: 80,
			tierType: "standard",
		});
		expect(await activeTier(db, current)).toMatchObject({ pence: 999 });
		await expect(start(input)).rejects.toThrow();
	} finally {
		Object.assign(tiers[1], { pence: previous });
	}
});
it("rolls back the receipt if the project update fails, then accepts a retry", async () => {
	const { input, s } = await checkout();
	pay(s);
	await local.exec(
		"ALTER TABLE projects ADD CONSTRAINT simulate_failure CHECK (id <> '" +
			input.projectId +
			"' OR payment_status <> 'paid')",
	);
	expect((await notify(s)).status).toBe(500);
	expect((await attempts(input.projectId))[0].status).toBe("pending");
	expect((await read(input.projectId)).paymentStatus).toBe("unpaid");
	await local.exec("ALTER TABLE projects DROP CONSTRAINT simulate_failure");
	expect((await notify(s)).status).toBe(200);
	expect((await read(input.projectId)).paymentStatus).toBe("paid");
});
it("reuses an interrupted reservation and honours its original open quote", async () => {
	const input = await project();
	create.mockRejectedValueOnce(Error("connection lost"));
	await expect(start(input)).rejects.toThrow();
	const [p] = await attempts(input.projectId);
	expect(p.paymentReference).toBeNull();
	const previous = tiers[1].pence;
	try {
		Object.assign(tiers[1], { pence: 1200 });
		await start(input);
		expect(create.mock.calls[1]).toEqual(create.mock.calls[0]);
		expect(await attempts(input.projectId)).toHaveLength(1);
		expect(expire).not.toHaveBeenCalled();
	} finally {
		Object.assign(tiers[1], { pence: previous });
	}
});

it("recovers a cached Managed Payments rejection using one deterministic retry key", async () => {
	const input = await project();
	create
		.mockRejectedValueOnce(new Stripe.errors.StripeIdempotencyError())
		.mockRejectedValueOnce(
			new Stripe.errors.StripeInvalidRequestError({
				type: "invalid_request_error",
				statusCode: 400,
				message: "Cannot be used with Managed Payments",
			}),
		);
	const url = await start(input);
	const [first, legacy, retry] = create.mock.calls;
	expect(legacy[0].managed_payments).toBeUndefined();
	expect(legacy[1]).toEqual(first[1]);
	expect(retry[0]).toEqual(first[0]);
	expect(retry[1].idempotencyKey).toBe(first[1].idempotencyKey + "-standard");
	expect(await start(input)).toBe(url);
	expect(create).toHaveBeenCalledTimes(3);
	expect(await attempts(input.projectId)).toHaveLength(1);
});
it("does not rotate the checkout key when replay is inconclusive", async () => {
	const input = await project();
	create
		.mockRejectedValueOnce(new Stripe.errors.StripeIdempotencyError())
		.mockRejectedValueOnce(new Error("offline"));
	await expect(start(input)).rejects.toThrow("offline");
	expect(create).toHaveBeenCalledTimes(2);
	expect(create.mock.calls[0][1]).toEqual(create.mock.calls[1][1]);
});

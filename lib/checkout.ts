import "server-only";
import { and, eq, isNull } from "drizzle-orm";
import Stripe from "stripe";
import { z } from "zod";
import { db } from "@/db";
import { payments, projects, type Payment } from "@/db/schema";
import { ownedProjectFilter } from "./access";
import { configured } from "./lifecycle";
import { tiers } from "./pricing";
import { checkoutOrigin, CheckoutError, testStripe } from "./stripe";

const request = z.strictObject({ projectId: z.uuid(), tier: z.string() });

async function reserve(
	input: z.infer<typeof request>,
	owned: Awaited<ReturnType<typeof ownedProjectFilter>>,
) {
	const tier = tiers.find((t) => t.id === input.tier);
	if (!tier) throw new CheckoutError("Select an available tier.");
	return db.transaction(async (tx) => {
		const [project] = await tx.select().from(projects).where(owned).for("update");
		if (!project || project.status !== "draft" || project.paymentStatus !== "unpaid")
			throw new CheckoutError("This project is not available for purchase.");
		if (
			!configured(project) ||
			!project.expectedParticipants ||
			tier.limit < project.expectedParticipants
		)
			throw new CheckoutError(
				"Check your draft details and choose a tier covering expected attendance.",
			);
		const [existing] = await tx
			.select()
			.from(payments)
			.where(
				and(
					eq(payments.projectId, project.id),
					eq(payments.type, "purchase"),
					eq(payments.status, "pending"),
				),
			)
			.limit(1);
		if (existing) return existing;
		const [attempt] = await tx
			.insert(payments)
			.values({
				projectId: project.id,
				type: "purchase",
				tierType: tier.id,
				participantLimit: tier.limit,
				amount: tier.pence,
				currency: "GBP",
				status: "pending",
			})
			.returning();
		return attempt;
	});
}

function metadata(p: Payment) {
	return {
		paymentId: p.id,
		projectId: p.projectId,
		tier: p.tierType,
		limit: String(p.participantLimit),
		pence: String(p.amount),
		currency: p.currency,
	};
}

export function matches(session: Stripe.Checkout.Session, p: Payment) {
	return (
		session.livemode === false &&
		session.id.startsWith("cs_test_") &&
		session.mode === "payment" &&
		session.client_reference_id === p.id &&
		p.type === "purchase" &&
		p.currency === "GBP" &&
		p.amount > 0 &&
		session.currency === "gbp" &&
		session.amount_total === p.amount &&
		session.amount_subtotal === p.amount &&
		Object.entries(metadata(p)).every(([k, v]) => session.metadata?.[k] === v)
	);
}

async function createSession(
	stripe: Stripe,
	params: Stripe.Checkout.SessionCreateParams,
	idempotencyKey: string,
) {
	const standard = { ...params, managed_payments: { enabled: false } };
	try {
		return await stripe.checkout.sessions.create(standard, { idempotencyKey });
	} catch (error) {
		if (!(error instanceof Stripe.errors.StripeIdempotencyError)) throw error;
		// A pre-fix attempt may have succeeded before its response was lost.
		// Replay the original parameters first. Never rotate on a timeout.
		try {
			return await stripe.checkout.sessions.create(params, { idempotencyKey });
		} catch (previous) {
			if (
				!(previous instanceof Stripe.errors.StripeInvalidRequestError) ||
				previous.statusCode !== 400 ||
				!/managed[_ ]payments/i.test(previous.message)
			)
				throw previous;
			return stripe.checkout.sessions.create(standard, {
				idempotencyKey: idempotencyKey + "-standard",
			});
		}
	}
}

async function sessionFor(stripe: Stripe, p: Payment, base: string) {
	if (p.paymentReference) return stripe.checkout.sessions.retrieve(p.paymentReference);
	// Stripe calls stay outside database transactions. An interrupted request uses
	// the same immutable quote, parameters and idempotency key when retried.
	const session = await createSession(
		stripe,
		{
			mode: "payment",
			adaptive_pricing: { enabled: false },
			allowed_payment_method_types: ["card"],
			client_reference_id: p.id,
			metadata: metadata(p),
			line_items: [
				{
					quantity: 1,
					price_data: {
						currency: "gbp",
						unit_amount: p.amount,
						product_data: {
							name:
								"Optivect · " +
								p.tierType +
								" · " +
								p.participantLimit +
								" participants",
						},
					},
				},
			],
			success_url: base + "/checkout?attempt=" + p.id,
			cancel_url: base + "/tiers?cancelled=" + p.id,
			expires_at: Math.floor(p.createdAt.getTime() / 1000) + 7200,
		},
		"optivect-purchase-" + p.id,
	);
	if (!matches(session, p))
		throw new CheckoutError("The checkout details could not be verified.");
	const [attached] = await db
		.update(payments)
		.set({ paymentReference: session.id })
		.where(
			and(
				eq(payments.id, p.id),
				eq(payments.status, "pending"),
				isNull(payments.paymentReference),
			),
		)
		.returning({ id: payments.id });
	if (!attached) {
		const [same] = await db
			.select({ id: payments.id })
			.from(payments)
			.where(
				and(
					eq(payments.id, p.id),
					eq(payments.status, "pending"),
					eq(payments.paymentReference, session.id),
				),
			);
		if (!same)
			throw new CheckoutError(
				"Your checkout changed. Refresh the project before retrying.",
			);
	}
	return session;
}

async function fail(p: Payment) {
	await db
		.update(payments)
		.set({ status: "failed" })
		.where(and(eq(payments.id, p.id), eq(payments.status, "pending")));
}

export async function startCheckout(raw: unknown) {
	const parsed = request.safeParse(raw);
	if (!parsed.success) throw new CheckoutError("Invalid checkout request.");
	const input = parsed.data;
	const owned = await ownedProjectFilter(input.projectId);
	const { client } = testStripe();
	const base = checkoutOrigin() + "/dashboard/projects/" + input.projectId;
	for (let pass = 0; pass < 2; pass++) {
		const p = await reserve(input, owned);
		// A response lost before attaching a reference can only have produced
		// a session expiring at the fixed two-hour deadline above.
		if (!p.paymentReference && Date.now() >= p.createdAt.getTime() + 7200000) {
			await fail(p);
			continue;
		}
		const session = await sessionFor(client, p, base);
		if (!matches(session, p) || (p.paymentReference && session.id !== p.paymentReference))
			throw new CheckoutError("The checkout details could not be verified.");
		if (session.status === "complete") return base + "/checkout?attempt=" + p.id;
		if (session.status === "expired") {
			await fail(p);
			continue;
		}
		if (
			session.status !== "open" ||
			!session.url ||
			new URL(session.url).origin !== "https://checkout.stripe.com"
		)
			throw new CheckoutError("Checkout is unavailable. Please retry.");
		const selected = tiers.find((t) => t.id === input.tier)!;
		if (p.tierType !== selected.id || p.participantLimit !== selected.limit) {
			// A second live session is safe only after Stripe confirms expiration.
			const expired = await client.checkout.sessions.expire(session.id);
			if (
				expired.livemode !== false ||
				expired.id !== session.id ||
				expired.status !== "expired"
			)
				throw new CheckoutError("Your previous checkout is still active.");
			await fail(p);
			continue;
		}
		return session.url;
	}
	throw new CheckoutError("Checkout changed. Please check your tier and retry.");
}

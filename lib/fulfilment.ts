import "server-only";
import type Stripe from "stripe";
import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { payments, projects } from "@/db/schema";
import { matches } from "./checkout";

// Both the signed webhook and the authenticated return path can request
// reconciliation. Neither source supplies authoritative payment details.
export async function reconcile(stripe: Stripe, reference: string, asyncFailure = false) {
	if (!reference.startsWith("cs_test_")) return;
	const [payment] = await db
		.select()
		.from(payments)
		.where(eq(payments.paymentReference, reference))
		.limit(1);
	if (!payment || payment.status !== "pending") return;
	const session = await stripe.checkout.sessions.retrieve(reference, {
		expand: ["line_items", "payment_intent"],
	});
	if (session.id !== reference || !matches(session, payment))
		throw Error("Checkout verification failed");
	const intent = session.payment_intent;
	const item = session.line_items?.data[0];
	const paid = session.status === "complete" && session.payment_status === "paid";
	const failed =
		session.payment_status === "unpaid" &&
		(session.status === "expired" || (session.status === "complete" && asyncFailure));
	if (!paid && !failed) return;
	if (
		paid &&
		(!intent ||
			typeof intent === "string" ||
			intent.livemode !== false ||
			intent.status !== "succeeded" ||
			intent.amount !== payment.amount ||
			intent.amount_received !== payment.amount ||
			intent.currency !== "gbp" ||
			!item ||
			session.line_items?.has_more !== false ||
			session.line_items.data.length !== 1 ||
			item.quantity !== 1 ||
			item.amount_total !== payment.amount ||
			item.currency !== "gbp" ||
			item.price?.unit_amount !== payment.amount ||
			item.price.currency !== "gbp" ||
			item.price.type !== "one_time")
	)
		throw Error("Payment verification failed");

	await db.transaction(async (tx) => {
		const [project] = await tx
			.select()
			.from(projects)
			.where(eq(projects.id, payment.projectId))
			.for("update");
		const [locked] = await tx
			.select()
			.from(payments)
			.where(and(eq(payments.id, payment.id), eq(payments.paymentReference, reference)))
			.for("update");
		if (!locked || locked.status !== "pending") return;
		if (!project || locked.projectId !== project.id || !matches(session, locked))
			throw Error("Purchase changed");
		if (failed) {
			await tx.update(payments).set({ status: "failed" }).where(eq(payments.id, locked.id));
			return;
		}
		if (project.status !== "draft" || project.paymentStatus !== "unpaid")
			throw Error("Project no longer eligible");
		await tx
			.update(payments)
			.set({ status: "completed", completedAt: new Date() })
			.where(eq(payments.id, locked.id));
		await tx
			.update(projects)
			.set({
				paymentStatus: "paid",
				tierType: locked.tierType,
				participantLimit: locked.participantLimit,
			})
			.where(eq(projects.id, project.id));
	});
}

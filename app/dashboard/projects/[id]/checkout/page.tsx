import Link from "next/link";
import { redirect } from "next/navigation";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { payments } from "@/db/schema";
import { requireOwnedProject } from "@/lib/access";
import { testStripe } from "@/lib/stripe";
import { reconcile } from "@/lib/fulfilment";
import Pending from "./Pending";

export const metadata = { title: "Payment status · Optivect" };

export default async function CheckoutReturn({
	params,
	searchParams,
}: {
	params: Promise<{ id: string }>;
	searchParams: Promise<{ attempt?: string | string[] }>;
}) {
	const project = await requireOwnedProject((await params).id);
	const base = "/dashboard/projects/" + project.id;
	const attempt = z.uuid().safeParse((await searchParams).attempt);
	if (!attempt.success) redirect(base);
	const filter = and(
		eq(payments.projectId, project.id),
		eq(payments.type, "purchase"),
		eq(payments.id, attempt.data),
	);
	const [payment] = await db.select().from(payments).where(filter);
	if (!payment) redirect(base);
	let status = payment.status;
	if (status === "pending" && payment.paymentReference) {
		try {
			await reconcile(testStripe().client, payment.paymentReference);
		} catch {
			// A transient failure must leave the project locked. Stripe also retries webhook delivery.
		}
		const [current] = await db
			.select({ status: payments.status })
			.from(payments)
			.where(filter);
		status = current.status;
	}
	if (status === "completed") redirect(base + "?checkout=complete");
	const failed = status === "failed";
	return (
		<section className="dashboard-message">
			<Link href="/dashboard">← Projects</Link>
			<h1>{failed ? "Checkout ended" : "Payment pending"}</h1>
			{failed ? (
				<>
					<p>This checkout failed or expired. Your project is still a draft.</p>
					<Link className="action action-primary mt-5" href={base + "/tiers"}>
						Try again →
					</Link>
				</>
			) : (
				<Pending />
			)}
		</section>
	);
}

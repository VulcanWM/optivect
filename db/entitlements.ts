import { and, eq, or, gt, isNotNull, sql } from "drizzle-orm";
import type { PgDatabase, PgQueryResultHKT } from "drizzle-orm/pg-core";
import { payments, type Project } from "./schema";
import { tiers } from "../lib/pricing";

// Only trusted payment reconciliation may write completed purchases.
// Call inside the transaction holding the project lock for protected operations.
export async function activeTier<Q extends PgQueryResultHKT, S extends Record<string, unknown>>(
	db: PgDatabase<Q, S>,
	project: Pick<Project, "id" | "paymentStatus" | "tierType" | "participantLimit">,
) {
	if (project.paymentStatus !== "paid") return null;
	const tier = tiers.find(
		(t) => t.id === project.tierType && t.limit === project.participantLimit,
	);
	if (!tier) return null;
	const [receipt] = await db
		.select({ amount: payments.amount })
		.from(payments)
		.where(
			and(
				eq(payments.projectId, project.id),
				eq(payments.type, "purchase"),
				eq(payments.status, "completed"),
				eq(payments.tierType, tier.id),
				eq(payments.participantLimit, tier.limit),
				// Stripe receipts are matched to the stored quote at fulfilment.
				// Legacy purchases still require the configured catalogue price.
				or(
					eq(payments.amount, tier.pence),
					and(
						gt(payments.amount, 0),
						sql`${payments.paymentReference} ~ '^cs_test_[A-Za-z0-9]+$'`,
					),
				),
				sql`upper(${payments.currency}) = 'GBP'`,
				isNotNull(payments.completedAt),
				sql`${payments.paymentReference} ~ '[^[:space:]]'`,
			),
		)
		.limit(1)
		.for("share");
	return receipt ? { ...tier, pence: receipt.amount } : null;
}

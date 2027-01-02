// Only in-memory PGlite fixtures can simulate a verified provider purchase.
import { randomUUID } from "node:crypto";
import type { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { eq } from "drizzle-orm";
import { projects, payments } from "../db/schema";
import { tiers, type Tier } from "../lib/pricing";

export async function simulatePurchase(client: PGlite, projectId: string, tier: Tier = tiers[0]) {
	return drizzle(client).transaction(async (tx) => {
		const fields = { tierType: tier.id, participantLimit: tier.limit };
		const [payment] = await tx
			.insert(payments)
			.values({
				projectId,
				...fields,
				type: "purchase",
				amount: tier.pence,
				currency: "GBP",
				status: "completed",
				completedAt: new Date(),
				paymentReference: randomUUID(),
			})
			.returning();
		await tx
			.update(projects)
			.set({ ...fields, paymentStatus: "paid" })
			.where(eq(projects.id, projectId));
		return payment;
	});
}

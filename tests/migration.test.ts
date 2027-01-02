import { it, expect } from "vitest";
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { eq } from "drizzle-orm";

import { simulatePurchase } from "./purchase";
import { randomUUID } from "node:crypto";
import { users, projects, allocations, payments } from "../db/schema";
import { insertSubmission } from "../db/submissions";
import { confirmedAllocation } from "../db/optimiser";
import { allocate } from "../lib/optimisation";

it("applies migrations in memory, enforces project isolation, constraints and submission limits", async () => {
	const client = new PGlite();

	try {
		const db = drizzle(client);
		await migrate(db, { migrationsFolder: "./drizzle" });

		const [user] = await db
			.insert(users)
			.values({ email: "test@example.invalid" })
			.returning();

		const project = { userId: user.id, name: "Example" };
		const [a, b] = await db.insert(projects).values([project, project]).returning();

		expect(a.activities).toEqual([]);
		expect(a.status).toBe("draft");

		await expect(
			db
				.insert(projects)
				.values({ ...project, minimumPreferences: 2, maximumPreferences: 1 }),
		).rejects.toMatchObject({ cause: { code: "23514" } });

		const activity = { id: randomUUID(), name: "Music", capacity: 25 };
		const submit = () =>
			insertSubmission(db, a.id, { preferences: [activity.id] }, randomUUID(), {
				style: { fonts: [], maxRadius: 0 },
				limits: { short: 5, long: 10 },
			});

		await expect(submit()).rejects.toThrow(/not accepting/);

		await db
			.update(projects)
			.set({
				activities: [activity],
				maximumPreferences: 1,
				status: "collecting",
			})
			.where(eq(projects.id, a.id));

		await expect(submit()).rejects.toThrow(/not accepting/);
		await simulatePurchase(client, a.id);
		const participants = [];
		for (let i = 0; i < 25; i++) participants.push(await submit());
		await expect(submit()).rejects.toThrow(/limit reached/);

		const snapshot = {
			activities: [activity],
			preferences: Object.fromEntries(participants.map(({ id }) => [id, [activity.id]])),
		};

		const result = allocate(
			[activity.id],
			[25],
			Object.fromEntries(participants.map(({ id }) => [id, [0]])),
		);
		const [saved] = await db
			.insert(allocations)
			.values(confirmedAllocation(a.id, snapshot, snapshot, result))
			.returning();

		expect(saved.totalCost).toBe(BigInt(0));

		const select = (id: string) =>
			db
				.update(projects)
				.set({ selectedAllocationId: saved.id })
				.where(eq(projects.id, id));

		await expect(select(b.id)).rejects.toMatchObject({
			cause: { code: "23503" },
		});
		await select(a.id);

		await expect(
			db.insert(payments).values({
				projectId: a.id,
				type: "purchase",
				tierType: "test",
				participantLimit: 1,
				amount: -1,
				currency: "GBP",
				status: "pending",
			}),
		).rejects.toMatchObject({ cause: { code: "23514" } });
	} finally {
		await client.close();
	}
}, 30000);

import { afterAll, beforeAll, beforeEach, expect, it, vi } from "vitest";
import { PGlite } from "@electric-sql/pglite";
import { drizzle } from "drizzle-orm/pglite";
import { migrate } from "drizzle-orm/pglite/migrator";
import { eq } from "drizzle-orm";
import { randomUUID } from "node:crypto";

import { users, projects } from "../db/schema";

const { session } = vi.hoisted(() => ({ session: vi.fn() }));

vi.mock("next/server", () => ({ connection: async () => undefined }));
vi.mock("server-only", () => ({}));
vi.mock("next-auth", () => ({ getServerSession: session }));
vi.mock("next/navigation", () => ({
	redirect: (url: string) => {
		throw new Error("redirect " + url);
	},
	notFound: () => {
		throw new Error("not found");
	},
}));

const client = new PGlite();
const local = drizzle(client);

vi.mock("../db", () => ({ db: local }));

let options: typeof import("../lib/auth").auth;
let access: typeof import("../lib/access");

beforeAll(async () => {
	await migrate(local, { migrationsFolder: "./drizzle" });
	vi.stubEnv("NEXTAUTH_SECRET", randomUUID());
	options = (await import("../lib/auth")).auth;
	access = await import("../lib/access");
}, 30000);

beforeEach(() => session.mockReset());

afterAll(async () => {
	vi.unstubAllEnvs();
	await client.close();
});

function identity(sub: string = randomUUID(), email = sub + "@example.org") {
	return {
		user: { id: sub, emailVerified: null, name: "Google name", email, image: "https://example.org/photo" },
		account: { provider: "google", type: "oauth" as const, providerAccountId: sub },
		profile: { sub, email, email_verified: true },
	};
}

async function login(input = identity()) {
	const callbacks = options.callbacks!;
	expect(await callbacks.signIn!(input)).toBe(true);
	const token = await callbacks.jwt!({ ...input, token: {}, trigger: "signIn" });
	const active = await callbacks.session!({
		session: { user: { id: "" }, expires: "2099-01-01" },
		token,
		user: input.user,
		newSession: undefined,
		trigger: "update",
	});
	return { active, token };
}

it("creates an internal UUID and exposes only the application profile", async () => {
	const input = identity("google-id");
	const { active, token } = await login(input);
	expect(options.providers.map((p) => p.id)).toEqual(["google"]);
	expect(options.session?.strategy).toBe("jwt");
	expect(active.user?.id).toMatch(/^[0-9a-f-]{36}$/);
	expect(active.user).not.toHaveProperty("googleSubject");
	expect(token.sub).toBe(active.user?.id);
	expect(
		await options.callbacks!.jwt!({
			token,
			trigger: "update",
			session: { user: { id: "forged" } },
			user: input.user,
			account: null,
		}),
	).toEqual(token);
});

it("preserves edited profile fields and maps a changed Google email by subject", async () => {
	const first = await login(identity("returning"));
	await local
		.update(users)
		.set({ name: "Edited", image: null })
		.where(eq(users.googleSubject, "returning"));
	const next = await login(identity("returning", "changed@example.org"));
	expect(next.active.user).toMatchObject({
		id: first.active.user?.id,
		name: "Edited",
		image: null,
	});
});

it("concurrent first logins resolve to one UUID", async () => {
	const logins = await Promise.all(Array.from({ length: 6 }, () => login(identity("race"))));
	expect(new Set(logins.map((l) => l.active.user?.id)).size).toBe(1);
	expect(
		await local.select().from(users).where(eq(users.googleSubject, "race")),
	).toHaveLength(1);
});

it("refuses to link another subject or a legacy account by email", async () => {
	await local.insert(users).values({ email: "Legacy@example.org" });
	await login(identity("owner"));
	for (const email of ["legacy@example.org", "OWNER@example.org"]) {
		expect(await options.callbacks!.signIn!(identity("other", email))).toBe(false);
	}
});

it("rejects unverified, missing, inconsistent and non-Google identities before insertion", async () => {
	const good = identity("invalid");
	for (const bad of [
		{ profile: undefined },
		{ profile: { ...good.profile, email_verified: false } },
		{ profile: { ...good.profile, sub: "mismatch" } },
		{ profile: { ...good.profile, email: "" } },
		{ account: { ...good.account, provider: "other" } },
	]) {
		expect(await options.callbacks!.signIn!({ ...good, ...bad })).toBe(false);
	}
	expect(
		await local.select().from(users).where(eq(users.googleSubject, "invalid")),
	).toHaveLength(0);
});

it("denies a session after the user has been removed", async () => {
	const input = identity("removed");
	const { token } = await login(input);
	await local.delete(users).where(eq(users.googleSubject, "removed"));
	await expect(
		options.callbacks!.session!({
			token,
			user: input.user,
			session: { user: { id: "" }, expires: "" },
			trigger: "update",
			newSession: undefined,
		}),
	).rejects.toThrow(/no longer linked/);
});

it("unauthenticated requests cannot reach organiser operations", async () => {
	session.mockResolvedValue(null);
	await expect(access.requireOrganiser()).rejects.toThrow(/redirect .*signin/);
	await expect(access.requireOwnedProject(randomUUID())).rejects.toThrow(/redirect .*signin/);
});

it("scopes project reads and writes to the authenticated UUID", async () => {
	const owner = await login(identity("organiser"));
	const stranger = await login(identity("outsider"));
	const [row] = await local
		.insert(projects)
		.values({ name: "Private", userId: owner.active.user!.id })
		.returning();

	session.mockResolvedValue(stranger.active);
	await expect(access.requireOwnedProject(row.id)).rejects.toThrow("not found");
	await expect(access.requireOwnedProject("bad-id")).rejects.toThrow("not found");
	const changed = await local
		.update(projects)
		.set({ name: "Wrong" })
		.where(await access.ownedProjectFilter(row.id))
		.returning();
	expect(changed).toHaveLength(0);

	session.mockResolvedValue(owner.active);
	expect(await access.requireOwnedProject(row.id)).toMatchObject({ name: "Private" });
});

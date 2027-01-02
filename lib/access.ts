import "server-only";

import { cache } from "react";
import { getServerSession } from "next-auth";
import { connection } from "next/server";
import { redirect, notFound } from "next/navigation";
import { and, eq, isNull } from "drizzle-orm";
import { z } from "zod";

import { auth } from "./auth";
import { db } from "@/db";
import { projects } from "@/db/schema";

export const signInUrl = "/api/auth/signin?callbackUrl=%2Fdashboard";

export const currentOrganiser = cache(async () => {
	await connection();

	if (!auth.secret) return null;

	const session = await getServerSession(auth);

	return session?.user?.id ? session.user : null;
});

export async function requireOrganiser() {
	const user = await currentOrganiser();

	if (!user) redirect(signInUrl);

	return user;
}

// Use the predicate in the same SQL statement as any update or delete.
export async function ownedProjectFilter(projectId: string) {
	const user = await requireOrganiser();

	if (!z.uuid().safeParse(projectId).success) notFound();

	return and(
		eq(projects.id, projectId),
		eq(projects.userId, user.id),
		isNull(projects.deletedAt),
	);
}

export async function requireOwnedProject(projectId: string) {
	const filter = await ownedProjectFilter(projectId);
	const [project] = await db.select().from(projects).where(filter).limit(1);

	if (!project) notFound();

	return project;
}

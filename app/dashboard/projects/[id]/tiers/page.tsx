import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { payments } from "@/db/schema";
import { db } from "@/db";
import Link from "next/link";
import { redirect } from "next/navigation";
import { requireOwnedProject } from "@/lib/access";
import { configured, totalPlaces } from "@/lib/lifecycle";
import TierSelector from "./TierSelector";

export const metadata = { title: "Choose a project tier · Optivect" };

export default async function ProjectTiers({
	params,
	searchParams,
}: {
	params: Promise<{ id: string }>;
	searchParams: Promise<{ cancelled?: string | string[] }>;
}) {
	const project = await requireOwnedProject((await params).id);
	const base = "/dashboard/projects/" + project.id;
	if (project.status !== "draft" || project.paymentStatus !== "unpaid") redirect(base);
	if (!configured(project) || !project.expectedParticipants) redirect(base + "/edit");
	const attempt = z.uuid().safeParse((await searchParams).cancelled);
	const [pending] = await db
		.select({ id: payments.id, tier: payments.tierType, pence: payments.amount })
		.from(payments)
		.where(
			and(
				eq(payments.projectId, project.id),
				eq(payments.type, "purchase"),
				eq(payments.status, "pending"),
			),
		)
		.limit(1);
	const cancelled = !!pending && attempt.success && pending.id === attempt.data;
	return (
		<section className="py-7">
			<div className="mb-9 flex flex-wrap items-center justify-between gap-3">
				<Link href="/dashboard">← Projects</Link>
				<Link href={base + "/edit"}>Edit draft ↗</Link>
			</div>
			<div className="mb-7 flex flex-wrap items-end justify-between gap-4">
				<div className="min-w-0">
					<div className="eyebrow wrap-anywhere">{project.name}</div>
					<h1 className="mt-4 text-register narrow:text-[38px]">
						Choose a project tier
					</h1>
				</div>
				<div className="border-l border-rule pl-4">
					<strong className="font-display text-3xl font-normal">
						{project.expectedParticipants.toLocaleString("en-GB")}
					</strong>
					<div className="register-label">Expected participants</div>
				</div>
			</div>
			<TierSelector
				projectId={project.id}
				cancelled={cancelled}
				quote={pending ? { tier: pending.tier, pence: pending.pence } : undefined}
				expected={project.expectedParticipants}
				capacity={totalPlaces(project)}
			/>
		</section>
	);
}

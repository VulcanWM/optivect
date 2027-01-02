import { FormLink } from "@/app/participant/Links";
import Link from "next/link";
import { requireOwnedProject } from "@/lib/access";
import { db } from "@/db";
import { activeTier } from "@/db/entitlements";
import { configured, transitions, previousStage, totalPlaces } from "@/lib/lifecycle";
import { ProjectAction } from "./StageAction";
import { stages } from "../../register";

import { count, eq } from "drizzle-orm";
import { formSubmissions } from "@/db/schema";

const forward = {
	collecting: [
		"Open submissions",
		"Participants can submit until the purchased limit is reached. Configuration will be locked.",
	],
	closed: [
		"Close submissions",
		"New responses will stop immediately. Existing submissions and preferences will be kept.",
	],
	allocated: [
		"Run optimisation",
		"This selects an allocation using the current capacities and preferences. Responses stay intact and results remain private.",
	],
	published: [
		"Publish results",
		"Participants with a results link will be able to see their own assignment. Submissions stay closed.",
	],
};
const backward = {
	draft: [
		"Return to draft",
		"The form will stop accepting responses. You can edit the full configuration again. Your purchase and participant allowance stay with this project.",
	],
	collecting: [
		"Reopen submissions",
		"The form will reopen. All existing responses count towards your original limit. No more responses can be accepted at the limit.",
	],
	closed: [
		"Discard allocation",
		"The selected assignments and statistics will be permanently deleted. All responses and preferences will remain. Submissions stay closed and you can optimise again.",
	],
	allocated: [
		"Unpublish results",
		"Participant access to results will stop immediately. Some participants may already have seen their results. The allocation and statistics will be kept for republication.",
	],
};

export const metadata = { title: "Project · Optivect" };

export default async function Project({
	params,
	searchParams,
}: {
	params: Promise<{ id: string }>;
	searchParams: Promise<{ checkout?: string }>;
}) {
	const { id } = await params;
	const project = await requireOwnedProject(id);

	const tier = await activeTier(db, project);
	const confirmed = tier && (await searchParams).checkout === "complete";
	const to = transitions[project.status];

	const back = previousStage[project.status];
	const [usage] = await db
		.select({ total: count() })
		.from(formSubmissions)
		.where(eq(formSubmissions.projectId, id));
	const props = { id, revision: project.draftRevision };
	const canOpen = tier && configured(project) && totalPlaces(project) >= tier.limit;
	return (
		<section key={project.draftRevision} className="dashboard-message max-w-2xl">
			<Link href="/dashboard">← Projects</Link>
			<h1>{project.name.trim() || "Untitled project"}</h1>
			{confirmed && (
				<p role="status" className="mb-3 font-semibold">
					Test payment confirmed.{" "}
					{project.status === "draft" && "Your project is still a draft."}
				</p>
			)}
			<p className="register-label">{stages[project.status].label}</p>
			{project.status === "draft" && (
				<Link
					className="action action-primary mt-5"
					href={`/dashboard/projects/${project.id}/edit`}
				>
					Continue draft →
				</Link>
			)}
			{project.status === "draft" &&
				project.paymentStatus === "unpaid" &&
				configured(project) && (
					<Link
						className="action action-outline mt-5 ml-3"
						href={`/dashboard/projects/${project.id}/tiers`}
					>
						Choose a tier →
					</Link>
				)}
			<section className="mt-8 border-t border-rule pt-5">
				<h2 className="font-display text-3xl">Participant form</h2>
				<p className="mt-3">
					{tier ? tier.name + " · " : ""}
					{usage.total} {tier ? "of " + tier.limit : ""} submissions
				</p>
				{tier && (
					<progress
						className="mt-2 h-2 w-full accent-forest"
						aria-label="Submission progress"
						value={usage.total}
						max={tier.limit}
					/>
				)}
				{tier && (
					<Link
						href={"/dashboard/projects/" + project.id + "/submissions"}
						className="action action-outline mt-4"
					>
						View submissions →
					</Link>
				)}
				<FormLink
					id={project.id}
					open={
						!!tier &&
						project.status === "collecting" &&
						usage.total < tier.limit &&
						configured(project)
					}
				/>
			</section>
			{tier && (
				<>
					{(to === "collecting" || back === "collecting") && !canOpen && (
						<p className="mt-3 text-rust">
							Opening requires a complete configuration with at least {tier.limit}{" "}
							activity places.
						</p>
					)}
					{to &&
						(to !== "collecting" || canOpen) &&
						(to !== "published" || project.selectedAllocationId) &&
						(to !== "allocated" || (configured(project) && usage.total > 0)) && (
							<ProjectAction
								{...props}
								intent="advance"
								to={to}
								label={forward[to][0]}
							>
								<p>{forward[to][1]}</p>
							</ProjectAction>
						)}
					{back &&
						(back !== "draft" || usage.total === 0) &&
						(back !== "collecting" || canOpen) && (
							<ProjectAction
								{...props}
								intent="reverse"
								to={back}
								label={backward[back][0]}
							>
								<p>{backward[back][1]}</p>
							</ProjectAction>
						)}
					{project.status === "closed" && !project.selectedAllocationId && (
						<ProjectAction {...props} intent="capacity" label="Adjust capacities">
							<p>
								Only capacities change. Preferences and responses stay intact.
								Provide at least {usage.total} places for current responses and{" "}
								{tier.limit} to reopen. Enough places alone cannot guarantee a
								feasible allocation.
							</p>
							{project.activities.map((item) => (
								<label
									key={item.id}
									className="flex items-center justify-between gap-4"
								>
									{item.name}
									<input type="hidden" name="activity" value={item.id} />
									<input
										name={item.id}
										className="register-control w-24"
										type="number"
										min="0"
										step="1"
										required
										defaultValue={item.capacity}
									/>
								</label>
							))}
						</ProjectAction>
					)}

					{(project.status === "allocated" || project.status === "published") && (
						<a
							className="mt-5 inline-block underline"
							href={`/dashboard/projects/${project.id}/export`}
						>
							Export results (JSON) ↓
						</a>
					)}
				</>
			)}

			<section className="mt-14 border-t border-rust pt-6 text-rust">
				<h2 className="font-display text-3xl">Danger zone</h2>
				<ProjectAction {...props} intent="delete" label="Delete project">
					<p>
						This permanently deletes the project, all participant responses and all
						allocation results. Form and result links will stop working. Transaction
						records are retained.
					</p>
					<p>
						Deletion does not cancel an outstanding checkout, issue a refund or
						transfer a purchased allowance to another project.
					</p>
					<label className="block">
						Type <strong className="whitespace-pre-wrap">{project.name}</strong>{" "}
						exactly to confirm.
						<textarea
							name="name"
							rows={1}
							required={!!project.name}
							className="register-control mt-2 block w-full"
						/>
					</label>
				</ProjectAction>
			</section>
		</section>
	);
}

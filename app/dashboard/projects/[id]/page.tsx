import Link from "next/link";
import { requireOwnedProject } from "@/lib/access";
import { stages } from "../../register";

export const metadata = { title: "Project · Optivect" };

export default async function Project({ params }: { params: Promise<{ id: string }> }) {
	const { id } = await params;
	const project = await requireOwnedProject(id);

	return (
		<section className="dashboard-message">
			<Link href="/dashboard">← Projects</Link>
			<h1>{project.name.trim() || "Untitled project"}</h1>
			<p className="register-label">{stages[project.status].label}</p>
			{project.status === "draft" && (
				<Link
					className="action action-primary mt-5"
					href={`/dashboard/projects/${project.id}/edit`}
				>
					Continue draft →
				</Link>
			)}
			<p>The project workspace isn’t available yet.</p>
		</section>
	);
}

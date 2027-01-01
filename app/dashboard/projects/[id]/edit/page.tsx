import { notFound } from "next/navigation";
import { requireOwnedProject } from "../../../../../lib/access";
import Wizard from "../../_wizard/Wizard";
import { resume } from "../../_wizard/model";

export const metadata = { title: "Edit draft · Optivect" };
export default async function Edit({ params }: { params: Promise<{ id: string }> }) {
	const project = await requireOwnedProject((await params).id);
	if (project.status !== "draft") notFound();
	return (
		<Wizard
			key={project.id}
			id={project.id}
			revision={project.draftRevision}
			initial={resume(project)}
			start={project.expectedParticipants ? project.draftStep : 1}
		/>
	);
}

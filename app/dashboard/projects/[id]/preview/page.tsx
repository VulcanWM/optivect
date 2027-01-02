import Link from "next/link";
import { requireOwnedProject } from "@/lib/access";
import { publicDraft, displayOrganiser } from "@/lib/publicForm";
import { db } from "@/db";
import { users } from "@/db/schema";
import { eq } from "drizzle-orm";
import { ParticipantForm } from "../../_wizard/Preview";

export default async function Preview({ params }: { params: Promise<{ id: string }> }) {
	const project = await requireOwnedProject((await params).id);
	const [owner] = await db
		.select({ name: users.name })
		.from(users)
		.where(eq(users.id, project.userId));
	return (
		<section className="mx-auto max-w-2xl py-6">
			<Link href={"/dashboard/projects/" + project.id}>← Back to project</Link>
			<h1 className="my-5 border-y border-rule py-4">
				Preview only · No responses will be saved
			</h1>
			<ParticipantForm
				draft={publicDraft(project)}
				organiser={displayOrganiser(owner.name)}
			/>
		</section>
	);
}

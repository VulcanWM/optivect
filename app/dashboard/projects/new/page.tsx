import Link from "next/link";
import { requireOrganiser } from "../../../../lib/access";

export const metadata = { title: "New project · Optivect" };

export default async function NewProject() {
	await requireOrganiser();

	return (
		<section className="dashboard-message">
			<Link href="/dashboard">← Projects</Link>
			<h1>New project</h1>
			<p>Project creation isn’t available yet.</p>
		</section>
	);
}

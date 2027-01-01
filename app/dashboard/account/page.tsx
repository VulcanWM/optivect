import Link from "next/link";
import { requireOrganiser } from "../../../lib/access";
import { SignOut } from "../SignOut";

export const metadata = { title: "Account settings · Optivect" };

export default async function Account() {
	const user = await requireOrganiser();

	return (
		<section className="dashboard-message">
			<Link href="/dashboard">← Projects</Link>
			<h1>Account settings</h1>
			<p>{user.name}</p>
			<p className="mt-2.5">{user.email}</p>
			<SignOut />
		</section>
	);
}

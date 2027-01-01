import { Suspense } from "react";
import Link from "next/link";
import { requireOrganiser } from "@/lib/access";
import { SignOut } from "../SignOut";

export const metadata = { title: "Account settings · Optivect" };

export default function Account() {
	return (
		<section className="dashboard-message">
			<Link href="/dashboard">← Projects</Link>
			<h1>Account settings</h1>
			<Suspense fallback={<p role="status">Loading account…</p>}>
				<AccountDetails />
			</Suspense>
		</section>
	);
}

async function AccountDetails() {
	const user = await requireOrganiser();

	return (
		<>
			<p>{user.name}</p>
			<p className="mt-2.5">{user.email}</p>
			<SignOut />
		</>
	);
}

import { SignOut } from "./SignOut";
import { requireOrganiser } from "../../lib/access";

export const metadata = { title: "Dashboard · Optivect" };

export default async function Dashboard() {
	const user = await requireOrganiser();

	return (
		<main className="landing">
			<header className="measure">
				<span className="wordmark">optivect</span>
				<SignOut />
			</header>

			<section className="measure chapter">
				<div className="kicker">Organiser dashboard</div>
				<h2>Welcome{user.name ? `, ${user.name}` : ""}.</h2>
				<p>Signed in as {user.email}. Your projects will appear here.</p>
			</section>
		</main>
	);
}

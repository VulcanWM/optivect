import { PrivateLink } from "@/app/participant/Links";
import { resultFor } from "@/lib/publicForm";

export const metadata = {
	title: "Private results · Optivect",
	referrer: "no-referrer" as const,
	robots: { index: false, follow: false },
};
export default async function Results({ params }: { params: Promise<{ token: string }> }) {
	const { token } = await params;
	const result = await resultFor(token).catch(() => "error" as const);
	return (
		<main className="mx-auto max-w-xl space-y-6 px-6 py-16">
			<p className="font-display text-3xl">optivect</p>
			{result === null ? (
				<h1 className="font-display text-3xl">This results link is unavailable.</h1>
			) : result === "error" ? (
				<p role="alert">
					Results are temporarily unavailable. Keep this link and refresh the page
					shortly.
				</p>
			) : (
				<>
					<PrivateLink />
					{result.activity ? (
						<p>
							Your allocated activity is <strong>{result.activity}</strong>.
						</p>
					) : (
						<p>
							Allocation results have not been published yet. Check this link again
							later.
						</p>
					)}
				</>
			)}
		</main>
	);
}

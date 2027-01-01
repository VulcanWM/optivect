"use client";

export default function DashboardError({ retry }: { retry: () => void }) {
	return (
		<section className="dashboard-message" role="alert">
			<h2 className="my-4 text-panel">We couldn’t load your dashboard.</h2>
			<p>Please try again in a moment.</p>
			<button
				className="mt-5.5 action action-outline hover:no-underline"
				onClick={() => retry()}
			>
				Try again
			</button>
		</section>
	);
}

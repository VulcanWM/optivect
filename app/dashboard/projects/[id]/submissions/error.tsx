"use client";

export default function ErrorView({ retry }: { retry: () => void }) {
	return (
		<section className="dashboard-message" role="alert">
			<h2 className="mb-5 text-panel">We couldn’t load submissions.</h2>
			<button className="action action-outline" onClick={retry}>
				Try again
			</button>
		</section>
	);
}

import { loadForm } from "@/lib/publicForm";
import LiveForm from "./LiveForm";

export const metadata = {
	title: "Participant form · Optivect",
	robots: { index: false, follow: false },
};
const states = {
	waiting: "This form hasn’t opened yet.",
	unavailable: "This form is unavailable.",
	closed: "Submissions have closed.",
	full: "The participant limit has been reached.",
	error: "We couldn’t load the form. Please try again shortly.",
};
export default async function FormPage({ params }: { params: Promise<{ projectId: string }> }) {
	const { projectId } = await params;
	const form = await loadForm(projectId).catch(() => "error" as const);
	return (
		<main className="mx-auto max-w-2xl sm:py-10">
			{typeof form === "string" ? (
				<div className="space-y-5 px-6 py-16">
					<h1 className="font-display text-4xl">{states[form]}</h1>
					{form === "error" && (
						<a className="underline" href={"/f/" + projectId}>
							Try again
						</a>
					)}
				</div>
			) : (
				<LiveForm id={projectId} {...form} />
			)}
			<footer className="my-6 text-center text-note text-copy">
				Powered by <span className="font-display text-xl">optivect</span>
			</footer>
		</main>
	);
}

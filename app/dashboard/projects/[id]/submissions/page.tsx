import { notFound } from "next/navigation";
import { LifecycleError } from "@/lib/lifecycle";
import { submissionRegister } from "@/lib/submissionRegister";
import Responses from "./Responses";

export const metadata = { title: "Submissions · Optivect" };

export default async function Submissions({ params }: { params: Promise<{ id: string }> }) {
	const { id } = await params;
	const data = await submissionRegister(id).catch((error) => {
		if (error instanceof LifecycleError) notFound();
		throw error;
	});
	return <Responses key={data.revision + ":" + data.total} initial={data} />;
}

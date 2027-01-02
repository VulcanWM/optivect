"use server";
import { revalidatePath } from "next/cache";
import { LifecycleError, removeSubmission } from "@/lib/lifecycle";
import { submissionRegister, type Filters } from "@/lib/submissionRegister";

export async function findResponses(id: string, filters: Filters) {
	return submissionRegister(id, filters);
}

export async function removeResponse(
	id: string,
	revision: string,
	submission: string,
	form: FormData,
) {
	if (form.get("confirm") !== "yes") return "Confirm permanent removal first.";
	try {
		await removeSubmission(id, revision, submission);
	} catch (error) {
		if (error instanceof LifecycleError) return error.message;
		throw error;
	}
	revalidatePath("/dashboard", "layout");
	return "";
}

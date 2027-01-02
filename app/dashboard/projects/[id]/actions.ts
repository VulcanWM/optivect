"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import {
	adjustCapacities,
	deleteProject,
	reverseProject,
	transitionProject,
	LifecycleError,
} from "@/lib/lifecycle";
import { InfeasibleAllocationError } from "@/lib/optimisation";

export async function changeProject(
	id: string,
	revision: string,
	intent: "advance" | "reverse" | "capacity" | "delete",
	_previous: string,
	data: FormData,
) {
	if (!revision || data.get("confirmed") !== "yes") return "Confirm this change first.";
	const to = data.get("to");
	try {
		switch (intent) {
			case "delete":
				await deleteProject(id, revision, data.get("name"));
				break;
			case "capacity":
				await adjustCapacities(
					id,
					revision,
					data.getAll("activity").map((key) => {
						const value = data.get(String(key));
						return {
							id: key,
							capacity:
								typeof value === "string" && /^\d+$/.test(value)
									? Number(value)
									: NaN,
						};
					}),
				);
				break;
			case "reverse":
				await reverseProject(id, to, revision);
				break;
			case "advance":
				await transitionProject(
					id,
					to === "allocated" ? { to, objective: data.get("objective") } : { to },
					revision,
				);
				break;
			default:
				return "Invalid action.";
		}
	} catch (error) {
		if (error instanceof LifecycleError) return error.message;
		if (error instanceof InfeasibleAllocationError)
			return "The submitted preferences do not allow a complete allocation.";
		throw error;
	}
	revalidatePath("/dashboard", "layout");
	if (intent === "delete") redirect("/dashboard");
	return "";
}

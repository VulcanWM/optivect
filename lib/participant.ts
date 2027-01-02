import type { Draft } from "@/app/dashboard/projects/_wizard/model";

export const answerLimits = { short: 200, long: 2000 };

export type ParticipantDraft = Pick<
	Draft,
	"name" | "description" | "theme" | "customFields" | "preference"
> & {
	activities: Pick<Draft["activities"][number], "id" | "name" | "description">[];
};

export function privateToken() {
	const bytes = crypto.getRandomValues(new Uint8Array(32));
	return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

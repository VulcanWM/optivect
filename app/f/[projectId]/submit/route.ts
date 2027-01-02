import { z } from "zod";
import { db } from "@/db";
import { insertSubmission } from "@/db/submissions";
import { fonts, radii } from "@/app/dashboard/projects/_wizard/model";
import { answerLimits } from "@/lib/participant";
import { tokenSchema, tokenHash } from "@/lib/publicForm";

const payload = z.strictObject({
	token: tokenSchema,
	website: z.literal(""),
	preferences: z.array(z.string()),
	customAnswers: z.record(z.string(), z.string()),
});

function failure(error: string, status = 400) {
	return Response.json({ error }, { status });
}

async function readBody(request: Request) {
	const reader = request.body?.getReader();
	if (!reader) return null;
	const decoder = new TextDecoder();
	let total = 0,
		text = "";
	while (true) {
		const { done, value } = await reader.read();
		if (done) break;
		total += value.length;
		if (total > 512 * 1024) {
			await reader.cancel();
			return null;
		}
		text += decoder.decode(value, { stream: true });
	}
	return JSON.parse(text + decoder.decode());
}

export async function POST(
	request: Request,
	{ params }: { params: Promise<{ projectId: string }> },
) {
	const { projectId } = await params;
	if (!z.uuid().safeParse(projectId).success) return failure("Form unavailable.", 404);
	if (
		request.headers.get("sec-fetch-site") === "cross-site" ||
		request.headers.get("content-type")?.split(";")[0] !== "application/json"
	)
		return failure("Please submit from the original form.", 403);
	const parsed = payload.safeParse(await readBody(request).catch(() => null));
	if (!parsed.success)
		return failure("Check your answers and try again. The submission must be under 512 KB.");
	const { token, preferences, customAnswers } = parsed.data;
	try {
		await insertSubmission(db, projectId, { preferences, customAnswers }, tokenHash(token), {
			style: { fonts, maxRadius: radii.Rounded },
			limits: answerLimits,
		});
		return Response.json({ ok: true });
	} catch (error) {
		if (error instanceof z.ZodError)
			return failure(
				error.issues.some((issue) => issue.path[0] === "preferences")
					? "Choose a different listed activity for every rank."
					: "Check required answers and character limits. The questions may have changed.",
			);
		if (error instanceof Error) {
			if (error.message === "Participant limit reached")
				return failure("All places have been taken.", 409);
			if (error.message === "Project is not accepting submissions")
				return failure("This form is no longer accepting responses.", 409);
			if (error.message === "Submission already recorded")
				return Response.json({ ok: true, alreadySaved: true });
		}
		return failure(
			"We couldn’t confirm your submission. Please retry here with the same answers.",
			503,
		);
	}
}

import { submissionCsv } from "@/lib/submissionRegister";
import { LifecycleError } from "@/lib/lifecycle";

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
	const { id } = await params;
	try {
		return new Response(await submissionCsv(id), {
			headers: {
				"Content-Type": "text/csv; charset=utf-8",
				"Content-Disposition": 'attachment; filename="responses-' + id + '.csv"',
				"Cache-Control": "private, no-store",
				"X-Content-Type-Options": "nosniff",
			},
		});
	} catch (error) {
		if (error instanceof LifecycleError) return new Response(null, { status: 404 });
		throw error;
	}
}

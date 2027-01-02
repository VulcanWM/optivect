import { exportResults, LifecycleError } from "@/lib/lifecycle";

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
	const { id } = await params;
	try {
		const results = await exportResults(id);
		return Response.json(results, {
			headers: {
				"Cache-Control": "private, no-store",
				"Content-Disposition":
					'attachment; filename="optivect-' + results.projectId + '.json"',
			},
		});
	} catch (error) {
		if (error instanceof LifecycleError) return new Response(null, { status: 404 });
		throw error;
	}
}

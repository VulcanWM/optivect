import NextAuth from "next-auth";
import type { NextRequest } from "next/server";
import { auth } from "@/lib/auth";

const nextAuth = NextAuth(auth);

async function handler(
	request: NextRequest,
	context: { params: Promise<{ nextauth: string[] }> },
) {
	if (!auth.secret || !process.env.GOOGLE_CLIENT_ID || !process.env.GOOGLE_CLIENT_SECRET) {
		return new Response("Sign-in is not configured. Please try again later.", {
			status: 503,
			headers: { "Cache-Control": "no-store" },
		});
	}

	return nextAuth(request, context);
}

export { handler as GET, handler as POST };

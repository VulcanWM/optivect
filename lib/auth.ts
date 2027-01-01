import type { NextAuthOptions } from "next-auth";
import GoogleProvider from "next-auth/providers/google";
import { and, eq } from "drizzle-orm";
import { z } from "zod";

import { db } from "../db";
import { users } from "../db/schema";

const claims = z.object({
	sub: z.string().min(1).max(255),
	email: z.email().toLowerCase(),
	email_verified: z.literal(true),
});

export const auth = {
	secret: process.env.NEXTAUTH_SECRET,
	session: { strategy: "jwt", maxAge: 24 * 60 * 60 },

	providers: [
		GoogleProvider({
			clientId: process.env.GOOGLE_CLIENT_ID as string,
			clientSecret: process.env.GOOGLE_CLIENT_SECRET as string,
		}),
	],

	callbacks: {
		async signIn({ account, profile, user }) {
			const verified = claims.safeParse(profile);

			if (
				account?.provider !== "google" ||
				!verified.success ||
				verified.data.sub !== account.providerAccountId
			)
				return false;

			const { sub, email } = verified.data;

			try {
				// A competing insert can win either unique key. Only the same
				// Google subject may recover that row, never an email match.
				const [created] = await db
					.insert(users)
					.values({
						googleSubject: sub,
						email,
						name: user.name,
						image: user.image,
					})
					.onConflictDoNothing()
					.returning({ id: users.id });

				let organiser = created;

				if (!organiser) {
					[organiser] = await db
						.select({ id: users.id })
						.from(users)
						.where(eq(users.googleSubject, sub))
						.limit(1);
				}

				if (!organiser) return false;

				// NextAuth v4 passes this same user to jwt on initial sign-in.
				user.id = organiser.id;
				return true;
			} catch {
				// NextAuth puts thrown sign-in messages into redirect URLs.
				console.error("Could not resolve Google organiser identity.");
				return false;
			}
		},

		jwt({ token, user, account }) {
			if (user && account) {
				return { sub: user.id, googleSubject: account.providerAccountId };
			}

			// Ignore client-provided session updates.
			return token;
		},

		async session({ session, token }) {
			if (
				!z.uuid().safeParse(token.sub).success ||
				typeof token.googleSubject !== "string"
			) {
				throw new Error("Invalid organiser session");
			}

			const [organiser] = await db
				.select({
					id: users.id,
					email: users.email,
					name: users.name,
					image: users.image,
				})
				.from(users)
				.where(
					and(eq(users.id, token.sub!), eq(users.googleSubject, token.googleSubject)),
				)
				.limit(1);

			if (!organiser) throw new Error("Organiser no longer linked");

			return { ...session, user: organiser };
		},
	},
} satisfies NextAuthOptions;

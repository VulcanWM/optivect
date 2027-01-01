"use client";

import { signOut } from "next-auth/react";

export function SignOut() {
	return (
		<button
			type="button"
			className="mt-5.5 action action-outline hover:no-underline"
			onClick={() => signOut({ callbackUrl: "/" })}
		>
			Sign out
		</button>
	);
}

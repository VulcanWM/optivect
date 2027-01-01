"use client";

import { signOut } from "next-auth/react";

export function SignOut() {
	return (
		<button
			type="button"
			className="outline"
			onClick={() => signOut({ callbackUrl: "/" })}
		>
			Sign out
		</button>
	);
}

import { Suspense, type ReactNode } from "react";
import Link from "next/link";

import { requireOrganiser } from "../../lib/access";
import Loading from "./loading";

function Logo() {
	return (
		<div className="wordmark text-[33px] mobile:gap-1.25 narrow:text-[26px] narrow:gap-1">
			<svg
				className="mt-1 w-9.75 mobile:w-7.75 narrow:w-7.25"
				viewBox="0 0 44 44"
				aria-hidden="true"
			>
				{[0, 36, 72].map((a) => (
					<ellipse
						key={a}
						cx="22"
						cy="22"
						rx="10"
						ry="20"
						transform={`rotate(${a} 22 22)`}
						fill="none"
						stroke="currentColor"
						strokeWidth="1.65"
					/>
				))}
			</svg>
			optivect
		</div>
	);
}

async function ProtectedArea({ children }: { children: ReactNode }) {
	const user = await requireOrganiser();
	const initials = (user.name?.trim() || user.email || "Organiser")
		.split(/\s+/)
		.slice(0, 2)
		.map((s) => s[0])
		.join("")
		.toUpperCase();

	return (
		<>
			<header className="flex items-center h-20.5 gap-16 border-b border-rule tablet:h-18 tablet:gap-5 mobile:text-note narrow:gap-1.5">
				<Logo />
				<Link
					className="flex items-center self-stretch border-b-2 border-forest font-semibold narrow:hidden"
					href="/dashboard"
				>
					Projects
				</Link>
				<Link
					className="ml-auto flex items-center gap-2.5 narrow:gap-1.5 narrow:text-xs/[1.45]"
					href="/dashboard/account"
				>
					<span
						className="grid size-8.5 place-items-center rounded-full bg-mist font-display text-table leading-[normal] narrow:size-6.75 narrow:text-xs/[normal]"
						aria-hidden="true"
					>
						{initials}
					</span>
					Account settings
				</Link>
			</header>

			{children}
		</>
	);
}

export default function DashboardLayout({ children }: { children: ReactNode }) {
	return (
		<main className="optivect bg-ivory min-h-svh text-control leading-[1.45] tabular-nums **:focus-visible:outline-2 **:focus-visible:outline-offset-2">
			<div className="mx-auto max-w-[1760px] px-gutter compact:px-[4vw] tablet:px-[5vw]">
				<Suspense fallback={<Loading />}>
					<ProtectedArea>{children}</ProtectedArea>
				</Suspense>
			</div>
		</main>
	);
}

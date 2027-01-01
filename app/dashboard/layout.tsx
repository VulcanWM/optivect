import { Suspense, type ReactNode } from "react";
import { requireOrganiser } from "../../lib/access";
import "../landing.css";

async function ProtectedArea({ children }: { children: ReactNode }) {
	await requireOrganiser();

	return children;
}

export default function DashboardLayout({ children }: { children: ReactNode }) {
	return (
		<Suspense fallback={null}>
			<ProtectedArea>{children}</ProtectedArea>
		</Suspense>
	);
}

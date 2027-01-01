import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
	title: "Optivect — Workshop allocation by preference",
	description:
		"Assign people to workshops using ranked choices and available places. Try an interactive example for educational events, summer schools and university societies.",
	icons: { icon: "/mark.svg" },
};
export default function RootLayout({ children }: LayoutProps<"/">) {
	return (
		<html lang="en-GB">
			<body className="bg-ivory font-ui text-ink">{children}</body>
		</html>
	);
}

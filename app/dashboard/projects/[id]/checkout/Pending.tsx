"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";

export default function Pending() {
	const router = useRouter();
	const [attempts, setAttempts] = useState(0);
	useEffect(() => {
		if (attempts >= 6) return;
		const timer = setTimeout(() => {
			setAttempts((n) => n + 1);
			router.refresh();
		}, 5000);
		return () => clearTimeout(timer);
	}, [attempts, router]);
	return (
		<>
			<p role="status">
				We’re waiting for Stripe to confirm your test payment. Please don’t pay again.
				Your draft stays closed to submissions.
			</p>
			<button
				className="action action-outline mt-5"
				onClick={() => {
					setAttempts(0);
					router.refresh();
				}}
			>
				Check payment status
			</button>
		</>
	);
}

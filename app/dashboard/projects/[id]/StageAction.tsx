"use client";
import { useActionState, type ReactNode } from "react";
import { changeProject } from "./actions";
import type { Objective } from "@/lib/optimisation";

const objectives = {
	maximise_first_choice: "Maximise first choices",
	maximise_top_two: "Maximise top two",
	maximise_top_three: "Maximise top three",
	minimise_average_rank: "Minimise average rank",
	minimise_squared_rank: "Minimise squared rank",
} satisfies Record<Objective, string>;

export function ProjectAction({
	id,
	revision,
	intent,
	label,
	to,
	children,
}: {
	id: string;
	revision: string;
	intent: Parameters<typeof changeProject>[2];
	label: string;
	to?: string;
	children: ReactNode;
}) {
	const [error, submit, pending] = useActionState(
		changeProject.bind(null, id, revision, intent),
		"",
	);
	return (
		<details className="mt-5 border-t border-rule pt-4">
			<summary className="cursor-pointer py-2 font-semibold hover:underline">
				{label}
			</summary>
			<form action={submit} className="mt-3 space-y-4">
				<fieldset disabled={pending} className="min-w-0 space-y-4">
					{to && <input type="hidden" name="to" value={to} />}
					{children}
					{intent === "advance" && to === "allocated" && (
						<label className="mb-4 block">
							Optimisation objective
							<select
								name="objective"
								className="register-control ml-3 mobile:ml-0 mobile:block"
							>
								{Object.entries(objectives).map(([key, name]) => (
									<option key={key} value={key}>
										{name}
									</option>
								))}
							</select>
						</label>
					)}

					<label className="flex items-center gap-2">
						<input type="checkbox" name="confirmed" value="yes" required /> I confirm
						this change
					</label>
					<button
						className={
							intent === "delete"
								? "action border border-rust text-rust hover:underline"
								: "action action-primary"
						}
					>
						{pending ? "Working…" : label}
					</button>
				</fieldset>
				{error && (
					<p role="alert" className="text-rust">
						{error}
					</p>
				)}
			</form>
		</details>
	);
}

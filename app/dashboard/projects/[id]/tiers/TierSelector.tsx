"use client";

import { useActionState, useState } from "react";
import { checkout } from "./actions";
import { price, recommendTier, tiers, type TierId } from "@/lib/pricing";

export default function TierSelector({
	projectId,
	cancelled,
	quote,
	expected,
	capacity,
}: {
	projectId: string;
	cancelled: boolean;
	quote?: { tier: string; pence: number };
	expected: number;
	capacity: number;
}) {
	const [error, submit, pending] = useActionState(checkout.bind(null, projectId), "");
	const recommended = recommendTier(expected);
	const [choice, choose] = useState<TierId | undefined>(
		tiers.find((t) => t.id === quote?.tier)?.id,
	);
	const displayPrice = (tier: (typeof tiers)[number]) =>
		price(quote?.tier === tier.id ? quote : tier);
	const selected = tiers.find((t) => t.id === choice && t.limit >= expected) ?? recommended;
	return (
		<form
			action={submit}
			className="grid grid-cols-[minmax(0,1.8fr)_minmax(17rem,1fr)] items-start gap-[6%] border-t border-rule pt-7 stacked:grid-cols-1 stacked:gap-7"
		>
			<fieldset disabled={pending} className="min-w-0">
				<legend className="mb-5 text-table text-copy">
					A one-time purchase for this project. Every tier includes the same features.
					Only the number of accepted submissions changes.
				</legend>
				<div className="register-label flex justify-between border-b border-rule pb-3">
					<span>
						Tier<span className="narrow:hidden"> / submission limit</span>
					</span>
					<span>
						<span className="narrow:hidden">One-time </span>price · GBP
					</span>
				</div>
				{tiers.map((t) => {
					const disabled = t.limit < expected;
					return (
						<label
							key={t.id}
							className={
								"grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-4 border-b border-rule px-4 py-4 narrow:gap-3 narrow:px-2 " +
								(disabled
									? "text-draft cursor-not-allowed"
									: selected === t
										? "bg-mist cursor-pointer"
										: "hover:bg-tint cursor-pointer")
							}
						>
							<input
								type="radio"
								className="size-4 accent-forest"
								name="tier"
								value={t.id}
								disabled={disabled}
								checked={selected === t}
								onChange={() => choose(t.id)}
							/>
							<span>
								<span className="flex flex-wrap items-center gap-x-4">
									<span className="font-display text-[24px] tracking-subhead narrow:text-xl">
										{t.name}
									</span>
									{recommended === t && (
										<span className="font-label text-caption uppercase tracking-label text-lagoon">
											Recommended
										</span>
									)}
								</span>
								<span className="text-note">
									Up to {t.limit.toLocaleString("en-GB")} participants
									{disabled ? " · Below estimate" : ""}
								</span>
							</span>
							<span className="font-display text-data">{displayPrice(t)}</span>
						</label>
					);
				})}
			</fieldset>
			<aside aria-live="polite" className="border-t-2 border-forest bg-tint p-6 narrow:p-4">
				<div className="register-label">Project purchase</div>
				{selected ? (
					<>
						<h2 className="mt-3 flex flex-wrap justify-between gap-2 text-3xl">
							{selected.name}
							<span>{displayPrice(selected)}</span>
						</h2>
						<div className="my-5 border-y border-rule py-4">
							<div className="flex justify-between gap-2">
								<span>Submission limit</span>
								<strong>{selected.limit.toLocaleString("en-GB")}</strong>
							</div>
							<div className="mt-2 flex justify-between gap-2">
								<span>Activity places</span>
								<strong>{capacity.toLocaleString("en-GB")}</strong>
							</div>
						</div>
						{capacity < selected.limit ? (
							<p className="text-rust">
								Add {selected.limit - capacity} more activity{" "}
								{selected.limit - capacity === 1 ? "place" : "places"} before
								opening collection. Capacity must cover the full tier limit.
							</p>
						) : (
							<p>
								Your activities cover this limit. Ranked preferences can still
								prevent a complete allocation.
							</p>
						)}
					</>
				) : (
					<p className="mt-4 text-rust">
						Expected attendance exceeds the largest tier. No available tier covers
						this project.
					</p>
				)}
				<p className="mt-5 border-t border-rule pt-4 text-note">
					Stripe test mode · No real charge. Purchasing a tier won’t open submissions
					automatically.
				</p>
				{cancelled && (
					<p role="status" className="mt-4">
						Checkout cancelled. You can retry or choose another suitable tier.
					</p>
				)}
				{selected && quote?.tier === selected.id && quote.pence !== selected.pence && (
					<p className="mt-3 text-note">
						Your reserved price applies until Checkout expires. Confirm the final
						price on Stripe before paying.
					</p>
				)}
				{error && (
					<p role="alert" className="mt-4 text-rust">
						{error}
					</p>
				)}
				{selected && (
					<button
						disabled={pending}
						type="submit"
						className="action action-primary mt-5 w-full disabled:opacity-60"
					>
						{pending
							? "Opening Stripe…"
							: cancelled
								? "Retry checkout →"
								: "Continue to Stripe →"}
					</button>
				)}
			</aside>
		</form>
	);
}

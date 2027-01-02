"use client";
import { useState, useSyncExternalStore } from "react";

const subscribe = () => () => {};
function useOrigin() {
	return useSyncExternalStore(
		subscribe,
		() => location.origin,
		() => "",
	);
}

export function CopyLink({ url }: { url: string }) {
	const [message, setMessage] = useState("");
	return (
		<div className="space-y-2">
			<input
				aria-label="Link to copy"
				className="register-control w-full min-w-0"
				readOnly
				value={url}
				onFocus={(e) => e.target.select()}
			/>
			<button
				type="button"
				className="action action-outline"
				onClick={async () => {
					try {
						await navigator.clipboard.writeText(url);
						setMessage("Link copied.");
					} catch {
						setMessage("Select the link above and copy it manually.");
					}
				}}
			>
				Copy link
			</button>
			<span role="status" className="ml-3 text-note">
				{message}
			</span>
		</div>
	);
}

export function FormLink({ id, open }: { id: string; open: boolean }) {
	const path = "/f/" + id;
	const origin = useOrigin();
	return (
		<div className="mt-4 space-y-3">
			{open ? (
				<CopyLink url={origin + path} />
			) : (
				<p className="text-copy wrap-anywhere">{origin + path} · Sharing paused</p>
			)}
			<div className="flex flex-wrap gap-4">
				{open && (
					<a
						className="action action-outline"
						href={path}
						target="_blank"
						rel="noreferrer"
					>
						Open form ↗
					</a>
				)}
				<a
					className="action action-outline"
					href={"/dashboard/projects/" + id + "/preview"}
				>
					Preview form
				</a>
			</div>
		</div>
	);
}

export function PrivateLink() {
	const url = useSyncExternalStore(
		subscribe,
		() => location.origin + location.pathname,
		() => "",
	);
	const confirmation = useSyncExternalStore(
		subscribe,
		() => location.hash,
		() => "",
	);
	return (
		<section className="space-y-4 border-b border-rule pb-7">
			{confirmation && (
				<p className="font-semibold" role="status">
					{confirmation === "#original"
						? "Your original response was already saved. Later changes were not submitted."
						: "Your preferences have been received."}
				</p>
			)}
			<h1 className="font-display text-4xl">Your private results link</h1>
			<p>
				Copy this link and keep it somewhere safe. Anyone with it can view your result
				when published. You won’t need an account.
			</p>
			<CopyLink url={url} />
		</section>
	);
}

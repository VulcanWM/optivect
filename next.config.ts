import type { NextConfig } from "next";

const nextConfig: NextConfig = {
	logging: { incomingRequests: { ignore: [/^\/results(?:\/|$)/] } },
	async headers() {
		return [
			{
				source: "/results/:path*",
				headers: [
					{ key: "Referrer-Policy", value: "no-referrer" },
					{ key: "X-Robots-Tag", value: "noindex, nofollow, noarchive" },
					{ key: "Cache-Control", value: "private, no-store" },
				],
			},
		];
	},
	experimental: {
		agentFeedback: true,
	},
	cacheComponents: true,
	partialPrefetching: true,
	turbopack: {
		rules: {
			"*.css": {
				loaders: ["@tailwindcss/turbopack"],
				as: "*.css",
			},
		},
	},
};

export default nextConfig;

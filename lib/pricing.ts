// One GBP purchase per project. Prices and payment amounts are integer pence.
export const tiers = [
	{ id: "small", name: "Small", limit: 25, pence: 499 },
	{ id: "standard", name: "Standard", limit: 100, pence: 999 },
	{ id: "large", name: "Large", limit: 250, pence: 1999 },
	{ id: "professional", name: "Professional", limit: 500, pence: 3499 },
	{ id: "scale", name: "Scale", limit: 1000, pence: 5999 },
] as const satisfies readonly { id: string; name: string; limit: number; pence: number }[];

export type Tier = (typeof tiers)[number];
export type TierId = Tier["id"];

export function recommendTier(expected: number): Tier | undefined {
	if (!Number.isSafeInteger(expected) || expected < 1) return;
	return tiers.find((t) => t.limit >= expected);
}

export function price(tier: { readonly pence: number }) {
	return "£" + Math.floor(tier.pence / 100) + "." + String(tier.pence % 100).padStart(2, "0");
}

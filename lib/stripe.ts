import "server-only";
import Stripe from "stripe";

export class CheckoutError extends Error {}

export function testStripe() {
	const key = process.env.STRIPE_SECRET_KEY;
	const secret = process.env.STRIPE_WEBHOOK_SECRET;
	if (!key?.startsWith("sk_test_") || !secret?.startsWith("whsec_")) {
		throw new CheckoutError("Test checkout is not configured. Your draft is safe.");
	}
	return { client: new Stripe(key, { maxNetworkRetries: 2, timeout: 10000 }), secret };
}

export function checkoutOrigin() {
	const url = URL.parse(process.env.NEXTAUTH_URL ?? "");
	if (
		!url ||
		url.username ||
		url.password ||
		!(
			url.protocol === "https:" ||
			(url.protocol === "http:" &&
				["localhost", "127.0.0.1", "[::1]"].includes(url.hostname))
		)
	) {
		throw new CheckoutError("Check the server’s return URL before using checkout.");
	}
	return url.origin;
}

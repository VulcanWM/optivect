"use server";

import Stripe from "stripe";
import { redirect, unstable_rethrow } from "next/navigation";
import { startCheckout } from "@/lib/checkout";
import { CheckoutError } from "@/lib/stripe";

export async function checkout(projectId: string, _previous: string, form: FormData) {
	let url;
	try {
		url = await startCheckout({ projectId, tier: form.get("tier") });
	} catch (error) {
		unstable_rethrow(error);
		if (error instanceof CheckoutError) return error.message;
		if (error instanceof Stripe.errors.StripeError) {
			console.error("Stripe Checkout failed", {
				type: error.type,
				status: error.statusCode,
				requestId: error.requestId,
			});
			if (error instanceof Stripe.errors.StripeConnectionError)
				return "Couldn’t reach Stripe. Please retry.";
			return "Stripe couldn’t start this test checkout. Your draft remains unpaid.";
		}
		return "Couldn’t start checkout. Please try again.";
	}
	redirect(url);
}

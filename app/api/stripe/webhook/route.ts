import { testStripe } from "@/lib/stripe";
import { reconcile } from "@/lib/fulfilment";

export async function POST(request: Request) {
	const signature = request.headers.get("stripe-signature");
	if (!signature) return new Response(null, { status: 400 });
	let stripe;
	try {
		stripe = testStripe();
	} catch {
		return new Response(null, { status: 503 });
	}
	let event;
	try {
		event = stripe.client.webhooks.constructEvent(
			await request.text(),
			signature,
			stripe.secret,
		);
	} catch {
		return new Response(null, { status: 400 });
	}
	if (event.livemode !== false) return new Response(null, { status: 400 });
	switch (event.type) {
		case "checkout.session.completed":
		case "checkout.session.async_payment_succeeded":
		case "checkout.session.async_payment_failed":
		case "checkout.session.expired": {
			const session = event.data.object;
			if (session.livemode !== false || !session.id.startsWith("cs_test_"))
				return new Response(null, { status: 400 });
			try {
				await reconcile(
					stripe.client,
					session.id,
					event.type === "checkout.session.async_payment_failed",
				);
			} catch {
				return new Response(null, { status: 500 });
			}
		}
	}
	return new Response(null, { status: 200 });
}

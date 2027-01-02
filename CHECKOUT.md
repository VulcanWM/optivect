# Stripe Checkout in test mode

Optivect uses Stripe-hosted, one-time GBP card payments. Keep the secret key and webhook signing secret on the server. Never use a live key or real payment details.

## Local setup

1. Use a development database with the existing migrations through `0002_project_wizard`. Checkout requires no additional migration.
2. Sign in to the [Stripe CLI](https://docs.stripe.com/stripe-cli/use-cli) with `stripe login`. From a terminal run the following and keep it running.

```sh
stripe listen --events checkout.session.completed,checkout.session.expired,checkout.session.async_payment_succeeded,checkout.session.async_payment_failed --forward-to localhost:3000/api/stripe/webhook
```

3. In the ignored `.env.local`, set `STRIPE_SECRET_KEY` to the sandbox secret key starting with `sk_test_`, and `STRIPE_WEBHOOK_SECRET` to the listener's `whsec_` secret. Check that `NEXTAUTH_URL` is the application's origin, such as `http://localhost:3000`. Use the same Stripe sandbox for both secrets. Restart the Next.js server after changes.
4. Run `npm run dev`, sign in, complete an unpaid draft and choose a suitable tier. Cancel, retry, then use a [Stripe test card](https://docs.stripe.com/testing) on the hosted page. Check for a successful webhook delivery. The workspace should show a paid project in draft, with the purchased limit and the original attendance estimate. No participant form should open.
5. Try a declined test payment on another draft. Confirm the project stays unpaid. Run `npm test` for offline verification using PGlite, signed fixture events and mocked Stripe API responses. Generic CLI event fixtures have no matching Optivect purchase and cannot grant access.

## Reconciliation

The project row lock serialises reservations. The payment UUID is the Stripe idempotency key suffix. Pending payments keep their original GBP quote and the unique payment reference stores the Checkout Session ID. A cancelled browser visit can resume the same session. Choosing another tier requires confirmation that the previous session expired. Session lifetime is two hours.

The webhook verifies the raw payload before processing. Both the webhook and the owner's return page retrieve the actual test session with line items and PaymentIntent, then use one transaction to confirm payment and update the project. The redirect itself grants nothing. If Stripe is unavailable, keep the purchase pending and check the delivery log before retrying. Neither the browser nor a manual DB edit should be used to mark an attempt paid.

For hosted testing use HTTPS and the test event destination's signing secret instead of the CLI listener secret. Subscribe to the same four events. See [Checkout fulfilment](https://docs.stripe.com/checkout/fulfillment) and [webhook signatures](https://docs.stripe.com/webhooks/signature).

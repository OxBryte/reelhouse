/**
 * The demo billing buttons (fake a renewal, a declined card) are on in development, and in a
 * production build only when DEMO_TOOLS=1, as the end-to-end tests and a portfolio demo use.
 * They only ever act on demo payments, never Stripe.
 */
export const demoTools = () => process.env.NODE_ENV !== "production" || process.env.DEMO_TOOLS === "1";

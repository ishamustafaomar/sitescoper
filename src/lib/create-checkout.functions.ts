import { safeReturnUrl } from "@/lib/return-url";
// Migrated from supabase/functions/create-checkout (Deno edge function).
import { createServerFn } from "@tanstack/react-start";
import type Stripe from "stripe";
import type { StripeEnv } from "@/lib/stripe-gateway.server";

type Input = { priceId: string; returnUrl: string; environment?: string };

async function resolveOrCreateCustomer(
  stripe: Stripe,
  options: { email?: string; userId: string },
): Promise<string> {
  if (!/^[a-zA-Z0-9_-]+$/.test(options.userId)) throw new Error("Invalid userId");
  const found = await stripe.customers.search({
    query: `metadata['userId']:'${options.userId}'`,
    limit: 1,
  });
  if (found.data.length) return found.data[0].id;
  if (options.email) {
    const existing = await stripe.customers.list({ email: options.email, limit: 1 });
    if (existing.data.length) {
      const customer = existing.data[0];
      if (customer.metadata?.userId !== options.userId) {
        await stripe.customers.update(customer.id, {
          metadata: { ...customer.metadata, userId: options.userId },
        });
      }
      return customer.id;
    }
  }
  const created = await stripe.customers.create({
    ...(options.email && { email: options.email }),
    metadata: { userId: options.userId },
  });
  return created.id;
}

export const createCheckout = createServerFn({ method: "POST" })
  .inputValidator((input: unknown) => {
    const data = (input ?? {}) as Partial<Input>;
    if (!data.priceId || typeof data.priceId !== "string" || !/^[a-zA-Z0-9_-]+$/.test(data.priceId)) {
      throw new Error("Invalid priceId");
    }
    if (!data.returnUrl || typeof data.returnUrl !== "string") {
      throw new Error("Missing returnUrl");
    }
    if (!safeReturnUrl(data.returnUrl)) throw new Error("Invalid returnUrl");
    return data as Input;
  })
  .handler(async ({ data }): Promise<{ clientSecret?: string | null; error?: string }> => {
    const { requireSupabaseAuth, adminClient } = await import("@/lib/supabase.server");
    const { createStripeClient } = await import("@/lib/stripe-gateway.server");
    const { checkoutAttributionMetadata } = await import("@/lib/checkout-attribution");

    const { user } = await requireSupabaseAuth();
    const env: StripeEnv = data.environment === "live" ? "live" : "sandbox";
    const stripe = createStripeClient(env);

    const prices = await stripe.prices.list({ lookup_keys: [data.priceId] });
    if (!prices.data.length) throw new Error("PRICE_NOT_FOUND");
    const stripePrice = prices.data[0];
    const isRecurring = stripePrice.type === "recurring";

    const customerId = await resolveOrCreateCustomer(stripe, {
      email: user.email ?? undefined,
      userId: user.id,
    });

    if (isRecurring) {
      const existingSubs = await stripe.subscriptions.list({
        customer: customerId,
        status: "all",
        limit: 20,
      });
      const blocking = existingSubs.data.find(
        (s) =>
          ["active", "trialing", "past_due"].includes(s.status) &&
          s.items.data.some((it) => it.price.lookup_key === data.priceId),
      );
      if (blocking) return { error: "already_subscribed" };
    }

    const { data: profile } = await adminClient()
      .from("profiles")
      .select("marketing_attribution")
      .eq("user_id", user.id)
      .maybeSingle();
    const metadata = checkoutAttributionMetadata(user.id, user.email, profile?.marketing_attribution);

    let creditPromotionCode: string | null = null;
    if (data.priceId === "pro_monthly") {
      const { data: pass } = await adminClient()
        .from("fix_passes")
        .select("pro_credit_promotion_code_id,pro_credit_customer_id")
        .eq("user_id", user.id)
        .not("pro_credit_promotion_code_id", "is", null)
        .order("pro_credit_created_at", { ascending: false })
        .limit(1)
        .maybeSingle();
      if (pass?.pro_credit_promotion_code_id && pass.pro_credit_customer_id === customerId) {
        const code = await stripe.promotionCodes.retrieve(pass.pro_credit_promotion_code_id);
        const available = code.active && (!code.expires_at || code.expires_at * 1000 > Date.now()) && (!code.max_redemptions || code.times_redeemed < code.max_redemptions);
        const coupon = typeof code.promotion.coupon === "object" && code.promotion.coupon
          ? code.promotion.coupon
          : code.promotion.coupon
            ? await stripe.coupons.retrieve(code.promotion.coupon)
            : null;
        if (available && coupon?.amount_off === 900 && coupon.duration === "once") {
          creditPromotionCode = code.id;
        }
      }
    }

    const session = await stripe.checkout.sessions.create({
      line_items: [{ price: stripePrice.id, quantity: 1 }],
      mode: isRecurring ? "subscription" : "payment",
      ui_mode: "embedded_page" as Stripe.Checkout.SessionCreateParams.UiMode,
      return_url: data.returnUrl,
      customer: customerId,
      metadata,
      ...(creditPromotionCode ? { discounts: [{ promotion_code: creditPromotionCode }] } : { allow_promotion_codes: true }),
      ...(isRecurring && {
        subscription_data: {
          metadata: { userId: user.id },
          // 7-day free trial on every recurring plan. Card is collected up
          // front, so the subscription converts automatically unless the
          // customer cancels — the highest-converting trial shape for a
          // low-ticket self-serve plan.
          trial_period_days: 7,
        },
      }),
    });

    return { clientSecret: session.client_secret };
  });
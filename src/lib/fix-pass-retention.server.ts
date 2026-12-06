import type { SupabaseClient } from "@supabase/supabase-js";
import type { StripeEnv } from "@/lib/stripe-gateway.server";

export type FixPassRetentionRow = {
  id: string;
  user_id: string;
  url: string;
  analysis_id: string | null;
  stripe_session_id: string | null;
  environment: string;
  created_at: string;
  expires_at: string;
  day_25_email_sent_at: string | null;
  pro_credit_promotion_code_id: string | null;
  pro_credit_coupon_id: string | null;
  pro_credit_customer_id: string | null;
  pro_credit_created_at: string | null;
};

export function retentionWindow(expiresAt: string, now = new Date()) {
  const daysLeft = Math.ceil((new Date(expiresAt).getTime() - now.getTime()) / 86_400_000);
  return { daysLeft, expired: daysLeft <= 0, offerVisible: daysLeft <= 5 };
}

export async function ensureFixPassProCredit(
  admin: SupabaseClient,
  pass: FixPassRetentionRow,
  email: string | null | undefined,
) {
  if (pass.pro_credit_promotion_code_id) {
    return { promotionCodeId: pass.pro_credit_promotion_code_id, customerId: pass.pro_credit_customer_id };
  }

  // Claim the row before calling Stripe so a dashboard load and the scheduler
  // do not create two credits for the same pass.
  const claimTime = new Date().toISOString();
  const { data: claimed } = await admin
    .from("fix_passes")
    .update({ pro_credit_created_at: claimTime })
    .eq("id", pass.id)
    .is("pro_credit_created_at", null)
    .select("id")
    .maybeSingle();
  if (!claimed) {
    const { data: current } = await admin
      .from("fix_passes")
      .select("pro_credit_promotion_code_id,pro_credit_customer_id")
      .eq("id", pass.id)
      .single();
    return { promotionCodeId: current?.pro_credit_promotion_code_id ?? null, customerId: current?.pro_credit_customer_id ?? null };
  }

  try {
    const { createStripeClient } = await import("@/lib/stripe-gateway.server");
    const env: StripeEnv = pass.environment === "live" ? "live" : "sandbox";
    const stripe = createStripeClient(env);
    let customerId: string | undefined;
    if (pass.stripe_session_id) {
      const session = await stripe.checkout.sessions.retrieve(pass.stripe_session_id);
      customerId = typeof session.customer === "string" ? session.customer : session.customer?.id;
    }
    if (!customerId) {
      const found = await stripe.customers.search({ query: `metadata['userId']:'${pass.user_id}'`, limit: 1 });
      customerId = found.data[0]?.id;
    }
    if (!customerId) {
      customerId = (await stripe.customers.create({
        ...(email ? { email } : {}),
        metadata: { userId: pass.user_id },
      })).id;
    }

    const coupon = await stripe.coupons.create({
      amount_off: 900,
      currency: "usd",
      duration: "once",
      name: "Fix Pass credit — first month of Pro",
      metadata: { userId: pass.user_id, fixPassId: pass.id },
    });
    const promotionCode = await stripe.promotionCodes.create({
      promotion: { type: "coupon", coupon: coupon.id },
      code: `FIXPASS-${crypto.randomUUID().slice(0, 8).toUpperCase()}`,
      customer: customerId,
      max_redemptions: 1,
      expires_at: Math.floor((Date.now() + 45 * 86_400_000) / 1000),
      metadata: { userId: pass.user_id, fixPassId: pass.id },
    });
    await admin.from("fix_passes").update({
      pro_credit_coupon_id: coupon.id,
      pro_credit_promotion_code_id: promotionCode.id,
      pro_credit_customer_id: customerId,
    }).eq("id", pass.id);
    return { promotionCodeId: promotionCode.id, customerId };
  } catch (error) {
    await admin.from("fix_passes").update({ pro_credit_created_at: null }).eq("id", pass.id);
    throw error;
  }
}

export async function retentionDetails(admin: SupabaseClient, pass: FixPassRetentionRow) {
  let since = pass.created_at;
  if (pass.analysis_id) {
    const { data: original } = await admin
      .from("analysis_history")
      .select("created_at")
      .eq("id", pass.analysis_id)
      .eq("user_id", pass.user_id)
      .maybeSingle();
    if (original?.created_at) since = original.created_at;
  }
  const [{ count }, { data: latest }] = await Promise.all([
    admin.from("monitor_changes").select("id", { count: "exact", head: true })
      .eq("user_id", pass.user_id).gte("created_at", since),
    admin.from("analysis_history").select("id,created_at")
      .eq("user_id", pass.user_id).eq("url", pass.url)
      .order("created_at", { ascending: false }).limit(1).maybeSingle(),
  ]);
  return {
    changeCount: count ?? 0,
    latestReportPath: latest?.id ? `/analysis/${latest.id}` : "/dashboard",
  };
}

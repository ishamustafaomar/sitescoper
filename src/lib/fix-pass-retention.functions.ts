import { createServerFn } from "@tanstack/react-start";

export type FixPassRetentionOffer = {
  expiresAt: string;
  daysLeft: number;
  expired: boolean;
  changeCount: number;
  latestReportPath: string;
};

export const getFixPassRetentionOffer = createServerFn({ method: "GET" }).handler(
  async (): Promise<FixPassRetentionOffer | null> => {
    const { requireSupabaseAuth, adminClient } = await import("@/lib/supabase.server");
    const { user } = await requireSupabaseAuth();
    const admin = adminClient();
    const { data: subscriptions } = await admin
      .from("subscriptions")
      .select("status,current_period_end")
      .eq("user_id", user.id)
      .order("created_at", { ascending: false })
      .limit(10);
    const isPro = (subscriptions ?? []).some((s) => {
      const future = !s.current_period_end || new Date(s.current_period_end).getTime() > Date.now();
      return future && (["active", "trialing", "past_due"].includes(s.status) || s.status === "canceled");
    });
    if (isPro) return null;

    const { data: pass } = await admin
      .from("fix_passes")
      .select("id,user_id,url,analysis_id,stripe_session_id,environment,created_at,expires_at,day_25_email_sent_at,pro_credit_promotion_code_id,pro_credit_coupon_id,pro_credit_customer_id,pro_credit_created_at")
      .eq("user_id", user.id)
      .order("expires_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    if (!pass) return null;
    const { retentionWindow, retentionDetails, ensureFixPassProCredit } = await import("@/lib/fix-pass-retention.server");
    const window = retentionWindow(pass.expires_at);
    if (!window.offerVisible) return null;
    const details = await retentionDetails(admin, pass);
    await ensureFixPassProCredit(admin, pass, user.email);
    return { expiresAt: pass.expires_at, ...window, ...details };
  },
);

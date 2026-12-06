import { useEffect, useState } from "react";
import { useNavigate, useSearchParams } from "@/lib/router-compat";
import { motion } from "framer-motion";
import { CheckCircle2, Loader2, Sparkles } from "lucide-react";
import { AppHeader } from "@/components/AppHeader";
import { Button } from "@/components/ui/button";
import { useSubscription } from "@/hooks/useSubscription";
import { useAuth } from "@/components/AuthProvider";
import { useTranslation } from "react-i18next";
import { trackAdConversion } from "@/lib/ad-conversions";

export default function CheckoutReturn() {
  const { t } = useTranslation();
  const [params] = useSearchParams();
  const sessionId = params.get("session_id");
  const navigate = useNavigate();
  const { user, loading: authLoading } = useAuth();
  const { isPro, refetch } = useSubscription();
  const [waited, setWaited] = useState(0);
  const [fixPassDone, setFixPassDone] = useState(false);

  // A one-time Audit & Fix Pass does not create a subscription, so confirm it
  // explicitly before falling back to waiting for the plan to sync.
  useEffect(() => {
    if (!sessionId || !user || fixPassDone) return;
    let cancelled = false;
    (async () => {
      try {
        const { confirmFixPass } = await import("@/lib/fix-pass.functions");
        const { getStripeEnvironment } = await import("@/lib/stripe");
        const res = await confirmFixPass({ data: { sessionId, environment: getStripeEnvironment() } });
        if (!cancelled && res?.ok) setFixPassDone(true);
      } catch {
        /* not a fix-pass session — the subscription path below handles it */
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [sessionId, user?.id, fixPassDone]);

  useEffect(() => {
    if (fixPassDone && sessionId) {
      void trackAdConversion("fix_pass_purchase", { value: 9, currency: "USD", transaction_id: sessionId }, sessionId);
    }
  }, [fixPassDone, sessionId]);

  useEffect(() => {
    if (isPro && sessionId) {
      void trackAdConversion("pro_subscribe", { value: 19, currency: "USD", transaction_id: sessionId }, sessionId);
    }
  }, [isPro, sessionId]);

  useEffect(() => {
    if (isPro || fixPassDone || waited > 20) return;
    const t = setTimeout(() => {
      refetch();
      setWaited((w) => w + 1);
    }, 1500);
    return () => clearTimeout(t);
  }, [isPro, fixPassDone, waited, refetch]);

  return (
    <div className="min-h-screen bg-background">
      <AppHeader />
      <main className="max-w-xl mx-auto px-4 py-16">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          className="bg-card border border-border rounded-3xl p-8 text-center space-y-5"
        >
          {fixPassDone ? (
            <>
              <div className="inline-flex p-4 rounded-full bg-[hsl(var(--score-good))]/10">
                <CheckCircle2 className="h-10 w-10 text-[hsl(var(--score-good))]" />
              </div>
              <h1 className="font-heading text-3xl font-bold">{t("fixPass.returnTitle")}</h1>
              <p className="text-muted-foreground font-body">{t("fixPass.returnDesc")}</p>
              <div className="flex gap-2 justify-center pt-2">
                <Button onClick={() => navigate("/dashboard")}>{t("checkoutReturn.goDashboard")}</Button>
                <Button variant="outline" onClick={() => navigate("/monitoring")}>
                  {t("fixPass.returnWatch")}
                </Button>
              </div>
            </>
          ) : isPro ? (
            <>
              <div className="inline-flex p-4 rounded-full bg-[hsl(var(--score-good))]/10">
                <CheckCircle2 className="h-10 w-10 text-[hsl(var(--score-good))]" />
              </div>
              <h1 className="font-heading text-3xl font-bold">{t("checkoutReturn.proTitle")}</h1>
              <p className="text-muted-foreground font-body">
                {t("checkoutReturn.proDesc")}
              </p>
              <div className="flex gap-2 justify-center pt-2">
                <Button onClick={() => navigate("/dashboard")}>
                  <Sparkles className="h-4 w-4" /> {t("checkoutReturn.goDashboard")}
                </Button>
                <Button variant="outline" onClick={() => navigate("/account")}>{t("checkoutReturn.manageBilling")}</Button>
              </div>
            </>
          ) : (
            <>
              <Loader2 className="h-10 w-10 animate-spin text-primary mx-auto" />
              <h1 className="font-heading text-2xl font-bold">{t("checkoutReturn.confirming")}</h1>
              <p className="text-sm text-muted-foreground font-body">
                {authLoading || !user
                  ? t("checkoutReturn.signingIn")
                  : t("checkoutReturn.syncing")}
              </p>
              {sessionId && <p className="text-[10px] text-muted-foreground/60 font-mono">{t("checkoutReturn.session", { id: sessionId.slice(0, 24) })}</p>}
              {waited > 10 && (
                <p className="text-xs text-muted-foreground">
                  {t("checkoutReturn.stillSyncing")} <button className="underline" onClick={() => navigate("/account")}>{t("checkoutReturn.visitAccount")}</button>
                </p>
              )}
            </>
          )}
        </motion.div>
      </main>
    </div>
  );
}

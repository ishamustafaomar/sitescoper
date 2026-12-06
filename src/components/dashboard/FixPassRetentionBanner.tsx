import { useEffect, useState } from "react";
import { Link } from "@/lib/router-compat";
import { ArrowRight, Eye } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import { getFixPassRetentionOffer, type FixPassRetentionOffer } from "@/lib/fix-pass-retention.functions";

export function FixPassRetentionBanner() {
  const { t } = useTranslation();
  const [offer, setOffer] = useState<FixPassRetentionOffer | null>(null);
  useEffect(() => {
    let active = true;
    getFixPassRetentionOffer().then((value) => { if (active) setOffer(value); }).catch(() => {});
    return () => { active = false; };
  }, []);
  if (!offer) return null;
  return (
    <section className="border border-primary bg-primary/5 p-5 md:p-6" aria-label={t("dashboard.fixPassOfferTitle")}>
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
        <div className="flex items-start gap-3">
          <Eye className="h-5 w-5 text-primary mt-0.5 shrink-0" />
          <div>
            <h2 className="font-heading font-semibold text-lg">
              {offer.expired ? t("dashboard.fixPassOfferExpired") : t("dashboard.fixPassOfferTitle", { days: offer.daysLeft })}
            </h2>
            <p className="text-sm text-muted-foreground font-body mt-1">
              {t("dashboard.fixPassOfferChanges", { count: offer.changeCount })} {t("dashboard.fixPassOfferCredit")}
            </p>
            <Link to={offer.latestReportPath} className="inline-flex items-center gap-1 text-xs font-body text-primary underline underline-offset-4 mt-2">
              {t("dashboard.fixPassOfferReport")} <ArrowRight className="h-3 w-3" />
            </Link>
          </div>
        </div>
        <Button asChild className="shrink-0">
          <Link to="/pricing?interval=monthly">{t("dashboard.fixPassOfferCta")}</Link>
        </Button>
      </div>
    </section>
  );
}

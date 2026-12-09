import { CheckCircle2, XCircle, Shield, HelpCircle } from "lucide-react";
import { useTranslation } from "react-i18next";

import type { TechSeoCheck } from "@/lib/api";
import { TechSeoCheckElements } from "@/components/TechSeoCheckElements";

interface Props { report?: { score: number; checks: TechSeoCheck[] } | null }

export function TechSeoPanel({ report }: Props) {
  const { t } = useTranslation();
  if (!report || !report.checks?.length) {
    return (
      <div className="rounded-2xl border border-border bg-card p-5">
        <h3 className="font-heading font-semibold text-sm flex items-center gap-2 mb-2">
          <Shield className="h-4 w-4 text-primary" /> {t("techSeo.title")}
        </h3>
        <p className="text-xs text-muted-foreground font-body">{t("techSeo.rescanToPopulate")}</p>
      </div>
    );
  }
  const verified = report.checks.filter((c) => c.status !== "unverified");
  const passed = verified.filter((c) => c.passed).length;
  const total = verified.length;
  const unverifiedCount = report.checks.length - total;
  const score = report.score;
  const scoreColor = score >= 80 ? "text-accent" : score >= 50 ? "text-primary" : "text-destructive";

  return (
    <div className="rounded-2xl border border-border bg-card p-5 space-y-4">
      <div className="flex items-center justify-between">
        <h3 className="font-heading font-semibold text-sm flex items-center gap-2">
          <Shield className="h-4 w-4 text-primary" /> {t("techSeo.healthTitle")}
        </h3>
        <div className="flex items-center gap-3">
          <span className="text-[11px] text-muted-foreground font-body">{passed}/{total} {t("techSeo.passingLabel")}</span>
          <span className={`font-heading font-bold text-xl ${scoreColor}`}>{score}</span>
        </div>
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
        {report.checks.map((c) => {
          const unverified = c.status === "unverified";
          return (
            <details key={c.name} className="group p-2.5 rounded-lg bg-muted/30">
              <summary className="flex items-start gap-2 cursor-pointer list-none">
                {unverified ? (
                  <HelpCircle className="h-4 w-4 text-muted-foreground mt-0.5 shrink-0" />
                ) : c.passed ? (
                  <CheckCircle2 className="h-4 w-4 text-accent mt-0.5 shrink-0" />
                ) : (
                  <XCircle className="h-4 w-4 text-destructive mt-0.5 shrink-0" />
                )}
                <div className="min-w-0">
                  <p className="text-xs font-heading font-medium">{c.name}</p>
                  <p className="text-[11px] text-muted-foreground font-body truncate">
                    {unverified ? t("techSeo.unverified") : c.detail}
                  </p>
                </div>
              </summary>
              <div className="pl-6">
                <TechSeoCheckElements check={c} />
                {c.evidence && (
                  <p className="mt-1.5 text-[10px] text-muted-foreground font-body break-all">{c.evidence}</p>
                )}
              </div>
            </details>
          );
        })}
      </div>
      {unverifiedCount > 0 && (
        <p className="text-[11px] text-muted-foreground font-body">{t("techSeo.unverifiedNote")}</p>
      )}
    </div>
  );
}
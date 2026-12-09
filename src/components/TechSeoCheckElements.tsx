import { useTranslation } from "react-i18next";
import type { TechSeoCheck } from "@/lib/api";

export function TechSeoCheckElements({ check }: { check: TechSeoCheck }) {
  const { t } = useTranslation();
  if (!check.elements?.length) return null;

  const remaining = Math.max(0, (check.elementTotal ?? check.elements.length) - check.elements.length);

  return (
    <div className="mt-2 space-y-1.5">
      <p className="text-[10px] font-heading font-medium uppercase tracking-wider text-muted-foreground">
        {t("techSeo.elementsToReview")}
      </p>
      <ul className="space-y-1.5">
        {check.elements.map((element) => (
          <li key={`${element.kind}-${element.index}`} className="rounded-md border border-border/70 bg-background/60 px-2 py-1.5">
            <span className="block text-[10px] font-heading font-medium text-muted-foreground">
              {element.kind === "metadata"
                ? t("techSeo.currentValue")
                : t(`techSeo.${element.kind}Label`, { number: element.index })}
            </span>
            <span className="block break-all text-[11px] font-body text-foreground">{element.value}</span>
          </li>
        ))}
      </ul>
      {remaining > 0 && (
        <p className="text-[10px] font-body text-muted-foreground">
          {t("techSeo.moreElements", { count: remaining })}
        </p>
      )}
    </div>
  );
}

import { useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "@/lib/router-compat";
import { ArrowRight, Check, Code2, Eye, FileDown, Loader2, Sparkles, Wrench } from "lucide-react";
import { AppHeader } from "@/components/AppHeader";
import { useAuth } from "@/components/AuthProvider";
import { listFixPasses } from "@/lib/fix-pass.functions";
import { CopyBlock, hostOf, jsonLdBlock, metaBlock } from "@/components/FixPassCard";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

type Pass = { url: string; expires_at: string };

function PassTools({ url, expiresAt }: { url: string; expiresAt: string }) {
  const { t, i18n } = useTranslation();
  const host = hostOf(url);
  const title = `${host} — clear value, fast pages`;
  const desc = `What ${host} does, who it is for, and why it is worth a click.`;
  const blocks = useMemo(
    () => ({ meta: metaBlock(url, title, desc), jsonLd: jsonLdBlock(url, title, desc) }),
    [url, title, desc],
  );
  const expiry = new Date(expiresAt).toLocaleDateString(i18n.resolvedLanguage, {
    year: "numeric",
    month: "long",
    day: "numeric",
  });

  return (
    <Card className="p-5 md:p-6 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-heading font-bold text-lg flex items-center gap-2">
          <Wrench className="h-4 w-4 text-primary" />
          {host}
        </h2>
        <span className="text-xs text-muted-foreground font-body">
          {t("fixPassPage.activeUntil", { date: expiry })}
        </span>
      </div>
      <ol className="text-sm font-body space-y-2 list-decimal list-inside text-muted-foreground">
        <li>{t("fixPassPage.step1")}</li>
        <li>{t("fixPassPage.step2")}</li>
        <li>{t("fixPassPage.step3")}</li>
      </ol>
      <CopyBlock label={t("fixPass.metaLabel")} code={blocks.meta} />
      <CopyBlock label={t("fixPass.schemaLabel")} code={blocks.jsonLd} />
      <div className="flex flex-wrap gap-2 pt-1">
        <Button asChild variant="outline" size="sm">
          <Link to="/monitoring"><Eye className="h-3.5 w-3.5" /> {t("fixPassPage.openWatch")}</Link>
        </Button>
        <Button asChild variant="outline" size="sm">
          <Link to="/dashboard"><FileDown className="h-3.5 w-3.5" /> {t("fixPassPage.openReport")}</Link>
        </Button>
      </div>
    </Card>
  );
}

function SalesView() {
  const { t } = useTranslation();
  const benefits = [t("fixPassPage.salesBenefit1"), t("fixPassPage.salesBenefit2"), t("fixPassPage.salesBenefit3")];
  const sample = `<title>Clearer product promise | Your product</title>\n<meta name="description" content="Say what it does, who it helps and why it matters." />`;
  return (
    <div className="space-y-10">
      <header className="max-w-3xl space-y-4">
        <p className="font-body text-xs uppercase tracking-[0.18em] text-primary">{t("fixPass.title")}</p>
        <h1 className="text-4xl md:text-5xl font-heading font-bold text-balance">{t("fixPassPage.salesTitle")}</h1>
        <p className="text-base md:text-lg text-muted-foreground font-body leading-relaxed">{t("fixPassPage.salesSubtitle")}</p>
        <div className="flex flex-wrap items-center gap-4 pt-2">
          <Button asChild size="lg">
            <Link to="/"><Sparkles className="h-4 w-4" /> {t("fixPassPage.salesCta")} <ArrowRight className="h-4 w-4" /></Link>
          </Button>
          <p className="text-xs text-muted-foreground font-body">{t("fixPassPage.salesCtaNote")}</p>
        </div>
      </header>

      <section className="grid md:grid-cols-[240px_1fr] border border-foreground bg-card">
        <div className="p-6 md:p-8 border-b md:border-b-0 md:border-r border-border bg-secondary">
          <p className="font-heading text-5xl">$9</p>
          <p className="text-sm text-muted-foreground font-body mt-1">{t("fixPassPage.salesOneTime")}</p>
        </div>
        <div className="p-6 md:p-8">
          <h2 className="font-heading text-xl font-semibold mb-4">{t("fixPassPage.salesIncludes")}</h2>
          <ul className="grid sm:grid-cols-3 gap-3">
            {benefits.map((benefit) => (
              <li key={benefit} className="flex items-start gap-2 text-sm font-body">
                <Check className="h-4 w-4 text-primary mt-0.5 shrink-0" /> <span>{benefit}</span>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section className="grid lg:grid-cols-2 gap-6 items-start">
        <div className="space-y-4">
          <h2 className="font-heading text-2xl font-semibold">{t("fixPassPage.salesWhoTitle")}</h2>
          <p className="text-sm md:text-base text-muted-foreground font-body leading-relaxed">{t("fixPassPage.salesWhoBody")}</p>
          <p className="border-l-2 border-primary pl-4 text-sm font-body leading-relaxed">{t("fixPassPage.salesCompare")}</p>
        </div>
        <Card className="p-5 md:p-6">
          <h2 className="font-heading font-semibold flex items-center gap-2 mb-3"><Code2 className="h-4 w-4 text-primary" /> {t("fixPassPage.salesSampleTitle")}</h2>
          <p className="text-xs text-muted-foreground font-body mb-3">{t("fixPassPage.salesSampleDesc")}</p>
          <pre className="overflow-x-auto bg-secondary border border-border p-4 text-xs leading-relaxed font-mono"><code>{sample}</code></pre>
        </Card>
      </section>
    </div>
  );
}

export default function FixPass() {
  const { t } = useTranslation();
  const { user, loading: authLoading } = useAuth();
  const [passes, setPasses] = useState<Pass[] | null>(null);
  const [wildcardUrl, setWildcardUrl] = useState("");

  useEffect(() => {
    if (authLoading) return;
    if (!user) {
      setPasses([]);
      return;
    }
    setPasses(null);
    let cancelled = false;
    listFixPasses().then((p) => {
      if (!cancelled) setPasses(p);
    }).catch(() => {
      if (!cancelled) setPasses([]);
    });
    return () => { cancelled = true; };
  }, [user?.id, authLoading]);

  const wildcard = passes?.some((p) => p.url === "*") ?? false;
  const realPasses = (passes ?? []).filter((p) => p.url !== "*");
  const wildcardValid = /^https?:\/\/.+\..+/.test(wildcardUrl.trim());
  const loading = authLoading || (user && passes === null);
  const owner = realPasses.length > 0 || wildcard;

  return (
    <div className="min-h-screen bg-background">
      <AppHeader />
      <main className="max-w-5xl mx-auto px-4 py-10 md:py-14">
        {loading ? (
          <div className="flex justify-center py-20"><Loader2 className="h-6 w-6 animate-spin text-primary" /></div>
        ) : !owner ? (
          <SalesView />
        ) : (
          <div className="max-w-3xl mx-auto space-y-8">
            <header className="space-y-1">
              <h1 className="text-3xl font-heading font-bold">{t("fixPassPage.title")}</h1>
              <p className="text-sm text-muted-foreground font-body">{t("fixPassPage.subtitle")}</p>
            </header>
            <div className="space-y-6">
              {realPasses.map((p) => <PassTools key={p.url} url={p.url} expiresAt={p.expires_at} />)}
              {wildcard && (
                <Card className="p-5 md:p-6 space-y-4">
                  <h2 className="font-heading font-bold text-lg">{t("fixPassPage.wildcardTitle")}</h2>
                  <p className="text-sm text-muted-foreground font-body">{t("fixPassPage.wildcardDesc")}</p>
                  <Input value={wildcardUrl} onChange={(e) => setWildcardUrl(e.target.value)} placeholder="https://example.com" className="font-body" />
                  {wildcardValid && <PassTools url={wildcardUrl.trim()} expiresAt="2099-01-01T00:00:00Z" />}
                </Card>
              )}
            </div>
          </div>
        )}
      </main>
    </div>
  );
}

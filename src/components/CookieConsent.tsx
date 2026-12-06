import { useEffect, useState } from "react";
import { Link } from "@/lib/router-compat";
import { Trans, useTranslation } from "react-i18next";
import { Cookie, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { useLocation } from "@tanstack/react-router";
import { useRef } from "react";
import { needsAnswer, readChoice, saveChoices, onConsentChange } from "@/lib/consent";

export function CookieConsent() {
  const { t } = useTranslation();
  const location = useLocation();
  const panel = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(false);
  const [settings, setSettings] = useState(false);
  const [analytics, setAnalytics] = useState(false);
  const [advertising, setAdvertising] = useState(false);
  const [privacySignal, setPrivacySignal] = useState(false);

  useEffect(() => {
    let active = true;
    const sync = () => {
      void needsAnswer(["analytics", "advertising"]).then(answer => { if (active) setVisible(answer); });
      setAnalytics(readChoice("analytics") === "granted");
      setAdvertising(readChoice("advertising") === "granted");
      setPrivacySignal((navigator as Navigator & { globalPrivacyControl?: boolean }).globalPrivacyControl === true);
    };
    sync();
    const off = onConsentChange(sync);
    const open = () => {
      setAnalytics(readChoice("analytics") === "granted");
      setAdvertising(readChoice("advertising") === "granted");
      setSettings(true);
      setVisible(true);
    };
    window.addEventListener("sitescoper:cookie-settings", open);
    return () => { active = false; off(); window.removeEventListener("sitescoper:cookie-settings", open); };
  }, []);

  const choose = (all: boolean) => {
    saveChoices({ analytics: all ? "granted" : "denied", advertising: all ? "granted" : "denied" });
    setVisible(false);
    setSettings(false);
  };

  useEffect(() => {
    if (!visible) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") { e.preventDefault(); choose(false); } };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [visible]);

  useEffect(() => {
    if (!visible || location.pathname !== "/privacy" || !panel.current) return;
    const element = panel.current;
    const previous = document.body.style.paddingBottom;
    const resize = () => { document.body.style.paddingBottom = `${element.getBoundingClientRect().height + 32}px`; };
    resize();
    const observer = new ResizeObserver(resize);
    observer.observe(element);
    return () => { observer.disconnect(); document.body.style.paddingBottom = previous; };
  }, [visible, settings, location.pathname]);

  return <>
    <div className="border-t border-border bg-background px-4 py-3 text-center">
      <Button variant="link" size="sm" onClick={() => window.dispatchEvent(new Event("sitescoper:cookie-settings"))}>{t("consent.manage")}</Button>
    </div>
    {visible && <div ref={panel} className="fixed bottom-4 left-4 right-4 sm:left-auto sm:right-4 sm:max-w-md z-50" role="dialog" aria-label={t("consent.title")}>
      <div className="bg-card border border-border rounded-lg shadow-lg p-5 space-y-3">
        <div className="flex items-start gap-3">
          <Cookie className="h-4 w-4 text-primary shrink-0 mt-1" />
          <div className="flex-1"><h3 className="font-heading font-semibold text-sm">{t("consent.title")}</h3>
            <p className="text-xs text-muted-foreground font-body mt-1 leading-relaxed"><Trans i18nKey="consent.body" components={{ privacy: <Link to="/privacy" className="underline" /> }} /></p>
          </div>
          <Button size="icon" variant="ghost" className="h-7 w-7 shrink-0" onClick={() => choose(false)} aria-label={t("consent.essential")}><X className="h-4 w-4" /></Button>
        </div>
        {settings ? <div className="space-y-4 text-sm">
          <p>{t("consent.necessary")}</p>
          {privacySignal && <p className="text-xs text-muted-foreground">{t("consent.gpc")}</p>}
          <label className="flex justify-between items-center gap-3">{t("consent.analytics")}<Switch aria-label={t("consent.analytics")} checked={analytics && !privacySignal} disabled={privacySignal} onCheckedChange={setAnalytics} /></label>
          <label className="flex justify-between items-center gap-3">{t("consent.advertising")}<Switch aria-label={t("consent.advertising")} checked={advertising && !privacySignal} disabled={privacySignal} onCheckedChange={setAdvertising} /></label>
          <Button className="w-full" size="sm" onClick={() => { saveChoices({ analytics: analytics ? "granted" : "denied", advertising: advertising ? "granted" : "denied" }); setVisible(false); setSettings(false); }}>{t("consent.save")}</Button>
        </div> : <>
          <div className="flex items-center gap-2 pt-1">
            <Button size="sm" variant="outline" className="flex-1 text-xs" onClick={() => choose(false)}>{t("consent.essential")}</Button>
            <Button size="sm" variant="outline" className="flex-1 text-xs" onClick={() => choose(true)}>{t("consent.accept")}</Button>
          </div>
          <Button variant="link" size="sm" className="text-xs" onClick={() => setSettings(true)}>{t("consent.manage")}</Button>
        </>}
      </div>
    </div>}
  </>;
}
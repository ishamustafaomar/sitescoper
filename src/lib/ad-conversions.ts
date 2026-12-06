import { bootstrapGoogleConsent, permitsOrdinaryAds, updateGoogleAdConsent } from "@/lib/ad-consent";

export type AdConversionName = "audit_completed" | "sign_up" | "fix_pass_purchase" | "pro_subscribe";

let bootstrapped = false;

function ensureBootstrap() {
  if (typeof window === "undefined") return;
  if (!bootstrapped) {
    bootstrapGoogleConsent();
    bootstrapped = true;
  }
}

/** Loads Google's tag only when a real ID is configured and tracking is permitted. */
export async function initGoogleAds(): Promise<void> {
  if (typeof window === "undefined") return;
  ensureBootstrap();
  if (!(await permitsOrdinaryAds())) return;
  updateGoogleAdConsent("granted");
  const id = (import.meta.env.VITE_GOOGLE_ADS_CONVERSION_ID as string | undefined)?.trim();
  if (id) (window as unknown as Record<string, unknown>)[`ga-disable-${id}`] = false;
  if (!id || document.querySelector('script[data-sitescoper-google-ads="true"]')) return;
  window.gtag?.("js", new Date());
  window.gtag?.("config", id, { developer_id: "dZjgwMW" });
  const script = document.createElement("script");
  script.src = `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(id)}`;
  script.defer = true;
  script.dataset.sitescoperGoogleAds = "true";
  document.head.appendChild(script);
}

/** gtag writes the named event into dataLayer; no event is emitted without permission. */
export async function trackAdConversion(
  name: AdConversionName,
  params: { value?: number; currency?: "USD"; transaction_id?: string; method?: string } = {},
  dedupeKey?: string,
): Promise<boolean> {
  if (typeof window === "undefined") return false;
  ensureBootstrap();
  if (!(await permitsOrdinaryAds())) return false;
  updateGoogleAdConsent("granted");
  const storageKey = dedupeKey ? `sitescoper:ad-event:${name}:${dedupeKey}` : null;
  try {
    if (storageKey && localStorage.getItem(storageKey)) return false;
  } catch { /* Best-effort dedupe; the event handler itself remains single-fire. */ }
  window.gtag?.("event", name, params);
  try {
    if (storageKey) localStorage.setItem(storageKey, new Date().toISOString());
  } catch { /* Storage denial must not block the successful outcome. */ }
  return true;
}

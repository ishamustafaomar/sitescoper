// Google advertising permission. The owner chose the no-banner route: ads stay
// off in consent-required or unknown regions, and GPC always blocks them.
export const ADS_CHOICE_KEY = "ads_consent";
const CONSENT_COUNTRIES = new Set([
  "AT", "BE", "BG", "HR", "CY", "CZ", "DK", "EE", "FI", "FR", "DE", "GR", "HU", "IE", "IT",
  "LV", "LT", "LU", "MT", "NL", "PL", "PT", "RO", "SK", "SI", "ES", "SE", "IS", "LI", "NO",
  "GB", "CH", "CA",
]);

declare global {
  interface Window {
    dataLayer: unknown[];
    gtag?: (...args: unknown[]) => void;
  }
}

let regionLookup: Promise<boolean> | undefined;

export function requiresAdConsent(): Promise<boolean> {
  return (regionLookup ??= resolveRegion());
}

async function resolveRegion(): Promise<boolean> {
  try {
    const response = await fetch("/cdn-cgi/trace", { signal: AbortSignal.timeout(2000) });
    if (!response.ok) return true;
    const trace = await response.text();
    const host = trace.match(/^h=(.+)$/m)?.[1]?.trim().toLowerCase();
    const country = trace.match(/^loc=([A-Z0-9]{2})$/m)?.[1];
    if (host !== location.hostname || !country || country === "XX" || country === "T1") return true;
    return CONSENT_COUNTRIES.has(country);
  } catch {
    return true;
  }
}

function currentAdChoice(): string | null {
  if (
    typeof navigator !== "undefined" &&
    (navigator as Navigator & { globalPrivacyControl?: boolean }).globalPrivacyControl === true
  ) return "denied";
  try {
    const choice = localStorage.getItem(ADS_CHOICE_KEY);
    if (choice !== null) return choice;
    return localStorage.getItem("cookie_consent") === "denied" ? "denied" : null;
  } catch {
    return "denied";
  }
}

export function explicitAdAcceptance(): boolean {
  return currentAdChoice() === "granted";
}

export async function permitsOrdinaryAds(): Promise<boolean> {
  const saved = currentAdChoice();
  if (saved !== null) return saved === "granted";
  const required = await requiresAdConsent();
  const latest = currentAdChoice();
  return latest !== null ? latest === "granted" : !required;
}

export function updateGoogleAdConsent(decision: "granted" | "denied"): void {
  if (currentAdChoice() === "denied") decision = "denied";
  if (decision === "denied") window.gtag?.("set", "user_data", null);
  window.gtag?.("consent", "update", {
    ad_storage: decision,
    ad_user_data: decision,
    ad_personalization: decision,
  });
}

export function bootstrapGoogleConsent(): void {
  window.dataLayer = window.dataLayer || [];
  window.gtag = window.gtag || function () { window.dataLayer.push(arguments); };
  const defaultChoice = currentAdChoice() === "denied" ? "denied" : "granted";
  window.gtag("consent", "default", {
    ad_storage: defaultChoice,
    ad_user_data: defaultChoice,
    ad_personalization: defaultChoice,
  });
  window.gtag("consent", "default", {
    ad_storage: "denied",
    ad_user_data: "denied",
    ad_personalization: "denied",
    wait_for_update: 500,
    region: [...CONSENT_COUNTRIES].filter((country) => country !== "CA").concat("CA-QC"),
  });
}

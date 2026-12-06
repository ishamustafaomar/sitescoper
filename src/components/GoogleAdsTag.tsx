import { useEffect } from "react";
import { initGoogleAds } from "@/lib/ad-conversions";
import { onConsentChange, canTrack, applySignals } from "@/lib/consent";
import { captureAdvertisingAttribution } from "@/lib/marketing-attribution";

/** No-op until VITE_GOOGLE_ADS_CONVERSION_ID is supplied; consent is checked first. */
export function GoogleAdsTag() {
  useEffect(() => {
    const sync = () => {
      for (const purpose of ["analytics", "advertising"] as const) {
        void canTrack(purpose).then(allowed => {
          applySignals(purpose, allowed ? "granted" : "denied");
          if (purpose === "advertising") {
            const id = import.meta.env.VITE_GOOGLE_ADS_CONVERSION_ID?.trim();
            if (id) (window as unknown as Record<string, unknown>)[`ga-disable-${id}`] = !allowed;
          }
        });
      }
      void initGoogleAds();
      void captureAdvertisingAttribution(new URL(window.location.href));
    };
    sync();
    return onConsentChange(sync);
  }, []);
  return null;
}

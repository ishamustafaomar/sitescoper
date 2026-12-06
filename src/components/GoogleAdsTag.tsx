import { useEffect } from "react";
import { initGoogleAds } from "@/lib/ad-conversions";

/** No-op until VITE_GOOGLE_ADS_CONVERSION_ID is supplied; consent is checked first. */
export function GoogleAdsTag() {
  useEffect(() => {
    void initGoogleAds();
  }, []);
  return null;
}

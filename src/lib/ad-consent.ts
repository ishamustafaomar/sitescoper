import { applySignals, canTrack, readChoice, isConsentRequiredRegion } from "@/lib/consent";

declare global {
  interface Window {
    dataLayer: unknown[];
    gtag?: (...args: unknown[]) => void;
  }
}

export const requiresAdConsent = isConsentRequiredRegion;
export const explicitAdAcceptance = () => readChoice("advertising") === "granted";
export const permitsOrdinaryAds = () => canTrack("advertising");
export function updateGoogleAdConsent(decision: "granted" | "denied") {
  applySignals("advertising", readChoice("advertising") === "denied" ? "denied" : decision);
}

// Defaults run first in the document head, before any advertising tag.
export function bootstrapGoogleConsent() {
  window.dataLayer = window.dataLayer || [];
  window.gtag = window.gtag || function () { window.dataLayer.push(arguments); };
}
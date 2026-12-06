import { describe, expect, it } from "vitest";
import en from "@/i18n/locales/en.json";
import { retentionWindow } from "@/lib/fix-pass-retention.server";
import { compareReportIssues } from "@/lib/weekly-rescan.server";
import { checkoutAttributionMetadata } from "@/lib/checkout-attribution";
import { landingAttribution } from "@/lib/marketing-attribution";

describe("pre-ads funnel rules", () => {
  it("uses the exact accountless free-tier promise", () => {
    expect(en.hero.freeScansFootnote).toBe("First audit needs no account. Create a free account for 3 audits a month.");
  });

  it("uses one Pro price message", () => {
    expect(en.pricing.proPriceSummary).toBe("Pro: $19/month, or $15/month billed yearly ($180).");
  });

  it("uses the unconditional FAQ refund policy", () => {
    expect(en.pricing.guaranteeBody).toBe("Yes — 30 days, no questions asked. Email us and we refund in full.");
    expect(en.pricing.guaranteeBody).not.toContain("at least three");
  });

  it("opens the retention offer at five days and keeps it after expiry", () => {
    const now = new Date("2026-12-25T12:00:00.000Z");
    expect(retentionWindow("2026-12-30T12:00:00.000Z", now)).toEqual({ daysLeft: 5, expired: false, offerVisible: true });
    expect(retentionWindow("2026-12-31T12:00:00.000Z", now).offerVisible).toBe(false);
    expect(retentionWindow("2026-12-24T12:00:00.000Z", now)).toEqual({ daysLeft: -1, expired: true, offerVisible: true });
  });

  it("compares real weekly issue keys in both directions", () => {
    const previous = [{ name: "SEO", suggestions: [{ title: "Missing description" }, { title: "Slow page" }] }];
    const current = [{ name: "SEO", suggestions: [{ title: "Slow page" }, { title: "Unclear CTA" }] }];
    expect(compareReportIssues(previous, current)).toMatchObject({ newIssueCount: 1, fixedIssueCount: 1, newIssues: ["unclear cta"], fixedIssues: ["missing description"] });
  });

  it("copies the real click ID and account email into checkout metadata", () => {
    const attribution = { ...landingAttribution(new URL("https://sitescoper.com/?utm_source=google"), "", "2026-12-06T12:00:00.000Z"), gclid: "real-click-123" };
    expect(checkoutAttributionMetadata("user-1", "owner@example.com", attribution)).toMatchObject({ userId: "user-1", email: "owner@example.com", gclid: "real-click-123", utm_source: "google" });
  });
});

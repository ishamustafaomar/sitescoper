// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from "vitest";

async function region(country: string, host = location.hostname) {
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: true, text: async () => `h=${host}\nloc=${country}\n` }));
  return import("./consent");
}

beforeEach(() => {
  vi.resetModules();
  vi.unstubAllGlobals();
  vi.stubGlobal("AbortSignal", { timeout: () => undefined });
  localStorage.clear();
  Object.defineProperty(navigator, "globalPrivacyControl", { configurable: true, value: false });
});

describe("regional cookie choices", () => {
  for (const country of ["GB", "DE", "FR", "IE", "NO", "IS", "LI", "CH"]) {
    it(`requires advertising acceptance in ${country}`, async () => {
      const consent = await region(country);
      expect(await consent.needsAnswer(["analytics", "advertising"])).toBe(true);
      expect(await consent.canTrack("advertising")).toBe(false);
      consent.saveChoices({ analytics: "granted" });
      expect(await consent.canTrack("advertising")).toBe(false);
      consent.saveChoices({ advertising: "granted" });
      expect(await consent.canTrack("advertising")).toBe(true);
    });
  }
  for (const country of ["US", "CA", "AU"]) {
    it(`permits tracking without a banner in ${country}`, async () => {
      const consent = await region(country);
      expect(await consent.needsAnswer(["analytics", "advertising"])).toBe(false);
      expect(await consent.canTrack("advertising")).toBe(true);
      consent.saveChoices({ advertising: "denied" });
      expect(await consent.canTrack("advertising")).toBe(false);
    });
  }
  it("requires consent when the region is unknown", async () => {
    const consent = await region("XX");
    expect(await consent.canTrack("advertising")).toBe(false);
    expect(await consent.needsAnswer(["advertising"])).toBe(true);
  });
  it("requires consent when the region lookup fails", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("offline")));
    const consent = await import("./consent");
    expect(await consent.canTrack("advertising")).toBe(false);
  });
  it("rejects a trace returned for a different host", async () => {
    const consent = await region("US", "proxy.example.com");
    expect(await consent.canTrack("advertising")).toBe(false);
  });
  it("GPC overrides acceptance everywhere without asking", async () => {
    const consent = await region("US");
    consent.saveChoices({ advertising: "granted" });
    Object.defineProperty(navigator, "globalPrivacyControl", { configurable: true, value: true });
    expect(await consent.canTrack("advertising")).toBe(false);
    expect(await consent.needsAnswer(["advertising"])).toBe(false);
  });
  it("withdrawal during a pending lookup blocks tracking", async () => {
    let resolve: ((value: unknown) => void) | undefined;
    vi.stubGlobal("fetch", vi.fn(() => new Promise(r => { resolve = r; })));
    const consent = await import("./consent");
    const permission = consent.canTrack("advertising");
    consent.saveChoices({ advertising: "denied" });
    resolve?.({ ok: true, text: async () => `h=${location.hostname}\nloc=US\n` });
    expect(await permission).toBe(false);
  });
});
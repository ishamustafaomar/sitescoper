// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from "vitest";

beforeEach(() => {
  vi.resetModules();
  localStorage.clear();
  vi.stubGlobal("AbortSignal", { timeout: () => undefined });
  vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: true, text: async () => `h=${location.hostname}\nloc=GB\n` }));
  Object.defineProperty(navigator, "globalPrivacyControl", { configurable: true, value: false });
  window.dataLayer = [];
  window.gtag = vi.fn();
});

describe("advertising outcomes require advertising permission", () => {
  for (const name of ["audit_completed", "sign_up", "fix_pass_purchase", "pro_subscribe"] as const) {
    it(`gates ${name} until advertising acceptance and stops after withdrawal`, async () => {
      const { trackAdConversion } = await import("./ad-conversions");
      const { saveChoices } = await import("./consent");
      expect(await trackAdConversion(name)).toBe(false);
      expect(window.gtag).not.toHaveBeenCalledWith("event", name, expect.anything());
      saveChoices({ analytics: "granted" });
      expect(await trackAdConversion(name)).toBe(false);
      saveChoices({ advertising: "granted" });
      const params = name === "fix_pass_purchase" ? { value: 9, currency: "USD" as const } : name === "pro_subscribe" ? { value: 19, currency: "USD" as const } : {};
      expect(await trackAdConversion(name, params)).toBe(true);
      expect(window.gtag).toHaveBeenCalledWith("event", name, params);
      saveChoices({ advertising: "denied" });
      expect(await trackAdConversion(name, params)).toBe(false);
    });
  }
  it("does not replay a blocked outcome when consent is granted", async () => {
    const { trackAdConversion } = await import("./ad-conversions");
    const { saveChoices } = await import("./consent");
    expect(await trackAdConversion("audit_completed")).toBe(false);
    saveChoices({ advertising: "granted" });
    expect(window.gtag).not.toHaveBeenCalledWith("event", "audit_completed", expect.anything());
  });
});
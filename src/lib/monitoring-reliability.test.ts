import type { SupabaseClient } from "@supabase/supabase-js";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  sendFixPassExpiryReminders,
  type FixPassRetentionRow,
} from "./fix-pass-retention.server";
import { runWeeklyRescans } from "./weekly-rescan.server";

afterEach(() => {
  vi.restoreAllMocks();
});

function fixPass(id: string, userId: string): FixPassRetentionRow {
  return {
    id,
    user_id: userId,
    url: "https://example.com",
    analysis_id: null,
    stripe_session_id: "cs_test_123",
    environment: "sandbox",
    created_at: "2026-11-01T00:00:00.000Z",
    expires_at: "2026-12-13T00:00:00.000Z",
    day_25_email_sent_at: null,
    pro_credit_promotion_code_id: null,
    pro_credit_coupon_id: null,
    pro_credit_customer_id: null,
    pro_credit_created_at: null,
  };
}

describe("monitoring job failure isolation", () => {
  it("continues to the next Fix Pass reminder when Stripe fails for one customer", async () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    const markedSent: string[] = [];
    const updates: Array<{ values: Record<string, unknown>; id: string }> = [];
    const admin = {
      auth: {
        admin: {
          getUserById: async (userId: string) => ({
            data: { user: { email: `${userId}@example.com` } },
          }),
        },
      },
      from: (table: string) => {
        expect(table).toBe("fix_passes");
        return {
          update: (values: Record<string, unknown>) => ({
            eq: async (_column: string, id: string) => {
              updates.push({ values, id });
              markedSent.push(id);
              return { error: null };
            },
          }),
        };
      },
    } as unknown as SupabaseClient;
    const sendEmail = vi.fn(async () => ({}));

    const sent = await sendFixPassExpiryReminders({
      admin,
      passes: [fixPass("pass-a", "user-a"), fixPass("pass-b", "user-b")],
      now: new Date("2026-12-08T12:00:00.000Z"),
      sendEmail,
      getDetails: async () => ({ changeCount: 3, latestReportPath: "/analysis/report-b" }),
      ensureCredit: async (_admin, pass) => {
        if (pass.id === "pass-a") throw new Error("Stripe temporarily unavailable");
        return { promotionCodeId: "promo_b", customerId: "customer_b" };
      },
    });

    expect(sent).toBe(1);
    expect(sendEmail).toHaveBeenCalledTimes(1);
    expect(sendEmail).toHaveBeenCalledWith(
      "fix-pass-expiry",
      "user-b@example.com",
      expect.objectContaining({ idempotencyKey: "fix-pass-expiry-pass-b" }),
    );
    expect(markedSent).toEqual(["pass-b"]);
    expect(updates[0]?.values).toEqual({ day_25_email_sent_at: "2026-12-08T12:00:00.000Z" });
  });

  it("records failed attempts so the next run selects a different site", async () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    const now = new Date("2026-12-08T12:00:00.000Z");
    const analysisRows = [
      {
        id: "report-a",
        user_id: "user-a",
        website_id: null,
        url: "https://a.example.com",
        overall_score: 50,
        categories: [],
        created_at: "2026-11-01T00:00:00.000Z",
      },
      {
        id: "report-b",
        user_id: "user-b",
        website_id: null,
        url: "https://b.example.com",
        overall_score: 60,
        categories: [],
        created_at: "2026-11-10T00:00:00.000Z",
      },
    ];
    const settings = new Map(
      analysisRows.map((row) => [row.user_id, {
        user_id: row.user_id,
        weekly_rescan_email_enabled: true,
        last_weekly_rescan_at: null as string | null,
        last_weekly_rescan_attempt_at: null as string | null,
      }]),
    );
    const admin = {
      from: (table: string) => {
        if (table === "analysis_history") {
          return {
            select: () => ({
              order: () => ({ limit: async () => ({ data: analysisRows, error: null }) }),
            }),
          };
        }
        if (table === "monitor_settings") {
          return {
            select: () => ({
              limit: async () => ({ data: [...settings.values()], error: null }),
            }),
            upsert: async (row: { user_id: string; last_weekly_rescan_attempt_at: string }) => {
              const current = settings.get(row.user_id);
              if (current) settings.set(row.user_id, { ...current, ...row });
              return { error: null };
            },
          };
        }
        throw new Error(`Unexpected table: ${table}`);
      },
    } as unknown as SupabaseClient;
    const attemptedUrls: string[] = [];
    const options = {
      admin,
      now,
      cronSecret: "test-secret",
      sendEmail: vi.fn(async () => ({})),
      runAudit: async (url: string) => {
        attemptedUrls.push(url);
        throw new Error("Site blocked the scanner");
      },
    };

    await runWeeklyRescans(options);
    await runWeeklyRescans(options);

    expect(attemptedUrls).toEqual(["https://a.example.com", "https://b.example.com"]);
    expect(settings.get("user-a")?.last_weekly_rescan_attempt_at).toBe(now.toISOString());
    expect(settings.get("user-b")?.last_weekly_rescan_attempt_at).toBe(now.toISOString());
    expect(settings.get("user-a")?.last_weekly_rescan_at).toBeNull();
    expect(settings.get("user-b")?.last_weekly_rescan_at).toBeNull();
  });
});

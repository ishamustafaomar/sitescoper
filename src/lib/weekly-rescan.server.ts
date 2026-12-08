import type { SupabaseClient } from "@supabase/supabase-js";

const WEEK_MS = 7 * 86_400_000;
const MAX_WEEKLY_RESCANS = 1;

type Category = { name?: string; suggestions?: { title?: string }[] };
type AnalysisRow = {
  id: string;
  user_id: string;
  website_id: string | null;
  url: string;
  overall_score: number;
  categories: Category[];
  created_at: string;
};

export function issueKeys(categories: Category[]): Set<string> {
  const keys = new Set<string>();
  for (const category of categories ?? []) {
    for (const suggestion of category.suggestions ?? []) {
      const title = suggestion.title?.trim().toLowerCase();
      if (title) keys.add(`${category.name ?? "general"}:${title}`);
    }
  }
  return keys;
}

export function compareReportIssues(previous: Category[], current: Category[]) {
  const before = issueKeys(previous);
  const after = issueKeys(current);
  const newIssues = [...after].filter((key) => !before.has(key));
  const fixedIssues = [...before].filter((key) => !after.has(key));
  const label = (key: string) => key.split(":").slice(1).join(":");
  return {
    newIssues: newIssues.map(label),
    fixedIssues: fixedIssues.map(label),
    newIssueCount: newIssues.length,
    fixedIssueCount: fixedIssues.length,
  };
}

async function runEngine(url: string, userId: string, cronSecret: string) {
  const base = process.env["SUPABASE_URL"];
  const key = process.env["SUPABASE_PUBLISHABLE_KEY"] || process.env["SUPABASE_ANON_KEY"];
  if (!base || !key) throw new Error("Backend configuration is unavailable");
  const headers = {
    "Content-Type": "application/json",
    apikey: key,
    Authorization: `Bearer ${key}`,
    "x-cron-secret": cronSecret,
    "x-weekly-user-id": userId,
  };
  const scrapeResponse = await fetch(`${base}/functions/v1/scrape-website`, {
    method: "POST", headers, body: JSON.stringify({ url }),
  });
  if (!scrapeResponse.ok) throw new Error(`Weekly scrape failed (${scrapeResponse.status})`);
  const ndjson = await scrapeResponse.text();
  let scraped: any = null;
  for (const line of ndjson.split("\n")) {
    if (!line.trim()) continue;
    const event = JSON.parse(line);
    if (event.type === "error") throw new Error(event.message || "Weekly scrape failed");
    if (event.type === "result") scraped = event.data;
  }
  if (!scraped) throw new Error("Weekly scrape returned no result");
  const analysisResponse = await fetch(`${base}/functions/v1/analyze-website`, {
    method: "POST", headers,
    body: JSON.stringify({
      markdown: scraped.markdown || "", url, images: scraped.images, detectedSections: scraped.detectedSections,
    }),
  });
  const analysisPayload = await analysisResponse.json();
  if (!analysisResponse.ok || !analysisPayload?.success) throw new Error("Weekly analysis failed");
  return { scraped, analysis: analysisPayload.analysis };
}

export async function runWeeklyRescans(options: {
  admin: SupabaseClient;
  now: Date;
  cronSecret: string;
  sendEmail: (template: string, to: string, options: Record<string, any>) => Promise<unknown>;
  runAudit?: typeof runEngine;
}): Promise<number> {
  const { admin, now, cronSecret } = options;
  if (!cronSecret) return 0;
  const [{ data: rows }, { data: settingsRows }] = await Promise.all([
    admin.from("analysis_history")
      .select("id,user_id,website_id,url,overall_score,categories,created_at")
      .order("created_at", { ascending: false }).limit(500),
    admin.from("monitor_settings")
      .select("user_id,weekly_rescan_email_enabled,last_weekly_rescan_at,last_weekly_rescan_attempt_at").limit(1000),
  ]);
  const settings = new Map((settingsRows ?? []).map((row) => [row.user_id, row]));
  const latestByUser = new Map<string, AnalysisRow>();
  for (const row of (rows ?? []) as AnalysisRow[]) {
    if (!latestByUser.has(row.user_id)) latestByUser.set(row.user_id, row);
  }
  const due = [...latestByUser.values()].filter((row) => {
    const userSettings = settings.get(row.user_id);
    const last = userSettings?.last_weekly_rescan_attempt_at ?? userSettings?.last_weekly_rescan_at ?? row.created_at;
    return now.getTime() - new Date(last).getTime() >= WEEK_MS;
  }).sort((a, b) => {
    const aSettings = settings.get(a.user_id);
    const bSettings = settings.get(b.user_id);
    const aLast = aSettings?.last_weekly_rescan_attempt_at ?? aSettings?.last_weekly_rescan_at ?? a.created_at;
    const bLast = bSettings?.last_weekly_rescan_attempt_at ?? bSettings?.last_weekly_rescan_at ?? b.created_at;
    return new Date(aLast).getTime() - new Date(bLast).getTime();
  }).slice(0, MAX_WEEKLY_RESCANS);

  let completed = 0;
  for (const previous of due) {
    try {
      // Record the attempt before scraping. Failures and interruptions then
      // back off for a week instead of monopolizing every subsequent run.
      await admin.from("monitor_settings").upsert({
        user_id: previous.user_id,
        last_weekly_rescan_attempt_at: now.toISOString(),
      }, { onConflict: "user_id" });
      const runAudit = options.runAudit ?? runEngine;
      const { scraped, analysis } = await runAudit(previous.url, previous.user_id, cronSecret);
      const scrapeData = {
        screenshot: scraped.screenshot, metadata: scraped.metadata, links: scraped.links, images: scraped.images,
        image_suggestions: analysis.image_suggestions, site_category: analysis.site_category,
        category_rationale: analysis.category_rationale, benchmark_percentile: analysis.benchmark_percentile,
        benchmark_label: analysis.benchmark_label, peer_examples: analysis.peer_examples,
        action_plan: analysis.action_plan, weekly_rescan: true, previous_analysis_id: previous.id,
      };
      const { data: inserted, error } = await admin.from("analysis_history").insert({
        user_id: previous.user_id, website_id: previous.website_id, url: previous.url,
        overall_score: analysis.overall_score, summary: analysis.summary, categories: analysis.categories,
        scrape_data: scrapeData,
      }).select("id").single();
      if (error) throw error;

      if (previous.website_id) {
        await admin.from("websites").update({ last_score: analysis.overall_score, last_analyzed_at: now.toISOString() }).eq("id", previous.website_id).eq("user_id", previous.user_id);
      } else {
        await admin.from("websites").update({ last_score: analysis.overall_score, last_analyzed_at: now.toISOString() }).eq("url", previous.url).eq("user_id", previous.user_id);
      }
      await admin.from("monitor_settings").upsert({
        user_id: previous.user_id, last_weekly_rescan_at: now.toISOString(), last_weekly_rescan_analysis_id: inserted.id,
      }, { onConflict: "user_id" });

      const userSettings = settings.get(previous.user_id);
      if (userSettings?.weekly_rescan_email_enabled !== false) {
        const { data: authUser } = await admin.auth.admin.getUserById(previous.user_id);
        const email = authUser?.user?.email;
        if (email) {
          const [{ data: subscriptions }, { data: passes }] = await Promise.all([
            admin.from("subscriptions").select("status,current_period_end").eq("user_id", previous.user_id).limit(10),
            admin.from("fix_passes").select("id").eq("user_id", previous.user_id).eq("status", "active").gt("expires_at", now.toISOString()).limit(1),
          ]);
          const fullAccess = (passes ?? []).length > 0 || (subscriptions ?? []).some((s) => {
            const future = !s.current_period_end || new Date(s.current_period_end).getTime() > now.getTime();
            return future && (["active", "trialing", "past_due"].includes(s.status) || s.status === "canceled");
          });
          const comparison = compareReportIssues(previous.categories ?? [], analysis.categories ?? []);
          await options.sendEmail("weekly-rescan-digest", email, {
            templateData: {
              siteUrl: previous.url,
              previousScore: previous.overall_score,
              currentScore: analysis.overall_score,
              ...comparison,
              newIssues: comparison.newIssues.slice(0, 5),
              fixedIssues: comparison.fixedIssues.slice(0, 5),
              fullAccess,
              reportUrl: `https://sitescoper.com/analysis/${inserted.id}`,
            },
            idempotencyKey: `weekly-rescan-${inserted.id}`,
          });
        }
      }
      completed += 1;
    } catch (error) {
      console.error("Weekly rescan failed", previous.user_id, error);
    }
  }
  return completed;
}

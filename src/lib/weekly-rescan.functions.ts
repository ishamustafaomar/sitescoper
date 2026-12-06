import { createServerFn } from "@tanstack/react-start";

export const getWeeklyRescanPreference = createServerFn({ method: "GET" }).handler(async () => {
  const { requireSupabaseAuth, adminClient } = await import("@/lib/supabase.server");
  const { user } = await requireSupabaseAuth();
  const { data } = await adminClient().from("monitor_settings")
    .select("weekly_rescan_email_enabled").eq("user_id", user.id).maybeSingle();
  return { enabled: data?.weekly_rescan_email_enabled ?? true };
});

export const setWeeklyRescanPreference = createServerFn({ method: "POST" })
  .inputValidator((input: { enabled: boolean }) => ({ enabled: !!input.enabled }))
  .handler(async ({ data }) => {
    const { requireSupabaseAuth, adminClient } = await import("@/lib/supabase.server");
    const { user } = await requireSupabaseAuth();
    const { error } = await adminClient().from("monitor_settings").upsert({
      user_id: user.id, weekly_rescan_email_enabled: data.enabled, updated_at: new Date().toISOString(),
    }, { onConflict: "user_id" });
    if (error) throw new Error(error.message);
    return { ok: true };
  });

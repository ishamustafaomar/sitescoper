ALTER TABLE public.monitor_settings
  ADD COLUMN last_weekly_rescan_attempt_at timestamptz;

UPDATE public.monitor_settings
SET last_weekly_rescan_attempt_at = last_weekly_rescan_at
WHERE last_weekly_rescan_at IS NOT NULL;

COMMENT ON COLUMN public.monitor_settings.last_weekly_rescan_attempt_at IS 'Last weekly re-scan attempt, including failed attempts; used for fair scheduling and weekly retry backoff.';
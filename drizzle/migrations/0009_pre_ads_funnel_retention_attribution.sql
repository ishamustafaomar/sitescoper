ALTER TABLE public.analysis_history ADD COLUMN IF NOT EXISTS marketing_attribution jsonb;
ALTER TABLE public.anonymous_audits ADD COLUMN IF NOT EXISTS marketing_attribution jsonb;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS marketing_attribution jsonb;

ALTER TABLE public.fix_passes
  ADD COLUMN IF NOT EXISTS day_25_email_sent_at timestamptz,
  ADD COLUMN IF NOT EXISTS pro_credit_promotion_code_id text,
  ADD COLUMN IF NOT EXISTS pro_credit_coupon_id text,
  ADD COLUMN IF NOT EXISTS pro_credit_customer_id text,
  ADD COLUMN IF NOT EXISTS pro_credit_created_at timestamptz;
CREATE INDEX IF NOT EXISTS fix_passes_day_25_due_idx ON public.fix_passes (expires_at) WHERE day_25_email_sent_at IS NULL;

ALTER TABLE public.monitor_settings
  ADD COLUMN IF NOT EXISTS weekly_rescan_email_enabled boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS last_weekly_rescan_at timestamptz,
  ADD COLUMN IF NOT EXISTS last_weekly_rescan_analysis_id uuid;

CREATE OR REPLACE FUNCTION public.capture_profile_signup_attribution() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE a jsonb;
BEGIN
 SELECT raw_user_meta_data->'marketing_attribution' INTO a FROM auth.users WHERE id = NEW.user_id;
 IF jsonb_typeof(a) = 'object' AND a->>'landing_page' LIKE '/%' AND a->>'landing_page' NOT LIKE '//%' THEN
  NEW.signup_utm_source := left(coalesce(nullif(a->>'utm_source',''),'direct'),200);
  NEW.signup_utm_medium := left(coalesce(nullif(a->>'utm_medium',''),'none'),200);
  NEW.signup_utm_campaign := left(nullif(a->>'utm_campaign',''),200);
  NEW.signup_landing_page := left(split_part(split_part(a->>'landing_page','?',1),'#',1),2048);
  NEW.signup_referrer := left(coalesce(a->>'referrer',''),2048);
  NEW.marketing_attribution := jsonb_build_object(
   'utm_source',left(coalesce(nullif(a->>'utm_source',''),'direct'),200),
   'utm_medium',left(coalesce(nullif(a->>'utm_medium',''),'none'),200),
   'utm_campaign',left(nullif(a->>'utm_campaign',''),200),
   'utm_term',left(nullif(a->>'utm_term',''),200),
   'utm_content',left(nullif(a->>'utm_content',''),200),
   'gclid',left(nullif(a->>'gclid',''),200),
   'gbraid',left(nullif(a->>'gbraid',''),200),
   'wbraid',left(nullif(a->>'wbraid',''),200),
   'landing_page',left(split_part(split_part(a->>'landing_page','?',1),'#',1),2048),
   'referrer',left(coalesce(a->>'referrer',''),2048),
   'captured_at',a->>'captured_at'
  );
 END IF;
 RETURN NEW;
END; $$;

CREATE OR REPLACE FUNCTION public.record_signup_attribution(a jsonb) RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE n integer;
BEGIN
 IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Unauthorized'; END IF;
 IF jsonb_typeof(a) <> 'object' OR a->>'landing_page' IS NULL OR a->>'landing_page' NOT LIKE '/%' OR a->>'landing_page' LIKE '//%' THEN RAISE EXCEPTION 'Invalid attribution'; END IF;
 UPDATE public.profiles p SET
  signup_utm_source=left(coalesce(nullif(a->>'utm_source',''),'direct'),200),
  signup_utm_medium=left(coalesce(nullif(a->>'utm_medium',''),'none'),200),
  signup_utm_campaign=left(nullif(a->>'utm_campaign',''),200),
  signup_landing_page=left(split_part(split_part(a->>'landing_page','?',1),'#',1),2048),
  signup_referrer=left(coalesce(a->>'referrer',''),2048),
  marketing_attribution=jsonb_build_object(
   'utm_source',left(coalesce(nullif(a->>'utm_source',''),'direct'),200),
   'utm_medium',left(coalesce(nullif(a->>'utm_medium',''),'none'),200),
   'utm_campaign',left(nullif(a->>'utm_campaign',''),200),
   'utm_term',left(nullif(a->>'utm_term',''),200),
   'utm_content',left(nullif(a->>'utm_content',''),200),
   'gclid',left(nullif(a->>'gclid',''),200),
   'gbraid',left(nullif(a->>'gbraid',''),200),
   'wbraid',left(nullif(a->>'wbraid',''),200),
   'landing_page',left(split_part(split_part(a->>'landing_page','?',1),'#',1),2048),
   'referrer',left(coalesce(a->>'referrer',''),2048),
   'captured_at',a->>'captured_at'
  )
 WHERE p.user_id=auth.uid() AND p.signup_utm_source IS NULL AND p.created_at >= now()-interval '24 hours' AND p.created_at >= (a->>'captured_at')::timestamptz - interval '5 minutes';
 GET DIAGNOSTICS n = ROW_COUNT;
 RETURN n > 0;
END; $$;
REVOKE ALL ON FUNCTION public.record_signup_attribution(jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.record_signup_attribution(jsonb) TO authenticated;

CREATE OR REPLACE FUNCTION public.claim_anonymous_audit(p_session_id text)
 RETURNS SETOF analysis_history LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_user uuid := auth.uid();
BEGIN
 IF v_user IS NULL OR p_session_id IS NULL OR length(p_session_id) < 8 THEN RETURN; END IF;
 DELETE FROM public.anonymous_audits WHERE expires_at < now() AND claimed_by IS NULL;
 RETURN QUERY
 WITH src AS (
  SELECT * FROM public.anonymous_audits
  WHERE session_id = p_session_id AND claimed_by IS NULL AND expires_at > now()
  ORDER BY created_at DESC LIMIT 3
 ), ins AS (
  INSERT INTO public.analysis_history (user_id,url,overall_score,summary,categories,scrape_data,custom_instructions,marketing_attribution)
  SELECT v_user,src.url,src.overall_score,src.summary,src.categories,src.scrape_data,src.custom_instructions,src.marketing_attribution FROM src RETURNING *
 ), mark AS (
  UPDATE public.anonymous_audits a SET claimed_by=v_user,claimed_at=now() WHERE a.id IN (SELECT id FROM src) RETURNING a.id
 )
 SELECT * FROM ins;
END; $$;
REVOKE ALL ON FUNCTION public.claim_anonymous_audit(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.claim_anonymous_audit(text) TO authenticated;
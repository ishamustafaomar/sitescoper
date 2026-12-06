import { z } from 'zod';
import { permitsOrdinaryAds } from '@/lib/ad-consent';

export const ATTRIBUTION_KEY = 'sitescoper:marketing-landing:v1';
export const SESSION_KEY = 'sitescoper:marketing-session:v1';
export const VISITS_KEY = 'sitescoper:marketing-paths:v1';
const optionalParam = z.string().max(200).nullable().default(null);
export const attributionSchema = z.object({
  utm_source: z.string().min(1).max(200),
  utm_medium: z.string().min(1).max(200),
  utm_campaign: z.string().max(200).nullable(),
  utm_term: optionalParam,
  utm_content: optionalParam,
  gclid: optionalParam,
  gbraid: optionalParam,
  wbraid: optionalParam,
  landing_page: z.string().min(1).max(2048).refine(p => p.startsWith('/') && !p.startsWith('//') && !/[?#]/.test(p)),
  referrer: z.string().max(2048),
  captured_at: z.string().datetime(),
});
export type MarketingAttribution = z.infer<typeof attributionSchema>;
export const visitSchema = attributionSchema.pick({ utm_source: true, utm_medium: true, utm_campaign: true, referrer: true }).extend({
  path: attributionSchema.shape.landing_page,
  session_id: z.string().uuid(),
});

export function safeReferrer(raw: string): string {
  try {
    const url = new URL(raw);
    return ['http:', 'https:'].includes(url.protocol) ? `${url.origin}${url.pathname}`.slice(0, 2048) : '';
  } catch { return ''; }
}

export function landingAttribution(url: URL, referrer: string, now: string): MarketingAttribution {
  return {
    utm_source: url.searchParams.get('utm_source')?.trim().slice(0, 200) || 'direct',
    utm_medium: url.searchParams.get('utm_medium')?.trim().slice(0, 200) || 'none',
    utm_campaign: url.searchParams.get('utm_campaign')?.trim().slice(0, 200) || null,
    utm_term: url.searchParams.get('utm_term')?.trim().slice(0, 200) || null,
    utm_content: url.searchParams.get('utm_content')?.trim().slice(0, 200) || null,
    gclid: null,
    gbraid: null,
    wbraid: null,
    landing_page: url.pathname.slice(0, 2048),
    referrer: safeReferrer(referrer),
    captured_at: now,
  };
}

export function visitAttribution(url: URL, stored: MarketingAttribution) {
  return {
    utm_source: url.searchParams.get('utm_source')?.trim().slice(0, 200) || stored.utm_source,
    utm_medium: url.searchParams.get('utm_medium')?.trim().slice(0, 200) || stored.utm_medium,
    utm_campaign: url.searchParams.get('utm_campaign')?.trim().slice(0, 200) || stored.utm_campaign,
  };
}

export function mergeAdvertisingAttribution(stored: MarketingAttribution, url: URL): MarketingAttribution {
  const next = { ...stored };
  for (const key of ['gclid', 'gbraid', 'wbraid'] as const) {
    const value = url.searchParams.get(key)?.trim().slice(0, 200) || null;
    if (!next[key] && value) next[key] = value;
  }
  return next;
}

export function stripAdvertisingAttribution(stored: MarketingAttribution): MarketingAttribution {
  return { ...stored, gclid: null, gbraid: null, wbraid: null };
}

let fallbackLanding: MarketingAttribution | undefined;
let fallbackSession: string | undefined;
const fallbackPaths = new Set<string>();

function persistLanding(value: MarketingAttribution) {
  fallbackLanding = value;
  try { localStorage.setItem(ATTRIBUTION_KEY, JSON.stringify(value)); } catch { /* Best effort. */ }
}

export function readLandingAttribution(): MarketingAttribution {
  try {
    const raw = localStorage.getItem(ATTRIBUTION_KEY);
    if (raw) {
      const parsed = attributionSchema.safeParse(JSON.parse(raw));
      if (parsed.success) {
        fallbackLanding = parsed.data;
        return parsed.data;
      }
    }
  } catch { /* Storage denial must not block the app. */ }
  fallbackLanding ??= landingAttribution(new URL(window.location.href), document.referrer, new Date().toISOString());
  persistLanding(fallbackLanding);
  return fallbackLanding;
}

/** Captures only first-landing ad IDs, only where ordinary ad measurement is permitted. */
export async function captureAdvertisingAttribution(url: URL): Promise<MarketingAttribution> {
  const stored = readLandingAttribution();
  const permitted = await permitsOrdinaryAds();
  const latest = readLandingAttribution();
  const next = permitted ? mergeAdvertisingAttribution(latest, url) : stripAdvertisingAttribution(latest);
  if (JSON.stringify(next) !== JSON.stringify(stored) || !permitted) persistLanding(next);
  return next;
}

/** A random identifier expires after 30 minutes of inactivity; no device characteristics are collected. */
export function marketingSession(): string {
  const now = Date.now();
  try {
    const raw = JSON.parse(localStorage.getItem(SESSION_KEY) || 'null');
    const active = raw && z.string().uuid().safeParse(raw.id).success && now - raw.last_seen < 30 * 60 * 1000;
    const id: string = active ? raw.id : crypto.randomUUID();
    localStorage.setItem(SESSION_KEY, JSON.stringify({ id, last_seen: now }));
    return id;
  } catch {
    fallbackSession ??= crypto.randomUUID();
    return fallbackSession;
  }
}

export function reserveVisit(sessionId: string, path: string): boolean {
  const key = `${sessionId}:${path}`;
  if (fallbackPaths.has(key)) return false;
  try {
    const data = JSON.parse(localStorage.getItem(VISITS_KEY) || 'null');
    const paths: string[] = data?.session_id === sessionId && Array.isArray(data.paths) ? data.paths : [];
    if (paths.includes(path)) return false;
    localStorage.setItem(VISITS_KEY, JSON.stringify({ session_id: sessionId, paths: [...paths, path] }));
  } catch { /* In-memory dedupe remains available. */ }
  fallbackPaths.add(key);
  return true;
}

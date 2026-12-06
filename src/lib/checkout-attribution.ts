import { attributionSchema } from "@/lib/marketing-attribution";

/** Only bounded acquisition fields and the account email enter Stripe metadata. */
export function checkoutAttributionMetadata(
  userId: string,
  email: string | null | undefined,
  attribution: unknown,
): Record<string, string> {
  const parsed = attributionSchema.safeParse(attribution);
  const a = parsed.success ? parsed.data : null;
  return {
    userId,
    ...(email ? { email: email.slice(0, 320) } : {}),
    ...(a?.gclid ? { gclid: a.gclid } : {}),
    ...(a?.gbraid ? { gbraid: a.gbraid } : {}),
    ...(a?.wbraid ? { wbraid: a.wbraid } : {}),
    ...(a?.utm_source ? { utm_source: a.utm_source } : {}),
    ...(a?.utm_medium ? { utm_medium: a.utm_medium } : {}),
    ...(a?.utm_campaign ? { utm_campaign: a.utm_campaign } : {}),
    ...(a?.utm_term ? { utm_term: a.utm_term } : {}),
    ...(a?.utm_content ? { utm_content: a.utm_content } : {}),
  };
}

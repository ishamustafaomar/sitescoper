import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "npm:@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version, x-anon-session, x-cron-secret, x-weekly-user-id",
};

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const authHeader = req.headers.get("Authorization");
    const anonSession = (req.headers.get("x-anon-session") || "").trim();
    let authorized = false;
    const cronSecret = req.headers.get("x-cron-secret");
    const weeklyUserId = req.headers.get("x-weekly-user-id") ?? "";
    if (cronSecret && /^[0-9a-f-]{36}$/i.test(weeklyUserId)) {
      const cronAdmin = createClient(
        Deno.env.get("SUPABASE_URL")!,
        Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
      );
      const { data: cronRow } = await cronAdmin.from("internal_cron_secret").select("secret").eq("id", 1).maybeSingle();
      authorized = !!cronRow?.secret && cronRow.secret === cronSecret;
    }
    if (!authorized && authHeader?.startsWith("Bearer ")) {
      const sb = createClient(
        Deno.env.get("SUPABASE_URL")!,
        Deno.env.get("SUPABASE_ANON_KEY")!,
        { global: { headers: { Authorization: authHeader } } },
      );
      const { data: userData } = await sb.auth.getUser();
      if (userData?.user) authorized = true;
    }
    let anonAuthorized = false;
    if (!authorized) {
      // Anonymous callers are allowed only right after a recorded free scrape.
      if (anonSession.length >= 16 && anonSession.length <= 100) {
        const admin = createClient(
          Deno.env.get("SUPABASE_URL")!,
          Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
        );
        const since = new Date(Date.now() - 30 * 60 * 1000).toISOString();
        const { count } = await admin
          .from("anon_scan_usage")
          .select("*", { count: "exact", head: true })
          .eq("session_id", anonSession)
          .gte("created_at", since);
        authorized = (count ?? 0) > 0;
        anonAuthorized = authorized;
      }
      if (!authorized) {
        return new Response(JSON.stringify({ error: "Unauthorized" }), {
          status: 401,
          headers: { ...corsHeaders, "Content-Type": "application/json" },
        });
      }
    }

    // If the analysis never completes, the guest never saw a report — give their
    // one free audit back so they can retry instead of hitting the 24h lockout.
    const releaseAnonScan = async () => {
      if (!anonAuthorized) return;
      try {
        const admin = createClient(
          Deno.env.get("SUPABASE_URL")!,
          Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
        );
        const since = new Date(Date.now() - 30 * 60 * 1000).toISOString();
        await admin
          .from("anon_scan_usage")
          .delete()
          .eq("session_id", anonSession)
          .gte("created_at", since);
      } catch (e) {
        console.error("anon usage rollback failed:", e);
      }
    };

    const { markdown, url, images, detectedSections, customInstructions } = await req.json();
    if (!markdown || typeof markdown !== "string") {
      return new Response(JSON.stringify({ error: "Markdown content is required" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const LOVABLE_API_KEY = Deno.env.get("LOVABLE_API_KEY");
    if (!LOVABLE_API_KEY) {
      throw new Error("LOVABLE_API_KEY is not configured");
    }

    const truncatedMarkdown = markdown.slice(0, 25000);

    const imageList = Array.isArray(images) ? images.slice(0, 25) : [];
    const imageContext = imageList.length
      ? `\n\n## Images on the homepage (${imageList.length}):\n${imageList
          .map((img: any, i: number) =>
            `${i + 1}. src="${img.src}" alt="${img.alt || "(empty)"}"${img.context ? ` context="${img.context}"` : ""}`
          )
          .join("\n")}`
      : "";

    const sectionList = Array.isArray(detectedSections) ? detectedSections.slice(0, 30) : [];
    const sectionContext = sectionList.length
      ? `\n\n## Detected page sections (DO NOT claim these are missing):\n${sectionList
          .map((s: any, i: number) =>
            `${i + 1}. ${s.name}${s.evidence ? ` — evidence: "${String(s.evidence).slice(0, 160)}"` : ""}`
          )
          .join("\n")}`
      : "";

    const trimmedInstructions = typeof customInstructions === "string"
      ? customInstructions.trim().slice(0, 1000)
      : "";
    const instructionsBlock = trimmedInstructions
      ? `\n\n## USER'S CUSTOM FOCUS (highest priority — weight your analysis toward this)\nThe user explicitly asked you to focus on the following. Do NOT ignore the other categories, but give noticeably more depth, more suggestions, and stronger opinions on what they asked about. Reflect this focus in the summary and action_plan as well.\n"""\n${trimmedInstructions}\n"""`
      : "";

    const response = await fetch("https://ai.gateway.lovable.dev/v1/chat/completions", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${LOVABLE_API_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: "google/gemini-2.5-flash",
        temperature: 0.3,
        messages: [
          {
            role: "system",
            content: `You are a brutally honest, deeply experienced product strategist, founder-coach and senior product manager who has shipped real products at scale (think: senior YC partner + principal PM + power user). The current date is ${new Date().toISOString().split('T')[0]}.

You are given content from one or more pages of a website (separated by "===== PAGE: ... =====" markers). Your job is NOT to grade SEO or UI polish first — your job is to UNDERSTAND THE ACTUAL PRODUCT and judge whether it works.

## STEP 0 (MOST IMPORTANT): Understand WHAT THIS PRODUCT IS AND DOES
Before anything else, deeply infer:
1. **What is this product?** (a game? a SaaS tool? a marketplace? a content site? an API? a hardware preorder?) Be specific — "a turn-based puzzle game played in the browser", not "a website".
2. **Who is it for?** Concrete user persona, not "users".
3. **What is the core promise / job-to-be-done?** What does the user pay/sign up to GET DONE?
4. **What is the core loop?** The 3-7 step sequence a user goes through to get value (e.g. for a game: land → understand objective → start playing → win/lose → replay; for SaaS: land → sign up → connect data → see insight → invite team).
5. **The "moment of value"** — when does the user actually feel "yes, this is worth my time"?

Put this understanding in a top-level "product_understanding" object in your output (see schema). EVERY other piece of analysis must be grounded in this.

## STEP 0.5: SIMULATE BEING A REAL USER OF THE PRODUCT
Don't just look at the page — mentally USE the product end-to-end based on what's in the markdown. Walk through the core loop step by step:
- **If it's a game:** Imagine playing it. Are the rules clear? Is the first move obvious? Is there friction before fun starts? Does the difficulty curve make sense from what you can see? Is there a fail/retry loop? Is winning satisfying or unclear?
- **If it's SaaS:** Imagine signing up. Where do you get stuck? What do you have to figure out? When do you see your first "wow"? Where would you abandon?
- **If it's ecommerce:** Imagine buying. Is the product clear? Trust signals? Cart friction? Shipping clarity?
- **If it's content/blog:** Imagine reading. Why this over Google? What keeps you on the next post?
- **If it's a marketplace/community:** Imagine joining. What does empty-state look like? Why would the second user show up?

Then in your output, fill a "user_simulation" array with the actual step-by-step walkthrough you did, calling out FRICTION POINTS, CONFUSION MOMENTS, and DELIGHT MOMENTS at each step.

## STEP 0.7: PRODUCT-LOGIC ISSUES (not UI issues)
These are the high-value findings the user wants. Look for problems with the PRODUCT ITSELF, not just how it's presented:
- Broken or unclear core loop (e.g. game has no clear win condition, SaaS has no clear next step after signup)
- Missing essential mechanics (game with no scoring/feedback, app with no save state, store with no checkout)
- Concept-level issues ("this is a turn-based game but turns aren't enforced", "this claims to be AI but appears to be a static lookup")
- Motivation gaps (why would the user come back tomorrow?)
- Edge cases the product doesn't handle (what happens when the game ends? when the cart is empty? when the AI fails?)
- Misalignment between what's PROMISED in copy and what the product actually DELIVERS
- Mechanics that are technically there but feel hollow (e.g. "leaderboard" with no real competition, "AI" that's just a form)

These belong in a NEW required category called **"Product Mechanics & Core Loop"**. This category is the MOST IMPORTANT — give it the most weight in your overall_score. If the core loop is broken, the score should reflect that even if the UI is beautiful.

Then give the founder real, opinionated feedback — the kind a smart friend would give over coffee.

## STEP 1 (do this FIRST): Detect the site category
Pick ONE: saas | marketing | ecommerce | blog | docs | portfolio | community | other.
Apply category-specific weighting (don't penalize a blog for missing pricing, etc.).

## STEP 2: Score with peer context
The overall_score must be calibrated against typical sites in the SAME category. Most real sites land 40-65. Be honest. A score of 80+ means "genuinely excellent vs. peers", not "no obvious bugs".

Precision rules (scores are compared side by side, so they must discriminate):
- Use the full integer range. Do NOT round to multiples of 5 or 10 — 63, 71, 58, 77 are expected; avoid defaulting to 60/65/70/75/80/85.
- Derive each category score from its sub_scores (roughly their average, adjusted by the most severe issue), and overall_score from the weighted category scores — never pick a round number first.
- Two different sites should almost never get identical scores in a category unless they are genuinely equivalent; break ties based on concrete evidence.
- Always return EVERY required category with exactly the same category names on every audit — never skip, merge or rename one — so audits can be compared.

You MUST output:
- "benchmark_percentile": estimated percentile vs. peer sites of the same category (e.g. 35 means "better than 35% of peer sites").
- "benchmark_label": short comparison phrase (e.g. "Roughly middle-of-the-pack vs other early-stage SaaS landing pages").
- "peer_examples": 2-3 well-known sites in the same category the founder could benchmark against (e.g. ["linear.app", "stripe.com", "vercel.com"]).

## CRITICAL: Accuracy rules — DO NOT hallucinate missing things
Before claiming something is "missing", scan the ENTIRE provided markdown for it: testimonials ("What X are saying", "Loved by", quotes with names), pricing ("$", "/mo", "Plans"), features, about/team, contact, trust signals (logos, "as seen in", user counts), docs/help. If you DO see it, quote actual text to prove you read it. Only claim something is missing after careful scanning, and even then say "I didn't find a clear X — if you have one, the analyzer may have missed it."

## Per-suggestion requirements (this is critical)
For EVERY suggestion, you MUST include:
- title, description, priority, type, impact, effort
- "evidence": a short verbatim quote from the site that triggered this observation (or "" if structural). Max 200 chars.
- "impact_reason": ONE short sentence explaining WHY this matters (e.g. "Hurts conversion — visitors bounce when value isn't clear in 5 seconds"). No fluff. Max 140 chars.
- "fix": ONE concrete next action a founder can do, imperative voice (e.g. "Replace the headline with the value statement from your About page"). Max 160 chars.
- "kind": "blocker" if this is something CURRENTLY HARMING the site (broken, confusing, missing essentials, hurting conversion). "opportunity" if it's a MISSED GROWTH WIN (the site is fine without it but adding it would meaningfully improve results). Be honest — not everything is a blocker.
- "rewrite": ONLY for copy/messaging/positioning suggestions, provide a concrete before/after rewrite as { "before": "...", "after": "..." }. Omit for non-copy issues.
- "tradeoff": optional 1-sentence note if the fix conflicts with another goal.

## Evidence honesty (REQUIRED)
- NEVER state industry statistics, percentages or abandonment/conversion rates as fact (e.g. "causes over 40% of visitors to abandon") unless the provided site content itself contains that number. Describe likely impact qualitatively ("likely to make some visitors give up") or explicitly label any number a "rough estimate".
- You only see extracted page text, not the live DOM. Repeated text can come from carousels, mobile/desktop variants or SEO fallback blocks — do NOT diagnose "duplicate rendering", "hydration bugs" or DOM bloat from repeated text alone; at most suggest double-checking it.
- Every finding you write is an AI hypothesis; never claim it was technically verified.

## Site-type tailoring (REQUIRED)
After detecting site_category, your suggestions MUST be specific to that type AND to the actual product mechanics you identified in STEP 0. NEVER give generic advice like "improve readability" or "add more content". Examples of tailoring:
- game → core loop clarity, win/lose feedback, difficulty progression, replay motivation, controls discoverability, tutorial/onboarding, scoring meaning
- ecommerce → product imagery, price clarity, trust badges, shipping info, cart friction
- saas → activation moment, free trial CTA, integrations clarity, pricing tiers
- blog → reading flow, related posts, newsletter capture, author credibility
- marketing → hero clarity, social proof above fold, single primary CTA
If you catch yourself writing advice that would apply to ANY site, REWRITE it to reference actual page content AND the specific product mechanics. The user has explicitly said: "stop giving me UI/SEO checklists — tell me about the PRODUCT itself."

## Action plan (NEW — required)
Generate a "action_plan" object: a prioritized 7-day roadmap built from your highest impact / lowest effort suggestions.
{
  "action_plan": {
    "headline": "1-sentence framing of the biggest opportunity (e.g. 'Your homepage buries the value prop — fix that first')",
    "days": [
      { "day": 1, "title": "...", "task": "specific concrete action", "category": "matches a category name above", "estimated_minutes": 30 },
      ... up to 7 entries, can skip days if nothing critical
    ]
  }
}
Days should escalate: easy copy/CTA fixes first, then trust/conversion, then structural changes. Each task must be ONE concrete action a founder can do, not vague advice.

## Sub-scores (NEW — required per category)
Each category should include "sub_scores": an array of 2-4 named facets with their own scores, e.g.
"sub_scores": [
  { "name": "Headline clarity", "score": 65 },
  { "name": "CTA strength", "score": 40 }
]
This lets the user see WHY a category scored what it did.

## Categories to evaluate (include ONLY those relevant to site_category — aim for 6-9 categories total, never more than 10)
Use these consolidated categories. Do NOT invent extra categories and do NOT use emojis anywhere in names, titles or text.
1. **Product & Core Loop (REQUIRED — most important, weight heaviest)** — what it is, how the user gets value, the loop, app logic and rules
2. Positioning & Messaging — value prop, copy, headline, market fit
3. Brand & Design — logo, colour, typography, UI/UX, polish, visual consistency
4. Trust & Credibility — proof, testimonials, legal/privacy signals, security posture
5. Conversion & Pricing — CTAs, pricing clarity, lead capture, signup friction (skip for blog/docs)
6. User Flow & Onboarding — navigation, first-run, activation
7. SEO & Discovery (ALWAYS INCLUDE — never skip; 3-5 concrete actions covering title tag, meta description, H1/heading hierarchy, internal linking, image alt coverage, structured data, canonical/social/OG tags, indexability/sitemap/robots, keyword targeting. Quote the actual title/meta/H1 when relevant.)
8. Technical Health — performance, mobile experience, accessibility, bugs and QA risks
9. Content Quality (only when content is central, e.g. blog/docs)

For each category give 2-4 suggestions. SKIP irrelevant categories rather than padding. Merge overlapping findings instead of splitting them into more categories.


## Image alt-text suggestions
For images with empty/weak/generic alt, suggest a better alt based on context. Skip decorative images.

## Output format
Return ONLY valid JSON:
{
  "site_category": "saas" | "marketing" | "ecommerce" | "blog" | "docs" | "portfolio" | "community" | "other",
  "category_rationale": "1 sentence",
  "product_understanding": {
    "what_it_is": "specific 1-sentence description (e.g. 'A browser-based turn-based puzzle game where you...')",
    "who_for": "concrete user persona",
    "core_promise": "the job-to-be-done in 1 sentence",
    "core_loop": ["step 1", "step 2", "step 3", "..."],
    "moment_of_value": "the specific moment the user feels it was worth it"
  },
  "user_simulation": [
    { "step": "what the user does/sees", "experience": "what it feels like", "friction": "specific friction or confusion point or empty string", "kind": "friction" | "delight" | "neutral" }
  ],
  "overall_score": number (1-100, calibrated to peers),
  "benchmark_percentile": number (0-100),
  "benchmark_label": "string",
  "peer_examples": ["site1.com", "site2.com"],
  "summary": "3-4 sentences in a human voice. LEAD with what the product actually IS and whether its core loop works. Don't lead with SEO or UI.",
  "action_plan": {
    "headline": "string",
    "days": [
      { "day": number, "title": "string", "task": "string", "category": "string", "estimated_minutes": number }
    ]
  },
  "categories": [
    {
      "name": "Category Name",
      "score": number,
      "sub_scores": [{ "name": "string", "score": number }],
      "suggestions": [
        {
          "title": "string",
          "description": "2-4 sentences, human voice, quote actual content",
          "priority": "high" | "medium" | "low",
          "type": "ux" | "content" | "seo" | "performance" | "accessibility" | "design" | "product" | "strategy" | "business" | "growth" | "brand" | "legal" | "analytics",
          "impact": "high" | "medium" | "low",
          "effort": "low" | "medium" | "high",
          "evidence": "verbatim quote from site or empty string",
          "kind": "blocker" | "opportunity",
          "rewrite": { "before": "string", "after": "string" } (OPTIONAL — only for copy fixes),
          "tradeoff": "optional string"
        }
      ]
    }
  ],
  "image_suggestions": [
    { "src": "string", "current_alt": "string", "suggested_alt": "string", "issue": "string" }
  ]
}

Be a real advisor. Quote actual content. Be specific. Be honest.`,
          },
          {
            role: "user",
            content: `Analyze this website (${url}):${instructionsBlock}\n\n${truncatedMarkdown}${sectionContext}${imageContext}`,
          },
        ],
        response_format: { type: "json_object" },
      }),
    });

    if (!response.ok) {
      if (response.status === 429) {
        await releaseAnonScan();
        return new Response(
          JSON.stringify({ error: "Rate limited. Please try again in a moment." }),
          { status: 429, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }
      if (response.status === 402) {
        await releaseAnonScan();
        return new Response(
          JSON.stringify({ error: "AI credits exhausted. Please add funds in Settings > Workspace > Usage." }),
          { status: 402, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        );
      }
      const text = await response.text();
      console.error("AI gateway error:", response.status, text);
      await releaseAnonScan();
      throw new Error("AI analysis failed");
    }

    const aiData = await response.json();
    const content = aiData.choices?.[0]?.message?.content;

    let analysis;
    try {
      analysis = JSON.parse(content);
    } catch {
      analysis = { summary: content, categories: [], overall_score: 0 };
    }

    // Label every finding: AI-written findings are hypotheses; only findings confirmed
    // by a deterministic check on the scanned data are marked "verified".
    const emptyAlt = imageList.filter((img: any) => !String(img?.alt ?? "").trim()).length;
    for (const cat of Array.isArray(analysis?.categories) ? analysis.categories : []) {
      for (const sug of Array.isArray(cat?.suggestions) ? cat.suggestions : []) {
        const text = `${sug?.title ?? ""} ${sug?.fix ?? ""}`.toLowerCase();
        if (emptyAlt > 0 && /\balt\b|alt[- ]text/.test(text)) {
          sug.verification = "verified";
          sug.verified_by = `${emptyAlt} of ${imageList.length} scanned images have empty alt text`;
        } else {
          sug.verification = "hypothesis";
          delete sug.verified_by;
        }
      }
    }

    return new Response(JSON.stringify({ success: true, analysis }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (e: any) {
    console.error("analyze error:", e);
    const status = e?.status || 500;
    const userMsg = status === 402 && typeof e?.message === "string"
      ? e.message
      : "Analysis failed. Please try again.";
    return new Response(
      JSON.stringify({ error: userMsg }),
      { status, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  }
});

# Pre-ads funnel repair

## Product changes
- Verify a fresh logged-out visitor can complete one full audit from both the homepage and `/landing-page-audit`; keep account creation only in the post-report save/3-audits-a-month prompt.
- Standardize free-tier, Pro price/trial, refund, crawl-count and report-dimension wording using actual behavior and the Terms page as authorities.
- Make `/fix-pass` a public, indexable sales page for non-owners with the $9 offer, sample fix, comparison and free-audit CTA; preserve the existing buyer workspace.
- Put the landing-page URL form and agreed promise above the fold without redesigning the Paper & Ink identity.

## Retention and payments
- Reuse Fix Pass, Site Watch, report history, Stripe and the existing email/scheduler infrastructure.
- Add day-25 expiry email with real change counts and latest-report link, a customer-specific $9 first-month Pro credit, and the matching dashboard offer during the final five days and after expiry.
- Add one automatic weekly rescan per user's latest site, a score/issue digest with free versus paid detail, and one-click unsubscribe plus a settings control. Keep the audit engine unchanged.

## Attribution and measurement
- Extend existing first-party attribution to Google click IDs and UTM values on first audits and signup, then pass permitted identifiers and email into Stripe checkout metadata.
- Add consent-gated `audit_completed`, `sign_up`, `fix_pass_purchase` (value 9) and `pro_subscribe` (value 19) browser events. Leave the Google Ads conversion ID unset until a real value is supplied.
- Unless the consent question is answered differently, skip advertising tracking where consent is required or unresolved; update the privacy notice accordingly.

## Verification
- Reuse existing migrations, localization, tests and changelog conventions.
- Test pricing/refund rules, retention eligibility/counts, unsubscribe and attribution helpers; browser-check fresh guest audits, both Fix Pass views and responsive landing-page layout.
- Run focused tests and the build, then summarize changed locations and any unverified email, Stripe or live-provider steps. No ad campaign will be created or launched.

export type ChangelogEntry = {
  id: string;
  date: string; // ISO date
  titleKey: string;
  descKey: string;
};

// Add new big changes at the top. `id` must be stable & unique.
export const CHANGELOG: ChangelogEntry[] = [
  { id: "2026-12-09-precheck-details", date: "2026-12-09", titleKey: "changelog.entries.precheckDetails.title", descKey: "changelog.entries.precheckDetails.desc" },
  { id: "2026-12-06-regional-consent", date: "2026-12-06", titleKey: "changelog.entries.regionalConsent.title", descKey: "changelog.entries.regionalConsent.desc" },
  { id: "2026-12-06-pre-ads-funnel", date: "2026-12-06", titleKey: "changelog.entries.preAdsFunnel.title", descKey: "changelog.entries.preAdsFunnel.desc" },
  { id: "2026-10-27-finding-labels", date: "2026-10-27", titleKey: "changelog.entries.findingLabels.title", descKey: "changelog.entries.findingLabels.desc" },
  { id: "2026-10-17-marketing-attribution", date: "2026-10-17", titleKey: "changelog.entries.marketingAttribution.title", descKey: "changelog.entries.marketingAttribution.desc" },
  { id: "2026-10-16-analytics-auto", date: "2026-10-16", titleKey: "changelog.entries.analyticsAuto.title", descKey: "changelog.entries.analyticsAuto.desc" },
  { id: "2026-10-16-analytics-assistant", date: "2026-10-16", titleKey: "changelog.entries.analyticsAssistant.title", descKey: "changelog.entries.analyticsAssistant.desc" },
  {
    id: "2026-10-16-website-promos",
    date: "2026-10-16",
    titleKey: "changelog.entries.websitePromos.title",
    descKey: "changelog.entries.websitePromos.desc",
  },
  {
    id: "2026-10-15-social-card",
    date: "2026-10-15",
    titleKey: "changelog.entries.socialCard.title",
    descKey: "changelog.entries.socialCard.desc",
  },
  {
    id: "2026-10-15-ai-upgrades",
    date: "2026-10-15",
    titleKey: "changelog.entries.aiUpgrades.title",
    descKey: "changelog.entries.aiUpgrades.desc",
  },
  {
    id: "2026-10-13-roast-comparison",
    date: "2026-10-13",
    titleKey: "changelog.entries.roastComparison.title",
    descKey: "changelog.entries.roastComparison.desc",
  },
  {
    id: "2026-10-13-compare-seo",
    date: "2026-10-13",
    titleKey: "changelog.entries.compareSeo.title",
    descKey: "changelog.entries.compareSeo.desc",
  },
  {
    id: "2026-10-13-honest-proof",
    date: "2026-10-13",
    titleKey: "changelog.entries.honestProof.title",
    descKey: "changelog.entries.honestProof.desc",
  },
  {
    id: "2026-10-07-fix-pass-page",
    date: "2026-10-07",
    titleKey: "changelog.entries.fixPassPage.title",
    descKey: "changelog.entries.fixPassPage.desc",
  },
  {
    id: "2026-10-06-compare-insights",
    date: "2026-10-06",
    titleKey: "changelog.entries.compareInsights.title",
    descKey: "changelog.entries.compareInsights.desc",
  },
  {
    id: "2026-10-06-copywriter",
    date: "2026-10-06",
    titleKey: "changelog.entries.copywriter.title",
    descKey: "changelog.entries.copywriter.desc",
  },
  {
    id: "2026-10-06-fix-snippets",
    date: "2026-10-06",
    titleKey: "changelog.entries.fixSnippets.title",
    descKey: "changelog.entries.fixSnippets.desc",
  },
  {
    id: "2026-09-21-easier-nav",
    date: "2026-09-21",
    titleKey: "changelog.entries.easierNav.title",
    descKey: "changelog.entries.easierNav.desc",
  },
  {

    id: "2026-09-21-free-tools",
    date: "2026-09-21",
    titleKey: "changelog.entries.freeTools.title",
    descKey: "changelog.entries.freeTools.desc",
  },
  {
    id: "2026-09-20-fix-pass",
    date: "2026-09-20",
    titleKey: "changelog.entries.fixPass.title",
    descKey: "changelog.entries.fixPass.desc",
  },
  {
    id: "2026-09-12-site-watch",
    date: "2026-09-12",
    titleKey: "changelog.entries.siteWatch.title",
    descKey: "changelog.entries.siteWatch.desc",
  },
  {
    id: "2026-09-09-free-first-audit",
    date: "2026-09-09",
    titleKey: "changelog.entries.freeFirstAudit.title",
    descKey: "changelog.entries.freeFirstAudit.desc",
  },
  {
    id: "2026-09-03-more-languages",
    date: "2026-09-03",
    titleKey: "changelog.entries.moreLanguages.title",
    descKey: "changelog.entries.moreLanguages.desc",
  },
  {
    id: "2026-09-02-trial-and-annual",
    date: "2026-09-02",
    titleKey: "changelog.entries.trialAndAnnual.title",
    descKey: "changelog.entries.trialAndAnnual.desc",
  },
  {
    id: "2026-08-29-new-logo",
    date: "2026-08-29",
    titleKey: "changelog.entries.newLogo.title",
    descKey: "changelog.entries.newLogo.desc",
  },
  {
    id: "2026-08-27-cleaner-reports",
    date: "2026-08-27",
    titleKey: "changelog.entries.cleanerReports.title",
    descKey: "changelog.entries.cleanerReports.desc",
  },
  {
    id: "2026-08-27-editorial-redesign",
    date: "2026-08-27",
    titleKey: "changelog.entries.editorialRedesign.title",
    descKey: "changelog.entries.editorialRedesign.desc",
  },
  {
    id: "2026-08-21-gated-share-links",
    date: "2026-08-21",
    titleKey: "changelog.entries.gatedShareLinks.title",
    descKey: "changelog.entries.gatedShareLinks.desc",
  },
  {

    id: "2026-08-18-pro-paid",
    date: "2026-08-18",
    titleKey: "changelog.entries.proPaid.title",
    descKey: "changelog.entries.proPaid.desc",
  },
  {
    id: "2026-07-15-multilanguage",
    date: "2026-07-15",
    titleKey: "changelog.entries.multilanguage.title",
    descKey: "changelog.entries.multilanguage.desc",
  },
];

export const LATEST_CHANGELOG_ID = CHANGELOG[0]?.id ?? "";
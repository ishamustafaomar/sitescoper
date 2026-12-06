import { createFileRoute } from "@tanstack/react-router";
import { pageHead } from "@/lib/seo-head";
import FixPass from "@/pages/FixPass";

export const Route = createFileRoute("/fix-pass")({
  staticData: { sitemap: true },
  head: () =>
    pageHead({
      path: "/fix-pass",
      title: "$9 Audit & Fix Pass — Code Fixes, PDF + Site Watch | SiteScoper",
      description: "Get copy-paste code fixes, PDF export and 30 days of Site Watch for $9 one-time. Run your free audit first; buy the Fix Pass inside your report.",
    }),
  component: FixPass,
});

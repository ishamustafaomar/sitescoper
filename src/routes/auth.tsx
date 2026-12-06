import { createFileRoute } from "@tanstack/react-router";
import { pageHead } from "@/lib/seo-head";
import Auth from "@/pages/Auth";

export const Route = createFileRoute("/auth")({
  staticData: { sitemap: false },
  head: () => pageHead({ path: "/auth", title: "Sign in — SiteScoper", description: "Sign in to save reports and get 3 audits a month. Your first audit needs no account.", noindex: true }),
  component: Auth,
});

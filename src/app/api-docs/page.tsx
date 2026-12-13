import { PageSchema } from "@/components/structured-data";
import { pageMetadata } from "@/lib/social";
import type { Metadata } from "next";
import { ApiDocsClient } from "@/components/api-docs/api-docs-client";

export const metadata: Metadata = pageMetadata({
  title: "API Documentation",
  description:
    "Read AoE2 tournament archives, players, brackets and schedules. Search API examples and use the OpenAPI 3.1 contract for edits and registration.",
  alternates: {
    canonical: "/api-docs",
  },
});

export default function ApiDocsPage() {
  return (
    <>
      <PageSchema metadata={metadata} type="WebPage" entity={{
        "@type": "APIReference", headline: "OpenBracket API Documentation",
        url: "https://openbrackets.org/api-docs",
        isBasedOn: "https://openbrackets.org/api/v1/openapi.json",
      }} />
      <Documentation />
    </>
  );
}

function Documentation() {
  return <ApiDocsClient />;
}

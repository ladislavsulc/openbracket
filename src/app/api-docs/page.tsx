import type { Metadata } from "next";
import { ApiDocsClient } from "@/components/api-docs/api-docs-client";

export const metadata: Metadata = {
  title: "API Documentation",
  description:
    "Free, MIT-licensed REST JSON, Markdown, YAML, iCal, and OpenAPI 3.1 API for esports tournaments, brackets, players, and deterministic tier rules.",
  alternates: {
    canonical: "/api-docs",
  },
};

export default function ApiDocsPage() {
  return <ApiDocsClient />;
}

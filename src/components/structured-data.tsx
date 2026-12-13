import type { Metadata } from "next";
import type { ComponentType } from "react";
import { publicPage, serializeSchema, structuredText, type Subject } from "@/lib/structured";

export function StructuredData({ subject }: { subject?: Subject }) {
  return <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: structuredText(subject) }} />;
}

// Derive URLs and labels from the same metadata used for canonical links.
export function PageSchema({ metadata, type, entity }: {
  metadata: Metadata;
  type: "CollectionPage" | "WebPage";
  entity?: Record<string, unknown>;
}) {
  const path = metadata.alternates?.canonical;
  if (typeof path !== "string" || typeof metadata.title !== "string") return null;
  const data = {
    ...publicPage(path, metadata.title, type, metadata.description ?? undefined),
    mainEntity: entity,
  };
  return <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: serializeSchema(data) }} />;
}

export function withPageSchema(
  Content: ComponentType,
  metadata: Metadata,
  type: "CollectionPage" | "WebPage",
  entity?: Record<string, unknown>,
) {
  return function PublicPage() {
    return (
      <>
        <PageSchema metadata={metadata} type={type} entity={entity} />
        <Content />
      </>
    );
  };
}

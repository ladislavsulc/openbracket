import { structuredText, type Subject } from "@/lib/structured";

export function StructuredData({ subject }: { subject?: Subject }) {
  return <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: structuredText(subject) }} />;
}

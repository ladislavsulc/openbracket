import type { Metadata } from "next";
import { OrganizerPortal } from "@/components/studio/organizer-portal";
import {
  listOrganizers,
  listTournaments,
  listWebhooks,
} from "@/db/repository";
import { redactWebhookUrl } from "@/lib/integrations/external-sync";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Organizers",
  description:
    "Manage organizers, tournaments, and webhooks from the OpenBracket organizer portal.",
  alternates: {
    canonical: "/organizers",
  },
};

export default async function OrganizersPage() {
  const [organizers, tournaments, webhooks] = await Promise.all([
    listOrganizers(),
    listTournaments(),
    listWebhooks(),
  ]);

  const redactedWebhooks = webhooks.map((hook) => ({
    ...hook,
    url: redactWebhookUrl(hook.url),
  }));

  return (
    <OrganizerPortal
      organizers={organizers}
      tournaments={tournaments}
      initialWebhooks={redactedWebhooks}
    />
  );
}

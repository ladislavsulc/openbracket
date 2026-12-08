import { OrganizerPortal } from "@/components/studio/organizer-portal";
import {
  listOrganizers,
  listTournaments,
  listWebhooks,
} from "@/db/repository";

export const dynamic = "force-dynamic";

export default async function OrganizersPage() {
  const [organizers, tournaments, webhooks] = await Promise.all([
    listOrganizers(),
    listTournaments(),
    listWebhooks(),
  ]);

  return (
    <OrganizerPortal
      organizers={organizers}
      tournaments={tournaments}
      initialWebhooks={webhooks}
    />
  );
}

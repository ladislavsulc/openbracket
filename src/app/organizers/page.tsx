import { withPageSchema } from "@/components/structured-data";
import { pageMetadata } from "@/lib/social";
import type { Metadata } from "next";
import { OrganizerPortal } from "@/components/studio/organizer-portal";

export const metadata: Metadata = pageMetadata({
  title:"Organizers",
  description:"Return to tournament drafts, publish results, browse the organizer directory and connect event feeds.",
  alternates:{canonical:"/organizers"},
});

function OrganizersPage() {
  return <OrganizerPortal/>;
}

export default withPageSchema(OrganizersPage, metadata, "CollectionPage");

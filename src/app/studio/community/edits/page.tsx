import type { Metadata } from "next";
import { Contributions } from "@/components/studio/contributions";
import { PageHead } from "@/components/aoe2/elements";

export const metadata: Metadata = { title: "My contributions", robots: { index: false } };

export default function EditsPage() {
  return (
    <div className="discovery">
      <div className="site-width pb-16">
        <PageHead title="My contributions" back={["/games/aoe2", "Age of Empires II"]}>
          Follow a suggestion from submission to review. Receipts show a decision and a link to the updated
          page.
        </PageHead>
        <Contributions />
      </div>
    </div>
  );
}

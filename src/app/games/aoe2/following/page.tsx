import { pageMetadata } from "@/lib/social";
import type { Metadata } from "next";
import { HUB } from "@/lib/aoe2/calendar";
import { asOf } from "@/lib/aoe2/catalog";
import { Following } from "@/components/aoe2/following";
import { PageHead } from "@/components/aoe2/elements";
import { ScoreToggle } from "@/components/aoe2/follow-controls";

export const metadata: Metadata = pageMetadata({
  title: "Following · AoE2",
  description: "Follow players, teams and tournaments to build your own Age of Empires II calendar.",
  robots: { index: false },
  alternates: { canonical: HUB + "/following" },
});

export default function FollowingPage() {
  return (
    <>
      <PageHead title="Following" actions={<ScoreToggle />}>
        Your AoE2 calendar and results, saved in this browser. You can move your list with a backup.
      </PageHead>
      <Following asOf={asOf} />
    </>
  );
}

import type { Metadata } from "next";
import { PlayerBuilder } from "@/components/studio/player-builder";

export const metadata: Metadata = {
  title: "Contribute a player profile",
  description: "Add a public AoE2 player or suggest a sourced update to an existing profile.",
  alternates: { canonical: "/studio/players/new" },
};

export default function PlayerEditor() {
  return (
    <div className="discovery">
      <div className="site-width pb-16">
        <PlayerBuilder />
      </div>
    </div>
  );
}

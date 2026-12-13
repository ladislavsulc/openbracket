import type { ReactNode } from "react";
import { HubNav } from "@/components/aoe2/navigation";

export default function GameLayout({ children }: { children: ReactNode }) {
  return (
    <div className="discovery">
      <HubNav />
      <div className="site-width pb-14">{children}</div>
    </div>
  );
}

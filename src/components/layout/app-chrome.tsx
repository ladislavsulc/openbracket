"use client";

import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { SiteFooter } from "./site-footer";
import { SiteHeader } from "./site-header";

export function AppChrome({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const isEmbed = pathname.startsWith("/embed/");

  if (isEmbed) {
    return <main id="main-content">{children}</main>;
  }

  return (
    <>
      <a href="#main-content" className="skip-link">
        Skip to content
      </a>
      <SiteHeader />
      <main id="main-content" className="min-h-[calc(100vh-140px)]">
        {children}
      </main>
      <SiteFooter />
    </>
  );
}

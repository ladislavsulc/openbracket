import { pageMetadata, siteTitle, siteDescription, origin } from "@/lib/social";
import type { Metadata, Viewport } from "next";
import { Inter, JetBrains_Mono, Space_Grotesk } from "next/font/google";
import { preferenceKey } from "@/lib/aoe2/follow";
import { AppChrome } from "@/components/layout/app-chrome";
import "./globals.css";
import "./discovery.css";

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-inter",
  display: "swap",
});

const spaceGrotesk = Space_Grotesk({
  subsets: ["latin"],
  variable: "--font-space-grotesk",
  display: "swap",
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ["latin"],
  variable: "--font-jetbrains-mono",
  display: "swap",
});

export const viewport: Viewport = {
  themeColor: "#0b0e13",
  colorScheme: "dark",
};

const defaults = pageMetadata({title:siteTitle,description:siteDescription,alternates:{canonical:"/"}});
export const metadata: Metadata = {
  metadataBase: new URL(origin),
  description: siteDescription,
  openGraph: defaults.openGraph,
  twitter: defaults.twitter,
  title: {
    default: siteTitle,
    template: "%s · OpenBracket",
  },
  applicationName: "OpenBracket",
  icons: {
    icon: [
      { url: "/icon.svg", type: "image/svg+xml" },
      { url: "/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
    apple: [{ url: "/apple-touch-icon.png", sizes: "180x180", type: "image/png" }],
  },
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html
      lang="en"
      className={`${inter.variable} ${spaceGrotesk.variable} ${jetbrainsMono.variable}`}
    >
      <body suppressHydrationWarning>
        {/* Never put search terms in the markup. Cached directory pages use
            only the presence of a query to hold back their default rows
            until filters load. The timeout preserves the default listings
            if the application scripts fail to start. */}
        <script dangerouslySetInnerHTML={{__html:
          `if(location.search){document.body.dataset.initialQuery="";setTimeout(()=>{delete document.body.dataset.initialQuery},10000)}
           try{if(!JSON.parse(localStorage.getItem(${JSON.stringify(preferenceKey)}))?.hideScores)document.body.dataset.initialScores="show"}catch{}`
        }}/>
        <AppChrome>{children}</AppChrome>
      </body>
    </html>
  );
}

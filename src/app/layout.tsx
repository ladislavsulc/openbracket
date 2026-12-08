import type { Metadata, Viewport } from "next";
import { Inter, JetBrains_Mono, Space_Grotesk } from "next/font/google";
import { AppChrome } from "@/components/layout/app-chrome";
import "./globals.css";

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

export const metadata: Metadata = {
  metadataBase: new URL("https://openbrackets.org"),
  title: {
    default: "OpenBracket · Open Esports Encyclopedia",
    template: "%s · OpenBracket",
  },
  description:
    "The open-source esports encyclopedia, tournament calendar, native player profiles, and interactive bracket platform. Transparent tier rules, zero wikitext.",
  applicationName: "OpenBracket",
  alternates: {
    canonical: "/",
  },
  icons: {
    icon: [
      { url: "/icon.svg", type: "image/svg+xml" },
      { url: "/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
    apple: [{ url: "/apple-touch-icon.png", sizes: "180x180", type: "image/png" }],
  },
  openGraph: {
    type: "website",
    url: "https://openbrackets.org",
    siteName: "OpenBracket",
    title: "OpenBracket · The Open Esports Encyclopedia",
    description:
      "Multi-game tournaments, live embeddable brackets, native player profiles, deterministic tier scoring, and a free open API. Zero wikitext.",
    images: [
      {
        url: "/og-image.png",
        width: 1200,
        height: 630,
        alt: "OpenBracket — The open esports encyclopedia. Zero wikitext. Transparent rules.",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "OpenBracket · The Open Esports Encyclopedia",
    description:
      "Multi-game tournaments, live embeddable brackets, native player profiles, deterministic tier scoring, and a free open API.",
    images: ["/og-image.png"],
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
      <body>
        <AppChrome>{children}</AppChrome>
      </body>
    </html>
  );
}

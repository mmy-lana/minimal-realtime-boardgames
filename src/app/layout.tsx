import type { Metadata } from "next";
import "./globals.css";

const SITE_URL = "https://minimal-realtime-boardgames.vercel.app";

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: "Minimal Realtime Board Games",
  description: "Ultra-minimal offline-first realtime turn-based board games",
  icons: {
    icon: [{ url: "/favicon.svg", type: "image/svg+xml" }],
  },
  alternates: {
    canonical: "/",
  },
  openGraph: {
    title: "Minimal Realtime Board Games",
    description: "Ultra-minimal offline-first realtime turn-based board games",
    url: SITE_URL,
    siteName: "Minimal Realtime Board Games",
    type: "website",
  },
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body className="min-h-dvh bg-canvas text-ink antialiased">
        {/* No landmark here. `main` belongs to the screen, not to the shell:
            the lobby and a match each own one, and a `main` wrapping another
            `main` is a landmark of nothing. */}
        <div className="flex min-h-dvh w-full flex-col">{children}</div>
      </body>
    </html>
  );
}

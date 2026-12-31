import type { Metadata } from "next";
import "./globals.css";
import { AppStoreProvider } from "@/lib/store";
import PromoBanner from "@/components/layout/PromoBanner";
import Navbar from "@/components/layout/Navbar";
import Footer from "@/components/layout/Footer";

const GOOGLE_FONTS_HREF =
  "https://fonts.googleapis.com/css2?family=Cinzel:wght@500;700&family=Great+Vibes&family=Inter:wght@400;500;600;700&family=Playfair+Display:wght@400;600;700&family=Plus+Jakarta+Sans:wght@400;500;600;700;800&family=Poppins:wght@400;500;600;700&family=Space+Grotesk:wght@500;600;700&display=swap";

export const metadata: Metadata = {
  title: "InviteBazar - Best Video Invitation Maker Online | Wedding, Birthday & More",
  description:
    "Create stunning digital video invitations for Weddings, Birthdays, Engagements, Baby Showers, Housewarmings & more in minutes. Instant Full HD download & WhatsApp sharing.",
  keywords: [
    "video invitation maker",
    "wedding invitation video",
    "birthday video invitation",
    "engagement invitation maker",
    "digital invitation card",
    "whatsapp video invite",
    "invitebazar",
  ],
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link
          rel="preconnect"
          href="https://fonts.gstatic.com"
          crossOrigin="anonymous"
        />
        <link rel="stylesheet" href={GOOGLE_FONTS_HREF} />
      </head>
      <body className="antialiased min-h-screen flex flex-col bg-[var(--background)] text-[var(--foreground)]">
        <AppStoreProvider>
          <PromoBanner />
          <Navbar />
          <main className="flex-1">{children}</main>
          <Footer />
        </AppStoreProvider>
      </body>
    </html>
  );
}

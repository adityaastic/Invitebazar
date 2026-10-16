import type { Metadata } from "next";
import { Space_Grotesk, Plus_Jakarta_Sans, Inter, Playfair_Display, Cinzel, Great_Vibes, Poppins } from "next/font/google";
import "./globals.css";
import { AppStoreProvider } from "@/lib/store";
import PromoBanner from "@/components/layout/PromoBanner";
import Navbar from "@/components/layout/Navbar";
import Footer from "@/components/layout/Footer";

const spaceGrotesk = Space_Grotesk({
  variable: "--font-space-grotesk",
  subsets: ["latin"],
  weight: ["500", "600", "700"],
});

const plusJakartaSans = Plus_Jakarta_Sans({
  variable: "--font-plus-jakarta",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700", "800"],
});

const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
});

const playfair = Playfair_Display({
  variable: "--font-playfair",
  subsets: ["latin"],
  weight: ["400", "600", "700"],
});

const cinzel = Cinzel({
  variable: "--font-cinzel",
  subsets: ["latin"],
  weight: ["500", "700"],
});

const greatVibes = Great_Vibes({
  variable: "--font-great-vibes",
  subsets: ["latin"],
  weight: ["400"],
});

const poppins = Poppins({
  variable: "--font-poppins",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
});

export const metadata: Metadata = {
  title: "InviteMaker - Best Video Invitation Maker Online | Wedding, Birthday & More",
  description:
    "Create stunning digital video invitations for Weddings, Birthdays, Engagements, Baby Showers, Housewarmings & more in minutes. Instant Full HD download & WhatsApp sharing.",
  keywords: [
    "video invitation maker",
    "wedding invitation video",
    "birthday video invitation",
    "engagement invitation maker",
    "digital invitation card",
    "whatsapp video invite",
    "invitemaker",
  ],
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`${spaceGrotesk.variable} ${plusJakartaSans.variable} ${inter.variable} ${playfair.variable} ${cinzel.variable} ${greatVibes.variable} ${poppins.variable}`}
    >
      <body className="antialiased min-h-screen flex flex-col bg-[#f5f5f5] text-[#212121]">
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

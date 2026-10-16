import React from "react";
import Link from "next/link";
import { POPULAR_SEARCH_LINKS } from "@/lib/constants";

interface SeoSectionProps {
  heading?: string;
  paragraphs?: string[];
  faqs?: { question: string; answer: string }[];
}

const DEFAULT_HEADING = "Create Custom Video Invitations Online with Invite Maker";
const DEFAULT_PARAGRAPHS = [
  "Invite Maker makes it effortless to design studio-quality digital video invitations for every Indian celebration. Whether you are planning a grand Punjabi Anand Karaj, a traditional Hindu wedding, a Ring Ceremony, a Baby Shower (Godh Bharai), a Naming Ceremony (Namkaran), a 1st Birthday Party, or a Griha Pravesh housewarming, our curated collection of 9:16 vertical HD templates helps you invite guests in style.",
  "With our 'Edit First, Pay Later' live preview editor, you can customize couple names, parent blessings, multi-function schedules (Haldi, Mehendi, Sangeet, Baraat, Wedding, Reception), venue addresses, and personal photos directly in your browser. See every change in real time before paying, and download your watermark-free Full HD MP4 video ready to share on WhatsApp, Instagram, and email.",
];

const DEFAULT_SEO_FAQS = [
  {
    question: "How do I share my Invite Maker video on WhatsApp?",
    answer:
      "Once downloaded, your invitation is saved as a standard 1080×1920 Full HD MP4 file. You can attach and forward it directly in WhatsApp chats, broadcast lists, or family groups with one tap.",
  },
  {
    question: "Can I customize multi-function Indian wedding invitations?",
    answer:
      "Yes! Use our Number of Functions filter to pick templates supporting 1, 2, 3, 4, or 5+ functions including Haldi, Mehendi, Sangeet, Baraat, Wedding, and Reception.",
  },
  {
    question: "Are song changes and slide adjustments included?",
    answer:
      "Every purchase includes free background song change, removing unwanted slides, and rearranging ceremony order via our Instagram support (@invitemaker.in).",
  },
];

export default function SeoSection({
  heading = DEFAULT_HEADING,
  paragraphs = DEFAULT_PARAGRAPHS,
  faqs = DEFAULT_SEO_FAQS,
}: SeoSectionProps) {
  return (
    <section
      aria-label="About this page"
      className="w-full py-6 sm:py-8 md:py-10 border-t border-border/60"
    >
      <div className="max-w-[1400px] mx-auto px-3 sm:px-4 md:px-6 lg:px-8 space-y-5 sm:space-y-6">
        {/* Card 1: SEO Copy */}
        <div
          className="rounded-xl sm:rounded-2xl border p-4 sm:p-5 md:p-6"
          style={{
            backgroundColor: "var(--card)",
            borderColor: "var(--border)",
          }}
        >
          <h2
            className="text-base sm:text-lg md:text-xl font-bold mb-2.5 sm:mb-3"
            style={{
              fontFamily: "var(--font-header)",
              color: "var(--foreground)",
            }}
          >
            {heading}
          </h2>
          <div
            className="space-y-2.5 text-xs sm:text-sm leading-relaxed"
            style={{
              color: "var(--muted-foreground)",
              fontFamily: "var(--font-body)",
            }}
          >
            {paragraphs.map((p, i) => (
              <p key={i}>{p}</p>
            ))}
          </div>
        </div>

        {/* Card 2: SEO FAQs */}
        {faqs.length > 0 && (
          <div
            className="rounded-xl sm:rounded-2xl border p-4 sm:p-5 md:p-6"
            style={{
              backgroundColor: "var(--card)",
              borderColor: "var(--border)",
            }}
          >
            <h2
              className="text-base sm:text-lg md:text-xl font-bold mb-3 sm:mb-4"
              style={{
                fontFamily: "var(--font-header)",
                color: "var(--foreground)",
              }}
            >
              Frequently Asked Questions
            </h2>
            <dl className="divide-y divide-border/60">
              {faqs.map((item, idx) => (
                <div
                  key={idx}
                  className="py-2.5 sm:py-3 first:pt-0 last:pb-0"
                >
                  <dt
                    className="text-xs sm:text-sm font-semibold mb-1"
                    style={{
                      fontFamily: "var(--font-header)",
                      color: "var(--foreground)",
                    }}
                  >
                    {item.question}
                  </dt>
                  <dd
                    className="text-xs sm:text-sm leading-relaxed"
                    style={{
                      color: "var(--muted-foreground)",
                      fontFamily: "var(--font-body)",
                    }}
                  >
                    {item.answer}
                  </dd>
                </div>
              ))}
            </dl>
          </div>
        )}

        {/* Card 3: Popular Searches */}
        <nav
          aria-label="Popular searches"
          className="rounded-xl sm:rounded-2xl border p-4 sm:p-5 md:p-6"
          style={{
            backgroundColor: "var(--card)",
            borderColor: "var(--border)",
          }}
        >
          <h2
            className="text-xs sm:text-sm font-semibold uppercase tracking-wider mb-2.5 sm:mb-3"
            style={{
              fontFamily: "var(--font-header)",
              color: "var(--muted-foreground)",
            }}
          >
            Popular Searches
          </h2>
          <ul className="flex flex-wrap gap-1.5 sm:gap-2">
            {POPULAR_SEARCH_LINKS.map((link) => (
              <li key={link.label}>
                <Link
                  href={link.href}
                  className="inline-block text-xs px-2.5 py-1 rounded-full border transition-colors hover:border-[var(--brand-end)] hover:text-[var(--brand-end)]"
                  style={{
                    borderColor: "var(--border)",
                    color: "var(--muted-foreground)",
                    backgroundColor: "var(--background)",
                  }}
                >
                  {link.label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      </div>
    </section>
  );
}

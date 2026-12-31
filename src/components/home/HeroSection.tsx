"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import { CirclePlay, X, Sparkles, ArrowRight, CheckCircle2 } from "lucide-react";

const VIDEO_BASE = "https://d3u6p79xhaw6jk.cloudfront.net/site/video";

export default function HeroSection() {
  const [howToOpen, setHowToOpen] = useState(false);

  useEffect(() => {
    if (!howToOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setHowToOpen(false);
    };
    document.addEventListener("keydown", onKey);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = prevOverflow;
    };
  }, [howToOpen]);

  return (
    <section
      className="relative w-full py-7 sm:py-10 md:py-14 lg:py-16 xl:py-20 overflow-hidden"
      style={{
        background:
          "radial-gradient(ellipse 80% 70% at 75% 20%, rgba(255,138,76,0.14), transparent 65%), radial-gradient(ellipse 60% 60% at 15% 80%, rgba(244,63,94,0.10), transparent 60%), linear-gradient(to bottom, #fffaf6, var(--background))",
      }}
    >
      <div className="px-3 sm:px-4 md:px-6 lg:px-8 max-w-[1400px] mx-auto relative z-10">
        <div className="flex flex-col md:flex-row gap-6 sm:gap-8 md:gap-10 lg:gap-12 items-center">
          {/* Left Video */}
          <div className="w-full md:w-[54%] flex justify-center">
            <div className="relative w-full rounded-2xl sm:rounded-3xl p-1.5 bg-white/80 shadow-[0_24px_60px_-15px_rgba(24,24,27,0.14)] ring-1 ring-[var(--border)]">
              <div className="w-full rounded-[14px] sm:rounded-[20px] overflow-hidden bg-black">
                <video
                  className="block w-full h-auto"
                  style={{ aspectRatio: "16/9" }}
                  width={1920}
                  height={1080}
                  autoPlay
                  loop
                  muted
                  playsInline
                  preload="metadata"
                >
                  <source
                    src={`${VIDEO_BASE}/hero-banner-desktop.mp4`}
                    media="(min-width: 768px)"
                    type="video/mp4"
                  />
                  <source
                    src={`${VIDEO_BASE}/hero-banner-mobile.mp4`}
                    type="video/mp4"
                  />
                </video>
              </div>
            </div>
          </div>

          {/* Right Heading & CTAs */}
          <div className="w-full md:w-[46%] flex flex-col justify-center space-y-3 sm:space-y-4 md:space-y-5 text-center md:text-left">
            <div className="inline-flex items-center gap-1.5 self-center md:self-start px-3 py-1 rounded-full bg-white/90 border border-[var(--border)] shadow-xs text-[11px] sm:text-xs font-semibold text-[var(--brand-end)]">
              <Sparkles className="w-3.5 h-3.5" />
              <span>Instant 1080p HD • WhatsApp Ready</span>
            </div>

            <h1
              className="text-2xl sm:text-3xl md:text-4xl lg:text-[42px] xl:text-5xl font-bold leading-[1.14] tracking-tight text-[var(--foreground)]"
              style={{ fontFamily: "var(--font-header)" }}
            >
              Instant Video Invitations at the{" "}
              <span className="brand-gradient-text">Most Affordable Price</span>
            </h1>

            <p
              className="text-sm sm:text-base lg:text-[17px] text-[var(--muted-foreground)] leading-relaxed max-w-lg mx-auto md:mx-0"
              style={{ fontFamily: "var(--font-body)" }}
            >
              Customize every detail with a live preview. Edit first, pay later
              only when satisfied, and download instantly in full HD.
            </p>

            <div className="pt-1 flex flex-wrap gap-2.5 sm:gap-3 justify-center md:justify-start">
              <Link
                href="/category/wedding"
                className="inline-flex items-center justify-center gap-2 px-6 sm:px-7 py-2.5 sm:py-3 rounded-full shadow-brand-glow hover:opacity-95 transition-all duration-200 hover:-translate-y-0.5 text-white font-semibold text-sm sm:text-base cursor-pointer"
                style={{
                  background:
                    "linear-gradient(90deg, var(--brand-start), var(--brand-end))",
                  fontFamily: "var(--font-header)",
                }}
              >
                Explore Templates
                <ArrowRight className="w-4 h-4 shrink-0" />
              </Link>

              <button
                type="button"
                onClick={() => setHowToOpen(true)}
                aria-label="How to use InviteBazar"
                className="inline-flex items-center justify-center gap-2 px-5 sm:px-6 py-2.5 sm:py-3 rounded-full bg-white border border-[var(--border)] shadow-xs hover:border-[var(--brand-end)]/50 hover:text-[var(--brand-end)] transition-all duration-200 text-[var(--foreground)] font-semibold text-sm sm:text-base cursor-pointer"
                style={{ fontFamily: "var(--font-header)" }}
              >
                <CirclePlay className="w-4 h-4 sm:w-5 sm:h-5 shrink-0 text-[var(--brand-end)]" />
                How to Use
              </button>
            </div>

            <div className="pt-1 flex flex-wrap items-center justify-center md:justify-start gap-x-4 gap-y-1.5 text-xs text-[var(--muted-foreground)] font-medium">
              <span className="inline-flex items-center gap-1.5">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" />
                Edit First, Pay Later
              </span>
              <span className="inline-flex items-center gap-1.5">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" />
                No Watermark in HD
              </span>
              <span className="inline-flex items-center gap-1.5">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" />
                Free Song Change
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* How to Use Modal */}
      {howToOpen && (
        <div
          className="fixed inset-0 h-dvh z-[1100] flex items-start justify-center px-3 sm:px-6 bg-black/70 backdrop-blur-sm"
          style={{
            paddingTop: "calc(3.5rem + env(safe-area-inset-top))",
            paddingBottom: "calc(2.5rem + env(safe-area-inset-bottom))",
          }}
          role="dialog"
          aria-modal="true"
          aria-label="How to use InviteBazar"
          onClick={() => setHowToOpen(false)}
        >
          <div
            className="relative w-full max-w-4xl aspect-[9/16]"
            style={{
              width:
                "min(100%, 56rem, (100dvh - 3.5rem - 2.5rem) * 9 / 16)",
            }}
          >
            <video
              onClick={(e) => e.stopPropagation()}
              className="block w-full h-full object-contain rounded-xl sm:rounded-2xl shadow-2xl bg-black"
              controls
              autoPlay
              playsInline
              preload="auto"
            >
              <source
                src={`${VIDEO_BASE}/how-to-use-1080p.mp4`}
                media="(min-width: 1024px)"
                type="video/mp4"
              />
              <source
                src={`${VIDEO_BASE}/how-to-use-compressed.mp4`}
                type="video/mp4"
              />
            </video>
            <button
              type="button"
              onClick={() => setHowToOpen(false)}
              aria-label="Close video"
              className="absolute -top-12 right-0 inline-flex items-center justify-center w-9 h-9 sm:w-10 sm:h-10 rounded-full bg-black/55 hover:bg-black/75 text-white transition-colors cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>
      )}
    </section>
  );
}

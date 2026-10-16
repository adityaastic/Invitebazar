"use client";

import React, { useState, useEffect } from "react";
import { CirclePlay, X } from "lucide-react";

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
      className="relative w-full py-6 sm:py-8 md:py-12 lg:py-16 xl:py-20 overflow-hidden"
      style={{
        background:
          "linear-gradient(to bottom, rgba(255,153,102,0.15), rgba(255,94,98,0.15), white)",
      }}
    >
      <div className="px-3 sm:px-4 md:px-6 lg:px-8 max-w-[1400px] mx-auto">
        <div className="flex flex-col md:flex-row gap-4 sm:gap-6 md:gap-8 lg:gap-10 xl:gap-12 items-center">
          {/* Left Video */}
          <div className="w-full md:w-[55%] flex justify-center">
            <div className="w-full rounded-xl sm:rounded-2xl md:rounded-[28px] overflow-hidden shadow-2xl border border-gray-200/70">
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

          {/* Right Heading & How to Use CTA */}
          <div className="w-full md:w-[45%] flex flex-col justify-center space-y-2 sm:space-y-3 md:space-y-4 lg:space-y-5 text-center md:text-left">
            <h1
              className="text-xl sm:text-2xl md:text-3xl lg:text-4xl xl:text-5xl font-bold leading-tight text-gray-900"
              style={{ fontFamily: "var(--font-header)" }}
            >
              Instant Video Invitations at the{" "}
              <span style={{ color: "#FF9966" }}>Most Affordable Price</span>
            </h1>
            <p
              className="text-xs sm:text-sm md:text-base lg:text-lg text-gray-600 leading-relaxed max-w-md mx-auto md:mx-0"
              style={{ fontFamily: "var(--font-body)" }}
            >
              Customize every detail with a live preview. Edit first, pay later
              only when satisfied, and download instantly in full HD.
            </p>
            <div className="pt-1 sm:pt-2 flex flex-wrap gap-2 sm:gap-3 justify-center md:justify-start">
              <button
                type="button"
                onClick={() => setHowToOpen(true)}
                aria-label="How to use Invite Maker"
                className="inline-flex items-center justify-center gap-2 px-5 sm:px-6 md:px-8 py-2 sm:py-2.5 md:py-3 rounded-full shadow-lg hover:shadow-xl transition-all duration-300 transform hover:scale-105 text-white font-semibold text-sm sm:text-base cursor-pointer"
                style={{
                  background:
                    "linear-gradient(90deg, var(--brand-start), var(--brand-end))",
                  fontFamily: "var(--font-header)",
                }}
              >
                <CirclePlay className="w-4 h-4 sm:w-5 sm:h-5 shrink-0" />
                How to Use
              </button>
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
          aria-label="How to use Invite Maker"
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

"use client";

import React, { useState } from "react";
import { ChevronDown } from "lucide-react";
import { FAQ_ITEMS } from "@/lib/constants";

export default function FaqSection() {
  const [openIndices, setOpenIndices] = useState<number[]>([]);

  const toggle = (idx: number) => {
    setOpenIndices((prev) =>
      prev.includes(idx) ? prev.filter((i) => i !== idx) : [...prev, idx]
    );
  };

  return (
    <section
      className="w-full pt-8 sm:pt-12 md:pt-14 pb-10 sm:pb-14 md:pb-16 lg:pb-20"
      style={{
        background:
          "linear-gradient(to bottom, rgba(255, 153, 102, 0.08), rgba(255, 94, 98, 0.08), var(--card))",
      }}
    >
      <div className="px-3 sm:px-4 md:px-6 lg:px-8 max-w-[1400px] mx-auto">
        <div className="text-center mb-8 sm:mb-10 md:mb-12">
          <h2
            className="text-2xl sm:text-3xl md:text-4xl lg:text-5xl font-bold mb-3 sm:mb-4 tracking-tight px-2"
            style={{
              fontFamily: "var(--font-header)",
              color: "var(--foreground)",
            }}
          >
            Frequently Asked{" "}
            <span style={{ color: "var(--brand-end)" }}>Questions</span>
          </h2>
          <p
            className="text-sm sm:text-base md:text-lg max-w-3xl mx-auto px-2"
            style={{
              color: "var(--muted-foreground)",
              fontFamily: "var(--font-body)",
            }}
          >
            Everything you need to know about creating beautiful video
            invitations with InviteBazar
          </p>
        </div>

        <div className="max-w-4xl mx-auto space-y-3 sm:space-y-4">
          {FAQ_ITEMS.map((item, idx) => {
            const isOpen = openIndices.includes(idx);
            return (
              <div
                key={idx}
                className="rounded-xl border border-[var(--border)]/70 bg-[var(--card)] shadow-sm overflow-hidden transition-all duration-200"
              >
                <button
                  type="button"
                  onClick={() => toggle(idx)}
                  aria-expanded={isOpen}
                  className={`w-full px-5 sm:px-6 py-4 sm:py-5 text-left flex items-center justify-between gap-4 transition-colors cursor-pointer ${
                    isOpen ? "bg-[var(--muted)]/60" : "hover:bg-[var(--muted)]/30"
                  }`}
                >
                  <span
                    className="text-sm sm:text-base font-semibold flex-1 pr-2 transition-colors"
                    style={{
                      fontFamily: "var(--font-header)",
                      color: isOpen ? "var(--brand-end)" : "var(--foreground)",
                    }}
                  >
                    {item.question}
                  </span>
                  <span
                    className="w-7 h-7 sm:w-8 sm:h-8 rounded-full flex items-center justify-center shrink-0 transition-all duration-200"
                    style={{
                      backgroundColor: isOpen
                        ? "var(--brand-end)"
                        : "var(--muted)",
                      color: isOpen ? "#ffffff" : "var(--foreground)",
                    }}
                  >
                    <ChevronDown
                      className={`w-4 h-4 transition-transform duration-200 ${
                        isOpen ? "rotate-180" : ""
                      }`}
                    />
                  </span>
                </button>
                {isOpen && (
                  <div
                    className="px-5 sm:px-6 pb-5 pt-2 text-xs sm:text-sm md:text-base leading-relaxed border-t border-[var(--border)]/50"
                    style={{
                      color: "var(--muted-foreground)",
                      fontFamily: "var(--font-body)",
                    }}
                  >
                    {item.answer}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}

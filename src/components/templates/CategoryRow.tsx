"use client";

import React, { useRef, useState, useEffect, useCallback } from "react";
import Link from "next/link";
import { TemplateItem } from "@/lib/constants";
import { getCategoryHref } from "@/lib/catalog";
import TemplateCard from "./TemplateCard";

interface CategoryRowProps {
  title: string;
  categoryName: string;
  templates: TemplateItem[];
}

function getMaskImage(atStart: boolean, atEnd: boolean): string | undefined {
  if (atStart && atEnd) return undefined;
  const leftFade = "transparent 0%, #000 7%";
  const rightFade = "#000 93%, transparent 100%";
  if (atStart) return `linear-gradient(to right, ${rightFade})`;
  if (atEnd) return `linear-gradient(to right, ${leftFade})`;
  return `linear-gradient(to right, ${leftFade}, ${rightFade})`;
}

export default function CategoryRow({
  title,
  categoryName,
  templates,
}: CategoryRowProps) {
  const listRef = useRef<HTMLUListElement | null>(null);
  const [scrollState, setScrollState] = useState({ atStart: true, atEnd: false });

  const updateScrollState = useCallback(() => {
    const el = listRef.current;
    if (!el) return;
    const maxScroll = el.scrollWidth - el.clientWidth;
    setScrollState({
      atStart: el.scrollLeft <= 2,
      atEnd: maxScroll <= 2 || el.scrollLeft >= maxScroll - 2,
    });
  }, []);

  useEffect(() => {
    updateScrollState();
    const el = listRef.current;
    if (!el) return;
    const ro = new ResizeObserver(updateScrollState);
    ro.observe(el);
    return () => ro.disconnect();
  }, [updateScrollState, templates.length]);

  if (templates.length === 0) return null;

  const rowId = `row-${categoryName.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`;
  const viewAllHref = getCategoryHref(categoryName);

  const scrollByDir = (dir: -1 | 1) => {
    const el = listRef.current;
    if (!el) return;
    el.scrollBy({ left: dir * el.clientWidth * 0.9, behavior: "smooth" });
  };

  const maskImg = getMaskImage(scrollState.atStart, scrollState.atEnd);

  return (
    <section
      className="mb-6 sm:mb-8"
      aria-labelledby={rowId}
      style={{ paddingBlock: 0 }}
    >
      <div className="mx-auto w-full max-w-[1400px] px-3 sm:px-4 md:px-6 lg:px-8 mb-3 flex items-center justify-between gap-4 sm:mb-4">
        <h2
          id={rowId}
          className="text-xl sm:text-2xl font-bold tracking-tight text-foreground"
          style={{ fontFamily: "var(--font-header)" }}
        >
          {title.startsWith(categoryName) ? (
            <>
              {categoryName}
              {title.slice(categoryName.length) && (
                <span className="brand-gradient-text">
                  {title.slice(categoryName.length)}
                </span>
              )}
            </>
          ) : (
            title
          )}
        </h2>
        <Link
          href={viewAllHref}
          aria-label={`View all ${title}`}
          className="inline-flex flex-shrink-0 items-center gap-1 rounded-full border border-[var(--border)] bg-[var(--card)] px-3.5 py-1.5 text-xs sm:text-sm font-semibold text-[var(--brand-end)] shadow-xs transition-all hover:border-[var(--brand-end)]/50 hover:bg-rose-50/40"
        >
          View All
          <svg
            className="h-3.5 w-3.5"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.5"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <path d="M9 5l7 7-7 7" />
          </svg>
        </Link>
      </div>

      <div className="mx-auto w-full max-w-[1400px] px-3 sm:px-4 md:px-6 lg:px-8 relative">
        <ul
          ref={listRef}
          onScroll={updateScrollState}
          className="no-scrollbar m-0 flex w-full list-none gap-3 overflow-x-auto p-0 pb-1 sm:gap-4"
          style={{
            scrollbarWidth: "none",
            WebkitMaskImage: maskImg,
            maskImage: maskImg,
          }}
        >
          {templates.map((t, idx) => (
            <li
              key={`${t._id}-${idx}`}
              className="basis-[calc((100%-0.75rem)/2)] sm:basis-[calc((100%-2rem)/3)] md:basis-[calc((100%-3rem)/4)] lg:basis-[calc((100%-4rem)/5)] min-w-0 flex-none"
            >
              <TemplateCard template={t} listName={`Category: ${categoryName}`} />
            </li>
          ))}
        </ul>

        {templates.length > 2 && (
          <>
            <button
              type="button"
              onClick={() => scrollByDir(-1)}
              aria-label={`Scroll ${title} left`}
              className="absolute left-1.5 top-[34%] z-10 hidden h-10 w-10 items-center justify-center rounded-full border border-[var(--border)] bg-white/95 backdrop-blur-sm text-foreground shadow-lg transition-all hover:scale-105 hover:border-[var(--brand-end)]/50 hover:text-[var(--brand-end)] md:flex cursor-pointer"
            >
              <svg
                className="h-4 w-4"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.5"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path d="M15 5l-7 7 7 7" />
              </svg>
            </button>
            <button
              type="button"
              onClick={() => scrollByDir(1)}
              aria-label={`Scroll ${title} right`}
              className="absolute right-1.5 top-[34%] z-10 hidden h-10 w-10 items-center justify-center rounded-full border border-[var(--border)] bg-white/95 backdrop-blur-sm text-foreground shadow-lg transition-all hover:scale-105 hover:border-[var(--brand-end)]/50 hover:text-[var(--brand-end)] md:flex cursor-pointer"
            >
              <svg
                className="h-4 w-4"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.5"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path d="M9 5l7 7-7 7" />
              </svg>
            </button>
          </>
        )}
      </div>
    </section>
  );
}

"use client";

import React from "react";
import Link from "next/link";
import { POPULAR_CATEGORIES_GRID } from "@/lib/constants";

export default function PopularCategories() {
  return (
    <section className="w-full py-8 sm:py-12 md:py-16 lg:py-20">
      <div className="px-3 sm:px-4 md:px-6 lg:px-8 max-w-[1400px] mx-auto">
        <div className="text-center mb-6 sm:mb-8 md:mb-10 lg:mb-12 xl:mb-16">
          <h2
            className="text-xl sm:text-2xl md:text-3xl lg:text-4xl xl:text-5xl font-bold text-balance leading-tight px-2"
            style={{
              fontFamily: "var(--font-header)",
              color: "var(--foreground)",
            }}
          >
            Popular{" "}
            <span style={{ color: "var(--brand-end)" }}>
              Invitation Categories
            </span>
          </h2>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-2 lg:grid-cols-4 gap-3.5 sm:gap-5 md:gap-6 lg:gap-7">
          {POPULAR_CATEGORIES_GRID.map((cat) => (
            <Link
              key={cat.id}
              href={`/category/${cat.slug}`}
              className="group relative rounded-2xl overflow-hidden border border-[var(--border)]/80 bg-[var(--card)] shadow-sm hover:shadow-xl hover:-translate-y-1 transition-all duration-300 cursor-pointer block"
            >
              <div className={`relative w-full aspect-square ${cat.bgColor}`}>
                <img
                  src={cat.image}
                  alt={`${cat.title} video invitation templates`}
                  className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105"
                />
                <div className="pointer-events-none absolute inset-x-0 bottom-0 h-2/5 bg-gradient-to-t from-black/60 via-black/20 to-transparent" />
              </div>
              <div className="absolute bottom-0 left-0 right-0 flex justify-center pb-3 sm:pb-4 md:pb-5 px-2.5">
                <div className="rounded-full px-3.5 sm:px-4 md:px-5 py-1.5 sm:py-2 transition-all duration-200 bg-black/75 backdrop-blur-md ring-1 ring-white/20 group-hover:bg-gradient-to-r group-hover:from-[var(--brand-start)] group-hover:to-[var(--brand-end)] group-hover:ring-transparent shadow-lg">
                  <span
                    className="text-white font-semibold text-xs sm:text-sm md:text-[15px] whitespace-nowrap"
                    style={{ fontFamily: "var(--font-header)" }}
                  >
                    {cat.title}
                  </span>
                </div>
              </div>
            </Link>
          ))}
        </div>
      </div>
    </section>
  );
}

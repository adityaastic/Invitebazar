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

        <div className="grid grid-cols-2 sm:grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4 md:gap-5 lg:gap-6 xl:gap-8">
          {POPULAR_CATEGORIES_GRID.map((cat) => (
            <Link
              key={cat.id}
              href={`/category/${cat.slug}`}
              className="group relative rounded-xl sm:rounded-2xl overflow-hidden shadow-md hover:shadow-xl transition-all duration-300 cursor-pointer block"
            >
              <div className={`relative w-full aspect-square ${cat.bgColor}`}>
                <img
                  src={cat.image}
                  alt={`${cat.title} video invitation templates`}
                  className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-110"
                />
              </div>
              <div className="absolute bottom-0 left-0 right-0 flex justify-center pb-2 sm:pb-3 md:pb-4 lg:pb-6 xl:pb-8 px-2">
                <div
                  className="rounded-full px-2 sm:px-3 md:px-4 lg:px-5 xl:px-6 py-1.5 sm:py-2 md:py-2.5 transition-colors duration-200 bg-[var(--foreground)] group-hover:bg-[var(--brand-end)]"
                >
                  <span
                    className="text-white font-semibold text-[10px] sm:text-xs md:text-sm lg:text-base whitespace-nowrap"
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

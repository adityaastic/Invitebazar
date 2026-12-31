"use client";

import React, { useState, useEffect, useMemo } from "react";
import {
  Search,
  X,
  ArrowUpDown,
  ChevronDown,
  Eye,
  CreditCard,
  DollarSign,
  Download,
  Headphones,
} from "lucide-react";
import {
  FAQ_ITEMS,
  KEYWORD_PILL_COLORS,
  TemplateItem,
} from "@/lib/constants";
import { ALL_KEYWORDS, filterAndSortTemplates } from "@/lib/catalog";
import TemplateCard from "@/components/templates/TemplateCard";
import { r2ImageUrl } from "@/lib/media";

const THREE_STEPS = [
  {
    id: 1,
    title: "Pick a Template",
    description:
      "Choose from beautifully crafted video designs for every celebration.",
    image: r2ImageUrl("/howitowrk/works-1.png"),
  },
  {
    id: 2,
    title: "Add Your Details",
    description:
      "Edit names, dates, venues & captions with our live preview editor.",
    image: r2ImageUrl("/howitowrk/works-2.png"),
  },
  {
    id: 3,
    title: "Download in HD",
    description:
      "Pay only when satisfied and download your full-HD video instantly.",
    image: r2ImageUrl("/howitowrk/works-3.png"),
  },
];

const WHY_FEATURES = [
  {
    icon: Eye,
    title: "Instant Live Preview",
    description:
      "See every change in real-time before downloading your final HD video.",
    zIndex: 5,
    left: "25%",
    top: "0%",
  },
  {
    icon: CreditCard,
    title: "Edit First, Pay Later",
    description: "Make unlimited edits. Pay only when you're 100% satisfied.",
    zIndex: 4,
    left: "50%",
    top: "0%",
  },
  {
    icon: DollarSign,
    title: "Affordable Pricing",
    description:
      "Premium-quality video invites at a fraction of traditional design costs.",
    zIndex: 5,
    left: "75%",
    top: "0%",
  },
  {
    icon: Download,
    title: "HD Download",
    description:
      "Export crisp full-HD invites ready to share on Instagram & WhatsApp.",
    zIndex: 2,
    left: "37.5%",
    top: "clamp(18%, 22vw, 28%)",
  },
  {
    icon: Headphones,
    title: "24/7 Support",
    description:
      "Have questions? Our Insta support team is always available to help.",
    zIndex: 3,
    left: "62.5%",
    top: "clamp(18%, 22vw, 28%)",
  },
];

export default function HomeDynamicSections() {
  const [searchInput, setSearchInput] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [selectedKeywords, setSelectedKeywords] = useState<string[]>([]);
  const [sortBy, setSortBy] = useState<"createdAt" | "updatedAt" | "title" | "price">(
    "createdAt"
  );
  const [sortOrder, setSortOrder] = useState<"asc" | "desc">("desc");
  const [visibleCount, setVisibleCount] = useState(20);
  const [openFaqIndices, setOpenFaqIndices] = useState<number[]>([]);

  useEffect(() => {
    const t = setTimeout(() => setDebouncedSearch(searchInput), 250);
    return () => clearTimeout(t);
  }, [searchInput]);

  const isFiltering = Boolean(
    debouncedSearch.trim() || selectedKeywords.length > 0
  );

  useEffect(() => {
    if (typeof document === "undefined") return;
    if (isFiltering) {
      document.body.dataset.searching = "1";
    } else {
      delete document.body.dataset.searching;
    }
    return () => {
      delete document.body.dataset.searching;
    };
  }, [isFiltering]);

  const filteredResult = useMemo(() => {
    if (!isFiltering) return { templates: [] as TemplateItem[], total: 0 };
    return filterAndSortTemplates({
      search: debouncedSearch,
      keywords: selectedKeywords,
      sortBy,
      sortOrder,
      page: 0,
      pageSize: visibleCount,
    });
  }, [isFiltering, debouncedSearch, selectedKeywords, sortBy, sortOrder, visibleCount]);

  // Split keywords into 2 rows for opposite-direction marquees
  const { row1Keywords, row2Keywords } = useMemo(() => {
    const topKeywords = ALL_KEYWORDS.slice(0, 40);
    const mid = Math.ceil(topKeywords.length / 2);
    const r1 = topKeywords.slice(0, mid);
    const r2 = topKeywords.slice(mid);
    return {
      row1Keywords: [...r1, ...r1],
      row2Keywords: [...r2, ...r2],
    };
  }, []);

  const toggleKeyword = (kwName: string) => {
    setSelectedKeywords((prev) =>
      prev.includes(kwName)
        ? prev.filter((k) => k !== kwName)
        : [...prev, kwName]
    );
  };

  const toggleFaq = (idx: number) => {
    setOpenFaqIndices((prev) =>
      prev.includes(idx) ? prev.filter((i) => i !== idx) : [...prev, idx]
    );
  };

  return (
    <>
      {/* OUR POPULAR # + Search & Sort Section */}
      <div className="w-full -mt-6 overflow-x-hidden">
        <div className="px-2 sm:px-4 md:px-6 lg:px-8 max-w-[1400px] mx-auto pt-4 sm:pt-6 md:pt-8 lg:pt-10 pb-4 sm:pb-6 md:pb-8 lg:pb-10">
          {/* OUR POPULAR # Marquee */}
          <div className="mb-8 space-y-3 overflow-hidden">
            <h2
              className="text-xl sm:text-2xl md:text-3xl font-bold text-center"
              style={{
                fontFamily: "var(--font-header)",
                color: "var(--foreground)",
              }}
            >
              OUR POPULAR{" "}
              <span style={{ color: "var(--brand-end)" }}>#</span>
            </h2>
            <div className="space-y-2 py-2 overflow-hidden">
              {/* Row 1: Marquee Left */}
              <div className="marquee-row">
                <div className="marquee-track marquee-left gap-2">
                  {row1Keywords.map((kw, idx) => {
                    const isSelected = selectedKeywords.includes(kw.name);
                    const colorClass =
                      KEYWORD_PILL_COLORS[idx % KEYWORD_PILL_COLORS.length];
                    return (
                      <button
                        key={`r1-${kw._id}-${idx}`}
                        type="button"
                        onClick={() => toggleKeyword(kw.name)}
                        aria-pressed={isSelected}
                        className={`px-3 py-1.5 rounded-full text-white text-xs font-medium whitespace-nowrap transition-all duration-200 shrink-0 shadow-sm hover:shadow-md cursor-pointer ${colorClass} ${
                          isSelected
                            ? "ring-2 ring-offset-2 ring-white scale-105 font-semibold"
                            : "hover:scale-105"
                        }`}
                      >
                        #{kw.name}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Row 2: Marquee Right */}
              <div className="marquee-row">
                <div className="marquee-track marquee-right gap-2">
                  {row2Keywords.map((kw, idx) => {
                    const isSelected = selectedKeywords.includes(kw.name);
                    const colorClass =
                      KEYWORD_PILL_COLORS[
                        (idx + 3) % KEYWORD_PILL_COLORS.length
                      ];
                    return (
                      <button
                        key={`r2-${kw._id}-${idx}`}
                        type="button"
                        onClick={() => toggleKeyword(kw.name)}
                        aria-pressed={isSelected}
                        className={`px-3 py-1.5 rounded-full text-white text-xs font-medium whitespace-nowrap transition-all duration-200 shrink-0 shadow-sm hover:shadow-md cursor-pointer ${colorClass} ${
                          isSelected
                            ? "ring-2 ring-offset-2 ring-white scale-105 font-semibold"
                            : "hover:scale-105"
                        }`}
                      >
                        #{kw.name}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>

          {/* Sticky Search & Sort Bar */}
          <div className="mb-8 space-y-4 sticky top-0 z-30 bg-[var(--background)]/95 backdrop-blur-sm py-4 -mx-2 sm:-mx-4 md:-mx-6 lg:-mx-8 px-2 sm:px-4 md:px-6 lg:px-8 border-b border-[var(--border)]/50 transition-all overflow-x-hidden">
            <div className="flex flex-col sm:flex-row gap-4 items-stretch sm:items-center justify-between min-w-0">
              <div className="relative flex-1 max-w-md min-w-0">
                <Search
                  className="absolute left-3 top-1/2 -translate-y-1/2 w-5 h-5 pointer-events-none"
                  style={{ color: "var(--muted-foreground)" }}
                />
                <input
                  type="text"
                  placeholder="Search templates, keywords, categories..."
                  value={searchInput}
                  onChange={(e) => setSearchInput(e.target.value)}
                  className="w-full pl-10 pr-10 py-2.5 rounded-lg border text-sm transition-colors focus:outline-none focus:ring-2 focus:ring-offset-1 bg-[var(--card)] border-[var(--border)] text-[var(--foreground)]"
                />
                {searchInput && (
                  <button
                    type="button"
                    onClick={() => setSearchInput("")}
                    aria-label="Clear search"
                    className="absolute right-3 top-1/2 -translate-y-1/2 p-1 rounded-full hover:bg-gray-100 transition-colors cursor-pointer"
                  >
                    <X className="w-4 h-4 text-gray-500" />
                  </button>
                )}
              </div>

              <div className="flex items-center gap-2 sm:gap-3 flex-wrap min-w-0">
                <div className="flex items-center gap-1.5 sm:gap-2 min-w-0 flex-1 sm:flex-initial">
                  <ArrowUpDown className="w-4 h-4 shrink-0 text-[var(--muted-foreground)]" />
                  <label
                    htmlFor="home-sort-select"
                    className="text-xs sm:text-sm font-medium whitespace-nowrap shrink-0 text-[var(--muted-foreground)]"
                  >
                    Sort by:
                  </label>
                  <select
                    id="home-sort-select"
                    value={sortBy}
                    onChange={(e) =>
                      setSortBy(
                        e.target.value as
                          | "createdAt"
                          | "updatedAt"
                          | "title"
                          | "price"
                      )
                    }
                    className="px-2 sm:px-3 py-2 rounded-lg border text-xs sm:text-sm transition-colors focus:outline-none focus:ring-2 focus:ring-offset-1 cursor-pointer min-w-0 flex-1 sm:flex-initial bg-[var(--card)] border-[var(--border)] text-[var(--foreground)]"
                  >
                    <option value="createdAt">Recently Added</option>
                    <option value="updatedAt">Recently Updated</option>
                    <option value="title">Title (A–Z)</option>
                    <option value="price">Price</option>
                  </select>
                  <button
                    type="button"
                    onClick={() =>
                      setSortOrder((prev) => (prev === "asc" ? "desc" : "asc"))
                    }
                    className="px-2.5 sm:px-3 py-2 rounded-lg border text-xs sm:text-sm font-medium transition-colors hover:bg-gray-50 shrink-0 cursor-pointer bg-[var(--card)] border-[var(--border)] text-[var(--foreground)]"
                    title={`Sort ${
                      sortOrder === "asc" ? "Descending" : "Ascending"
                    }`}
                  >
                    {sortOrder === "asc" ? "↑ Asc" : "↓ Desc"}
                  </button>
                </div>
              </div>
            </div>

            {/* Active Filter Chips */}
            {isFiltering && (
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-xs font-medium text-[var(--muted-foreground)]">
                  Active filters:
                </span>
                {selectedKeywords.map((kw) => (
                  <span
                    key={kw}
                    className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-medium bg-[var(--muted)] text-[var(--foreground)]"
                  >
                    Keyword: #{kw}
                    <button
                      type="button"
                      onClick={() => toggleKeyword(kw)}
                      className="hover:opacity-70 transition-opacity cursor-pointer"
                      aria-label={`Remove ${kw} keyword filter`}
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </span>
                ))}
                {debouncedSearch && (
                  <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-medium bg-[var(--muted)] text-[var(--foreground)]">
                    Search: &ldquo;{debouncedSearch}&rdquo;
                    <button
                      type="button"
                      onClick={() => setSearchInput("")}
                      className="hover:opacity-70 transition-opacity cursor-pointer"
                      aria-label="Clear search"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </span>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setSelectedKeywords([]);
                    setSearchInput("");
                  }}
                  className="text-xs font-medium underline hover:opacity-70 transition-opacity cursor-pointer"
                  style={{ color: "var(--accent)" }}
                >
                  Clear all
                </button>
              </div>
            )}
          </div>

          {/* Filtered All Templates Grid (shown when searching or filtering by #Keyword) */}
          {isFiltering && (
            <>
              <div className="mb-6 sm:mb-8 flex items-center justify-between">
                <h2
                  className="text-xl sm:text-2xl md:text-3xl font-bold"
                  style={{
                    fontFamily: "var(--font-header)",
                    color: "var(--foreground)",
                  }}
                >
                  All{" "}
                  <span style={{ color: "var(--brand-end)" }}>Templates</span>{" "}
                  <span className="text-sm font-normal text-muted-foreground">
                    ({filteredResult.total} results)
                  </span>
                </h2>
              </div>

              {filteredResult.templates.length > 0 ? (
                <>
                  <div className="grid grid-cols-2 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-2 sm:gap-3 md:gap-4 lg:gap-5 xl:gap-6">
                    {filteredResult.templates.map((t) => (
                      <TemplateCard
                        key={t._id}
                        template={t}
                        listName="Home All Templates"
                      />
                    ))}
                  </div>
                  {filteredResult.total > visibleCount && (
                    <div className="mt-8 flex justify-center">
                      <button
                        type="button"
                        onClick={() => setVisibleCount((prev) => prev + 20)}
                        className="px-6 py-2.5 rounded-full text-white text-sm font-semibold shadow-md hover:opacity-90 transition cursor-pointer"
                        style={{
                          background:
                            "linear-gradient(90deg, var(--brand-start), var(--brand-end))",
                        }}
                      >
                        Load More Templates
                      </button>
                    </div>
                  )}
                </>
              ) : (
                <div className="text-center py-12">
                  <p className="text-base mb-2 text-[var(--muted-foreground)]">
                    No templates found matching your criteria.
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedKeywords([]);
                      setSearchInput("");
                    }}
                    className="text-sm font-medium underline hover:opacity-70 transition-opacity mt-2 cursor-pointer"
                    style={{ color: "var(--accent)" }}
                  >
                    Clear filters to see all templates
                  </button>
                </div>
              )}
            </>
          )}
        </div>
      </div>

      {/* Create Your Invite in 3 Simple Steps */}
      <section
        className="w-full pt-6 md:pt-8 lg:pt-10 pb-12 md:pb-16 lg:pb-20 relative"
        style={{
          background:
            "linear-gradient(to bottom, rgba(255,153,102,0.08), rgba(255,94,98,0.08), var(--card))",
        }}
      >
        <div
          className="absolute top-0 left-1/4 w-64 h-64 rounded-full blur-3xl opacity-20 -z-0"
          style={{ backgroundColor: "var(--brand-start)" }}
        />
        <div
          className="absolute bottom-0 right-1/4 w-64 h-64 rounded-full blur-3xl opacity-20 -z-0"
          style={{ backgroundColor: "var(--brand-end)" }}
        />
        <div className="px-3 sm:px-4 md:px-6 lg:px-8 max-w-[1400px] mx-auto relative z-10">
          <div className="text-center mb-6 sm:mb-8 md:mb-12">
            <h2
              className="text-xl sm:text-2xl md:text-3xl lg:text-4xl xl:text-5xl font-bold px-2"
              style={{
                fontFamily: "var(--font-header)",
                color: "var(--foreground)",
              }}
            >
              Create Your Invite in{" "}
              <span style={{ color: "var(--brand-end)" }}>3 Simple Steps</span>
            </h2>
          </div>

          <div className="mt-8 sm:mt-10 md:mt-12 grid gap-5 sm:gap-6 md:gap-8 md:grid-cols-3">
            {THREE_STEPS.map((step) => (
              <div
                key={step.id}
                className="relative rounded-2xl bg-[var(--card)]/90 backdrop-blur-xs border border-[var(--border)]/80 p-6 sm:p-7 text-center shadow-[0_6px_24px_-8px_rgba(24,24,27,0.08)] hover:-translate-y-1 hover:shadow-[0_14px_32px_-10px_rgba(24,24,27,0.12)] transition-all duration-300"
              >
                <span className="inline-flex items-center justify-center px-3 py-1 rounded-full text-[11px] font-bold tracking-wider uppercase text-white brand-gradient-bg shadow-xs mb-4">
                  Step 0{step.id}
                </span>
                <div className="relative mx-auto mb-4 sm:mb-5 h-32 w-32 sm:h-36 sm:w-36 md:h-40 md:w-40">
                  <img
                    src={step.image}
                    alt={step.title}
                    width={192}
                    height={192}
                    className="h-full w-full object-contain"
                  />
                </div>
                <h3
                  className="text-lg sm:text-xl font-bold mb-2 px-2"
                  style={{
                    fontFamily: "var(--font-header)",
                    color: "var(--foreground)",
                  }}
                >
                  {step.title}
                </h3>
                <p
                  className="text-xs sm:text-sm md:text-[15px] leading-relaxed px-1"
                  style={{
                    color: "var(--muted-foreground)",
                    fontFamily: "var(--font-body)",
                  }}
                >
                  {step.description}
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Why InviteBazar (5-circle staggered layout on desktop + carousel on mobile) */}
      <section className="w-full py-4 sm:py-6">
        <div className="px-4 sm:px-6 max-w-[1400px] mx-auto">
          <div className="text-center mb-6 sm:mb-8">
            <h2
              className="text-2xl md:text-4xl font-bold text-balance leading-tight px-2"
              style={{
                fontFamily: "var(--font-header)",
                color: "var(--foreground)",
              }}
            >
              Why{" "}
              <span style={{ color: "var(--brand-end)" }}>InviteBazar</span>
            </h2>
          </div>

          {/* Mobile Horizontal Scroll */}
          <div className="block md:hidden w-full py-4 overflow-x-auto no-scrollbar">
            <div className="flex gap-3 px-2">
              {WHY_FEATURES.map((feat, i) => {
                const IconComp = feat.icon;
                return (
                  <div
                    key={i}
                    className="flex justify-center flex-none"
                    style={{ width: "175px", height: "175px" }}
                  >
                    <div className="group relative w-full h-full">
                      <div
                        className="absolute inset-0 rounded-full"
                        style={{
                          background:
                            "linear-gradient(90deg, var(--brand-start), var(--brand-end))",
                        }}
                      />
                      <div
                        className="absolute inset-[2px] rounded-full flex flex-col items-center justify-center p-3 text-center"
                        style={{ backgroundColor: "var(--card)" }}
                      >
                        <div
                          className="w-9 h-9 rounded-full flex items-center justify-center mb-1.5 text-white shrink-0"
                          style={{
                            background:
                              "linear-gradient(90deg, var(--brand-start), var(--brand-end))",
                          }}
                        >
                          <IconComp className="w-4 h-4" />
                        </div>
                        <h3
                          className="font-semibold text-xs mb-1"
                          style={{ fontFamily: "var(--font-header)" }}
                        >
                          {feat.title}
                        </h3>
                        <p className="text-[11px] leading-tight text-muted-foreground">
                          {feat.description}
                        </p>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Desktop 3-over-2 Staggered Circular Layout */}
          <div className="hidden md:flex relative flex-col items-center justify-center py-2 sm:py-4">
            <div
              className="relative"
              style={{
                width: "clamp(320px, 95vw, 1000px)",
                height: "clamp(240px, 42vw, 430px)",
                minHeight: "240px",
              }}
            >
              {WHY_FEATURES.map((feat, idx) => {
                const IconComp = feat.icon;
                return (
                  <div
                    key={idx}
                    className="absolute"
                    style={{
                      left: feat.left,
                      top: feat.top,
                      transform: "translateX(-50%)",
                      zIndex: feat.zIndex,
                    }}
                  >
                    <div
                      className="group relative transition-all duration-300 hover:scale-110 hover:z-20"
                      style={{
                        width: "clamp(170px, 22vw, 220px)",
                        height: "clamp(170px, 22vw, 220px)",
                      }}
                    >
                      <div
                        className="absolute inset-0 rounded-full"
                        style={{
                          background:
                            "linear-gradient(90deg, var(--brand-start), var(--brand-end))",
                        }}
                      />
                      <div
                        className="absolute inset-[2px] rounded-full flex flex-col items-center justify-center transition-all duration-300 bg-[var(--card)] group-hover:bg-[var(--muted)] px-4 py-3 shadow-sm"
                      >
                        <div
                          className="rounded-full flex items-center justify-center w-11 h-11 mb-2 text-white shrink-0"
                          style={{
                            background:
                              "linear-gradient(90deg, var(--brand-start), var(--brand-end))",
                          }}
                        >
                          <IconComp className="w-5 h-5" />
                        </div>
                        <h3
                          className="font-semibold text-center text-sm mb-1"
                          style={{
                            fontFamily: "var(--font-header)",
                            color: "var(--foreground)",
                            lineHeight: 1.2,
                          }}
                        >
                          {feat.title}
                        </h3>
                        <p
                          className="text-center leading-tight text-xs"
                          style={{
                            color: "var(--muted-foreground)",
                            fontFamily: "var(--font-body)",
                            lineHeight: 1.3,
                          }}
                        >
                          {feat.description}
                        </p>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </section>

      {/* Frequently Asked Questions Accordion */}
      <section className="w-full pt-8 sm:pt-12 md:pt-16 pb-10 sm:pb-12">
        <div className="px-3 sm:px-4 md:px-6 lg:px-8 max-w-4xl mx-auto">
          <div className="text-center mb-6 sm:mb-8 md:mb-10">
            <h2
              className="text-xl sm:text-2xl md:text-3xl lg:text-4xl font-bold px-2"
              style={{
                fontFamily: "var(--font-header)",
                color: "var(--foreground)",
              }}
            >
              Frequently Asked{" "}
              <span style={{ color: "var(--brand-end)" }}>Questions</span>
            </h2>
          </div>

          <div className="space-y-3 sm:space-y-4">
            {FAQ_ITEMS.map((item, idx) => {
              const isOpen = openFaqIndices.includes(idx);
              return (
                <div
                  key={idx}
                  className={`rounded-2xl border transition-all duration-200 overflow-hidden bg-[var(--card)] ${
                    isOpen ? "shadow-md" : "shadow-xs hover:border-[var(--brand-start)]/60"
                  }`}
                  style={{
                    borderColor: isOpen
                      ? "var(--brand-end)"
                      : "var(--border)",
                  }}
                >
                  <button
                    type="button"
                    onClick={() => toggleFaq(idx)}
                    aria-expanded={isOpen}
                    className="w-full p-4 sm:p-5 md:p-6 text-left flex items-center justify-between gap-3 sm:gap-4 hover:bg-opacity-50 transition-colors cursor-pointer"
                  >
                    <h3
                      className="text-sm sm:text-base md:text-lg font-semibold flex-1 pr-2"
                      style={{
                        fontFamily: "var(--font-header)",
                        color: "var(--foreground)",
                      }}
                    >
                      {item.question}
                    </h3>
                    <div
                      className="flex-shrink-0 w-7 h-7 sm:w-8 sm:h-8 rounded-full flex items-center justify-center transition-all duration-200"
                      style={{
                        backgroundColor: isOpen
                          ? "var(--brand-end)"
                          : "var(--muted)",
                        color: isOpen ? "#ffffff" : "var(--foreground)",
                      }}
                    >
                      <ChevronDown
                        className={`w-4 h-4 sm:w-5 sm:h-5 transition-transform duration-200 ${
                          isOpen ? "rotate-180" : ""
                        }`}
                      />
                    </div>
                  </button>
                  {isOpen && (
                    <div className="px-4 sm:px-5 md:px-6 pb-4 sm:pb-5 md:pb-6 pt-0">
                      <p
                        className="text-xs sm:text-sm md:text-base leading-relaxed"
                        style={{
                          color: "var(--muted-foreground)",
                          fontFamily: "var(--font-body)",
                        }}
                      >
                        {item.answer}
                      </p>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </section>
    </>
  );
}

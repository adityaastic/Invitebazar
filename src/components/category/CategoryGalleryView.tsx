"use client";

import React, { useState, useMemo, useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import {
  Filter,
  X,
  Star,
  Info,
  Search,
  Check,
  MessageCircle,
} from "lucide-react";
import {
  ALL_CATEGORIES,
  findCategoryBySlugOrName,
  filterAndSortTemplates,
} from "@/lib/catalog";
import {
  WEDDING_FUNCTIONS_LIST,
} from "@/lib/constants";
import TemplateCard from "@/components/templates/TemplateCard";

const WHATSAPP_SUPPORT_URL = "https://wa.me/919227091506";
const BATCH_SIZE = 20;

interface CategoryGalleryViewProps {
  initialCategorySlug?: string;
  initialSubcategory?: string;
  initialSearch?: string;
}

export default function CategoryGalleryView({
  initialCategorySlug = "",
  initialSubcategory = "",
  initialSearch = "",
}: CategoryGalleryViewProps) {
  const router = useRouter();

  const resolvedInitialCategory = useMemo(
    () =>
      initialCategorySlug
        ? findCategoryBySlugOrName(initialCategorySlug)
        : undefined,
    [initialCategorySlug]
  );

  const [selectedCategoryName, setSelectedCategoryName] = useState<string>(
    resolvedInitialCategory?.name || ""
  );
  const [selectedSubcategory, setSelectedSubcategory] = useState<string>(
    initialSubcategory || ""
  );
  const [searchQuery, setSearchQuery] = useState<string>(initialSearch || "");
  const [bestSellersOnly, setBestSellersOnly] = useState<boolean>(false);
  const [functionCount, setFunctionCount] = useState<string>("");
  const [selectedFunctions, setSelectedFunctions] = useState<string[]>([]);
  const [sortBy, setSortBy] = useState<"recently_added" | "price_high_to_low">(
    "recently_added"
  );
  const [filterSearch, setFilterSearch] = useState<string>("");
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState<boolean>(false);
  const [visibleCount, setVisibleCount] = useState<number>(BATCH_SIZE);
  const [isLoadingMore, setIsLoadingMore] = useState<boolean>(false);

  const sentinelRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (resolvedInitialCategory) {
      setSelectedCategoryName(resolvedInitialCategory.name);
    } else if (!initialCategorySlug) {
      setSelectedCategoryName("");
    }
    setVisibleCount(BATCH_SIZE);
  }, [resolvedInitialCategory, initialCategorySlug]);

  useEffect(() => {
    setSelectedSubcategory(initialSubcategory || "");
    setVisibleCount(BATCH_SIZE);
  }, [initialSubcategory]);

  useEffect(() => {
    setSearchQuery(initialSearch || "");
    setVisibleCount(BATCH_SIZE);
  }, [initialSearch]);

  const isWeddingSelected =
    selectedCategoryName.trim().toLowerCase() === "wedding";

  const filteredCategoriesForSidebar = useMemo(() => {
    const q = filterSearch.trim().toLowerCase();
    if (!q) return ALL_CATEGORIES;
    return ALL_CATEGORIES.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        c.subcategories?.some((s) => s.name.toLowerCase().includes(q))
    );
  }, [filterSearch]);

  const result = useMemo(() => {
    return filterAndSortTemplates({
      category: selectedCategoryName || undefined,
      subcategory: selectedSubcategory || undefined,
      search: searchQuery || undefined,
      bestSeller: bestSellersOnly,
      functionCount:
        isWeddingSelected && functionCount ? functionCount : undefined,
      functions:
        isWeddingSelected && selectedFunctions.length > 0
          ? selectedFunctions
          : undefined,
      sortBy,
      page: 0,
      pageSize: visibleCount,
    });
  }, [
    selectedCategoryName,
    selectedSubcategory,
    searchQuery,
    bestSellersOnly,
    isWeddingSelected,
    functionCount,
    selectedFunctions,
    sortBy,
    visibleCount,
  ]);

  // Infinite scroll sentinel matching invitemaker.in
  useEffect(() => {
    const el = sentinelRef.current;
    if (!el || !result.hasMore) return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting && !isLoadingMore) {
          setIsLoadingMore(true);
          setTimeout(() => {
            setVisibleCount((prev) => prev + BATCH_SIZE);
            setIsLoadingMore(false);
          }, 180);
        }
      },
      { rootMargin: "220px" }
    );

    observer.observe(el);
    return () => observer.disconnect();
  }, [result.hasMore, isLoadingMore]);

  const handleSelectCategory = (
    catName: string,
    catSlug: string,
    subName = ""
  ) => {
    setSelectedCategoryName(catName);
    setSelectedSubcategory(subName);
    setVisibleCount(BATCH_SIZE);
    if (catName.toLowerCase() !== "wedding") {
      setFunctionCount("");
      setSelectedFunctions([]);
    }
    const url = subName
      ? `/category/${catSlug}?subcategory=${encodeURIComponent(subName)}`
      : `/category/${catSlug}`;
    router.push(url, { scroll: false });
  };

  const handleClearCategory = () => {
    setSelectedCategoryName("");
    setSelectedSubcategory("");
    setFunctionCount("");
    setSelectedFunctions([]);
    setVisibleCount(BATCH_SIZE);
    router.push("/category", { scroll: false });
  };

  const handleClearAll = () => {
    setSelectedCategoryName("");
    setSelectedSubcategory("");
    setSearchQuery("");
    setFilterSearch("");
    setBestSellersOnly(false);
    setFunctionCount("");
    setSelectedFunctions([]);
    setSortBy("recently_added");
    setVisibleCount(BATCH_SIZE);
    router.push("/category", { scroll: false });
  };

  const toggleFunctionItem = (fnName: string) => {
    setVisibleCount(BATCH_SIZE);
    setSelectedFunctions((prev) =>
      prev.includes(fnName)
        ? prev.filter((f) => f !== fnName)
        : [...prev, fnName]
    );
  };

  const activeFilterCount =
    (selectedCategoryName ? 1 : 0) +
    (selectedSubcategory ? 1 : 0) +
    (searchQuery ? 1 : 0) +
    (bestSellersOnly ? 1 : 0) +
    (isWeddingSelected && functionCount ? 1 : 0) +
    (isWeddingSelected ? selectedFunctions.length : 0) +
    (sortBy !== "recently_added" ? 1 : 0);

  const hasSelectedChips = Boolean(
    selectedCategoryName ||
      selectedSubcategory ||
      searchQuery ||
      bestSellersOnly ||
      (isWeddingSelected && functionCount) ||
      (isWeddingSelected && selectedFunctions.length > 0)
  );

  // Page Title Formatting matching invitemaker.in ("Video Invitation Templates", "Wedding Templates", etc.)
  const headingText = selectedSubcategory
    ? `${selectedSubcategory} Templates`
    : selectedCategoryName
      ? `${selectedCategoryName} Templates`
      : searchQuery
        ? `Search: "${searchQuery}"`
        : "Video Invitation Templates";

  const renderSidebarCards = () => (
    <div className="space-y-4">
      {/* 1. SELECTED */}
      <div className="space-y-3 rounded-2xl border border-[var(--border)]/60 bg-[var(--card)]/80 p-4 shadow-sm">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-xs font-semibold uppercase tracking-wide text-gray-800">
            Selected
          </h3>
          {hasSelectedChips && (
            <button
              type="button"
              onClick={handleClearAll}
              className="text-xs font-medium text-[var(--accent)] hover:opacity-80 transition-opacity cursor-pointer"
            >
              Clear all
            </button>
          )}
        </div>
        <div className="flex min-h-[2rem] flex-wrap items-center gap-2">
          {!hasSelectedChips ? (
            <span className="text-xs text-[var(--muted-foreground)]">
              No filters selected
            </span>
          ) : (
            <>
              {selectedCategoryName && (
                <span className="inline-flex items-center gap-2 rounded-full border border-[var(--accent)]/30 bg-[var(--accent)]/5 px-3 py-2 text-xs font-semibold text-[var(--accent)]">
                  <span>{selectedCategoryName}</span>
                  <button
                    type="button"
                    onClick={handleClearCategory}
                    aria-label="Remove category filter"
                    className="hover:opacity-75 cursor-pointer"
                  >
                    <X className="h-3 w-3" />
                  </button>
                </span>
              )}
              {selectedSubcategory && (
                <span className="inline-flex items-center gap-2 rounded-full border border-[var(--accent)]/30 bg-[var(--accent)]/5 px-3 py-2 text-xs font-semibold text-[var(--accent)]">
                  <span>{selectedSubcategory}</span>
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedSubcategory("");
                      const cat = findCategoryBySlugOrName(selectedCategoryName);
                      if (cat) {
                        router.push(`/category/${cat.slug}`, { scroll: false });
                      }
                    }}
                    aria-label="Remove subcategory filter"
                    className="hover:opacity-75 cursor-pointer"
                  >
                    <X className="h-3 w-3" />
                  </button>
                </span>
              )}
              {bestSellersOnly && (
                <span className="inline-flex items-center gap-2 rounded-full border border-[var(--accent)]/30 bg-[var(--accent)]/5 px-3 py-2 text-xs font-semibold text-[var(--accent)]">
                  <span>Best Sellers</span>
                  <button
                    type="button"
                    onClick={() => setBestSellersOnly(false)}
                    aria-label="Remove best sellers filter"
                    className="hover:opacity-75 cursor-pointer"
                  >
                    <X className="h-3 w-3" />
                  </button>
                </span>
              )}
              {isWeddingSelected && functionCount && (
                <span className="inline-flex items-center gap-2 rounded-full border border-[var(--accent)]/30 bg-[var(--accent)]/5 px-3 py-2 text-xs font-semibold text-[var(--accent)]">
                  <span>
                    {functionCount === "1"
                      ? "Wedding Only"
                      : `${functionCount} Functions`}
                  </span>
                  <button
                    type="button"
                    onClick={() => setFunctionCount("")}
                    aria-label="Remove function count filter"
                    className="hover:opacity-75 cursor-pointer"
                  >
                    <X className="h-3 w-3" />
                  </button>
                </span>
              )}
              {isWeddingSelected &&
                selectedFunctions.map((fn) => (
                  <span
                    key={fn}
                    className="inline-flex items-center gap-2 rounded-full border border-[var(--accent)]/30 bg-[var(--accent)]/5 px-3 py-2 text-xs font-semibold text-[var(--accent)]"
                  >
                    <span>{fn}</span>
                    <button
                      type="button"
                      onClick={() => toggleFunctionItem(fn)}
                      aria-label={`Remove ${fn} filter`}
                      className="hover:opacity-75 cursor-pointer"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </span>
                ))}
              {searchQuery && (
                <span className="inline-flex items-center gap-2 rounded-full border border-[var(--accent)]/30 bg-[var(--accent)]/5 px-3 py-2 text-xs font-semibold text-[var(--accent)]">
                  <span>&ldquo;{searchQuery}&rdquo;</span>
                  <button
                    type="button"
                    onClick={() => setSearchQuery("")}
                    aria-label="Remove search filter"
                    className="hover:opacity-75 cursor-pointer"
                  >
                    <X className="h-3 w-3" />
                  </button>
                </span>
              )}
            </>
          )}
        </div>
      </div>

      {/* 2. SHOW BEST SELLERS ONLY */}
      <div className="rounded-2xl border border-[var(--border)]/60 bg-[var(--card)]/80 p-4">
        <div className="flex items-center justify-between gap-3">
          <span className="flex items-center gap-2 text-sm font-semibold leading-snug text-[var(--foreground)]">
            <Star className="h-4 w-4 shrink-0 fill-amber-400 text-amber-400" />
            <span>Show Best Sellers Only</span>
          </span>
          <button
            type="button"
            role="switch"
            aria-checked={bestSellersOnly}
            aria-label="Show Best Sellers Only"
            onClick={() => {
              setBestSellersOnly((prev) => !prev);
              setVisibleCount(BATCH_SIZE);
            }}
            className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full transition-colors duration-200 focus:outline-none ${
              bestSellersOnly ? "bg-[var(--accent)]" : "bg-gray-300"
            }`}
          >
            <span
              aria-hidden="true"
              className={`pointer-events-none inline-block h-5 w-5 rounded-full bg-white shadow transition-all duration-200 ${
                bestSellersOnly ? "translate-x-[22px]" : "translate-x-[2px]"
              }`}
            />
          </button>
        </div>
      </div>

      {/* 3. NUMBER OF FUNCTIONS (Wedding only) */}
      {isWeddingSelected && (
        <div className="rounded-2xl border border-[var(--border)]/60 bg-[var(--card)]/80 p-4 space-y-3">
          <h3 className="text-xs font-semibold uppercase tracking-wide text-gray-800">
            Number of Functions
          </h3>
          <div className="grid grid-cols-4 gap-2">
            <button
              type="button"
              onClick={() => {
                setFunctionCount(functionCount === "1" ? "" : "1");
                setVisibleCount(BATCH_SIZE);
              }}
              className={`col-span-4 rounded-xl border px-1 py-2.5 text-center text-sm font-semibold transition cursor-pointer ${
                functionCount === "1"
                  ? "border-[var(--accent)] bg-[var(--accent)]/10 text-[var(--accent)]"
                  : "border-[var(--border)]/60 bg-[var(--card)] text-[var(--foreground)] hover:bg-[var(--muted)]/50"
              }`}
            >
              Wedding Only
            </button>
            {["2", "3", "4", "5+"].map((opt) => {
              const active = functionCount === opt;
              return (
                <button
                  key={opt}
                  type="button"
                  onClick={() => {
                    setFunctionCount(active ? "" : opt);
                    setVisibleCount(BATCH_SIZE);
                  }}
                  className={`rounded-xl border px-1 py-2.5 text-center text-sm font-semibold transition cursor-pointer ${
                    active
                      ? "border-[var(--accent)] bg-[var(--accent)]/10 text-[var(--accent)]"
                      : "border-[var(--border)]/60 bg-[var(--card)] text-[var(--foreground)] hover:bg-[var(--muted)]/50"
                  }`}
                >
                  {opt}
                </button>
              );
            })}
          </div>

          <div className="flex items-start gap-2.5 rounded-xl border border-sky-200/70 bg-sky-50 p-3 text-xs leading-relaxed text-sky-900">
            <Info className="h-4 w-4 shrink-0 text-sky-500 mt-0.5" />
            <p>
              You can choose templates with more functions too. We&apos;ll
              remove any functions you don&apos;t need for free. Just{" "}
              <a
                href={WHATSAPP_SUPPORT_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 font-semibold text-[var(--accent)] underline underline-offset-2 hover:opacity-80"
              >
                <MessageCircle className="h-3.5 w-3.5 shrink-0" />
                <span>message us on WhatsApp</span>
              </a>{" "}
              after purchase.
            </p>
          </div>
        </div>
      )}

      {/* 4. SELECT FUNCTIONS (Wedding only) */}
      {isWeddingSelected && (
        <div className="rounded-2xl border border-[var(--border)]/60 bg-[var(--card)]/80 p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-xs font-semibold uppercase tracking-wide text-gray-800">
              Select Functions
            </h3>
            {selectedFunctions.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  setSelectedFunctions([]);
                  setVisibleCount(BATCH_SIZE);
                }}
                className="text-xs font-medium text-[var(--accent)] hover:opacity-80 cursor-pointer"
              >
                Clear
              </button>
            )}
          </div>
          <div className="grid grid-cols-2 gap-2.5">
            {WEDDING_FUNCTIONS_LIST.map((fn) => {
              const checked = selectedFunctions.includes(fn);
              return (
                <button
                  key={fn}
                  type="button"
                  onClick={() => toggleFunctionItem(fn)}
                  className="flex items-center gap-2 text-left cursor-pointer group"
                >
                  <span
                    className={`flex h-5 w-5 shrink-0 items-center justify-center rounded border transition-colors ${
                      checked
                        ? "border-[var(--accent)] bg-[var(--accent)] text-white"
                        : "border-[var(--border)] bg-[var(--card)] group-hover:border-gray-400"
                    }`}
                  >
                    {checked && <Check className="h-3.5 w-3.5 stroke-[3]" />}
                  </span>
                  <span className="truncate text-sm text-[var(--foreground)] select-none">
                    {fn}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="flex items-start gap-2.5 rounded-xl border border-sky-200/70 bg-sky-50 p-3 text-xs leading-relaxed text-sky-900">
            <Info className="h-4 w-4 shrink-0 text-sky-500 mt-0.5" />
            <p>
              The function order isn&apos;t fixed. We can rearrange them for
              free based on your requirements —{" "}
              <a
                href={WHATSAPP_SUPPORT_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 font-semibold text-[var(--accent)] underline underline-offset-2 hover:opacity-80"
              >
                <MessageCircle className="h-3.5 w-3.5 shrink-0" />
                <span>message us on WhatsApp</span>
              </a>
              .
            </p>
          </div>
        </div>
      )}

      {/* 5. SORT BY */}
      <div className="rounded-2xl border border-[var(--border)]/60 bg-[var(--card)]/80 p-4 space-y-3">
        <h3 className="text-xs font-semibold uppercase tracking-wide text-gray-800">
          Sort By
        </h3>
        <div className="space-y-2.5">
          {[
            { value: "recently_added", label: "Recently Added" },
            { value: "price_high_to_low", label: "Price: High to Low" },
          ].map((opt) => {
            const active = sortBy === opt.value;
            return (
              <button
                key={opt.value}
                type="button"
                onClick={() => {
                  setSortBy(
                    opt.value as "recently_added" | "price_high_to_low"
                  );
                  setVisibleCount(BATCH_SIZE);
                }}
                className="flex w-full items-center gap-2.5 text-left cursor-pointer"
              >
                <span
                  className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full border-2 transition-colors ${
                    active ? "border-[var(--accent)]" : "border-[var(--border)]"
                  }`}
                >
                  {active && (
                    <span className="h-2.5 w-2.5 rounded-full bg-[var(--accent)]" />
                  )}
                </span>
                <span className="text-sm text-[var(--foreground)] select-none">
                  {opt.label}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* 6. SEARCH FILTERS */}
      <div className="rounded-2xl border border-[var(--border)]/60 bg-[var(--card)]/80 p-4 space-y-2.5">
        <h3 className="text-xs font-semibold uppercase tracking-wide text-gray-800">
          Search filters
        </h3>
        <div className="relative">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--muted-foreground)]" />
          <input
            type="text"
            placeholder="Search..."
            value={filterSearch}
            onChange={(e) => setFilterSearch(e.target.value)}
            className="w-full rounded-xl border border-[var(--border)] bg-[var(--background)] px-4 py-2.5 pl-10 pr-8 text-base lg:text-sm text-[var(--foreground)] focus:outline-none focus:ring-2 focus:ring-[var(--accent)]"
          />
          {filterSearch && (
            <button
              type="button"
              onClick={() => setFilterSearch("")}
              aria-label="Clear filter search"
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>
      </div>

      {/* 7. CATEGORIES */}
      <div className="rounded-2xl border border-[var(--border)]/60 bg-[var(--card)]/80 p-4 space-y-3">
        <div className="flex items-start justify-between gap-2">
          <div>
            <h3 className="text-xs font-semibold uppercase tracking-wide text-gray-800">
              Categories
            </h3>
            <p className="mt-0.5 text-xs text-[var(--muted-foreground)]">
              Choose a category and subcategories.
            </p>
          </div>
          {selectedCategoryName && (
            <button
              type="button"
              onClick={handleClearCategory}
              className="text-xs font-medium text-[var(--accent)] hover:opacity-80 shrink-0 cursor-pointer"
            >
              Clear
            </button>
          )}
        </div>

        <div className="no-scrollbar max-h-[240px] space-y-2 overflow-y-auto">
          {filteredCategoriesForSidebar.map((cat) => {
            const isSelected =
              selectedCategoryName.toLowerCase() === cat.name.toLowerCase();
            const hasSubs =
              cat.subcategories && cat.subcategories.length > 0;

            return (
              <div
                key={cat._id}
                className="overflow-hidden rounded-xl border border-[var(--border)]/50"
              >
                <button
                  type="button"
                  onClick={() => handleSelectCategory(cat.name, cat.slug, "")}
                  className={`flex w-full items-center justify-between px-4 py-2.5 text-left text-sm transition-colors cursor-pointer ${
                    isSelected
                      ? "bg-[var(--accent)] font-semibold text-white"
                      : "bg-[var(--card)] font-medium text-[var(--foreground)] hover:bg-[var(--muted)]/50"
                  }`}
                >
                  <span className="truncate">{cat.name}</span>
                </button>

                {hasSubs && isSelected && (
                  <div className="divide-y divide-[var(--border)]/30 border-t border-[var(--border)]/30 bg-[var(--muted)]/20">
                    {cat.subcategories.map((sub) => {
                      const subActive =
                        selectedSubcategory.toLowerCase() ===
                        sub.name.toLowerCase();
                      return (
                        <button
                          key={sub._id}
                          type="button"
                          onClick={() =>
                            handleSelectCategory(
                              cat.name,
                              cat.slug,
                              subActive ? "" : sub.name
                            )
                          }
                          className={`block w-full px-4 py-2.5 text-left text-sm transition-colors cursor-pointer ${
                            subActive
                              ? "bg-[var(--accent)]/10 font-semibold text-[var(--accent)]"
                              : "text-[var(--muted-foreground)] hover:bg-[var(--muted)]/40 hover:text-[var(--foreground)]"
                          }`}
                        >
                          {sub.name}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );

  return (
    <div className="w-full bg-[var(--background)]">
      <div className="mx-auto max-w-[1400px] px-4 py-4 sm:px-6 sm:py-6 lg:px-8 lg:py-8">
        {/* Page Heading */}
        <h1
          className="mb-4 text-2xl font-bold text-[var(--foreground)] sm:text-3xl"
          style={{ fontFamily: "var(--font-header)" }}
        >
          {headingText}
        </h1>

        {/* Mobile Filter & Sort Trigger */}
        <div className="mb-4 lg:hidden">
          <button
            type="button"
            onClick={() => setMobileDrawerOpen(true)}
            className="flex w-full sm:w-auto items-center gap-2 rounded-lg border border-[var(--border)] bg-[var(--card)] px-4 py-2 text-sm font-medium text-[var(--foreground)] transition-colors hover:bg-[var(--muted)]/50 cursor-pointer"
          >
            <Filter className="h-4 w-4 text-[var(--foreground)]" />
            <span>Filter &amp; Sort</span>
            {activeFilterCount > 0 && (
              <span className="ml-1 inline-flex h-5 min-w-[20px] items-center justify-center rounded-full bg-[var(--accent)] px-1.5 text-xs font-semibold text-white">
                {activeFilterCount}
              </span>
            )}
          </button>
        </div>

        {/* Mobile Slide-Over Filter Drawer */}
        {mobileDrawerOpen && (
          <div className="fixed inset-0 z-[2000] lg:hidden">
            <div
              className="fixed inset-0 bg-black/50 transition-opacity"
              onClick={() => setMobileDrawerOpen(false)}
            />
            <div className="fixed inset-y-0 left-0 z-50 flex w-full max-w-sm flex-col bg-[var(--background)] shadow-xl">
              <div className="sticky top-0 z-10 flex items-center justify-between border-b border-[var(--border)] bg-[var(--card)] px-4 py-3.5">
                <div className="flex items-center gap-2">
                  <Filter className="h-5 w-5 text-[var(--accent)]" />
                  <h2
                    className="text-lg font-bold text-[var(--foreground)]"
                    style={{ fontFamily: "var(--font-header)" }}
                  >
                    Filter &amp; Sort
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => setMobileDrawerOpen(false)}
                  aria-label="Close filters"
                  className="rounded-lg p-1.5 text-[var(--foreground)] hover:bg-gray-100 cursor-pointer"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              <div className="flex-1 overflow-y-auto p-4 space-y-3">
                <button
                  type="button"
                  onClick={() => setMobileDrawerOpen(false)}
                  className="w-full rounded-xl bg-[var(--accent)]/60 py-3 text-sm font-semibold text-white transition-opacity hover:opacity-90 cursor-pointer"
                >
                  Filters Applied
                </button>
                <button
                  type="button"
                  onClick={handleClearAll}
                  className="w-full rounded-xl border border-[var(--accent)]/30 bg-[var(--card)] py-2.5 text-sm font-semibold text-[var(--accent)] transition-colors hover:bg-[var(--accent)]/5 cursor-pointer"
                >
                  Reset All
                </button>
                {renderSidebarCards()}
              </div>
            </div>
          </div>
        )}

        {/* Two-Column Desktop Layout */}
        <div className="flex lg:gap-8">
          {/* Left Sidebar */}
          <div className="hidden shrink-0 lg:block">
            <aside className="w-full shrink-0 lg:w-72 lg:pr-6">
              <div className="mb-4 hidden items-center justify-between gap-2 lg:flex">
                <div className="flex items-center gap-2">
                  <Filter className="h-5 w-5 text-[var(--accent)]" />
                  <h2
                    className="text-xl font-bold text-[var(--foreground)]"
                    style={{ fontFamily: "var(--font-header)" }}
                  >
                    Filter &amp; Sort
                  </h2>
                </div>
                {activeFilterCount > 0 && (
                  <button
                    type="button"
                    onClick={handleClearAll}
                    className="text-xs font-semibold text-[var(--accent)] hover:opacity-80 transition-opacity cursor-pointer"
                  >
                    Reset All
                  </button>
                )}
              </div>
              {renderSidebarCards()}
            </aside>
          </div>

          {/* Main Gallery Content */}
          <div className="w-full min-w-0 flex-1">
            {/* Grid Top Bar */}
            <div className="mb-4 sm:mb-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between sm:gap-4">
              <p className="text-xs sm:text-sm text-[var(--muted-foreground)]">
                Showing {result.templates.length} of {result.total}
              </p>

              <div className="self-start sm:self-auto rounded-lg border-2 border-gray-400 bg-[var(--muted)]/50 px-3 py-1.5 sm:px-4 sm:py-2">
                <span className="text-base sm:text-lg font-bold text-[var(--accent)]">
                  {result.total}
                </span>
                <span className="ml-1 text-xs sm:text-sm font-medium text-[var(--muted-foreground)]">
                  {result.total === 1 ? "Template" : "Templates"}
                </span>
              </div>
            </div>

            {result.templates.length > 0 ? (
              <>
                <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 sm:gap-6 md:grid-cols-3 lg:grid-cols-4">
                  {result.templates.map((t) => (
                    <TemplateCard
                      key={t._id}
                      template={t}
                      listName={`Category Page: ${
                        selectedCategoryName || "All Templates"
                      }`}
                    />
                  ))}
                </div>

                {/* Infinite Scroll Sentinel + Loading Spinner */}
                {result.hasMore && (
                  <div
                    ref={sentinelRef}
                    className="flex flex-col items-center justify-center py-10 gap-2.5"
                  >
                    <div className="h-8 w-8 animate-spin rounded-full border-2 border-[var(--accent)]/25 border-t-[var(--accent)]" />
                    <span className="text-xs sm:text-sm text-[var(--muted-foreground)]">
                      Loading templates...
                    </span>
                  </div>
                )}
              </>
            ) : (
              <div className="rounded-2xl border border-[var(--border)] bg-[var(--card)] p-8 text-center sm:p-12">
                <p
                  className="mb-2 text-base font-semibold text-[var(--foreground)] sm:text-lg"
                  style={{ fontFamily: "var(--font-header)" }}
                >
                  No templates found
                </p>
                <p className="mb-4 text-xs text-[var(--muted-foreground)] sm:text-sm">
                  Try adjusting your filters to see more results.
                </p>
                <button
                  type="button"
                  onClick={handleClearAll}
                  className="rounded-lg px-4 py-2 text-xs font-semibold text-white transition-opacity hover:opacity-90 sm:text-sm cursor-pointer"
                  style={{
                    background:
                      "linear-gradient(90deg, var(--brand-start), var(--brand-end))",
                  }}
                >
                  Reset All Filters
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

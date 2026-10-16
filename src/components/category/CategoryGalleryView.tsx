"use client";

import React, { useState, useMemo, useEffect } from "react";
import { useRouter } from "next/navigation";
import {
  SlidersHorizontal,
  X,
  Flame,
  ArrowUpDown,
  Search,
  ChevronRight,
  ChevronDown,
  Check,
} from "lucide-react";
import {
  ALL_CATEGORIES,
  findCategoryBySlugOrName,
  filterAndSortTemplates,
} from "@/lib/catalog";
import {
  FUNCTION_COUNT_OPTIONS,
  WEDDING_FUNCTIONS_LIST,
} from "@/lib/constants";
import TemplateCard from "@/components/templates/TemplateCard";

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
  const [expandedCatNames, setExpandedCatNames] = useState<string[]>(
    resolvedInitialCategory ? [resolvedInitialCategory.name] : ["Wedding"]
  );
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState<boolean>(false);
  const [visibleCount, setVisibleCount] = useState<number>(24);

  useEffect(() => {
    if (resolvedInitialCategory) {
      setSelectedCategoryName(resolvedInitialCategory.name);
      setExpandedCatNames((prev) =>
        prev.includes(resolvedInitialCategory.name)
          ? prev
          : [...prev, resolvedInitialCategory.name]
      );
    } else if (!initialCategorySlug) {
      setSelectedCategoryName("");
    }
  }, [resolvedInitialCategory, initialCategorySlug]);

  useEffect(() => {
    setSelectedSubcategory(initialSubcategory || "");
  }, [initialSubcategory]);

  useEffect(() => {
    setSearchQuery(initialSearch || "");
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
      functionCount: isWeddingSelected && functionCount ? functionCount : undefined,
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

  const handleSelectCategory = (catName: string, catSlug: string, subName = "") => {
    setSelectedCategoryName(catName);
    setSelectedSubcategory(subName);
    if (catName.toLowerCase() !== "wedding") {
      setFunctionCount("");
      setSelectedFunctions([]);
    }
    const url = subName
      ? `/category/${catSlug}?subcategory=${encodeURIComponent(subName)}`
      : `/category/${catSlug}`;
    router.push(url, { scroll: false });
  };

  const handleClearAll = () => {
    setSelectedCategoryName("");
    setSelectedSubcategory("");
    setSearchQuery("");
    setBestSellersOnly(false);
    setFunctionCount("");
    setSelectedFunctions([]);
    setSortBy("recently_added");
    router.push("/category", { scroll: false });
  };

  const toggleExpandCategory = (name: string) => {
    setExpandedCatNames((prev) =>
      prev.includes(name) ? prev.filter((x) => x !== name) : [...prev, name]
    );
  };

  const toggleFunctionItem = (fnName: string) => {
    setSelectedFunctions((prev) =>
      prev.includes(fnName)
        ? prev.filter((f) => f !== fnName)
        : [...prev, fnName]
    );
  };

  const hasActiveFilters = Boolean(
    selectedCategoryName ||
      selectedSubcategory ||
      searchQuery ||
      bestSellersOnly ||
      functionCount ||
      selectedFunctions.length > 0 ||
      sortBy !== "recently_added"
  );

  // Page Title Formatting
  const headingText = selectedSubcategory
    ? selectedSubcategory
    : selectedCategoryName
      ? `${selectedCategoryName} Templates`
      : searchQuery
        ? `Search: "${searchQuery}"`
        : "All Templates";
  const headingWords = headingText.split(" ");
  const firstWord = headingWords[0] || "All";
  const restWords = headingWords.slice(1).join(" ");

  const renderFilterControls = () => (
    <div className="space-y-4">
      {/* Selected Filter Chips */}
      {hasActiveFilters && (
        <div className="mb-3 pb-3 border-b border-gray-200">
          <div className="flex flex-wrap gap-1.5">
            {selectedCategoryName && (
              <div className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-medium text-white bg-[var(--brand-end)]">
                <span>{selectedCategoryName}</span>
                <button
                  type="button"
                  onClick={() => {
                    setSelectedCategoryName("");
                    setSelectedSubcategory("");
                    router.push("/category", { scroll: false });
                  }}
                  aria-label="Remove category filter"
                  className="hover:opacity-80 cursor-pointer"
                >
                  <X className="w-3 h-3" />
                </button>
              </div>
            )}
            {selectedSubcategory && (
              <div className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-medium text-white bg-[var(--brand-end)]">
                <span>{selectedSubcategory}</span>
                <button
                  type="button"
                  onClick={() => setSelectedSubcategory("")}
                  aria-label="Remove subcategory filter"
                  className="hover:opacity-80 cursor-pointer"
                >
                  <X className="w-3 h-3" />
                </button>
              </div>
            )}
            {isWeddingSelected && functionCount && (
              <div className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-medium text-white bg-[var(--brand-end)]">
                <span>
                  {functionCount === "1"
                    ? "Wedding Only"
                    : `Functions: ${functionCount}`}
                </span>
                <button
                  type="button"
                  onClick={() => setFunctionCount("")}
                  aria-label="Remove function count filter"
                  className="hover:opacity-80 cursor-pointer"
                >
                  <X className="w-3 h-3" />
                </button>
              </div>
            )}
            {isWeddingSelected &&
              selectedFunctions.map((fn) => (
                <div
                  key={fn}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-medium text-white bg-[var(--brand-end)]"
                >
                  <span>{fn}</span>
                  <button
                    type="button"
                    onClick={() => toggleFunctionItem(fn)}
                    aria-label={`Remove ${fn} filter`}
                    className="hover:opacity-80 cursor-pointer"
                  >
                    <X className="w-3 h-3" />
                  </button>
                </div>
              ))}
            {bestSellersOnly && (
              <div className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-medium text-white bg-[var(--brand-end)]">
                <span>Best Sellers Only</span>
                <button
                  type="button"
                  onClick={() => setBestSellersOnly(false)}
                  aria-label="Remove best sellers filter"
                  className="hover:opacity-80 cursor-pointer"
                >
                  <X className="w-3 h-3" />
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Show Best Sellers Only Toggle */}
      <div className="mb-4 pb-4 border-b border-gray-200">
        <div className="flex items-center justify-between gap-3">
          <span
            className="text-xs font-semibold uppercase tracking-wide flex items-center gap-1.5"
            style={{
              fontFamily: "var(--font-header)",
              color: "var(--foreground)",
            }}
          >
            <Flame
              className="w-3.5 h-3.5"
              style={{ color: "var(--brand-end)" }}
            />
            Show Best Sellers Only
          </span>
          <button
            type="button"
            role="switch"
            aria-checked={bestSellersOnly}
            aria-label="Show Best Sellers Only"
            onClick={() => setBestSellersOnly((prev) => !prev)}
            className="relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none"
            style={{
              backgroundColor: bestSellersOnly
                ? "var(--brand-end)"
                : "rgb(209, 213, 219)",
            }}
          >
            <span
              aria-hidden="true"
              className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow ring-0 transition duration-200 ease-in-out ${
                bestSellersOnly ? "translate-x-5" : "translate-x-0"
              }`}
            />
          </button>
        </div>
      </div>

      {/* Wedding Function Filters */}
      {isWeddingSelected && (
        <div className="mb-4 pb-4 border-b border-gray-200 space-y-4">
          <div>
            <h3
              className="text-xs font-semibold mb-2.5 uppercase tracking-wide"
              style={{
                fontFamily: "var(--font-header)",
                color: "var(--foreground)",
              }}
            >
              Number of Functions
            </h3>
            <div className="flex flex-wrap gap-1.5">
              {FUNCTION_COUNT_OPTIONS.map((opt) => {
                const active = functionCount === opt;
                return (
                  <button
                    key={opt}
                    type="button"
                    onClick={() => setFunctionCount(active ? "" : opt)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition-all cursor-pointer ${
                      active
                        ? "text-white shadow-sm border-transparent"
                        : "bg-white hover:bg-gray-50 border-gray-200 text-[var(--foreground)]"
                    }`}
                    style={
                      active
                        ? {
                            background:
                              "linear-gradient(90deg, var(--brand-start), var(--brand-end))",
                          }
                        : undefined
                    }
                  >
                    {opt === "1" ? "Wedding Only" : opt}
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <h3
              className="text-xs font-semibold mb-2.5 uppercase tracking-wide"
              style={{
                fontFamily: "var(--font-header)",
                color: "var(--foreground)",
              }}
            >
              Select Functions
            </h3>
            <div className="grid grid-cols-2 gap-1.5">
              {WEDDING_FUNCTIONS_LIST.map((fn) => {
                const checked = selectedFunctions.includes(fn);
                return (
                  <label
                    key={fn}
                    className={`flex items-center gap-2 p-1.5 rounded-md cursor-pointer transition-colors ${
                      checked ? "bg-orange-50/70" : "hover:bg-gray-50"
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleFunctionItem(fn)}
                      className="w-3.5 h-3.5 cursor-pointer accent-[var(--brand-end)]"
                    />
                    <span className="text-xs select-none truncate">{fn}</span>
                  </label>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Sort By */}
      <div className="mb-4 pb-4 border-b border-gray-200">
        <div className="flex items-center gap-2 mb-2.5">
          <ArrowUpDown
            className="w-4 h-4"
            style={{ color: "var(--brand-end)" }}
          />
          <h3
            className="text-xs font-semibold uppercase tracking-wide"
            style={{
              fontFamily: "var(--font-header)",
              color: "var(--foreground)",
            }}
          >
            Sort By
          </h3>
        </div>
        <div className="space-y-1.5">
          {[
            { value: "recently_added", label: "Recently Added" },
            { value: "price_high_to_low", label: "Price: High to Low" },
          ].map((opt) => (
            <label
              key={opt.value}
              className="flex items-center gap-2 p-1.5 rounded-md cursor-pointer hover:bg-gray-50 transition-colors"
            >
              <input
                type="radio"
                name="sort-by"
                value={opt.value}
                checked={sortBy === opt.value}
                onChange={() =>
                  setSortBy(
                    opt.value as "recently_added" | "price_high_to_low"
                  )
                }
                className="w-3.5 h-3.5 cursor-pointer accent-[var(--brand-end)]"
              />
              <span className="text-xs flex-1 select-none">{opt.label}</span>
            </label>
          ))}
        </div>
      </div>

      {/* Search Filters Input */}
      <div className="mb-4 pb-3 border-b border-gray-200">
        <div className="relative">
          <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-gray-400" />
          <input
            type="text"
            placeholder="Search filters"
            value={filterSearch}
            onChange={(e) => setFilterSearch(e.target.value)}
            className="w-full pl-8 pr-7 py-2 text-xs rounded-lg border border-gray-300 focus:outline-none focus:ring-1 focus:border-transparent bg-white"
          />
          {filterSearch && (
            <button
              type="button"
              onClick={() => setFilterSearch("")}
              className="absolute right-2 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Categories List */}
      <div className="mb-4 pb-4 border-b border-gray-200">
        <h3
          className="text-xs font-semibold mb-2.5 uppercase tracking-wide"
          style={{
            fontFamily: "var(--font-header)",
            color: "var(--foreground)",
          }}
        >
          Categories
        </h3>
        <div className="space-y-1 max-h-96 overflow-y-auto">
          {filteredCategoriesForSidebar.map((cat) => {
            const isSelected =
              selectedCategoryName.toLowerCase() === cat.name.toLowerCase();
            const isExpanded = expandedCatNames.includes(cat.name);
            const hasSubs =
              cat.subcategories && cat.subcategories.length > 0;

            return (
              <div key={cat._id} className="space-y-0.5">
                <div className="flex items-center gap-1.5">
                  {hasSubs ? (
                    <button
                      type="button"
                      onClick={() => toggleExpandCategory(cat.name)}
                      className="p-0.5 hover:bg-gray-100 rounded transition-colors cursor-pointer"
                    >
                      {isExpanded ? (
                        <ChevronDown className="w-3.5 h-3.5 text-gray-600" />
                      ) : (
                        <ChevronRight className="w-3.5 h-3.5 text-gray-600" />
                      )}
                    </button>
                  ) : (
                    <div className="w-4" />
                  )}

                  <button
                    type="button"
                    onClick={() => {
                      handleSelectCategory(cat.name, cat.slug, "");
                      if (hasSubs && !isExpanded) {
                        toggleExpandCategory(cat.name);
                      }
                    }}
                    className={`flex-1 flex items-center justify-between gap-2 p-1.5 rounded-md text-left hover:bg-gray-50 transition-colors cursor-pointer text-xs ${
                      isSelected ? "font-semibold text-[var(--brand-end)]" : ""
                    }`}
                  >
                    <span className="truncate">{cat.name}</span>
                    {isSelected && !selectedSubcategory && (
                      <Check className="w-3.5 h-3.5 text-[var(--brand-end)] shrink-0" />
                    )}
                  </button>
                </div>

                {hasSubs && isExpanded && (
                  <div className="pl-6 space-y-0.5">
                    <button
                      type="button"
                      onClick={() =>
                        handleSelectCategory(cat.name, cat.slug, "")
                      }
                      className={`w-full text-left p-1.5 rounded-md text-xs hover:bg-gray-50 transition-colors cursor-pointer ${
                        isSelected && !selectedSubcategory
                          ? "font-semibold text-[var(--brand-end)]"
                          : "text-gray-600"
                      }`}
                    >
                      All
                    </button>
                    {cat.subcategories.map((sub) => {
                      const subActive =
                        isSelected &&
                        selectedSubcategory.toLowerCase() ===
                          sub.name.toLowerCase();
                      return (
                        <button
                          key={sub._id}
                          type="button"
                          onClick={() =>
                            handleSelectCategory(cat.name, cat.slug, sub.name)
                          }
                          className={`w-full text-left p-1.5 rounded-md text-xs hover:bg-gray-50 transition-colors cursor-pointer ${
                            subActive
                              ? "font-semibold text-[var(--brand-end)]"
                              : "text-gray-600"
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
    <div className="w-full py-4 sm:py-6 md:py-8">
      <div className="px-3 sm:px-4 md:px-6 lg:px-8 max-w-[1400px] mx-auto">
        {/* Mobile Filter & Sort Trigger Button */}
        <div className="lg:hidden mb-4 flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => setMobileDrawerOpen(true)}
            className="flex items-center gap-2 px-4 py-2.5 rounded-lg border shadow-sm font-medium text-sm transition-all hover:shadow-md bg-[var(--card)] border-[var(--border)] text-[var(--foreground)] cursor-pointer"
          >
            <SlidersHorizontal
              className="w-4 h-4"
              style={{ color: "var(--brand-end)" }}
            />
            <span>Filter &amp; Sort</span>
          </button>

          {/* Quick Search on Category Page */}
          <div className="relative flex-1 max-w-xs">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search in templates..."
              className="w-full pl-9 pr-7 py-2 text-xs rounded-lg border bg-white border-gray-200"
            />
          </div>
        </div>

        {/* Mobile Slide-Over Filter Drawer */}
        {mobileDrawerOpen && (
          <div className="fixed inset-0 z-50 lg:hidden">
            <div
              className="fixed inset-0 bg-black/50 transition-opacity"
              onClick={() => setMobileDrawerOpen(false)}
            />
            <div className="fixed inset-y-0 left-0 w-full max-w-sm bg-white shadow-xl z-50 overflow-y-auto">
              <div className="p-4 border-b border-gray-200 flex items-center justify-between sticky top-0 bg-white z-10">
                <div className="flex items-center gap-2">
                  <SlidersHorizontal
                    className="w-5 h-5"
                    style={{ color: "var(--brand-end)" }}
                  />
                  <h2
                    className="text-lg font-bold"
                    style={{
                      fontFamily: "var(--font-header)",
                      color: "var(--foreground)",
                    }}
                  >
                    Filter &amp; Sort
                  </h2>
                </div>
                <div className="flex items-center gap-2">
                  {hasActiveFilters && (
                    <button
                      type="button"
                      onClick={handleClearAll}
                      className="text-xs font-medium px-2 py-1 rounded hover:bg-gray-100 transition-colors cursor-pointer"
                      style={{ color: "var(--brand-end)" }}
                    >
                      Clear all
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setMobileDrawerOpen(false)}
                    aria-label="Close filters"
                    className="p-1.5 rounded-lg hover:bg-gray-100 transition-colors cursor-pointer"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>
              </div>
              <div className="p-4">{renderFilterControls()}</div>
            </div>
          </div>
        )}

        <div className="flex flex-col lg:flex-row gap-4 sm:gap-6">
          {/* Desktop Left Sidebar */}
          <aside className="hidden lg:block w-72 flex-shrink-0">
            <div className="rounded-lg border p-4 sticky top-24 max-h-[calc(100vh-7rem)] overflow-y-auto bg-[var(--card)] border-[var(--border)]">
              <div className="flex items-center justify-between mb-4 pb-3 border-b border-gray-200">
                <div className="flex items-center gap-2">
                  <SlidersHorizontal
                    className="w-4 h-4"
                    style={{ color: "var(--brand-end)" }}
                  />
                  <h2
                    className="text-base font-bold uppercase tracking-wide"
                    style={{
                      fontFamily: "var(--font-header)",
                      color: "var(--foreground)",
                    }}
                  >
                    Filter &amp; Sort
                  </h2>
                </div>
                {hasActiveFilters && (
                  <button
                    type="button"
                    onClick={handleClearAll}
                    className="text-xs font-medium hover:underline transition-colors cursor-pointer"
                    style={{ color: "var(--brand-end)" }}
                  >
                    Clear all
                  </button>
                )}
              </div>
              {renderFilterControls()}
            </div>
          </aside>

          {/* Main Gallery Content */}
          <main className="flex-1 min-w-0">
            <div className="mb-4 sm:mb-6">
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 mb-3">
                <div>
                  <h1
                    className="text-xl sm:text-2xl md:text-3xl font-bold mb-1"
                    style={{ fontFamily: "var(--font-header)" }}
                  >
                    <span style={{ color: "var(--foreground)" }}>
                      {firstWord}
                    </span>
                    {restWords && (
                      <span style={{ color: "var(--brand-end)" }}>
                        {" "}
                        {restWords}
                      </span>
                    )}
                  </h1>
                  <p
                    className="text-xs sm:text-sm"
                    style={{
                      color: "var(--muted-foreground)",
                      fontFamily: "var(--font-body)",
                    }}
                  >
                    Showing {result.templates.length} of {result.total}{" "}
                    {result.total === 1 ? "result" : "results"}
                  </p>
                </div>

                <div
                  className="px-3 py-1.5 rounded-lg border text-xs font-semibold self-start sm:self-auto"
                  style={{
                    backgroundColor: "var(--muted)",
                    borderColor: "var(--border)",
                    color: "var(--foreground)",
                  }}
                >
                  {result.total}{" "}
                  {result.total === 1 ? "Template" : "Templates"}
                </div>
              </div>
            </div>

            {result.templates.length > 0 ? (
              <>
                <div className="grid grid-cols-2 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3 sm:gap-4 md:gap-5 lg:gap-6">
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
                {result.hasMore && (
                  <div className="flex justify-center items-center py-8">
                    <button
                      type="button"
                      onClick={() => setVisibleCount((prev) => prev + 24)}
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
              <div className="rounded-xl border p-8 sm:p-12 text-center bg-[var(--card)] border-[var(--border)]">
                <p
                  className="text-base sm:text-lg font-medium mb-2"
                  style={{
                    color: "var(--foreground)",
                    fontFamily: "var(--font-header)",
                  }}
                >
                  No templates found
                </p>
                <p
                  className="text-xs sm:text-sm mb-4"
                  style={{
                    color: "var(--muted-foreground)",
                    fontFamily: "var(--font-body)",
                  }}
                >
                  Try adjusting your filters to see more results.
                </p>
                <button
                  type="button"
                  onClick={handleClearAll}
                  className="px-4 py-2 rounded-lg text-white text-xs sm:text-sm font-semibold hover:opacity-90 transition-opacity cursor-pointer"
                  style={{
                    background:
                      "linear-gradient(90deg, var(--brand-start), var(--brand-end))",
                  }}
                >
                  Clear All Filters
                </button>
              </div>
            )}
          </main>
        </div>
      </div>
    </div>
  );
}

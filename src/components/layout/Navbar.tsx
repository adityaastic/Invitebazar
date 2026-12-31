"use client";

import React, { useState, useEffect, useRef } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ChevronDown,
  Search,
  Menu,
  X,
  FileText,
  CircleUser,
  User,
  ShoppingBag,
  LogOut,
} from "lucide-react";
import { ALL_CATEGORIES, ALL_TEMPLATES, getCategoryHref } from "@/lib/catalog";
import { useAppStore } from "@/lib/store";
import { r2ImageUrl } from "@/lib/media";

const MAIN_NAV_CATEGORIES = [
  {
    name: "Wedding",
    slug: "wedding",
    subcategories: [
      "Wedding Invitation",
      "Save The Date",
      "Mayra Ceremony",
      "Tilak Ceremony",
      "Pool Party",
      "Varmai Ceremony",
      "Sehra Bandi",
      "Satsang Invitation",
    ],
  },
  {
    name: "Engagement",
    slug: "engagement",
    subcategories: ["Engagement Invitation"],
  },
  {
    name: "Birthday Invitation",
    slug: "birthday",
    subcategories: [],
  },
];

const MORE_NAV_CATEGORIES = [
  { name: "Baby", slug: "baby" },
  { name: "Anniversary Invitation", slug: "anniversary" },
  { name: "House Warming", slug: "house-warming" },
  { name: "Religious", slug: "religious" },
  { name: "Half Saree Ceremony", slug: "half-saree-ceremony" },
  { name: "Thread Ceremony", slug: "thread-ceremony" },
  { name: "Satyanarayan Katha", slug: "satyanarayan-katha" },
  { name: "Inaugration Invitation", slug: "inauguration" },
  { name: "Lohri Ceremony", slug: "lohri-ceremony" },
  { name: "Arangetram Ceremony", slug: "arangetram-ceremony" },
  { name: "Dhoti Ceremony", slug: "dhoti-ceremony" },
  { name: "Ganpati Bappa", slug: "ganpati-bappa" },
  { name: "Janmashtami", slug: "janmashtami" },
  { name: "Mata ki Chowki", slug: "mata-ki-chowki" },
  { name: "Retirement Ceremony", slug: "retirement-ceremony" },
];

export default function Navbar() {
  const router = useRouter();
  const { user, loggedIn, logout, drafts } = useAppStore();

  const [openDropdown, setOpenDropdown] = useState<string | null>(null);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [mobileExpandedCategory, setMobileExpandedCategory] = useState<string | null>(null);
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [userMenuOpen, setUserMenuOpen] = useState(false);

  const searchInputRef = useRef<HTMLInputElement>(null);
  const userMenuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (searchOpen) {
      setTimeout(() => searchInputRef.current?.focus(), 60);
    } else {
      setSearchQuery("");
    }
  }, [searchOpen]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setSearchOpen(false);
        setOpenDropdown(null);
        setUserMenuOpen(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  useEffect(() => {
    const onClickOutside = (e: MouseEvent) => {
      if (userMenuRef.current && !userMenuRef.current.contains(e.target as Node)) {
        setUserMenuOpen(false);
      }
    };
    document.addEventListener("mousedown", onClickOutside);
    return () => document.removeEventListener("mousedown", onClickOutside);
  }, []);

  // Build autocomplete suggestions
  const suggestions = React.useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return [];
    const items: { label: string; type: "category" | "template"; href: string }[] = [];
    for (const c of ALL_CATEGORIES) {
      if (c.name.toLowerCase().includes(q)) {
        items.push({ label: c.name, type: "category", href: `/category/${c.slug}` });
      }
      for (const sub of c.subcategories || []) {
        if (sub.name.toLowerCase().includes(q)) {
          items.push({
            label: `${sub.name} (${c.name})`,
            type: "category",
            href: `/category/${c.slug}?subcategory=${encodeURIComponent(sub.name)}`,
          });
        }
      }
    }
    for (const t of ALL_TEMPLATES) {
      if (
        t.title.toLowerCase().includes(q) ||
        t.keywords?.some((kw) => kw.toLowerCase().includes(q))
      ) {
        items.push({
          label: t.title,
          type: "template",
          href: `/template/${t.slug}`,
        });
      }
      if (items.length >= 8) break;
    }
    return items.slice(0, 8);
  }, [searchQuery]);

  const handleSearchSubmit = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const q = searchQuery.trim();
    if (!q) return;
    setSearchOpen(false);
    router.push(`/category?search=${encodeURIComponent(q)}`);
  };

  return (
    <>
      <nav
        className="w-full bg-white/90 border-b border-[var(--border)]/80 sticky top-0 z-[1000] shadow-[0_2px_16px_rgba(24,24,27,0.04)] backdrop-blur-xl"
        style={{ touchAction: "manipulation" }}
      >
        <div className="px-2 sm:px-4 md:px-6 lg:px-8 max-w-[1400px] mx-auto">
          <div className="flex items-center h-[72px] w-full justify-between">
            {/* Logo */}
            <div className="pl-2 sm:pl-0">
              <Link
                href="/"
                aria-label="Go to home page"
                className="flex items-center gap-2 flex-shrink-0 touch-manipulation cursor-pointer"
                style={{
                  touchAction: "manipulation",
                  WebkitTapHighlightColor: "transparent",
                  textDecoration: "none",
                }}
              >
                <img
                  src={r2ImageUrl("/logo/invitebazar-logo.png")}
                  alt="InviteBazar"
                  width={180}
                  height={56}
                  className="h-11 sm:h-12 w-auto object-contain"
                />
              </Link>
            </div>

            {/* Desktop Center Nav + Search Button */}
            <div className="hidden lg:flex items-center gap-2 sm:gap-3 md:gap-4">
              <div className="hidden lg:flex items-center gap-1">
                {MAIN_NAV_CATEGORIES.map((cat) => {
                  const isOpen = openDropdown === cat.name;
                  return (
                    <div
                      key={cat.name}
                      className="relative group"
                      style={{ touchAction: "manipulation" }}
                      onMouseEnter={() => setOpenDropdown(cat.name)}
                      onMouseLeave={() => setOpenDropdown(null)}
                    >
                      <button
                        type="button"
                        onClick={() =>
                          setOpenDropdown((prev) => (prev === cat.name ? null : cat.name))
                        }
                        className="px-3.5 py-2 rounded-lg text-[15px] font-medium text-[var(--foreground)] hover:bg-[var(--muted)]/80 hover:text-[var(--brand-end)] transition-colors flex items-center gap-1 touch-manipulation cursor-pointer"
                        style={{
                          touchAction: "manipulation",
                          WebkitTapHighlightColor: "transparent",
                        }}
                      >
                        {cat.name}
                        <ChevronDown className="w-3.5 h-3.5 opacity-70" />
                      </button>
                      <div
                        className={`group-hover-dropdown absolute left-0 top-full mt-1.5 w-56 bg-[var(--card-bg)] border border-[var(--border)] rounded-xl shadow-xl ring-1 ring-black/5 transition-all p-1.5 z-[2000] ${
                          isOpen ? "opacity-100 visible" : "opacity-0 invisible"
                        }`}
                      >
                        <Link
                          href={`/category/${cat.slug}`}
                          onClick={() => setOpenDropdown(null)}
                          className="block px-3.5 py-2 text-sm hover:bg-[var(--muted)] hover:text-[var(--brand-end)] rounded-lg font-semibold transition-colors touch-manipulation"
                        >
                          All {cat.name}
                        </Link>
                        {cat.subcategories.map((sub) => (
                          <Link
                            key={sub}
                            href={`/category/${cat.slug}?subcategory=${encodeURIComponent(sub)}`}
                            onClick={() => setOpenDropdown(null)}
                            className="block px-3.5 py-2 text-sm text-[var(--foreground)]/85 hover:bg-[var(--muted)] hover:text-[var(--brand-end)] rounded-lg transition-colors touch-manipulation"
                          >
                            {sub}
                          </Link>
                        ))}
                      </div>
                    </div>
                  );
                })}

                {/* More Dropdown */}
                <div
                  className="relative group"
                  style={{ touchAction: "manipulation" }}
                  onMouseEnter={() => setOpenDropdown("More")}
                  onMouseLeave={() => setOpenDropdown(null)}
                >
                  <button
                    type="button"
                    onClick={() =>
                      setOpenDropdown((prev) => (prev === "More" ? null : "More"))
                    }
                    className="px-3.5 py-2 rounded-lg text-[15px] font-medium text-[var(--foreground)] hover:bg-[var(--muted)]/80 hover:text-[var(--brand-end)] transition-colors flex items-center gap-1 touch-manipulation cursor-pointer"
                  >
                    More
                    <ChevronDown className="w-3.5 h-3.5 opacity-70" />
                  </button>
                  <div
                    className={`group-hover-dropdown absolute left-0 top-full mt-1.5 w-56 max-h-[75vh] overflow-y-auto bg-[var(--card-bg)] border border-[var(--border)] rounded-xl shadow-xl ring-1 ring-black/5 transition-all p-1.5 z-[2000] ${
                      openDropdown === "More" ? "opacity-100 visible" : "opacity-0 invisible"
                    }`}
                  >
                    {MORE_NAV_CATEGORIES.map((m) => (
                      <Link
                        key={m.slug}
                        href={`/category/${m.slug}`}
                        onClick={() => setOpenDropdown(null)}
                        className="block px-3.5 py-2 text-sm text-[var(--foreground)]/85 hover:bg-[var(--muted)] hover:text-[var(--brand-end)] rounded-lg transition-colors touch-manipulation"
                      >
                        {m.name}
                      </Link>
                    ))}
                  </div>
                </div>

                {/* Festival Bundles Pill */}
                <Link
                  href="/festival-bundles"
                  className="ml-1.5 inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-sm font-semibold text-white shadow-sm hover:shadow-md hover:opacity-95 transition-all"
                  style={{
                    background:
                      "linear-gradient(135deg, var(--brand-start), var(--brand-end))",
                    touchAction: "manipulation",
                  }}
                >
                  🎉 Festival Bundles
                </Link>

                {/* Contact */}
                <Link
                  href="/contact"
                  className="px-3.5 py-2 rounded-lg text-[15px] font-medium hover:bg-[var(--muted)]/80 hover:text-[var(--brand-end)] transition-colors touch-manipulation cursor-pointer"
                  style={{ color: "var(--foreground)" }}
                >
                  Contact
                </Link>
              </div>

              {/* Desktop Search Icon */}
              <button
                type="button"
                onClick={() => setSearchOpen(true)}
                aria-label="Search"
                className="flex w-8 h-8 sm:w-10 sm:h-10 items-center justify-center rounded-full border hover:bg-gray-100 transition-colors touch-manipulation shrink-0 cursor-pointer"
              >
                <Search className="w-5 h-5 text-gray-700" />
              </button>
            </div>

            {/* Right Actions (Mobile Search + Login / User + Mobile Hamburger) */}
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setSearchOpen(true)}
                aria-label="Search"
                className="lg:hidden flex w-8 h-8 sm:w-10 sm:h-10 items-center justify-center rounded-full border hover:bg-gray-100 transition-colors touch-manipulation shrink-0 cursor-pointer"
              >
                <Search className="w-5 h-5 text-gray-700" />
              </button>

              {loggedIn && (
                <Link
                  href="/drafts"
                  aria-label="View drafts"
                  className="relative flex w-8 h-8 sm:w-10 sm:h-10 items-center justify-center rounded-full border hover:bg-gray-100 transition-colors touch-manipulation shrink-0"
                >
                  <FileText className="w-5 h-5 text-gray-700" />
                  {drafts.length > 0 && (
                    <span
                      className="absolute -top-1 -right-1 w-4 h-4 rounded-full text-[10px] font-bold text-white flex items-center justify-center"
                      style={{ backgroundColor: "var(--brand-end)" }}
                    >
                      {drafts.length}
                    </span>
                  )}
                </Link>
              )}

              <div className="flex items-center gap-4">
                <div className="hidden sm:flex items-center gap-4 max-w-xs">
                  {!loggedIn ? (
                    <Link
                      href="/login"
                      className="px-5 py-2 rounded-full text-sm text-white font-semibold shadow-brand-glow hover:opacity-95 transition-all"
                      style={{
                        background:
                          "linear-gradient(90deg, var(--brand-start), var(--brand-end))",
                      }}
                    >
                      Login
                    </Link>
                  ) : (
                    <div className="relative" ref={userMenuRef}>
                      <button
                        type="button"
                        onClick={() => setUserMenuOpen((prev) => !prev)}
                        aria-label="User menu"
                        className="w-8 h-8 sm:w-10 sm:h-10 rounded-full border hover:bg-gray-100 flex items-center justify-center transition-colors shrink-0 cursor-pointer"
                      >
                        <CircleUser className="w-6 h-6 text-gray-700" />
                      </button>
                      {userMenuOpen && (
                        <div className="absolute right-0 mt-2 w-48 bg-[var(--card-bg)] border border-gray-200 rounded-lg shadow-lg p-1 z-50">
                          <div className="px-3 py-2 border-b border-gray-100 text-xs text-gray-500 truncate">
                            {user?.email}
                          </div>
                          <Link
                            href="/profile"
                            onClick={() => setUserMenuOpen(false)}
                            className="flex items-center gap-2 px-3 py-2 hover:bg-gray-100 rounded text-sm"
                          >
                            <User className="w-4 h-4" /> Profile
                          </Link>
                          <Link
                            href="/orders"
                            onClick={() => setUserMenuOpen(false)}
                            className="flex items-center gap-2 px-3 py-2 hover:bg-gray-100 rounded text-sm"
                          >
                            <ShoppingBag className="w-4 h-4" /> Orders
                          </Link>
                          <Link
                            href="/drafts"
                            onClick={() => setUserMenuOpen(false)}
                            className="flex items-center gap-2 px-3 py-2 hover:bg-gray-100 rounded text-sm"
                          >
                            <FileText className="w-4 h-4" /> Drafts ({drafts.length})
                          </Link>
                          <button
                            type="button"
                            onClick={() => {
                              setUserMenuOpen(false);
                              logout();
                            }}
                            className="flex items-center gap-2 px-3 py-2 hover:bg-gray-100 rounded text-left text-red-600 w-full text-sm cursor-pointer"
                          >
                            <LogOut className="w-4 h-4" /> Logout
                          </button>
                        </div>
                      )}
                    </div>
                  )}
                </div>

                {/* Mobile Menu Button */}
                <button
                  type="button"
                  onClick={() => setMobileMenuOpen((prev) => !prev)}
                  aria-label="Open mobile menu"
                  className="lg:hidden p-2 rounded-full hover:bg-gray-100 transition-colors cursor-pointer"
                >
                  {mobileMenuOpen ? (
                    <X className="w-7 h-7" />
                  ) : (
                    <Menu className="w-7 h-7" />
                  )}
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* Mobile Drawer */}
        {mobileMenuOpen && (
          <div className="lg:hidden bg-[var(--card-bg)] border-t border-gray-200 px-4 py-6 space-y-4 max-h-[82vh] overflow-y-auto">
            <div className="space-y-2 border-b pb-4">
              {ALL_CATEGORIES.map((cat) => {
                const hasSubs = cat.subcategories && cat.subcategories.length > 0;
                const isExpanded = mobileExpandedCategory === cat.name;
                return (
                  <div key={cat._id}>
                    <div className="flex items-center justify-between">
                      <Link
                        href={`/category/${cat.slug}`}
                        onClick={() => setMobileMenuOpen(false)}
                        className="flex-1 py-2 font-medium hover:text-[var(--accent)]"
                      >
                        {cat.name}
                      </Link>
                      {hasSubs && (
                        <button
                          type="button"
                          onClick={() =>
                            setMobileExpandedCategory(isExpanded ? null : cat.name)
                          }
                          aria-label={`Toggle ${cat.name} subcategories`}
                          className="p-2"
                        >
                          <ChevronDown
                            className={`w-4 h-4 transition-transform ${
                              isExpanded ? "rotate-180" : ""
                            }`}
                          />
                        </button>
                      )}
                    </div>
                    {hasSubs && isExpanded && (
                      <div className="pl-4 space-y-1 mt-1">
                        {cat.subcategories.map((sub) => (
                          <Link
                            key={sub._id}
                            href={`/category/${cat.slug}?subcategory=${encodeURIComponent(
                              sub.name
                            )}`}
                            onClick={() => setMobileMenuOpen(false)}
                            className="block py-1.5 text-sm text-gray-600 hover:text-[var(--accent)]"
                          >
                            {sub.name}
                          </Link>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}

              <Link
                href="/festival-bundles"
                onClick={() => setMobileMenuOpen(false)}
                className="mt-2 inline-flex items-center gap-1 rounded-full px-4 py-2 text-sm font-semibold text-white"
                style={{
                  background:
                    "linear-gradient(135deg, var(--brand-start), var(--brand-end))",
                }}
              >
                🎉 Festival Bundles
              </Link>
              <Link
                href="/contact"
                onClick={() => setMobileMenuOpen(false)}
                className="block py-2 font-medium"
                style={{ color: "var(--foreground)" }}
              >
                Contact
              </Link>
            </div>

            {!loggedIn ? (
              <Link
                href="/login"
                onClick={() => setMobileMenuOpen(false)}
                className="block text-center py-2.5 rounded-full text-white font-medium"
                style={{
                  background:
                    "linear-gradient(90deg, var(--brand-start), var(--brand-end))",
                }}
              >
                Login
              </Link>
            ) : (
              <div className="space-y-2 border-t pt-4">
                <Link
                  href="/profile"
                  onClick={() => setMobileMenuOpen(false)}
                  className="flex items-center gap-2 py-2"
                >
                  <User className="w-5 h-5" /> Profile
                </Link>
                <Link
                  href="/orders"
                  onClick={() => setMobileMenuOpen(false)}
                  className="flex items-center gap-2 py-2"
                >
                  <ShoppingBag className="w-5 h-5" /> Orders
                </Link>
                <Link
                  href="/drafts"
                  onClick={() => setMobileMenuOpen(false)}
                  className="flex items-center gap-2 py-2"
                >
                  <FileText className="w-5 h-5" /> Drafts ({drafts.length})
                </Link>
                <button
                  type="button"
                  onClick={() => {
                    setMobileMenuOpen(false);
                    logout();
                  }}
                  className="flex items-center gap-2 py-2 text-red-600 w-full text-left"
                >
                  <LogOut className="w-5 h-5" /> Logout
                </button>
              </div>
            )}
          </div>
        )}
      </nav>

      {/* Search Modal */}
      {searchOpen && (
        <div
          className="fixed inset-0 z-[2000] bg-black/50 backdrop-blur-sm flex items-start justify-center pt-16 sm:pt-24 px-3 sm:px-4"
          onClick={(e) => {
            if (e.target === e.currentTarget) setSearchOpen(false);
          }}
        >
          <div className="w-full max-w-2xl bg-[var(--card-bg)] rounded-2xl shadow-2xl border border-gray-200 overflow-hidden">
            <form
              onSubmit={handleSearchSubmit}
              className="flex items-center gap-2 sm:gap-3 px-3 sm:px-4 py-3 border-b border-gray-200"
            >
              <Search className="w-5 h-5 text-gray-400 shrink-0" />
              <input
                ref={searchInputRef}
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search templates, categories, occasions..."
                className="flex-1 bg-transparent text-sm sm:text-base outline-none text-[var(--foreground)] placeholder:text-gray-400 min-w-0"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery("")}
                  aria-label="Clear search"
                  className="p-1 rounded-full hover:bg-gray-100 text-gray-500"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
              <button
                type="submit"
                disabled={!searchQuery.trim()}
                className="px-3 sm:px-4 py-1.5 rounded-full text-xs sm:text-sm font-medium text-white disabled:opacity-50 transition-opacity shrink-0 cursor-pointer"
                style={{
                  background:
                    "linear-gradient(90deg, var(--brand-start), var(--brand-end))",
                }}
              >
                Search
              </button>
              <button
                type="button"
                onClick={() => setSearchOpen(false)}
                aria-label="Close search"
                className="p-1.5 rounded-full hover:bg-gray-100 text-gray-500 shrink-0 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </form>

            {searchQuery.trim() ? (
              <div className="max-h-80 overflow-y-auto py-1">
                {suggestions.map((item, idx) => (
                  <button
                    key={`${item.href}-${idx}`}
                    type="button"
                    onClick={() => {
                      setSearchOpen(false);
                      router.push(item.href);
                    }}
                    className="w-full px-4 py-2.5 text-left text-sm flex items-center justify-between gap-3 transition-colors hover:bg-gray-50 cursor-pointer"
                  >
                    <span className="flex items-center gap-2.5 min-w-0">
                      <Search className="w-4 h-4 text-gray-400 shrink-0" />
                      <span className="truncate text-[var(--foreground)]">
                        {item.label}
                      </span>
                    </span>
                    <span className="text-[11px] uppercase tracking-wide text-gray-400 shrink-0">
                      {item.type}
                    </span>
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => handleSearchSubmit()}
                  className="w-full px-4 py-2.5 text-left text-sm font-medium border-t border-gray-100 flex items-center gap-2.5 hover:bg-gray-50 cursor-pointer"
                  style={{ color: "var(--brand-end)" }}
                >
                  <Search className="w-4 h-4 shrink-0" />
                  <span className="truncate">
                    Search for &ldquo;{searchQuery.trim()}&rdquo;
                  </span>
                </button>
              </div>
            ) : (
              <div className="p-4">
                <p className="text-xs font-semibold uppercase tracking-wide text-gray-400 mb-2.5">
                  Popular searches
                </p>
                <div className="flex flex-wrap gap-2">
                  {ALL_CATEGORIES.slice(0, 8).map((c) => (
                    <button
                      key={c._id}
                      type="button"
                      onClick={() => {
                        setSearchOpen(false);
                        router.push(getCategoryHref(c));
                      }}
                      className="px-3 py-1.5 text-xs sm:text-sm rounded-full bg-gray-100 hover:bg-gray-200 text-gray-700 transition-colors cursor-pointer"
                    >
                      {c.name}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </>
  );
}

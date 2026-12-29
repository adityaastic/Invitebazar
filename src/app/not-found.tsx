import Link from "next/link";
import { Home, Grid2X2, Sparkles, ArrowRight } from "lucide-react";
import { r2ImageUrl } from "@/lib/media";

const QUICK_LINKS = [
  { label: "Wedding", href: "/category/wedding" },
  { label: "Engagement", href: "/category/engagement" },
  { label: "Birthday", href: "/category/birthday" },
  { label: "Baby", href: "/category/baby" },
  { label: "House Warming", href: "/category/house-warming" },
  { label: "Festival Bundles", href: "/festival-bundles" },
];

export default function NotFound() {
  return (
    <section
      className="min-h-[75vh] w-full flex items-center justify-center px-4 py-14 sm:py-20"
      style={{
        background:
          "linear-gradient(180deg, rgba(255, 153, 102, 0.10) 0%, rgba(255, 94, 98, 0.06) 45%, var(--background) 100%)",
      }}
    >
      <div className="w-full max-w-xl rounded-3xl border border-[var(--border)]/70 bg-[var(--card)] p-8 sm:p-12 text-center shadow-sm">
        {/* InviteBazar Envelope Mark */}
        <div className="mx-auto mb-5 flex h-20 w-20 items-center justify-center rounded-2xl bg-gradient-to-br from-[#ff9966]/15 to-[#ff5e62]/15 border border-[#ff5e62]/20 shadow-sm">
          <img
            src={r2ImageUrl("/logo/invitebazar-icon.png")}
            alt="InviteBazar"
            width={56}
            height={56}
            className="h-14 w-14 object-contain"
          />
        </div>

        {/* 404 Number */}
        <div
          className="mb-2 text-6xl sm:text-7xl font-extrabold tracking-tight bg-gradient-to-r from-[var(--brand-start)] to-[var(--brand-end)] bg-clip-text text-transparent"
          style={{ fontFamily: "var(--font-header)" }}
        >
          404
        </div>

        <h1
          className="mb-3 text-2xl sm:text-3xl font-bold text-[var(--foreground)]"
          style={{ fontFamily: "var(--font-header)" }}
        >
          Invitation Page Not Found
        </h1>

        <p
          className="mx-auto mb-8 max-w-md text-sm sm:text-base leading-relaxed text-[var(--muted-foreground)]"
          style={{ fontFamily: "var(--font-body)" }}
        >
          Oops! The page or template you&apos;re looking for doesn&apos;t exist
          or may have been moved. Let&apos;s get you back to creating your
          perfect video invitation.
        </p>

        {/* Primary & Secondary CTAs */}
        <div className="flex flex-col sm:flex-row items-center justify-center gap-3 mb-8">
          <Link
            href="/"
            className="inline-flex w-full sm:w-auto items-center justify-center gap-2 rounded-full px-6 py-3 text-sm font-semibold text-white shadow-md transition-opacity hover:opacity-90"
            style={{
              background:
                "linear-gradient(90deg, var(--brand-start), var(--brand-end))",
              fontFamily: "var(--font-header)",
            }}
          >
            <Home className="h-4 w-4" />
            <span>Back to Home</span>
          </Link>

          <Link
            href="/category"
            className="inline-flex w-full sm:w-auto items-center justify-center gap-2 rounded-full border border-[var(--border)] bg-[var(--card)] px-6 py-3 text-sm font-semibold text-[var(--foreground)] transition-colors hover:bg-[var(--muted)]"
            style={{ fontFamily: "var(--font-header)" }}
          >
            <Grid2X2 className="h-4 w-4 text-[var(--brand-end)]" />
            <span>Browse All Templates</span>
          </Link>
        </div>

        {/* Popular Category Shortcuts */}
        <div className="border-t border-[var(--border)]/70 pt-6">
          <p className="mb-3 inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-[var(--muted-foreground)]">
            <Sparkles className="h-3.5 w-3.5 text-[var(--brand-end)]" />
            <span>Popular Invitation Categories</span>
          </p>
          <div className="flex flex-wrap items-center justify-center gap-2">
            {QUICK_LINKS.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                className="inline-flex items-center gap-1 rounded-full border border-[var(--border)] bg-[var(--background)] px-3.5 py-1.5 text-xs font-medium text-[var(--foreground)] transition-colors hover:border-[var(--brand-end)] hover:text-[var(--brand-end)]"
              >
                <span>{item.label}</span>
                <ArrowRight className="h-3 w-3 opacity-60" />
              </Link>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}

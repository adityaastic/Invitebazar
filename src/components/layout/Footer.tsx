import React from "react";
import Link from "next/link";
import { Instagram } from "lucide-react";

const FOOTER_TEMPLATES = [
  { label: "Wedding Templates", href: "/category/wedding" },
  { label: "Engagement Templates", href: "/category/engagement" },
  { label: "Birthday Invitation Templates", href: "/category/birthday" },
  { label: "Baby Templates", href: "/category/baby" },
  { label: "Anniversary Invitation Templates", href: "/category/anniversary" },
  { label: "House Warming Templates", href: "/category/house-warming" },
];

export default function Footer() {
  return (
    <footer className="bg-white border-t border-gray-200 mt-auto">
      <div className="px-4 sm:px-6 lg:px-8 max-w-[1400px] mx-auto py-12">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-10 mb-12">
          {/* Column 1: Brand */}
          <div>
            <div className="flex items-center gap-3 mb-5">
              <div className="w-12 h-12 rounded-full flex items-center justify-center text-white font-bold shadow-md bg-gradient-to-r from-orange-400 to-orange-600">
                <img
                  src="/logo/logoTransparent.png"
                  alt=""
                  width={40}
                  height={40}
                  className="w-10 h-10 object-contain"
                />
              </div>
              <div
                className="text-2xl font-bold"
                style={{ fontFamily: "var(--font-header)" }}
              >
                <span className="text-transparent bg-clip-text bg-gradient-to-r from-[var(--brand-start)] to-[var(--brand-end)]">
                  Invite
                </span>{" "}
                Makers
              </div>
            </div>
            <p className="text-gray-600 leading-relaxed text-sm">
              Introducing Invite Makers — the easiest way to create beautiful
              video invitations &amp; greetings instantly. Whether it’s
              weddings, birthdays, anniversaries, or any celebration, we help
              you make it memorable.
            </p>
          </div>

          {/* Column 2: Quick Links */}
          <div>
            <div
              className="font-semibold text-gray-900 mb-4"
              style={{ fontFamily: "var(--font-header)" }}
            >
              Quick Links
            </div>
            <ul className="space-y-3 text-sm">
              <li>
                <Link
                  href="/"
                  className="text-gray-600 hover:text-[var(--brand-end)] transition-colors"
                >
                  Home
                </Link>
              </li>
              <li>
                <Link
                  href="/blog"
                  className="text-gray-600 hover:text-[var(--brand-end)] transition-colors"
                >
                  Blog
                </Link>
              </li>
              <li>
                <Link
                  href="/contact"
                  className="text-gray-600 hover:text-[var(--brand-end)] transition-colors"
                >
                  Contact Us
                </Link>
              </li>
            </ul>
          </div>

          {/* Column 3: Video Templates */}
          <div>
            <div
              className="font-semibold text-gray-900 mb-4"
              style={{ fontFamily: "var(--font-header)" }}
            >
              Video Templates
            </div>
            <ul className="space-y-3 text-sm">
              {FOOTER_TEMPLATES.map((item) => (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    className="text-gray-600 hover:text-[var(--brand-end)] transition-colors capitalize"
                  >
                    {item.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          {/* Column 4: Contact Us */}
          <div>
            <div
              className="font-semibold text-gray-900 mb-4"
              style={{ fontFamily: "var(--font-header)" }}
            >
              Contact Us
            </div>
            <p className="text-sm text-gray-600 mb-2">Have questions?</p>
            <a
              href="https://instagram.com/invitemaker.in"
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center justify-center mb-2 px-2 py-2 rounded-lg bg-gradient-to-r from-[#F58529] via-[#DD2A7B] to-[#8134AF] text-white font-semibold shadow-md hover:opacity-90 transition"
            >
              Customer Support
            </a>
            <a
              href="https://mail.google.com/mail/?view=cm&fs=1&to=invitemaker.in@gmail.com"
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center justify-center px-2 py-2 rounded-lg border border-gray-300 bg-white text-gray-700 hover:bg-gray-50 transition font-medium"
            >
              Contact Admin
            </a>
            <div
              className="font-semibold text-gray-900 mt-2 mb-2"
              style={{ fontFamily: "var(--font-header)" }}
            >
              Follow Us
            </div>
            <div className="flex items-center gap-3">
              <a
                href="https://www.instagram.com/invitemaker.in/"
                target="_blank"
                rel="noopener noreferrer"
                aria-label="Follow us on Instagram"
                className="w-10 h-10 rounded-full flex items-center justify-center text-white shadow-md transition bg-gradient-to-br from-[var(--brand-start)] to-[var(--brand-end)] hover:opacity-90"
              >
                <Instagram className="w-5 h-5" />
              </a>
            </div>
          </div>
        </div>

        {/* Bottom Copyright Bar */}
        <div className="border-t border-gray-300 pt-6">
          <p className="text-center text-sm text-gray-500 flex flex-col sm:flex-row items-center justify-center gap-2 sm:gap-4">
            <span>© 2026 InviteMaker. All rights reserved.</span>
            <span className="flex items-center gap-2">
              <Link
                href="/privacy"
                className="text-[var(--accent)] hover:underline"
              >
                Privacy Policy
              </Link>
              <span className="text-gray-300">|</span>
              <Link
                href="/terms"
                className="text-[var(--accent)] hover:underline"
              >
                Terms of Use
              </Link>
              <span className="text-gray-300">|</span>
              <Link
                href="/refund-policy"
                className="text-[var(--accent)] hover:underline"
              >
                Refund &amp; Cancellation Policy
              </Link>
            </span>
          </p>
        </div>
      </div>
    </footer>
  );
}

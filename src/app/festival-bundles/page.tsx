"use client";

import React, { useState } from "react";
import Link from "next/link";
import {
  Sparkles,
  CheckCircle2,
  Building2,
  Phone,
  Globe,
  Upload,
  ArrowRight,
  Calendar,
} from "lucide-react";
import { FESTIVAL_BUNDLES_DATA } from "@/lib/constants";
import { useAppStore } from "@/lib/store";
import { r2ImageUrl, uploadImageFileToR2 } from "@/lib/media";

export default function FestivalBundlesPage() {
  const { showToast } = useAppStore();
  const [businessName, setBusinessName] = useState("Royal Jewellers & Co.");
  const [phoneNumber, setPhoneNumber] = useState("+91 98765 43210");
  const [website, setWebsite] = useState("www.royaljewellers.in");
  const [tagline, setTagline] = useState("Wishing you joy, prosperity & happiness!");
  const [selectedFestival, setSelectedFestival] = useState("Happy Diwali");
  const [logoUrl, setLogoUrl] = useState<string>(
    r2ImageUrl("/logo/invitebazar-logo.png")
  );
  const [uploadingLogo, setUploadingLogo] = useState(false);

  const handleLogoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      showToast("Please select a valid image file.", "error");
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      showToast("Logo image must be under 10 MB.", "error");
      return;
    }
    setUploadingLogo(true);
    try {
      const uploaded = await uploadImageFileToR2(file, {
        folder: "uploads/logos",
        filename: file.name,
      });
      setLogoUrl(uploaded.url);
      showToast("Business logo uploaded & updated on live preview!", "success");
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : "Failed to upload logo",
        "error"
      );
    } finally {
      setUploadingLogo(false);
      e.target.value = "";
    }
  };

  return (
    <div className="min-h-screen bg-[#f5f5f5] pb-16">
      {/* Hero Banner */}
      <section className="relative overflow-hidden bg-gradient-to-br from-[#1f1635] via-[#2d1b4e] to-[#4a1c40] text-white py-14 sm:py-20 px-4">
        <div className="max-w-7xl mx-auto grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
          <div className="lg:col-span-7 space-y-5">
            <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-white/10 border border-white/20 text-amber-300 text-xs sm:text-sm font-semibold">
              <Sparkles className="w-4 h-4" />
              365 Days Automated Branding for Businesses
            </div>
            <h1 className="text-3xl sm:text-5xl font-bold leading-tight">
              Festival Posts Generator for{" "}
              <span className="text-transparent bg-clip-text bg-gradient-to-r from-[#ff9966] to-[#ff5e62]">
                Businesses
              </span>
            </h1>
            <p className="text-white/80 text-base sm:text-lg max-w-2xl leading-relaxed">
              Get ready-to-share branded festival greetings, national day wishes, and devotional videos customized automatically with your business logo, company name, contact number, and address.
            </p>
            <div className="flex flex-wrap gap-4 pt-2">
              <a
                href="#bundles-grid"
                className="px-7 py-3.5 rounded-full brand-gradient-bg text-white font-bold text-sm sm:text-base shadow-lg hover:opacity-95 transition-all flex items-center gap-2"
              >
                Explore Festival Bundles
                <ArrowRight className="w-4 h-4" />
              </a>
              <a
                href="#live-demo"
                className="px-7 py-3.5 rounded-full bg-white/10 hover:bg-white/20 border border-white/25 text-white font-semibold text-sm sm:text-base transition-all"
              >
                Try Live Branded Preview
              </a>
            </div>
            <div className="grid grid-cols-3 gap-4 pt-4 max-w-lg">
              <div className="bg-white/5 border border-white/10 rounded-xl p-3">
                <p className="text-xl sm:text-2xl font-bold text-amber-300">55+</p>
                <p className="text-xs text-white/75">Indian Festivals Covered</p>
              </div>
              <div className="bg-white/5 border border-white/10 rounded-xl p-3">
                <p className="text-xl sm:text-2xl font-bold text-amber-300">1-Click</p>
                <p className="text-xs text-white/75">Auto Logo & Contact Setup</p>
              </div>
              <div className="bg-white/5 border border-white/10 rounded-xl p-3">
                <p className="text-xl sm:text-2xl font-bold text-amber-300">Full HD</p>
                <p className="text-xs text-white/75">WhatsApp & Insta Ready</p>
              </div>
            </div>
          </div>

          {/* Interactive Live Preview Card */}
          <div id="live-demo" className="lg:col-span-5 flex justify-center">
            <div className="w-full max-w-[380px] bg-white rounded-3xl p-4 shadow-2xl text-[#212121]">
              <div className="relative aspect-[4/5] rounded-2xl overflow-hidden bg-gradient-to-br from-[#6b1111] via-[#9e1f1f] to-[#d97706] p-5 flex flex-col justify-between text-white shadow-inner">
                {/* Top Logo + Festival Tag */}
                <div className="flex items-center justify-between">
                  <div className="bg-white/95 rounded-xl px-3 py-1.5 shadow flex items-center gap-2">
                    <img
                      src={logoUrl}
                      alt="Business Logo"
                      className="h-7 w-auto object-contain"
                    />
                  </div>
                  <span className="px-3 py-1 rounded-full bg-amber-400/20 border border-amber-300/40 text-amber-200 text-[11px] font-bold uppercase tracking-wider">
                    2026 Edition
                  </span>
                </div>

                {/* Center Festival Greeting */}
                <div className="text-center my-auto py-6 px-2">
                  <p className="text-xs uppercase tracking-[0.25em] text-amber-200 font-semibold mb-2">
                    Warm Greetings On
                  </p>
                  <h3
                    className="text-3xl sm:text-4xl font-bold text-amber-100 drop-shadow"
                    style={{ fontFamily: "var(--font-cinzel), serif" }}
                  >
                    {selectedFestival}
                  </h3>
                  <div className="w-16 h-0.5 bg-amber-300/70 mx-auto my-3 rounded-full" />
                  <p className="text-xs sm:text-sm text-white/90 max-w-[250px] mx-auto leading-relaxed">
                    {tagline}
                  </p>
                </div>

                {/* Bottom Business Footer Ribbon */}
                <div className="bg-black/45 backdrop-blur-md border border-white/15 rounded-xl p-3 text-left">
                  <p className="font-bold text-sm text-amber-300 truncate">
                    {businessName || "Your Business Name"}
                  </p>
                  <div className="flex items-center justify-between text-[11px] text-white/90 mt-1 gap-2">
                    <span className="truncate">📞 {phoneNumber}</span>
                    <span className="truncate">🌐 {website}</span>
                  </div>
                </div>
              </div>

              {/* Quick Festival Switcher Pills */}
              <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar mt-3 pb-1">
                {[
                  "Happy Diwali",
                  "Ganesh Chaturthi",
                  "Happy Holi",
                  "Shubh Navratri",
                  "Independence Day",
                  "Eid Mubarak",
                ].map((fest) => (
                  <button
                    key={fest}
                    onClick={() => setSelectedFestival(fest)}
                    className={`px-3 py-1.5 rounded-full text-xs font-semibold whitespace-nowrap transition-all ${
                      selectedFestival === fest
                        ? "brand-gradient-bg text-white shadow-sm"
                        : "bg-gray-100 text-gray-700 hover:bg-gray-200"
                    }`}
                  >
                    {fest}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Interactive Customizer Bar */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 -mt-8 relative z-10">
        <div className="bg-white rounded-2xl shadow-lg border border-gray-100 p-5 sm:p-6">
          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 mb-4">
            <div>
              <h2 className="text-lg font-bold text-[#212121]">
                Test Your Business Branding Live
              </h2>
              <p className="text-xs text-gray-500">
                Enter your business details below to preview how your festival posts look
              </p>
            </div>
            <label className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-orange-50 text-[#ff5e62] hover:bg-orange-100 font-semibold text-xs cursor-pointer transition-colors">
              <Upload className="w-3.5 h-3.5" />
              {uploadingLogo ? "Uploading Logo..." : "Upload Business Logo"}
              <input
                type="file"
                accept="image/*"
                disabled={uploadingLogo}
                onChange={handleLogoUpload}
                className="hidden"
              />
            </label>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div>
              <label className="block text-[11px] font-semibold text-gray-600 mb-1">
                Business / Brand Name
              </label>
              <div className="relative">
                <Building2 className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={businessName}
                  onChange={(e) => setBusinessName(e.target.value)}
                  className="w-full pl-9 pr-3 py-2 text-sm border border-gray-200 rounded-xl focus:outline-none focus:border-[#ff5e62]"
                />
              </div>
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-gray-600 mb-1">
                Contact Phone Number
              </label>
              <div className="relative">
                <Phone className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={phoneNumber}
                  onChange={(e) => setPhoneNumber(e.target.value)}
                  className="w-full pl-9 pr-3 py-2 text-sm border border-gray-200 rounded-xl focus:outline-none focus:border-[#ff5e62]"
                />
              </div>
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-gray-600 mb-1">
                Website / Instagram Handle
              </label>
              <div className="relative">
                <Globe className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={website}
                  onChange={(e) => setWebsite(e.target.value)}
                  className="w-full pl-9 pr-3 py-2 text-sm border border-gray-200 rounded-xl focus:outline-none focus:border-[#ff5e62]"
                />
              </div>
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-gray-600 mb-1">
                Custom Festival Greeting Line
              </label>
              <input
                type="text"
                value={tagline}
                onChange={(e) => setTagline(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-gray-200 rounded-xl focus:outline-none focus:border-[#ff5e62]"
              />
            </div>
          </div>
        </div>
      </section>

      {/* Bundles Grid */}
      <section id="bundles-grid" className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-12">
        <div className="text-center mb-10">
          <h2 className="text-2xl sm:text-4xl font-bold text-[#212121]">
            Choose Your <span className="brand-gradient-text">Festival Bundle</span>
          </h2>
          <p className="text-gray-600 text-sm sm:text-base mt-2 max-w-2xl mx-auto">
            One-time setup, year-round festival posts & videos ready to download and share across WhatsApp Status, Instagram Reels, and Facebook.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {FESTIVAL_BUNDLES_DATA.map((bundle) => {
            const discountPercent = Math.round(
              ((bundle.originalPrice - bundle.price) / bundle.originalPrice) * 100
            );
            return (
              <div
                key={bundle.slug}
                className="bg-white rounded-2xl border border-gray-100 shadow-sm hover:shadow-xl transition-all overflow-hidden flex flex-col justify-between"
              >
                <div>
                  <div className="relative h-48 overflow-hidden bg-gray-900">
                    <img
                      src={r2ImageUrl("/categories/wedding.jpg")}
                      alt={bundle.title}
                      className="w-full h-full object-cover opacity-85"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/30 to-transparent" />
                    <span className="absolute top-3 left-3 px-3 py-1 rounded-full brand-gradient-bg text-white text-xs font-bold shadow">
                      {bundle.badge}
                    </span>
                    <span className="absolute top-3 right-3 px-2.5 py-1 rounded-full bg-emerald-600 text-white text-xs font-bold">
                      {discountPercent}% OFF
                    </span>
                    <div className="absolute bottom-3 left-4 right-4 text-white">
                      <div className="flex items-center gap-1.5 text-xs text-amber-300 font-semibold">
                        <Calendar className="w-3.5 h-3.5" />
                        {bundle.postsCount}
                      </div>
                      <h3 className="text-lg font-bold leading-snug mt-0.5">
                        {bundle.title}
                      </h3>
                    </div>
                  </div>

                  <div className="p-5">
                    <p className="text-xs sm:text-sm text-gray-600 leading-relaxed mb-4">
                      {bundle.subtitle}
                    </p>
                    <div className="flex flex-wrap gap-1.5 mb-4">
                      {bundle.sampleFestivals.map((fest) => (
                        <span
                          key={fest}
                          className="px-2.5 py-1 rounded-full bg-orange-50 text-[#ff5e62] text-[11px] font-semibold"
                        >
                          {fest}
                        </span>
                      ))}
                    </div>
                    <ul className="space-y-1.5 text-xs text-gray-600">
                      {bundle.features.map((feat, i) => (
                        <li key={i} className="flex items-start gap-2">
                          <CheckCircle2 className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" />
                          <span>{feat}</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>

                <div className="p-5 pt-3 border-t border-gray-100 flex items-center justify-between">
                  <div>
                    <span className="text-xs text-gray-400 line-through mr-1.5">
                      ₹{bundle.originalPrice}
                    </span>
                    <span className="text-2xl font-bold text-[#212121]">
                      ₹{bundle.price}
                    </span>
                  </div>
                  <Link
                    href={`/festival-bundles/${bundle.slug}`}
                    className="px-5 py-2.5 rounded-xl brand-gradient-bg text-white text-xs sm:text-sm font-bold shadow hover:opacity-95 transition-opacity flex items-center gap-1.5"
                  >
                    Customize Bundle
                    <ArrowRight className="w-4 h-4" />
                  </Link>
                </div>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}

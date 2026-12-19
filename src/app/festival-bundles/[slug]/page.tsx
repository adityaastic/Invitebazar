"use client";

import React, { use, useState } from "react";
import Link from "next/link";
import { ArrowLeft, CheckCircle2, Download, Sparkles, Upload } from "lucide-react";
import { FESTIVAL_BUNDLES_DATA } from "@/lib/constants";
import { useAppStore } from "@/lib/store";
import { downloadInvitationPNG } from "@/components/editor/exportRenderer";

interface FestivalBundleDetailProps {
  params: Promise<{ slug: string }>;
}

export default function FestivalBundleDetailPage({ params }: FestivalBundleDetailProps) {
  const { slug } = use(params);
  const { showToast, createOrder } = useAppStore();

  const bundle =
    FESTIVAL_BUNDLES_DATA.find((b) => b.slug === slug) || FESTIVAL_BUNDLES_DATA[0];

  const [businessName, setBusinessName] = useState("Royal Jewellers & Co.");
  const [phoneNumber, setPhoneNumber] = useState("+91 98765 43210");
  const [website, setWebsite] = useState("www.royaljewellers.in");
  const [selectedFestival, setSelectedFestival] = useState(
    bundle.sampleFestivals[0] || "Happy Diwali"
  );
  const [logoUrl, setLogoUrl] = useState<string>("/logo/invitebazar-logo.png");
  const [isExporting, setIsExporting] = useState(false);

  const handleDownloadSample = async () => {
    setIsExporting(true);
    try {
      await downloadInvitationPNG(
        {
          templateTitle: `${bundle.title} - ${selectedFestival}`,
          thumbnailUrl: "/categories/wedding.jpg",
          fields: [
            {
              id: "fest_title",
              elementName: "Festival Title",
              label: "Festival",
              type: "text",
              value: selectedFestival,
              sceneIndex: 0,
            },
            {
              id: "biz_name",
              elementName: "Business Name",
              label: "Business Name",
              type: "text",
              value: businessName,
              sceneIndex: 0,
            },
            {
              id: "biz_phone",
              elementName: "Phone",
              label: "Phone",
              type: "text",
              value: phoneNumber,
              sceneIndex: 0,
            },
            {
              id: "biz_web",
              elementName: "Website",
              label: "Website",
              type: "text",
              value: website,
              sceneIndex: 0,
            },
          ],
          values: {
            fest_title: selectedFestival,
            biz_name: businessName,
            biz_phone: phoneNumber,
            biz_web: website,
          },
        },
        `${bundle.slug}-${selectedFestival.toLowerCase().replace(/\s+/g, "-")}.png`
      );

      createOrder({
        templateId: bundle.slug,
        templateSlug: bundle.slug,
        templateTitle: `${bundle.title} (${selectedFestival})`,
        thumbnailUrl: "/categories/wedding.jpg",
        s3VideoUrl: "",
        amount: bundle.price,
        subtotal: bundle.originalPrice,
        discount: bundle.originalPrice - bundle.price,
        customer: {
          firstName: businessName,
          lastName: "",
          email: "business@invitemaker.in",
          phone: phoneNumber,
        },
        customization: {
          businessName,
          phoneNumber,
          website,
          selectedFestival,
        },
      });
      showToast("Branded festival post downloaded in Full HD!", "success");
    } catch {
      showToast("Failed to generate festival post image.", "error");
    } finally {
      setIsExporting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#f5f5f5] py-10 px-4 sm:px-6 lg:px-8">
      <div className="max-w-6xl mx-auto">
        <Link
          href="/festival-bundles"
          className="inline-flex items-center gap-2 text-sm font-semibold text-gray-600 hover:text-[#ff5e62] mb-6"
        >
          <ArrowLeft className="w-4 h-4" />
          Back to All Festival Bundles
        </Link>

        <div className="bg-white rounded-3xl shadow-sm border border-gray-100 p-6 sm:p-8 grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* Left Preview */}
          <div className="lg:col-span-5 flex flex-col items-center">
            <div className="w-full max-w-[360px] aspect-[9/16] rounded-2xl overflow-hidden bg-gradient-to-br from-[#3b0764] via-[#7c2d12] to-[#b45309] p-6 flex flex-col justify-between text-white shadow-xl">
              <div className="flex items-center justify-between">
                <div className="bg-white rounded-xl px-3 py-1.5 shadow">
                  <img
                    src={logoUrl}
                    alt="Logo"
                    className="h-7 w-auto object-contain"
                  />
                </div>
                <span className="px-2.5 py-1 rounded-full bg-white/15 text-[11px] font-semibold">
                  {bundle.badge}
                </span>
              </div>

              <div className="text-center my-auto space-y-3">
                <Sparkles className="w-8 h-8 text-amber-300 mx-auto" />
                <p className="text-xs uppercase tracking-[0.25em] text-amber-200 font-semibold">
                  Special Festival Greetings
                </p>
                <h2
                  className="text-3xl sm:text-4xl font-bold text-amber-100"
                  style={{ fontFamily: "var(--font-cinzel), serif" }}
                >
                  {selectedFestival}
                </h2>
                <p className="text-xs text-white/85 max-w-[240px] mx-auto">
                  May this auspicious occasion bring peace, prosperity, and success to you and your family.
                </p>
              </div>

              <div className="bg-black/45 backdrop-blur-md rounded-xl p-3.5 border border-white/15">
                <p className="font-bold text-sm text-amber-300">{businessName}</p>
                <p className="text-xs text-white/90 mt-1">📞 {phoneNumber}</p>
                <p className="text-xs text-white/80">🌐 {website}</p>
              </div>
            </div>
          </div>

          {/* Right Form */}
          <div className="lg:col-span-7 space-y-6">
            <div>
              <span className="px-3 py-1 rounded-full bg-orange-50 text-[#ff5e62] text-xs font-bold">
                {bundle.postsCount}
              </span>
              <h1 className="text-2xl sm:text-3xl font-bold text-[#212121] mt-2">
                {bundle.title}
              </h1>
              <p className="text-gray-600 text-sm mt-1">{bundle.subtitle}</p>
            </div>

            <div>
              <label className="block text-xs font-bold uppercase tracking-wider text-gray-500 mb-2">
                1. Select Festival Post to Preview
              </label>
              <div className="flex flex-wrap gap-2">
                {bundle.sampleFestivals.map((fest) => (
                  <button
                    key={fest}
                    onClick={() => setSelectedFestival(fest)}
                    className={`px-3.5 py-2 rounded-xl text-xs font-semibold transition-all ${
                      selectedFestival === fest
                        ? "brand-gradient-bg text-white shadow"
                        : "bg-gray-100 text-gray-700 hover:bg-gray-200"
                    }`}
                  >
                    {fest}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1">
                  Business Name
                </label>
                <input
                  type="text"
                  value={businessName}
                  onChange={(e) => setBusinessName(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm border border-gray-200 rounded-xl focus:outline-none focus:border-[#ff5e62]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1">
                  Phone Number
                </label>
                <input
                  type="text"
                  value={phoneNumber}
                  onChange={(e) => setPhoneNumber(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm border border-gray-200 rounded-xl focus:outline-none focus:border-[#ff5e62]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1">
                  Website / Social Handle
                </label>
                <input
                  type="text"
                  value={website}
                  onChange={(e) => setWebsite(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm border border-gray-200 rounded-xl focus:outline-none focus:border-[#ff5e62]"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-gray-700 mb-1">
                  Business Logo
                </label>
                <label className="flex items-center justify-center gap-2 px-3.5 py-2.5 border border-dashed border-gray-300 rounded-xl text-xs font-semibold text-gray-700 hover:border-[#ff5e62] cursor-pointer">
                  <Upload className="w-4 h-4 text-[#ff5e62]" />
                  Upload Logo Image
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (!f) return;
                      const r = new FileReader();
                      r.onload = () => {
                        if (typeof r.result === "string") setLogoUrl(r.result);
                      };
                      r.readAsDataURL(f);
                    }}
                  />
                </label>
              </div>
            </div>

            <div className="bg-gray-50 rounded-2xl p-4 border border-gray-100 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
              <div>
                <p className="text-xs text-gray-500">Bundle Price (365 Days Access)</p>
                <div className="flex items-baseline gap-2">
                  <span className="text-2xl font-bold text-[#212121]">
                    ₹{bundle.price}
                  </span>
                  <span className="text-sm text-gray-400 line-through">
                    ₹{bundle.originalPrice}
                  </span>
                  <span className="text-xs font-bold text-emerald-600">
                    Inclusive of all taxes
                  </span>
                </div>
              </div>
              <button
                onClick={handleDownloadSample}
                disabled={isExporting}
                className="w-full sm:w-auto px-6 py-3.5 rounded-xl brand-gradient-bg text-white font-bold text-sm shadow-md hover:opacity-95 transition-opacity flex items-center justify-center gap-2 disabled:opacity-50"
              >
                <Download className="w-4 h-4" />
                {isExporting
                  ? "Generating HD Post..."
                  : `Unlock & Download HD Post (₹${bundle.price})`}
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs text-gray-600 pt-2">
              <div className="flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-500" />
                Instant HD PNG & MP4 Download
              </div>
              <div className="flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-500" />
                Commercial Usage License Included
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

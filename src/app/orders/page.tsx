"use client";

import React, { useState } from "react";
import Link from "next/link";
import { ShoppingBag, CheckCircle2, ArrowRight, Film, Image as ImageIcon, Loader2 } from "lucide-react";
import { useAppStore, OrderItem } from "@/lib/store";
import { downloadInvitationPNG } from "@/components/editor/exportRenderer";
import { r2ImageUrl } from "@/lib/media";

function buildFieldsFromCustomization(customization: Record<string, string>) {
  return Object.entries(customization || {}).map(([key, val], idx) => ({
    id: key,
    elementName: key,
    label: key.replace(/_/g, " "),
    type: (val && (val.startsWith("data:image") || val.startsWith("http"))
      ? "image"
      : "text") as "text" | "image",
    value: val,
    sceneIndex: idx,
  }));
}

export default function OrdersPage() {
  const { orders, showToast } = useAppStore();
  const [downloadingId, setDownloadingId] = useState<string | null>(null);
  const [renderedUrls, setRenderedUrls] = useState<Record<string, string>>({});

  const triggerDownload = (url: string, filename: string) => {
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  };

  const handleDownloadOrderImage = async (order: OrderItem) => {
    setDownloadingId(`${order._id}-img`);
    try {
      const fields = buildFieldsFromCustomization(order.customization || {});
      await downloadInvitationPNG(
        {
          templateTitle: order.templateTitle,
          thumbnailUrl: order.thumbnailUrl,
          fields,
          values: order.customization || {},
        },
        `${order.templateSlug}-hd-card.png`
      );
      showToast("Full HD Invitation Card downloaded!", "success");
    } catch {
      showToast("Could not generate HD image.", "error");
    } finally {
      setDownloadingId(null);
    }
  };

  const handleDownloadOrderVideo = async (order: OrderItem) => {
    const cachedUrl =
      renderedUrls[order._id] ||
      (order.s3VideoUrl && order.s3VideoUrl.startsWith("/api/exports/")
        ? order.s3VideoUrl
        : "");
    if (cachedUrl) {
      triggerDownload(cachedUrl, `${order.templateSlug || "invitation"}-hd.mp4`);
      return;
    }

    setDownloadingId(`${order._id}-vid`);
    try {
      showToast("Rendering your watermark-free Full HD 1080p MP4...", "info");
      const res = await fetch("/api/render-video", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          templateId: order.templateId,
          values: order.customization || {},
          styleOverrides: order.styleOverrides || {},
          quality: "hd",
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        downloadUrl?: string;
        filename?: string;
        error?: string;
      };
      if (!res.ok || !data.downloadUrl) {
        throw new Error(data.error || "Could not render Full HD video.");
      }
      setRenderedUrls((prev) => ({ ...prev, [order._id]: data.downloadUrl! }));
      triggerDownload(
        data.downloadUrl,
        data.filename || `${order.templateSlug || "invitation"}-hd.mp4`
      );
      showToast("Full HD Video Invitation downloaded!", "success");
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : "Could not export Full HD video.",
        "error"
      );
    } finally {
      setDownloadingId(null);
    }
  };

  return (
    <div className="min-h-[75vh] bg-[#f5f5f5] py-10 px-4 sm:px-6 lg:px-8">
      <div className="max-w-6xl mx-auto">
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 mb-8">
          <div>
            <h1 className="text-2xl sm:text-3xl font-bold text-[#212121]">
              My <span className="brand-gradient-text">Orders &amp; Downloads</span>
            </h1>
            <p className="text-xs sm:text-sm text-gray-500 mt-1">
              Download your unlocked Full HD watermark-free video invitations and greeting cards
            </p>
          </div>
          <Link
            href="/category/all"
            className="px-5 py-2.5 rounded-xl brand-gradient-bg text-white text-xs sm:text-sm font-bold shadow"
          >
            Create New Invitation
          </Link>
        </div>

        {orders.length === 0 ? (
          <div className="bg-white rounded-3xl border border-gray-100 shadow-sm p-12 text-center max-w-lg mx-auto my-8">
            <div className="w-16 h-16 rounded-2xl bg-orange-50 text-[#ff5e62] flex items-center justify-center mx-auto mb-4">
              <ShoppingBag className="w-8 h-8" />
            </div>
            <h2 className="text-xl font-bold text-[#212121]">No Orders Yet</h2>
            <p className="text-xs sm:text-sm text-gray-500 mt-1.5 mb-6 leading-relaxed">
              Customize any template and complete checkout to unlock instant Full HD video and image downloads without watermarks.
            </p>
            <Link
              href="/category/wedding"
              className="inline-flex items-center gap-2 px-6 py-3 rounded-xl brand-gradient-bg text-white text-xs sm:text-sm font-bold shadow"
            >
              Browse Templates
              <ArrowRight className="w-4 h-4" />
            </Link>
          </div>
        ) : (
          <div className="space-y-4">
            {orders.map((order) => {
              const isBundle =
                order.itemType === "bundle" ||
                order.templateId.startsWith("bundle_");
              return (
                <div
                  key={order._id}
                  className="bg-white rounded-2xl border border-gray-100 shadow-sm p-5 flex flex-col md:flex-row items-start md:items-center justify-between gap-5"
                >
                  <div className="flex items-center gap-4">
                    <img
                      src={r2ImageUrl(order.thumbnailUrl)}
                      alt={order.templateTitle}
                      className="w-20 h-28 object-cover rounded-xl bg-gray-100 shrink-0"
                    />
                    <div>
                      <div className="flex items-center gap-2 mb-1">
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700 text-[11px] font-bold">
                          <CheckCircle2 className="w-3 h-3" />
                          Ready to Download (No Watermark)
                        </span>
                        <span className="text-xs text-gray-400 font-mono">
                          #{order._id}
                        </span>
                      </div>
                      <h3 className="text-lg font-bold text-[#212121]">
                        {order.templateTitle}
                      </h3>
                      <p className="text-xs text-gray-500 mt-0.5">
                        Ordered on {new Date(order.createdAt).toLocaleString()} • Paid ₹
                        {order.amount}
                        {order.couponCode ? ` (Coupon: ${order.couponCode})` : ""}
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2.5 w-full md:w-auto">
                    <button
                      type="button"
                      onClick={() => handleDownloadOrderImage(order)}
                      disabled={downloadingId === `${order._id}-img`}
                      className="flex-1 md:flex-initial px-4 py-2.5 rounded-xl border border-gray-200 hover:border-[#ff5e62] text-gray-700 hover:text-[#ff5e62] text-xs font-bold flex items-center justify-center gap-1.5 transition-all cursor-pointer disabled:opacity-60"
                    >
                      <ImageIcon className="w-4 h-4" />
                      {downloadingId === `${order._id}-img` ? "Rendering..." : "Download HD PNG"}
                    </button>
                    {!isBundle && (
                      <button
                        type="button"
                        onClick={() => handleDownloadOrderVideo(order)}
                        disabled={downloadingId === `${order._id}-vid`}
                        className="flex-1 md:flex-initial px-4 py-2.5 rounded-xl brand-gradient-bg text-white text-xs font-bold flex items-center justify-center gap-1.5 shadow-sm hover:opacity-95 transition-opacity cursor-pointer disabled:opacity-60"
                      >
                        {downloadingId === `${order._id}-vid` ? (
                          <Loader2 className="w-4 h-4 animate-spin" />
                        ) : (
                          <Film className="w-4 h-4" />
                        )}
                        {downloadingId === `${order._id}-vid`
                          ? "Rendering HD MP4..."
                          : "Download HD MP4"}
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}

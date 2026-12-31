"use client";

import React from "react";
import Link from "next/link";
import { FileText, Trash2, Edit3, Clock, ArrowRight, Sparkles } from "lucide-react";
import { useAppStore } from "@/lib/store";
import { r2ImageUrl } from "@/lib/media";

export default function DraftsPage() {
  const { drafts, deleteDraft } = useAppStore();

  return (
    <div className="min-h-[75vh] bg-[#f5f5f5] py-10 px-4 sm:px-6 lg:px-8">
      <div className="max-w-6xl mx-auto">
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 mb-8">
          <div>
            <h1 className="text-2xl sm:text-3xl font-bold text-[#212121]">
              My Saved <span className="brand-gradient-text">Drafts</span>
            </h1>
            <p className="text-xs sm:text-sm text-gray-500 mt-1">
              Resume editing your saved video invitations anytime without losing your progress
            </p>
          </div>
          <Link
            href="/category/all"
            className="px-5 py-2.5 rounded-xl brand-gradient-bg text-white text-xs sm:text-sm font-bold shadow hover:opacity-95 transition-opacity flex items-center gap-2"
          >
            <Sparkles className="w-4 h-4" />
            Browse More Templates
          </Link>
        </div>

        {drafts.length === 0 ? (
          <div className="bg-white rounded-3xl border border-gray-100 shadow-sm p-12 text-center max-w-lg mx-auto my-8">
            <div className="w-16 h-16 rounded-2xl bg-orange-50 text-[#ff5e62] flex items-center justify-center mx-auto mb-4">
              <FileText className="w-8 h-8" />
            </div>
            <h2 className="text-xl font-bold text-[#212121]">No Saved Drafts Yet</h2>
            <p className="text-xs sm:text-sm text-gray-500 mt-1.5 mb-6 leading-relaxed">
              When you customize any invitation template and click &ldquo;Save to Draft&rdquo;, your progress will appear here so you can continue anytime.
            </p>
            <Link
              href="/category/wedding"
              className="inline-flex items-center gap-2 px-6 py-3 rounded-xl brand-gradient-bg text-white text-xs sm:text-sm font-bold shadow"
            >
              Explore Wedding Invitations
              <ArrowRight className="w-4 h-4" />
            </Link>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {drafts.map((draft) => {
              const customizedFieldCount = Object.values(draft.customization || {}).filter(
                (v) => v && v.trim()
              ).length;
              return (
                <div
                  key={draft._id}
                  className="bg-white rounded-2xl border border-gray-100 shadow-sm hover:shadow-md transition-all overflow-hidden flex flex-col justify-between"
                >
                  <div>
                    <div className="relative aspect-[16/10] bg-gray-900 overflow-hidden">
                      <img
                        src={r2ImageUrl(draft.thumbnailUrl)}
                        alt={draft.templateTitle}
                        className="w-full h-full object-cover"
                      />
                      <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/20 to-transparent" />
                      <span className="absolute top-3 left-3 px-2.5 py-1 rounded-full bg-white/90 text-[#212121] text-[11px] font-bold">
                        ₹{draft.discountPrice || draft.price}
                      </span>
                      <div className="absolute bottom-3 left-3 right-3 text-white">
                        <h3 className="font-bold text-base truncate">
                          {draft.templateTitle}
                        </h3>
                        <div className="flex items-center gap-1.5 text-[11px] text-white/80 mt-0.5">
                          <Clock className="w-3 h-3" />
                          Saved {new Date(draft.updatedAt).toLocaleString()}
                        </div>
                      </div>
                    </div>

                    <div className="p-4">
                      <p className="text-xs font-semibold text-gray-500 mb-2">
                        Customized Fields ({customizedFieldCount})
                      </p>
                      <div className="space-y-1 bg-gray-50 rounded-xl p-3 text-xs text-gray-700 max-h-28 overflow-y-auto">
                        {Object.entries(draft.customization || {})
                          .filter(([, val]) => val && val.trim())
                          .slice(0, 4)
                          .map(([key, val]) => (
                            <div key={key} className="truncate">
                              <span className="font-semibold text-gray-500 mr-1">
                                {key.replace(/_/g, " ")}:
                              </span>
                              <span>{val}</span>
                            </div>
                          ))}
                      </div>
                    </div>
                  </div>

                  <div className="p-4 pt-2 border-t border-gray-100 flex items-center justify-between gap-2">
                    <Link
                      href={`/template/${encodeURIComponent(draft.templateSlug)}?draftId=${encodeURIComponent(draft._id)}`}
                      className="flex-1 py-2.5 px-4 rounded-xl brand-gradient-bg text-white text-xs font-bold flex items-center justify-center gap-1.5 shadow-sm hover:opacity-95 transition-opacity"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                      Resume Editing
                    </Link>
                    <button
                      onClick={() => deleteDraft(draft._id)}
                      className="p-2.5 rounded-xl border border-gray-200 text-gray-400 hover:text-red-600 hover:border-red-200 transition-colors"
                      title="Delete Draft"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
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

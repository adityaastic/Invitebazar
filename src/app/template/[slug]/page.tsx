import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import VideoEditor from "@/components/editor/VideoEditor";
import TemplateCard from "@/components/templates/TemplateCard";
import SeoSection from "@/components/layout/SeoSection";
import {
  findTemplateBySlugOrId,
  getRelatedTemplates,
  ALL_KEYWORDS,
  slugifyCategory,
} from "@/lib/catalog";

interface TemplatePageProps {
  params: Promise<{ slug: string }>;
  searchParams?: Promise<{ draftId?: string }>;
}

export default async function TemplatePage({ params, searchParams }: TemplatePageProps) {
  const { slug } = await params;
  const sp = searchParams ? await searchParams : undefined;
  const template = findTemplateBySlugOrId(slug);

  if (!template) {
    notFound();
  }

  const relatedTemplates = getRelatedTemplates(template, 8);
  const keywords = ALL_KEYWORDS.slice(0, 24);
  const primaryCategoryName = template.category?.[0]?.categoryName || "Wedding";
  const primaryCategorySlug = slugifyCategory(primaryCategoryName) || "wedding";

  return (
    <div className="min-h-screen bg-[#f5f5f5]">
      {/* Main Invitation Editor */}
      <Suspense fallback={<div className="min-h-[70vh] flex items-center justify-center text-gray-500">Loading invitation editor...</div>}>
        <VideoEditor template={template} initialDraftId={sp?.draftId} />
      </Suspense>

      {/* Popular Searches Marquee */}
      <section className="py-10 bg-white border-t border-gray-100 overflow-hidden">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 mb-5 text-center">
          <h3 className="text-xl sm:text-2xl font-bold text-[#212121]">
            Popular <span className="brand-gradient-text">Searches</span>
          </h3>
        </div>
        <div className="flex overflow-hidden py-1">
          <div className="animate-marquee gap-3 pr-3">
            {[...keywords, ...keywords].map((kw, idx) => (
              <Link
                key={`tpl-kw-${kw._id}-${idx}`}
                href={`/category/all?search=${encodeURIComponent(kw.name)}`}
                className="inline-flex items-center px-4 py-2 rounded-full bg-[#f5f5f5] border border-gray-200 text-xs sm:text-sm font-medium text-gray-700 hover:border-[#ff5e62] hover:text-[#ff5e62] transition-all whitespace-nowrap"
              >
                <span className="text-[#ff5e62] font-bold mr-1">#</span>
                {kw.name}
              </Link>
            ))}
          </div>
        </div>
      </section>

      {/* Related Templates */}
      {relatedTemplates.length > 0 && (
        <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
          <div className="flex items-center justify-between mb-6">
            <div>
              <h2 className="text-2xl sm:text-3xl font-bold text-[#212121]">
                Similar {primaryCategoryName} Templates
              </h2>
              <p className="text-sm text-gray-500 mt-1">
                Explore more customizable designs in this category
              </p>
            </div>
            <Link
              href={`/category/${primaryCategorySlug}`}
              className="text-sm font-semibold text-[#ff5e62] hover:underline"
            >
              View All →
            </Link>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-4 sm:gap-5 justify-items-center">
            {relatedTemplates.map((rel) => (
              <div key={rel._id} className="w-full max-w-[260px]">
                <TemplateCard
                  template={rel}
                  listName={`Similar ${primaryCategoryName}`}
                />
              </div>
            ))}
          </div>
        </section>
      )}

      {/* SEO Footer Section */}
      <SeoSection
        heading={`Customize ${template.title} Online`}
      />
    </div>
  );
}

import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import VideoEditor from "@/components/editor/VideoEditor";
import TemplateCard from "@/components/templates/TemplateCard";
import FaqSection from "@/components/layout/FaqSection";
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

export async function generateMetadata({
  params,
}: TemplatePageProps): Promise<Metadata> {
  const { slug } = await params;
  const template = findTemplateBySlugOrId(slug);
  if (!template) {
    return {
      title: "Template Not Found | InviteBazar",
    };
  }

  const primaryCategory = template.category?.[0]?.categoryName || "Wedding";
  const effectivePrice = template.discountPrice || template.price || 299;
  const cleanTitle = template.title.replace(/^IM\d+\s*\|\s*/i, "").trim();
  const title = `${cleanTitle} Video | ${template.title} | InviteBazar`;
  const description = `Customize ${template.title} (${primaryCategory} video invitation) online with live preview. Edit names, dates & event details and download Full HD watermark-free MP4 for ₹${effectivePrice}.`;

  return {
    title,
    description,
    keywords: template.keywords,
    openGraph: {
      title,
      description,
      type: "website",
      url: `https://invitebazar.in/template/${template.slug}`,
      images: template.thumbnailUrl ? [{ url: template.thumbnailUrl }] : undefined,
    },
  };
}

export default async function TemplatePage({
  params,
  searchParams,
}: TemplatePageProps) {
  const { slug } = await params;
  const sp = searchParams ? await searchParams : undefined;
  const template = findTemplateBySlugOrId(slug);

  if (!template) {
    notFound();
  }

  const relatedTemplates = getRelatedTemplates(template, 24);
  const primaryCategoryName = template.category?.[0]?.categoryName || "Wedding";
  const primaryCategorySlug = slugifyCategory(primaryCategoryName) || "wedding";

  // Extract subcategory names first (e.g. "Wedding Invitation"), then template keywords
  const subcatNames: string[] = [];
  for (const cat of template.category || []) {
    for (const sc of cat.subcategories || []) {
      const name = typeof sc === "string" ? sc : sc?.name;
      if (name && name.trim()) subcatNames.push(name.trim());
    }
  }

  const templateKeywords = Array.from(
    new Set(
      [
        ...subcatNames,
        ...(template.keywords && template.keywords.length > 0
          ? template.keywords
          : ALL_KEYWORDS.slice(0, 12).map((k) => k.name)),
      ]
        .map((k) => k.trim())
        .filter(Boolean)
    )
  );

  const effectivePrice = template.discountPrice || template.price || 299;
  const durationSec = Math.max(1, Number(template.duration) || 25);

  const jsonLd = [
    {
      "@context": "https://schema.org",
      "@type": "BreadcrumbList",
      itemListElement: [
        {
          "@type": "ListItem",
          position: 1,
          name: "Home",
          item: "https://invitebazar.in",
        },
        {
          "@type": "ListItem",
          position: 2,
          name: primaryCategoryName,
          item: `https://invitebazar.in/category/${primaryCategorySlug}`,
        },
        {
          "@type": "ListItem",
          position: 3,
          name: template.title,
          item: `https://invitebazar.in/template/${template.slug}`,
        },
      ],
    },
    {
      "@context": "https://schema.org",
      "@type": "Product",
      name: template.title,
      description:
        template.description ||
        `Customizable ${primaryCategoryName} invitation video template on InviteBazar`,
      image: template.thumbnailUrl,
      brand: {
        "@type": "Brand",
        name: "InviteBazar",
      },
      offers: {
        "@type": "Offer",
        priceCurrency: "INR",
        price: effectivePrice,
        availability: "https://schema.org/InStock",
        url: `https://invitebazar.in/template/${template.slug}`,
      },
    },
    {
      "@context": "https://schema.org",
      "@type": "VideoObject",
      name: template.title,
      description: `Customizable ${primaryCategoryName} video invitation template`,
      thumbnailUrl: template.thumbnailUrl,
      duration: `PT${durationSec}S`,
      contentUrl: template.s3VideoUrl,
    },
  ];

  return (
    <div className="min-h-screen bg-[#f5f5f5]">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />

      {/* Main Invitation Editor */}
      <Suspense
        fallback={
          <div className="min-h-[70vh] flex items-center justify-center text-gray-500">
            Loading invitation editor...
          </div>
        }
      >
        <VideoEditor template={template} initialDraftId={sp?.draftId} />
      </Suspense>

      {/* Popular Searches */}
      <section className="py-10 bg-white border-t border-gray-100 overflow-hidden">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 mb-5 text-center">
          <h3
            className="text-xl sm:text-2xl font-bold text-[#212121]"
            style={{ fontFamily: "var(--font-header)" }}
          >
            Popular <span style={{ color: "var(--brand-end)" }}>Searches</span>
          </h3>
        </div>
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 relative">
          <div className="flex items-center justify-start sm:justify-center gap-2.5 py-1 overflow-x-auto no-scrollbar">
            {templateKeywords.map((kw, idx) => (
              <Link
                key={`tpl-kw-${idx}-${kw}`}
                href={`/category/all?search=${encodeURIComponent(kw)}`}
                className="inline-flex items-center px-4 py-2 rounded-full bg-[#f5f5f5] border border-gray-200 text-xs sm:text-sm font-medium text-gray-700 hover:border-[#ff5e62] hover:text-[#ff5e62] transition-all whitespace-nowrap shrink-0"
              >
                <span className="text-[#ff5e62] font-bold mr-1">#</span>
                {kw}
              </Link>
            ))}
          </div>
        </div>
      </section>

      {/* More Related Invitation Videos (24 cards, two-tone heading) */}
      {relatedTemplates.length > 0 && (
        <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
          <div className="text-center mb-8">
            <h2
              className="text-2xl sm:text-3xl md:text-4xl font-bold text-[#212121] tracking-tight"
              style={{ fontFamily: "var(--font-header)" }}
            >
              More{" "}
              <span style={{ color: "var(--brand-end)" }}>
                {primaryCategoryName} Invitation Videos
              </span>
            </h2>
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

      {/* Frequently Asked Questions */}
      <FaqSection />
    </div>
  );
}

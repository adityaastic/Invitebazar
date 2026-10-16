import { Suspense } from "react";
import CategoryGalleryView from "@/components/category/CategoryGalleryView";
import SeoSection from "@/components/layout/SeoSection";
import { findCategoryBySlugOrName } from "@/lib/catalog";

interface CategorySlugPageProps {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ subcategory?: string; search?: string }>;
}

export default async function CategorySlugPage({
  params,
  searchParams,
}: CategorySlugPageProps) {
  const { slug } = await params;
  const sp = await searchParams;
  const resolved = findCategoryBySlugOrName(slug);
  const categoryName = resolved?.name || slug.replace(/-/g, " ");

  return (
    <div className="min-h-screen bg-[#f5f5f5]">
      <Suspense fallback={<div className="min-h-[60vh] flex items-center justify-center text-gray-500">Loading templates...</div>}>
        <CategoryGalleryView
          initialCategorySlug={slug === "all" ? "" : slug}
          initialSubcategory={sp?.subcategory || ""}
          initialSearch={sp?.search || ""}
        />
      </Suspense>
      <SeoSection
        heading={`Create Custom ${categoryName} Video Invitations Online`}
      />
    </div>
  );
}

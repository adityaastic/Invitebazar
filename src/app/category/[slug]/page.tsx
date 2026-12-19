import { Suspense } from "react";
import CategoryGalleryView from "@/components/category/CategoryGalleryView";
import FaqSection from "@/components/layout/FaqSection";
import { getCategoryBySlug } from "@/lib/catalog";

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
  const { category: resolved, subCategoryName } = getCategoryBySlug(slug);
  const effectiveCategorySlug =
    slug === "all" ? "" : resolved?.slug || slug;
  const effectiveSubcategory = sp?.subcategory || subCategoryName || "";

  return (
    <div className="min-h-screen bg-[var(--background)]">
      <Suspense fallback={<div className="min-h-[60vh] flex items-center justify-center text-gray-500">Loading templates...</div>}>
        <CategoryGalleryView
          initialCategorySlug={effectiveCategorySlug}
          initialSubcategory={effectiveSubcategory}
          initialSearch={sp?.search || ""}
        />
      </Suspense>
      <FaqSection />
    </div>
  );
}

import { Suspense } from "react";
import CategoryGalleryView from "@/components/category/CategoryGalleryView";
import FaqSection from "@/components/layout/FaqSection";

export default function AllCategoriesPage() {
  return (
    <div className="min-h-screen bg-[var(--background)]">
      <Suspense fallback={<div className="min-h-[60vh] flex items-center justify-center text-gray-500">Loading templates...</div>}>
        <CategoryGalleryView initialCategorySlug="" />
      </Suspense>
      <FaqSection />
    </div>
  );
}

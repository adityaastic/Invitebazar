import { Suspense } from "react";
import CategoryGalleryView from "@/components/category/CategoryGalleryView";
import SeoSection from "@/components/layout/SeoSection";

export default function AllCategoriesPage() {
  return (
    <div className="min-h-screen bg-[#f5f5f5]">
      <Suspense fallback={<div className="min-h-[60vh] flex items-center justify-center text-gray-500">Loading templates...</div>}>
        <CategoryGalleryView initialCategorySlug="" />
      </Suspense>
      <SeoSection />
    </div>
  );
}

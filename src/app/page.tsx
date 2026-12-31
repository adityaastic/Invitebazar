import HeroSection from "@/components/home/HeroSection";
import PopularCategories from "@/components/home/PopularCategories";
import CategoryRow from "@/components/templates/CategoryRow";
import HomeDynamicSections from "@/components/home/HomeDynamicSections";
import SeoSection from "@/components/layout/SeoSection";
import { HOMEPAGE_CATEGORY_ROWS } from "@/lib/constants";
import { getHomepageRowTemplates } from "@/lib/catalog";

export default function HomePage() {
  return (
    <div className="min-h-screen bg-[var(--background)]">
      {/* 1. Hero Section */}
      <HeroSection />

      {/* 2. Popular Categories Grid */}
      <PopularCategories />

      {/* 3. Main Category Template Rows */}
      <section id="category-rows" className="pb-6">
        {HOMEPAGE_CATEGORY_ROWS.map((row) => {
          const items = getHomepageRowTemplates(row.categoryName, 12);
          return (
            <CategoryRow
              key={row.slug}
              title={row.title}
              categoryName={row.categoryName}
              templates={items}
            />
          );
        })}
      </section>

      {/* 4. Popular #, Sticky Search/Sort Bar, 3 Simple Steps, Why InviteMaker, and FAQs */}
      <HomeDynamicSections />

      {/* 5. Footer SEO Cards (About, FAQs, Popular Searches) */}
      <SeoSection />
    </div>
  );
}

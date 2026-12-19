import categoriesData from "@/data/categories.json";
import keywordsData from "@/data/keywords.json";
import templatesData from "@/data/templates.json";
import { CategoryItem, TemplateItem } from "./constants";

export const ALL_CATEGORIES: CategoryItem[] = categoriesData as CategoryItem[];
export const ALL_KEYWORDS: { _id: string; name: string }[] = keywordsData as {
  _id: string;
  name: string;
}[];
export const ALL_TEMPLATES: TemplateItem[] = templatesData as TemplateItem[];

export function slugifyCategory(input: string): string {
  return String(input || "")
    .replace(/\s+invitations?$/i, "")
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s-]/g, "")
    .replace(/[\s_-]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

export function getCategoryHref(categoryOrName: string | { name?: string; slug?: string }): string {
  if (typeof categoryOrName === "string") {
    const found = ALL_CATEGORIES.find(
      (c) =>
        c.name.toLowerCase() === categoryOrName.toLowerCase() ||
        c.slug.toLowerCase() === categoryOrName.toLowerCase()
    );
    if (found) return `/category/${found.slug}`;
    return `/category/${slugifyCategory(categoryOrName)}`;
  }
  if (categoryOrName.slug) return `/category/${categoryOrName.slug}`;
  return `/category/${slugifyCategory(categoryOrName.name || "")}`;
}

export function findCategoryBySlugOrName(slugOrName: string): CategoryItem | undefined {
  const norm = decodeURIComponent(slugOrName || "").trim().toLowerCase();
  if (!norm) return undefined;
  return ALL_CATEGORIES.find(
    (c) =>
      c.slug.toLowerCase() === norm ||
      c.name.toLowerCase() === norm ||
      slugifyCategory(c.name) === norm ||
      (norm === "inaugration" && c.slug === "inauguration") ||
      (norm === "inauguration" && c.slug === "inauguration")
  );
}

export function findTemplateBySlugOrId(slugOrId: string): TemplateItem | undefined {
  const norm = decodeURIComponent(slugOrId || "").trim().toLowerCase();
  return ALL_TEMPLATES.find(
    (t) =>
      t.slug?.toLowerCase() === norm ||
      t._id?.toLowerCase() === norm ||
      t.creatomateTemplateId?.toLowerCase() === norm
  );
}

export interface FilterTemplatesParams {
  category?: string;
  subcategory?: string;
  search?: string;
  keywords?: string[];
  bestSeller?: boolean;
  functionCount?: string;
  functions?: string[];
  sortBy?: "createdAt" | "updatedAt" | "title" | "price" | "recently_added" | "price_high_to_low";
  sortOrder?: "asc" | "desc";
  page?: number;
  pageSize?: number;
}

export function filterAndSortTemplates(params: FilterTemplatesParams = {}) {
  let list = [...ALL_TEMPLATES];

  // Category filter
  if (params.category) {
    const catObj = findCategoryBySlugOrName(params.category);
    const targetName = (catObj?.name || params.category).toLowerCase();
    const targetId = catObj?._id;
    list = list.filter((t) =>
      t.category?.some(
        (c) =>
          (targetId && c.categoryId === targetId) ||
          c.categoryName?.toLowerCase() === targetName ||
          slugifyCategory(c.categoryName || "") === slugifyCategory(targetName)
      )
    );
  }

  // Subcategory filter
  if (params.subcategory) {
    const subNorm = decodeURIComponent(params.subcategory).trim().toLowerCase();
    list = list.filter((t) =>
      t.category?.some((c) =>
        c.subcategories?.some((sc) => {
          if (typeof sc === "string") return sc.toLowerCase() === subNorm;
          return sc.name?.toLowerCase() === subNorm || sc._id?.toLowerCase() === subNorm;
        })
      )
    );
  }

  // Best seller filter
  if (params.bestSeller) {
    list = list.filter((t) => Boolean(t.isBestSeller));
  }

  // Function count filter
  if (params.functionCount) {
    const fc = params.functionCount.trim();
    list = list.filter((t) => {
      if (t.functionCount === fc) return true;
      if (fc === "5+" && Number(t.functionCount) >= 5) return true;
      return false;
    });
  }

  // Functions list filter
  if (params.functions && params.functions.length > 0) {
    const wanted = params.functions.map((f) => f.toLowerCase());
    list = list.filter((t) => {
      const tf = (t.functions || []).map((f) => f.toLowerCase());
      return wanted.every((w) => tf.includes(w));
    });
  }

  // Keywords filter
  if (params.keywords && params.keywords.length > 0) {
    const kwSet = params.keywords.map((k) => k.toLowerCase());
    list = list.filter((t) => {
      const tKeywords = (t.keywords || []).map((k) => k.toLowerCase());
      const titleLower = t.title.toLowerCase();
      return kwSet.some(
        (kw) => tKeywords.some((tk) => tk.includes(kw)) || titleLower.includes(kw)
      );
    });
  }

  // Search query filter
  if (params.search && params.search.trim()) {
    const q = params.search.trim().toLowerCase();
    list = list.filter((t) => {
      if (t.title.toLowerCase().includes(q)) return true;
      if (t.description?.toLowerCase().includes(q)) return true;
      if (t.slug?.toLowerCase().includes(q)) return true;
      if (t.keywords?.some((k) => k.toLowerCase().includes(q))) return true;
      if (t.category?.some((c) => c.categoryName?.toLowerCase().includes(q))) return true;
      return false;
    });
  }

  // Sorting
  const sortBy = params.sortBy || "createdAt";
  const sortOrder = params.sortOrder || "desc";
  const dir = sortOrder === "asc" ? 1 : -1;

  list.sort((a, b) => {
    if (sortBy === "price_high_to_low") {
      const pa = a.discountPrice && a.discountPrice > 0 ? a.discountPrice : a.price;
      const pb = b.discountPrice && b.discountPrice > 0 ? b.discountPrice : b.price;
      return pb - pa;
    }
    if (sortBy === "price") {
      const pa = a.discountPrice && a.discountPrice > 0 ? a.discountPrice : a.price;
      const pb = b.discountPrice && b.discountPrice > 0 ? b.discountPrice : b.price;
      return (pa - pb) * dir;
    }
    if (sortBy === "title") {
      return a.title.localeCompare(b.title) * dir;
    }
    if (sortBy === "updatedAt") {
      return (new Date(a.updatedAt).getTime() - new Date(b.updatedAt).getTime()) * dir;
    }
    // default createdAt / recently_added
    return (new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()) * dir;
  });

  const total = list.length;
  const page = params.page ?? 0;
  const pageSize = params.pageSize ?? 20;
  const start = page * pageSize;
  const paginated = list.slice(start, start + pageSize);

  return {
    templates: paginated,
    total,
    page,
    pageSize,
    hasMore: start + pageSize < total,
  };
}

export function getHomepageRowTemplates(categoryName: string, limit = 12): TemplateItem[] {
  const { templates } = filterAndSortTemplates({
    category: categoryName,
    pageSize: limit,
  });
  return templates;
}

export function getRelatedTemplates(template: TemplateItem, limit = 8): TemplateItem[] {
  const primaryCat = template.category?.[0]?.categoryName || "Wedding";
  const { templates } = filterAndSortTemplates({
    category: primaryCat,
    pageSize: limit + 4,
  });
  return templates.filter((t) => t._id !== template._id).slice(0, limit);
}

export function getAllCategories(): CategoryItem[] {
  return ALL_CATEGORIES;
}

export function getAllKeywords(): { _id: string; name: string }[] {
  return ALL_KEYWORDS;
}

export const getTemplateBySlugOrId = findTemplateBySlugOrId;

export function getCategoryBySlug(slug: string): {
  category?: CategoryItem;
  subCategoryName?: string;
} {
  const cat = findCategoryBySlugOrName(slug);
  if (cat) return { category: cat };

  const norm = decodeURIComponent(slug || "").trim().toLowerCase();
  if (!norm) return {};
  for (const parent of ALL_CATEGORIES) {
    const matchedSub = parent.subcategories?.find(
      (sub) =>
        sub.name.toLowerCase() === norm ||
        slugifyCategory(sub.name) === norm ||
        sub.name.toLowerCase().replace(/\s+/g, "-") === norm
    );
    if (matchedSub) {
      return { category: parent, subCategoryName: matchedSub.name };
    }
  }
  return {};
}


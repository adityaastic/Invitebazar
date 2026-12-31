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

/* -------------------------------------------------------------------------- */
/* Precomputed O(1) Indexes & Normalized Search/Sort Metadata                 */
/* -------------------------------------------------------------------------- */

interface IndexedTemplate {
  item: TemplateItem;
  effectivePrice: number;
  createdAtMs: number;
  updatedAtMs: number;
  titleLower: string;
  searchBlob: string;
  keywordsLower: string[];
  categoryIds: Set<string>;
  categoryNamesLower: Set<string>;
  categorySlugs: Set<string>;
  subcategoriesLower: Set<string>;
  functionsLower: Set<string>;
  functionCountStr: string;
  functionCountNum: number;
  isBestSeller: boolean;
}

const CATEGORY_BY_KEY = new Map<string, CategoryItem>();
const SUBCATEGORY_BY_KEY = new Map<
  string,
  { category: CategoryItem; subCategoryName: string }
>();

for (const cat of ALL_CATEGORIES) {
  const slugLower = cat.slug.toLowerCase();
  const nameLower = cat.name.toLowerCase();
  const slugified = slugifyCategory(cat.name);

  CATEGORY_BY_KEY.set(slugLower, cat);
  CATEGORY_BY_KEY.set(nameLower, cat);
  CATEGORY_BY_KEY.set(slugified, cat);
  if (slugLower === "inauguration") {
    CATEGORY_BY_KEY.set("inaugration", cat);
  }

  for (const sub of cat.subcategories || []) {
    const subLower = sub.name.toLowerCase();
    const subSlug = slugifyCategory(sub.name);
    const subDash = subLower.replace(/\s+/g, "-");
    const entry = { category: cat, subCategoryName: sub.name };
    if (!SUBCATEGORY_BY_KEY.has(subLower)) SUBCATEGORY_BY_KEY.set(subLower, entry);
    if (!SUBCATEGORY_BY_KEY.has(subSlug)) SUBCATEGORY_BY_KEY.set(subSlug, entry);
    if (!SUBCATEGORY_BY_KEY.has(subDash)) SUBCATEGORY_BY_KEY.set(subDash, entry);
  }
}

const TEMPLATE_BY_KEY = new Map<string, TemplateItem>();
const INDEXED_TEMPLATES: IndexedTemplate[] = [];
const INDEXED_BY_CATEGORY_KEY = new Map<string, IndexedTemplate[]>();

for (const t of ALL_TEMPLATES) {
  if (t.slug) TEMPLATE_BY_KEY.set(t.slug.toLowerCase(), t);
  if (t._id) TEMPLATE_BY_KEY.set(t._id.toLowerCase(), t);
  if (t.creatomateTemplateId) {
    TEMPLATE_BY_KEY.set(t.creatomateTemplateId.toLowerCase(), t);
  }

  const effectivePrice =
    t.discountPrice && t.discountPrice > 0 ? t.discountPrice : t.price;
  const createdAtMs = Date.parse(t.createdAt) || 0;
  const updatedAtMs = Date.parse(t.updatedAt) || 0;
  const titleLower = (t.title || "").toLowerCase();
  const keywordsLower = (t.keywords || []).map((k) => k.toLowerCase());
  const categoryIds = new Set<string>();
  const categoryNamesLower = new Set<string>();
  const categorySlugs = new Set<string>();
  const subcategoriesLower = new Set<string>();
  const catNamesForSearch: string[] = [];

  for (const c of t.category || []) {
    if (c.categoryId) categoryIds.add(c.categoryId);
    if (c.categoryName) {
      const cn = c.categoryName.toLowerCase();
      categoryNamesLower.add(cn);
      categorySlugs.add(slugifyCategory(c.categoryName));
      catNamesForSearch.push(cn);
    }
    for (const sc of c.subcategories || []) {
      if (typeof sc === "string") {
        subcategoriesLower.add(sc.toLowerCase());
      } else {
        if (sc.name) subcategoriesLower.add(sc.name.toLowerCase());
        if (sc._id) subcategoriesLower.add(sc._id.toLowerCase());
      }
    }
  }

  const functionsLower = new Set((t.functions || []).map((f) => f.toLowerCase()));
  const searchBlob = [
    titleLower,
    (t.description || "").toLowerCase(),
    (t.slug || "").toLowerCase(),
    ...keywordsLower,
    ...catNamesForSearch,
  ].join("\n");

  INDEXED_TEMPLATES.push({
    item: t,
    effectivePrice,
    createdAtMs,
    updatedAtMs,
    titleLower,
    searchBlob,
    keywordsLower,
    categoryIds,
    categoryNamesLower,
    categorySlugs,
    subcategoriesLower,
    functionsLower,
    functionCountStr: String(t.functionCount || ""),
    functionCountNum: Number(t.functionCount) || 0,
    isBestSeller: Boolean(t.isBestSeller),
  });
}

// Pre-sort default ordering (createdAt desc) once at startup so default queries skip sorting
INDEXED_TEMPLATES.sort((a, b) => b.createdAtMs - a.createdAtMs);

// Build O(1) category buckets preserving default createdAt desc order
for (const entry of INDEXED_TEMPLATES) {
  const keys = new Set<string>([
    ...entry.categoryIds,
    ...entry.categoryNamesLower,
    ...entry.categorySlugs,
  ]);
  for (const k of keys) {
    let bucket = INDEXED_BY_CATEGORY_KEY.get(k);
    if (!bucket) {
      bucket = [];
      INDEXED_BY_CATEGORY_KEY.set(k, bucket);
    }
    bucket.push(entry);
  }
}

function safeDecodeLower(raw?: string): string {
  if (!raw) return "";
  try {
    return decodeURIComponent(raw).trim().toLowerCase();
  } catch {
    return raw.trim().toLowerCase();
  }
}

export function getCategoryHref(
  categoryOrName: string | { name?: string; slug?: string }
): string {
  if (typeof categoryOrName === "string") {
    const found = CATEGORY_BY_KEY.get(categoryOrName.trim().toLowerCase());
    if (found) return `/category/${found.slug}`;
    return `/category/${slugifyCategory(categoryOrName)}`;
  }
  if (categoryOrName.slug) return `/category/${categoryOrName.slug}`;
  return `/category/${slugifyCategory(categoryOrName.name || "")}`;
}

export function findCategoryBySlugOrName(
  slugOrName: string
): CategoryItem | undefined {
  const norm = safeDecodeLower(slugOrName);
  if (!norm) return undefined;
  return CATEGORY_BY_KEY.get(norm) || CATEGORY_BY_KEY.get(slugifyCategory(norm));
}

export function findTemplateBySlugOrId(
  slugOrId: string
): TemplateItem | undefined {
  const norm = safeDecodeLower(slugOrId);
  if (!norm) return undefined;
  return TEMPLATE_BY_KEY.get(norm);
}

export interface FilterTemplatesParams {
  category?: string;
  subcategory?: string;
  search?: string;
  keywords?: string[];
  bestSeller?: boolean;
  functionCount?: string;
  functions?: string[];
  sortBy?:
    | "createdAt"
    | "updatedAt"
    | "title"
    | "price"
    | "recently_added"
    | "price_high_to_low";
  sortOrder?: "asc" | "desc";
  page?: number;
  pageSize?: number;
}

export function filterAndSortTemplates(params: FilterTemplatesParams = {}) {
  // Start from pre-indexed category bucket when available (avoids scanning full catalog)
  let candidates: IndexedTemplate[] = INDEXED_TEMPLATES;

  if (params.category) {
    const catObj = findCategoryBySlugOrName(params.category);
    const targetName = (catObj?.name || params.category).trim().toLowerCase();
    const targetSlug = slugifyCategory(targetName);
    const targetId = catObj?._id;

    const bucket =
      (targetId ? INDEXED_BY_CATEGORY_KEY.get(targetId) : undefined) ||
      INDEXED_BY_CATEGORY_KEY.get(targetName) ||
      INDEXED_BY_CATEGORY_KEY.get(targetSlug);

    if (bucket) {
      candidates = bucket;
    } else {
      candidates = candidates.filter(
        (e) =>
          (targetId ? e.categoryIds.has(targetId) : false) ||
          e.categoryNamesLower.has(targetName) ||
          e.categorySlugs.has(targetSlug)
      );
    }
  }

  const subNorm = params.subcategory ? safeDecodeLower(params.subcategory) : "";
  const fc = params.functionCount ? params.functionCount.trim() : "";
  const wantedFuncs =
    params.functions && params.functions.length > 0
      ? params.functions.map((f) => f.toLowerCase())
      : null;
  const kwSet =
    params.keywords && params.keywords.length > 0
      ? params.keywords.map((k) => k.toLowerCase())
      : null;
  const searchQ = params.search ? params.search.trim().toLowerCase() : "";

  const needsFilter = Boolean(
    subNorm || params.bestSeller || fc || wantedFuncs || kwSet || searchQ
  );

  // Single-pass filter (avoids creating 5–6 intermediate arrays per call)
  let filtered: IndexedTemplate[];
  if (!needsFilter) {
    filtered = candidates;
  } else {
    filtered = [];
    for (let i = 0; i < candidates.length; i++) {
      const e = candidates[i];
      if (params.bestSeller && !e.isBestSeller) continue;
      if (subNorm && !e.subcategoriesLower.has(subNorm)) continue;
      if (fc) {
        const fcMatch =
          e.functionCountStr === fc || (fc === "5+" && e.functionCountNum >= 5);
        if (!fcMatch) continue;
      }
      if (wantedFuncs) {
        let allMatched = true;
        for (let j = 0; j < wantedFuncs.length; j++) {
          if (!e.functionsLower.has(wantedFuncs[j])) {
            allMatched = false;
            break;
          }
        }
        if (!allMatched) continue;
      }
      if (kwSet) {
        let kwMatched = false;
        for (let j = 0; j < kwSet.length; j++) {
          const kw = kwSet[j];
          if (
            e.titleLower.includes(kw) ||
            e.keywordsLower.some((tk) => tk.includes(kw))
          ) {
            kwMatched = true;
            break;
          }
        }
        if (!kwMatched) continue;
      }
      if (searchQ && !e.searchBlob.includes(searchQ)) continue;
      filtered.push(e);
    }
  }

  // Sorting — skip work entirely when using default pre-sorted order (`createdAt desc` / `recently_added`)
  const sortBy = params.sortBy || "createdAt";
  const sortOrder = params.sortOrder || "desc";
  const isDefaultSorted =
    (sortBy === "createdAt" || sortBy === "recently_added") &&
    sortOrder === "desc";

  let sorted = filtered;
  if (!isDefaultSorted) {
    const dir = sortOrder === "asc" ? 1 : -1;
    sorted = [...filtered].sort((a, b) => {
      if (sortBy === "price_high_to_low") {
        return b.effectivePrice - a.effectivePrice;
      }
      if (sortBy === "price") {
        return (a.effectivePrice - b.effectivePrice) * dir;
      }
      if (sortBy === "title") {
        return a.item.title.localeCompare(b.item.title) * dir;
      }
      if (sortBy === "updatedAt") {
        return (a.updatedAtMs - b.updatedAtMs) * dir;
      }
      return (a.createdAtMs - b.createdAtMs) * dir;
    });
  }

  const total = sorted.length;
  const page = params.page ?? 0;
  const pageSize = params.pageSize ?? 20;
  const start = page * pageSize;
  const end = Math.min(total, start + pageSize);
  const paginated: TemplateItem[] = [];
  for (let i = start; i < end; i++) {
    paginated.push(sorted[i].item);
  }

  return {
    templates: paginated,
    total,
    page,
    pageSize,
    hasMore: start + pageSize < total,
  };
}

export function getHomepageRowTemplates(
  categoryName: string,
  limit = 12
): TemplateItem[] {
  const { templates } = filterAndSortTemplates({
    category: categoryName,
    pageSize: limit,
  });
  return templates;
}

export function getRelatedTemplates(
  template: TemplateItem,
  limit = 8
): TemplateItem[] {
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

  const norm = safeDecodeLower(slug);
  if (!norm) return {};
  const sub =
    SUBCATEGORY_BY_KEY.get(norm) ||
    SUBCATEGORY_BY_KEY.get(slugifyCategory(norm));
  if (sub) {
    return {
      category: sub.category,
      subCategoryName: sub.subCategoryName,
    };
  }
  return {};
}

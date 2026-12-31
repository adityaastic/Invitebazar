import { NextRequest, NextResponse } from "next/server";
import { filterAndSortTemplates, findTemplateBySlugOrId } from "@/lib/catalog";

const CATALOG_CACHE_HEADERS = {
  "Cache-Control": "public, max-age=300, s-maxage=3600, stale-while-revalidate=86400",
};

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const slug = searchParams.get("slug") || searchParams.get("id");

  if (slug) {
    const tpl = findTemplateBySlugOrId(slug);
    if (!tpl) {
      return NextResponse.json(
        { success: false, message: "Template not found" },
        { status: 404 }
      );
    }
    return NextResponse.json(
      { success: true, template: tpl },
      { headers: CATALOG_CACHE_HEADERS }
    );
  }

  const rawCat = (searchParams.get("category") || "").slice(0, 80);
  const category = rawCat === "all" ? "" : rawCat;
  const subcategory = (searchParams.get("subcategory") || "").slice(0, 80);
  const search = (searchParams.get("search") || "").slice(0, 100);
  const bestSeller = searchParams.get("bestSeller") === "true";
  const rawPage = Number(searchParams.get("page") || 0);
  const rawLimit = Number(searchParams.get("limit") || searchParams.get("pageSize") || 200);
  const page = Number.isFinite(rawPage) ? Math.max(0, Math.min(1000, Math.floor(rawPage))) : 0;
  const pageSize = Number.isFinite(rawLimit)
    ? Math.max(1, Math.min(250, Math.floor(rawLimit)))
    : 200;

  const result = filterAndSortTemplates({
    category,
    subcategory,
    search,
    bestSeller,
    page,
    pageSize,
  });

  return NextResponse.json(
    {
      success: true,
      count: result.templates.length,
      total: result.total,
      templates: result.templates,
    },
    { headers: CATALOG_CACHE_HEADERS }
  );
}

import { NextRequest, NextResponse } from "next/server";
import { filterAndSortTemplates, findTemplateBySlugOrId } from "@/lib/catalog";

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
    return NextResponse.json({ success: true, template: tpl });
  }

  const rawCat = searchParams.get("category") || "";
  const category = rawCat === "all" ? "" : rawCat;
  const subcategory = searchParams.get("subcategory") || "";
  const search = searchParams.get("search") || "";
  const bestSeller = searchParams.get("bestSeller") === "true";
  const page = Number(searchParams.get("page") || 0);
  const pageSize = Number(searchParams.get("limit") || searchParams.get("pageSize") || 200);

  const result = filterAndSortTemplates({
    category,
    subcategory,
    search,
    bestSeller,
    page,
    pageSize,
  });

  return NextResponse.json({
    success: true,
    count: result.templates.length,
    total: result.total,
    templates: result.templates,
  });
}

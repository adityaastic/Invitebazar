import { NextResponse } from "next/server";
import { getAllCategories } from "@/lib/catalog";

export async function GET() {
  const categories = getAllCategories();
  return NextResponse.json(
    {
      success: true,
      categories,
    },
    {
      headers: {
        "Cache-Control":
          "public, max-age=300, s-maxage=3600, stale-while-revalidate=86400",
      },
    }
  );
}

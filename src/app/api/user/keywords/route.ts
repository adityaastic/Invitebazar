import { NextResponse } from "next/server";
import { getAllKeywords } from "@/lib/catalog";

export async function GET() {
  const keywords = getAllKeywords();
  return NextResponse.json(
    {
      success: true,
      keywords,
    },
    {
      headers: {
        "Cache-Control":
          "public, max-age=300, s-maxage=3600, stale-while-revalidate=86400",
      },
    }
  );
}

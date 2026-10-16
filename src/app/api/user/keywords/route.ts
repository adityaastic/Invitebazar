import { NextResponse } from "next/server";
import { getAllKeywords } from "@/lib/catalog";

export async function GET() {
  const keywords = getAllKeywords();
  return NextResponse.json({
    success: true,
    keywords,
  });
}

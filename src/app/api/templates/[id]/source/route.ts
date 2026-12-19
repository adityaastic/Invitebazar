import fs from "node:fs";
import { NextResponse } from "next/server";
import { ensureTemplateSource } from "@/lib/template-assets";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const { filePath } = await ensureTemplateSource(id);
    const raw = fs.readFileSync(filePath, "utf-8");
    const parsed = JSON.parse(raw);

    return NextResponse.json(parsed, {
      status: 200,
      headers: {
        "Cache-Control": "public, max-age=86400",
      },
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to load template source";
    return NextResponse.json({ error: message }, { status: 404 });
  }
}

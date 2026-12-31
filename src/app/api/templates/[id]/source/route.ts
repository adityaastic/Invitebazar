import crypto from "node:crypto";
import fsp from "node:fs/promises";
import { NextResponse } from "next/server";
import { ensureTemplateSource } from "@/lib/template-assets";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

interface CachedSourceEntry {
  rawJson: string;
  etag: string;
  mtimeMs: number;
}

const MAX_SOURCE_CACHE = 128;
const sourceCache = new Map<string, CachedSourceEntry>();

function setSourceCache(key: string, entry: CachedSourceEntry) {
  if (sourceCache.has(key)) {
    sourceCache.delete(key);
  } else if (sourceCache.size >= MAX_SOURCE_CACHE) {
    const oldestKey = sourceCache.keys().next().value;
    if (oldestKey) sourceCache.delete(oldestKey);
  }
  sourceCache.set(key, entry);
}

export async function GET(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const { filePath } = await ensureTemplateSource(id);
    const stat = await fsp.stat(filePath);

    let cached = sourceCache.get(filePath);
    if (!cached || cached.mtimeMs !== stat.mtimeMs) {
      const rawJson = await fsp.readFile(filePath, "utf-8");
      const hash = crypto
        .createHash("sha1")
        .update(rawJson)
        .digest("hex")
        .slice(0, 16);
      cached = {
        rawJson,
        etag: `W/"${hash}"`,
        mtimeMs: stat.mtimeMs,
      };
      setSourceCache(filePath, cached);
    }

    const ifNoneMatch = req.headers.get("if-none-match");
    if (ifNoneMatch && ifNoneMatch === cached.etag) {
      return new NextResponse(null, {
        status: 304,
        headers: {
          ETag: cached.etag,
          "Cache-Control":
            "public, max-age=3600, s-maxage=86400, stale-while-revalidate=604800",
        },
      });
    }

    return new NextResponse(cached.rawJson, {
      status: 200,
      headers: {
        "Content-Type": "application/json; charset=utf-8",
        ETag: cached.etag,
        "Cache-Control":
          "public, max-age=3600, s-maxage=86400, stale-while-revalidate=604800",
      },
    });
  } catch (err) {
    console.error("[api/templates/source] Error:", err);
    return NextResponse.json({ error: "Template source not found" }, { status: 404 });
  }
}

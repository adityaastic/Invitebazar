import fs from "node:fs";
import fsp from "node:fs/promises";
import { Readable } from "node:stream";
import { NextResponse } from "next/server";
import { ensureTemplateHdVideo } from "@/lib/template-assets";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const VIDEO_CACHE_CONTROL =
  "public, max-age=86400, s-maxage=604800, stale-while-revalidate=2592000";

export async function GET(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const { filePath } = await ensureTemplateHdVideo(id);
    const stat = await fsp.stat(filePath);
    const fileSize = stat.size;
    const range = req.headers.get("range");

    if (range) {
      const match = /bytes=(\d*)-(\d*)/.exec(range);
      const start = match && match[1] ? parseInt(match[1], 10) : 0;
      const end =
        match && match[2]
          ? Math.min(parseInt(match[2], 10), fileSize - 1)
          : fileSize - 1;

      if (
        Number.isNaN(start) ||
        Number.isNaN(end) ||
        start < 0 ||
        start > end ||
        start >= fileSize
      ) {
        return new NextResponse(null, {
          status: 416,
          headers: {
            "Content-Range": `bytes */${fileSize}`,
          },
        });
      }

      const chunkSize = end - start + 1;
      const nodeStream = fs.createReadStream(filePath, {
        start,
        end,
        highWaterMark: 64 * 1024,
      });
      req.signal.addEventListener("abort", () => nodeStream.destroy(), { once: true });
      const webStream = Readable.toWeb(nodeStream) as ReadableStream;

      return new NextResponse(webStream, {
        status: 206,
        headers: {
          "Content-Range": `bytes ${start}-${end}/${fileSize}`,
          "Accept-Ranges": "bytes",
          "Content-Length": String(chunkSize),
          "Content-Type": "video/mp4",
          "Cache-Control": VIDEO_CACHE_CONTROL,
        },
      });
    }

    const nodeStream = fs.createReadStream(filePath, {
      highWaterMark: 64 * 1024,
    });
    req.signal.addEventListener("abort", () => nodeStream.destroy(), { once: true });
    const webStream = Readable.toWeb(nodeStream) as ReadableStream;

    return new NextResponse(webStream, {
      status: 200,
      headers: {
        "Content-Length": String(fileSize),
        "Accept-Ranges": "bytes",
        "Content-Type": "video/mp4",
        "Cache-Control": VIDEO_CACHE_CONTROL,
      },
    });
  } catch (err) {
    console.error("[api/templates/video] Error:", err);
    return NextResponse.json({ error: "Template video not found" }, { status: 404 });
  }
}

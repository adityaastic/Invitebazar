import fs from "node:fs";
import fsp from "node:fs/promises";
import path from "node:path";
import { Readable } from "node:stream";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import {
  getVerifiedSessionUser,
  SESSION_COOKIE_NAME,
  verifyExportDownloadToken,
} from "@/lib/auth";
import { listServerOrdersByEmail } from "@/lib/order-store";
import { getStorageDirs } from "@/lib/template-assets";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const SAFE_EXPORT_FILENAME = /^[a-zA-Z0-9_-]{3,160}\.mp4$/;

export async function GET(
  req: Request,
  context: { params: Promise<{ filename: string }> }
) {
  try {
    const { filename } = await context.params;
    const cleanName = path.basename(String(filename || ""));
    if (!SAFE_EXPORT_FILENAME.test(cleanName)) {
      return NextResponse.json({ error: "Invalid file" }, { status: 400 });
    }

    // Authorize download via signed token OR authenticated session owning the exported file
    const url = new URL(req.url);
    const token = url.searchParams.get("token");
    let authorized = verifyExportDownloadToken(token, cleanName);

    if (!authorized) {
      const cookieStore = await cookies();
      const sessionUser = await getVerifiedSessionUser(
        cookieStore.get(SESSION_COOKIE_NAME)?.value
      );
      if (sessionUser) {
        if (sessionUser.role === "admin") {
          authorized = true;
        } else {
          const userOrders = await listServerOrdersByEmail(sessionUser.email);
          const expectedSuffix = `/api/exports/${encodeURIComponent(cleanName)}`;
          authorized = userOrders.some(
            (o) =>
              o.exportedVideoUrl === expectedSuffix ||
              o.exportedVideoUrl === `/api/exports/${cleanName}`
          );
        }
      }
    }

    if (!authorized) {
      return NextResponse.json(
        { error: "Download link expired or unauthorized. Please re-open from My Orders." },
        { status: 403 }
      );
    }

    const dirs = getStorageDirs();
    const exportsRoot = path.resolve(dirs.exports);
    const filePath = path.resolve(exportsRoot, cleanName);
    if (!filePath.startsWith(exportsRoot + path.sep)) {
      return NextResponse.json({ error: "Invalid file" }, { status: 400 });
    }

    let stat: fs.Stats;
    try {
      stat = await fsp.stat(filePath);
    } catch {
      return NextResponse.json({ error: "Export not found" }, { status: 404 });
    }
    if (!stat.isFile()) {
      return NextResponse.json({ error: "Export not found" }, { status: 404 });
    }

    const fileSize = stat.size;
    const inline = url.searchParams.get("inline") === "1";
    const disposition = inline
      ? `inline; filename="${cleanName}"`
      : `attachment; filename="${cleanName}"`;

    const securityHeaders = {
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": "private, no-store",
    };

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
          ...securityHeaders,
          "Content-Range": `bytes ${start}-${end}/${fileSize}`,
          "Accept-Ranges": "bytes",
          "Content-Length": String(chunkSize),
          "Content-Type": "video/mp4",
          "Content-Disposition": disposition,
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
        ...securityHeaders,
        "Content-Length": String(fileSize),
        "Accept-Ranges": "bytes",
        "Content-Type": "video/mp4",
        "Content-Disposition": disposition,
      },
    });
  } catch (err) {
    console.error("[api/exports] Failed to serve export:", err);
    return NextResponse.json(
      { error: "Failed to serve export" },
      { status: 500 }
    );
  }
}

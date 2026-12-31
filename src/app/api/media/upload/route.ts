import crypto from "node:crypto";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import {
  getVerifiedSessionUser,
  SESSION_COOKIE_NAME,
  verifySessionToken,
} from "@/lib/auth";
import {
  ALLOWED_IMAGE_MIME_TYPES,
  ALLOWED_UPLOAD_FOLDERS,
  deleteImageFromR2,
  extractR2KeyFromUrl,
  getR2BucketName,
  MAX_IMAGE_UPLOAD_BYTES,
  uploadImageToR2,
} from "@/lib/r2";
import {
  checkRateLimit,
  getClientIp,
  isSameOriginRequest,
  readJsonWithLimit,
} from "@/lib/rate-limit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function userFolderHash(email: string): string {
  return `u_${crypto.createHash("sha256").update(email.toLowerCase()).digest("hex").slice(0, 12)}`;
}

function resolveUploadFolder(rawFolder: string | undefined, userEmail?: string): string {
  const clean = (rawFolder || "uploads/editor")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9/_-]/g, "")
    .replace(/\/+/g, "/")
    .replace(/^\/+|\/+$/g, "");
  const baseFolder = ALLOWED_UPLOAD_FOLDERS.has(clean) ? clean : "uploads/editor";
  const ownerScope = userEmail ? userFolderHash(userEmail) : "guest";
  return `${baseFolder}/${ownerScope}`;
}

function parseDataUrl(dataUrl: string): { buffer: Buffer; contentType: string } {
  // Guard max string length before running regex (~14 MB base64 covers 10 MB binary)
  if (dataUrl.length > Math.ceil(MAX_IMAGE_UPLOAD_BYTES * 1.4) + 128) {
    throw new Error("Image exceeds the 10 MB upload limit.");
  }
  const match = dataUrl.match(/^data:(image\/[a-zA-Z0-9.-]+);base64,([A-Za-z0-9+/=\s]+)$/);
  if (!match) {
    throw new Error("Invalid base64 image data URL.");
  }
  const contentType = match[1].toLowerCase();
  const base64Body = match[2].replace(/\s+/g, "");
  const buffer = Buffer.from(base64Body, "base64");
  return { buffer, contentType };
}

export async function POST(req: Request) {
  try {
    if (!isSameOriginRequest(req)) {
      return NextResponse.json(
        { error: "Forbidden cross-origin request." },
        { status: 403 }
      );
    }

    // Reject oversized payloads before buffering request body into server RAM
    const contentLength = Number(req.headers.get("content-length") || 0);
    if (contentLength > 15 * 1024 * 1024) {
      return NextResponse.json(
        { error: "Payload too large. Image must be under 10 MB." },
        { status: 413 }
      );
    }

    const ip = getClientIp(req);
    const rl = checkRateLimit({
      key: `media-upload:${ip}`,
      limit: 30,
      windowMs: 10 * 60 * 1000,
    });
    if (!rl.allowed) {
      return NextResponse.json(
        { error: "Too many uploads. Please wait a few minutes and try again." },
        { status: 429 }
      );
    }

    const cookieStore = await cookies();
    const sessionUser = verifySessionToken(
      cookieStore.get(SESSION_COOKIE_NAME)?.value
    );

    const reqContentType = (req.headers.get("content-type") || "").toLowerCase();

    let buffer: Buffer;
    let contentType: string;
    let rawFolder = "uploads/editor";
    let filename = "image";

    if (reqContentType.includes("multipart/form-data")) {
      const formData = await req.formData();
      const file = formData.get("file");
      const folderField = formData.get("folder");
      const filenameField = formData.get("filename");

      if (!(file instanceof Blob)) {
        return NextResponse.json(
          { error: "Missing image file in form field 'file'." },
          { status: 400 }
        );
      }

      if (typeof folderField === "string" && folderField.trim()) {
        rawFolder = folderField.trim();
      }
      if (typeof filenameField === "string" && filenameField.trim()) {
        filename = filenameField.trim();
      } else if ("name" in file && typeof file.name === "string" && file.name) {
        filename = file.name;
      }

      contentType = (file.type || "").split(";")[0].trim().toLowerCase();
      if (!ALLOWED_IMAGE_MIME_TYPES.has(contentType)) {
        return NextResponse.json(
          {
            error:
              "Please upload a valid raster image file (JPG, PNG, WebP, GIF, or AVIF).",
          },
          { status: 400 }
        );
      }

      if (file.size > MAX_IMAGE_UPLOAD_BYTES) {
        return NextResponse.json(
          { error: "Image must be under 10 MB." },
          { status: 413 }
        );
      }

      const arrBuf = await file.arrayBuffer();
      buffer = Buffer.from(arrBuf);
    } else if (reqContentType.includes("application/json")) {
      const parsedJson = await readJsonWithLimit<{
        dataUrl?: string;
        folder?: string;
        filename?: string;
      }>(req, 15 * 1024 * 1024);
      if (!parsedJson.ok) {
        return NextResponse.json(
          { error: parsedJson.error },
          { status: parsedJson.status }
        );
      }
      const body = parsedJson.data || {};
      if (!body.dataUrl || typeof body.dataUrl !== "string") {
        return NextResponse.json(
          { error: "Missing 'dataUrl' in JSON payload." },
          { status: 400 }
        );
      }
      const parsed = parseDataUrl(body.dataUrl);
      buffer = parsed.buffer;
      contentType = parsed.contentType;
      if (typeof body.folder === "string") rawFolder = body.folder;
      if (typeof body.filename === "string") filename = body.filename;
    } else {
      return NextResponse.json(
        { error: "Unsupported Content-Type. Use multipart/form-data or application/json." },
        { status: 415 }
      );
    }

    const scopedFolder = resolveUploadFolder(rawFolder, sessionUser?.email);

    const uploaded = await uploadImageToR2({
      buffer,
      contentType,
      folder: scopedFolder,
      filename,
    });

    return NextResponse.json({
      success: true,
      bucket: getR2BucketName(),
      ...uploaded,
    });
  } catch (err) {
    console.error("[api/media/upload] POST error:", err);
    const isClientErr =
      err instanceof Error &&
      /Unsupported image|empty|10 MB|valid raster|Invalid base64/i.test(err.message);
    return NextResponse.json(
      { error: isClientErr ? err.message : "Failed to upload image." },
      { status: isClientErr ? 400 : 500 }
    );
  }
}

export async function DELETE(req: Request) {
  try {
    if (!isSameOriginRequest(req)) {
      return NextResponse.json(
        { error: "Forbidden cross-origin request." },
        { status: 403 }
      );
    }

    const ip = getClientIp(req);
    const rl = checkRateLimit({
      key: `media-delete:${ip}`,
      limit: 20,
      windowMs: 10 * 60 * 1000,
    });
    if (!rl.allowed) {
      return NextResponse.json(
        { error: "Too many delete requests. Please try again later." },
        { status: 429 }
      );
    }

    // Require authenticated session to delete uploaded media (re-verified against DB)
    const cookieStore = await cookies();
    const sessionUser = await getVerifiedSessionUser(
      cookieStore.get(SESSION_COOKIE_NAME)?.value
    );
    if (!sessionUser) {
      return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
    }

    const body = (await req.json().catch(() => ({}))) as {
      url?: string;
      key?: string;
    };
    const target = String(body.key || body.url || "");
    const key = extractR2KeyFromUrl(target);
    if (!key || key.includes("..")) {
      return NextResponse.json(
        { error: "Invalid R2 image key or URL." },
        { status: 400 }
      );
    }

    // Only allow deleting under allowlisted uploads/ folders, and enforce ownership unless admin
    const allowedPrefix = [...ALLOWED_UPLOAD_FOLDERS].find((f) =>
      key.startsWith(`${f}/`)
    );
    if (!allowedPrefix) {
      return NextResponse.json(
        { error: "Only user-uploaded images under uploads/ can be deleted." },
        { status: 403 }
      );
    }

    if (sessionUser.role !== "admin") {
      const ownerPrefix = `${allowedPrefix}/${userFolderHash(sessionUser.email)}/`;
      if (!key.startsWith(ownerPrefix)) {
        return NextResponse.json(
          { error: "You can only delete images uploaded by your own account." },
          { status: 403 }
        );
      }
    }

    await deleteImageFromR2(key);
    return NextResponse.json({ success: true, deletedKey: key });
  } catch (err) {
    console.error("[api/media/upload] DELETE error:", err);
    return NextResponse.json(
      { error: "Failed to delete image." },
      { status: 500 }
    );
  }
}

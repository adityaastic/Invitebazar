import { NextResponse } from "next/server";
import {
  ALLOWED_IMAGE_MIME_TYPES,
  deleteImageFromR2,
  extractR2KeyFromUrl,
  getR2BucketName,
  MAX_IMAGE_UPLOAD_BYTES,
  uploadImageToR2,
} from "@/lib/r2";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function parseDataUrl(dataUrl: string): { buffer: Buffer; contentType: string } {
  const match = dataUrl.match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,([A-Za-z0-9+/=\s]+)$/);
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
    const reqContentType = (req.headers.get("content-type") || "").toLowerCase();

    let buffer: Buffer;
    let contentType: string;
    let folder = "uploads/editor";
    let filename = "image";

    if (reqContentType.includes("multipart/form-data")) {
      const formData = await req.formData();
      const file = formData.get("file");
      const rawFolder = formData.get("folder");
      const rawFilename = formData.get("filename");

      if (!(file instanceof Blob)) {
        return NextResponse.json(
          { error: "Missing image file in form field 'file'." },
          { status: 400 }
        );
      }

      if (typeof rawFolder === "string" && rawFolder.trim()) {
        folder = rawFolder.trim();
      }
      if (typeof rawFilename === "string" && rawFilename.trim()) {
        filename = rawFilename.trim();
      } else if ("name" in file && typeof file.name === "string" && file.name) {
        filename = file.name;
      }

      contentType = (file.type || "").split(";")[0].trim().toLowerCase();
      if (!ALLOWED_IMAGE_MIME_TYPES.has(contentType)) {
        return NextResponse.json(
          {
            error:
              "Please upload a valid image file (JPG, PNG, WebP, GIF, SVG, or AVIF).",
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
      const body = (await req.json().catch(() => ({}))) as {
        dataUrl?: string;
        folder?: string;
        filename?: string;
      };
      if (!body.dataUrl || typeof body.dataUrl !== "string") {
        return NextResponse.json(
          { error: "Missing 'dataUrl' in JSON payload." },
          { status: 400 }
        );
      }
      const parsed = parseDataUrl(body.dataUrl);
      buffer = parsed.buffer;
      contentType = parsed.contentType;
      if (body.folder) folder = body.folder;
      if (body.filename) filename = body.filename;
    } else {
      return NextResponse.json(
        { error: "Unsupported Content-Type. Use multipart/form-data or application/json." },
        { status: 415 }
      );
    }

    const uploaded = await uploadImageToR2({
      buffer,
      contentType,
      folder,
      filename,
    });

    return NextResponse.json({
      success: true,
      bucket: getR2BucketName(),
      ...uploaded,
    });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to upload image to R2";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}

export async function DELETE(req: Request) {
  try {
    const body = (await req.json().catch(() => ({}))) as {
      url?: string;
      key?: string;
    };
    const target = body.key || body.url || "";
    const key = extractR2KeyFromUrl(target);
    if (!key) {
      return NextResponse.json(
        { error: "Invalid R2 image key or URL." },
        { status: 400 }
      );
    }
    // Safety guard: only allow deleting user-uploaded images under uploads/
    if (!key.startsWith("uploads/")) {
      return NextResponse.json(
        { error: "Only user-uploaded images under uploads/ can be deleted." },
        { status: 403 }
      );
    }
    await deleteImageFromR2(key);
    return NextResponse.json({ success: true, deletedKey: key });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to delete image from R2";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

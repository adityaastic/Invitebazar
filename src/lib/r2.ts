import crypto from "node:crypto";
import {
  DeleteObjectCommand,
  HeadObjectCommand,
  PutObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3";
import { getR2PublicBaseUrl } from "./media";

// Raster image formats only — SVG is intentionally excluded to prevent Stored XSS on the R2 origin.
export const ALLOWED_IMAGE_MIME_TYPES = new Set([
  "image/jpeg",
  "image/jpg",
  "image/png",
  "image/webp",
  "image/gif",
  "image/avif",
]);

export const ALLOWED_UPLOAD_FOLDERS = new Set([
  "uploads/editor",
  "uploads/logos",
  "uploads/festival-bundles",
]);

export const MAX_IMAGE_UPLOAD_BYTES = 10 * 1024 * 1024; // 10 MB

const MIME_TO_EXT: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/jpg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/gif": "gif",
  "image/avif": "avif",
};

/**
 * Inspects actual binary magic bytes so spoofed Content-Type headers cannot upload HTML/SVG/scripts.
 */
export function detectImageMimeFromBuffer(buffer: Buffer): string | null {
  if (!buffer || buffer.byteLength < 12) return null;

  // JPEG: FF D8 FF
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return "image/jpeg";
  }
  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47 &&
    buffer[4] === 0x0d &&
    buffer[5] === 0x0a &&
    buffer[6] === 0x1a &&
    buffer[7] === 0x0a
  ) {
    return "image/png";
  }
  // GIF: GIF87a or GIF89a
  if (
    buffer[0] === 0x47 &&
    buffer[1] === 0x49 &&
    buffer[2] === 0x46 &&
    buffer[3] === 0x38 &&
    (buffer[4] === 0x37 || buffer[4] === 0x39) &&
    buffer[5] === 0x61
  ) {
    return "image/gif";
  }
  // WebP: RIFF....WEBP
  if (
    buffer[0] === 0x52 &&
    buffer[1] === 0x49 &&
    buffer[2] === 0x46 &&
    buffer[3] === 0x46 &&
    buffer[8] === 0x57 &&
    buffer[9] === 0x45 &&
    buffer[10] === 0x42 &&
    buffer[11] === 0x50
  ) {
    return "image/webp";
  }
  // AVIF: ....ftypavif or ....ftypavis
  if (
    buffer[4] === 0x66 &&
    buffer[5] === 0x74 &&
    buffer[6] === 0x79 &&
    buffer[7] === 0x70 &&
    buffer[8] === 0x61 &&
    buffer[9] === 0x76 &&
    buffer[10] === 0x69 &&
    (buffer[11] === 0x66 || buffer[11] === 0x73)
  ) {
    return "image/avif";
  }

  return null;
}

let cachedClient: S3Client | null = null;

export function getR2BucketName(): string {
  return process.env.R2_BUCKET_NAME?.trim() || "invitemedia";
}

export function getR2Client(): S3Client {
  if (cachedClient) return cachedClient;

  const accountId = process.env.R2_ACCOUNT_ID?.trim();
  const accessKeyId = process.env.R2_ACCESS_KEY_ID?.trim();
  const secretAccessKey = process.env.R2_SECRET_ACCESS_KEY?.trim();

  if (!accountId || !accessKeyId || !secretAccessKey) {
    throw new Error(
      "Missing Cloudflare R2 credentials (R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY)."
    );
  }

  cachedClient = new S3Client({
    region: "auto",
    endpoint: `https://${accountId}.r2.cloudflarestorage.com`,
    credentials: {
      accessKeyId,
      secretAccessKey,
    },
  });
  return cachedClient;
}

export function buildR2PublicUrl(key: string): string {
  const cleanKey = key.replace(/^\/+/, "");
  return `${getR2PublicBaseUrl()}/${cleanKey}`;
}

export function extractR2KeyFromUrl(urlOrKey: string): string | null {
  const trimmed = urlOrKey.trim();
  if (!trimmed) return null;
  const base = getR2PublicBaseUrl();
  if (trimmed.startsWith(`${base}/`)) {
    return trimmed.slice(base.length + 1);
  }
  if (!trimmed.startsWith("http://") && !trimmed.startsWith("https://")) {
    return trimmed.replace(/^\/+/, "");
  }
  return null;
}

function sanitizeFolder(folder?: string): string {
  const raw = (folder || "uploads/editor").trim().toLowerCase();
  const clean = raw
    .replace(/[^a-z0-9/_-]/g, "")
    .replace(/\/+/g, "/")
    .replace(/^\/+|\/+$/g, "");
  // Only permit explicitly allowlisted user-upload prefixes
  if (ALLOWED_UPLOAD_FOLDERS.has(clean)) {
    return clean;
  }
  // Allow user-scoped subpaths under an allowlisted folder (e.g. uploads/editor/u_<hash>)
  for (const allowed of ALLOWED_UPLOAD_FOLDERS) {
    if (clean.startsWith(`${allowed}/`) && /^uploads\/[a-z-]+\/[a-z0-9_-]{4,40}$/.test(clean)) {
      return clean;
    }
  }
  return "uploads/editor";
}

function sanitizeFilenameBase(filename?: string): string {
  if (!filename) return "img";
  const withoutExt = filename.replace(/\.[^.]+$/, "");
  const clean = withoutExt
    .toLowerCase()
    .replace(/[^a-z0-9_-]/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48);
  return clean || "img";
}

export function extFromContentType(contentType: string): string {
  const normalized = contentType.split(";")[0].trim().toLowerCase();
  return MIME_TO_EXT[normalized] || "jpg";
}

export async function uploadImageToR2(params: {
  buffer: Buffer;
  contentType: string;
  folder?: string;
  filename?: string;
  key?: string;
  cacheControl?: string;
}): Promise<{
  key: string;
  url: string;
  contentType: string;
  size: number;
}> {
  const declaredType = params.contentType.split(";")[0].trim().toLowerCase();
  if (!ALLOWED_IMAGE_MIME_TYPES.has(declaredType)) {
    throw new Error(
      `Unsupported image format (${declaredType}). Allowed: JPG, PNG, WebP, GIF, AVIF.`
    );
  }
  if (params.buffer.byteLength === 0) {
    throw new Error("Image file is empty.");
  }
  if (params.buffer.byteLength > MAX_IMAGE_UPLOAD_BYTES) {
    throw new Error("Image exceeds the 10 MB upload limit.");
  }

  const detectedType = detectImageMimeFromBuffer(params.buffer);
  if (!detectedType || !ALLOWED_IMAGE_MIME_TYPES.has(detectedType)) {
    throw new Error(
      "File content does not match a valid raster image (JPG, PNG, WebP, GIF, or AVIF)."
    );
  }

  // Always trust magic-byte detected MIME type instead of client-declared header
  const contentType = detectedType;
  const ext = extFromContentType(contentType);
  const safeKey = params.key
    ? params.key.replace(/^\/+/, "").replace(/\.\./g, "")
    : `${sanitizeFolder(params.folder)}/${Date.now()}-${crypto
        .randomBytes(6)
        .toString("hex")}-${sanitizeFilenameBase(params.filename)}.${ext}`;
  const key = safeKey;

  const client = getR2Client();
  const bucket = getR2BucketName();

  await client.send(
    new PutObjectCommand({
      Bucket: bucket,
      Key: key,
      Body: params.buffer,
      ContentType: contentType,
      CacheControl:
        params.cacheControl || "public, max-age=31536000, immutable",
    })
  );

  return {
    key,
    url: buildR2PublicUrl(key),
    contentType,
    size: params.buffer.byteLength,
  };
}

export async function deleteImageFromR2(keyOrUrl: string): Promise<boolean> {
  const key = extractR2KeyFromUrl(keyOrUrl);
  if (!key) return false;
  const client = getR2Client();
  const bucket = getR2BucketName();
  await client.send(
    new DeleteObjectCommand({
      Bucket: bucket,
      Key: key,
    })
  );
  return true;
}

export async function objectExistsInR2(key: string): Promise<boolean> {
  try {
    const client = getR2Client();
    await client.send(
      new HeadObjectCommand({
        Bucket: getR2BucketName(),
        Key: key.replace(/^\/+/, ""),
      })
    );
    return true;
  } catch {
    return false;
  }
}

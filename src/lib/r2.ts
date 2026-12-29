import crypto from "node:crypto";
import {
  DeleteObjectCommand,
  HeadObjectCommand,
  PutObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3";
import { getR2PublicBaseUrl } from "./media";

export const ALLOWED_IMAGE_MIME_TYPES = new Set([
  "image/jpeg",
  "image/jpg",
  "image/png",
  "image/webp",
  "image/gif",
  "image/svg+xml",
  "image/avif",
]);

export const MAX_IMAGE_UPLOAD_BYTES = 10 * 1024 * 1024; // 10 MB

const MIME_TO_EXT: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/jpg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/gif": "gif",
  "image/svg+xml": "svg",
  "image/avif": "avif",
};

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
  return clean || "uploads/editor";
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
  const contentType = params.contentType.split(";")[0].trim().toLowerCase();
  if (!ALLOWED_IMAGE_MIME_TYPES.has(contentType)) {
    throw new Error(
      `Unsupported image format (${contentType}). Allowed: JPG, PNG, WebP, GIF, SVG, AVIF.`
    );
  }
  if (params.buffer.byteLength === 0) {
    throw new Error("Image file is empty.");
  }
  if (params.buffer.byteLength > MAX_IMAGE_UPLOAD_BYTES) {
    throw new Error("Image exceeds the 10 MB upload limit.");
  }

  const ext = extFromContentType(contentType);
  const key = params.key
    ? params.key.replace(/^\/+/, "")
    : `${sanitizeFolder(params.folder)}/${Date.now()}-${crypto
        .randomBytes(6)
        .toString("hex")}-${sanitizeFilenameBase(params.filename)}.${ext}`;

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

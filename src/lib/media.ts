export const DEFAULT_R2_PUBLIC_URL =
  "https://pub-f17751d8864f4e24b38afbcde69211b7.r2.dev";

export function getR2PublicBaseUrl(): string {
  const raw =
    process.env.NEXT_PUBLIC_R2_PUBLIC_URL?.trim() || DEFAULT_R2_PUBLIC_URL;
  return raw.replace(/\/+$/, "");
}

/**
 * Resolves a site/template image key or relative path (e.g. "/logo/invitebazar-logo.png")
 * into its Cloudflare R2 `invitemedia` public URL.
 */
export function r2ImageUrl(pathOrUrl: string): string {
  if (!pathOrUrl) return "";
  const trimmed = pathOrUrl.trim();
  if (
    trimmed.startsWith("http://") ||
    trimmed.startsWith("https://") ||
    trimmed.startsWith("data:") ||
    trimmed.startsWith("blob:")
  ) {
    return trimmed;
  }
  const cleanKey = trimmed.replace(/^\/+/, "");
  return `${getR2PublicBaseUrl()}/${cleanKey}`;
}

export function isR2MediaUrl(url: string): boolean {
  if (!url) return false;
  return url.startsWith(getR2PublicBaseUrl());
}

export interface UploadedR2Image {
  url: string;
  key: string;
  contentType: string;
  size: number;
}

export async function uploadImageFileToR2(
  file: File | Blob,
  options?: { folder?: string; filename?: string }
): Promise<UploadedR2Image> {
  const formData = new FormData();
  const name =
    options?.filename ||
    (file instanceof File && file.name ? file.name : "image.jpg");
  formData.append("file", file, name);
  if (options?.folder) {
    formData.append("folder", options.folder);
  }

  const res = await fetch("/api/media/upload", {
    method: "POST",
    body: formData,
  });
  const data = (await res.json().catch(() => ({}))) as Partial<UploadedR2Image> & {
    error?: string;
  };
  if (!res.ok || !data.url || !data.key) {
    throw new Error(data.error || "Failed to upload image to R2");
  }
  return {
    url: data.url,
    key: data.key,
    contentType: data.contentType || "image/jpeg",
    size: data.size || 0,
  };
}

export async function uploadDataUrlToR2(
  dataUrl: string,
  options?: { folder?: string; filename?: string }
): Promise<UploadedR2Image> {
  const res = await fetch("/api/media/upload", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      dataUrl,
      folder: options?.folder || "uploads/editor",
      filename: options?.filename,
    }),
  });
  const data = (await res.json().catch(() => ({}))) as Partial<UploadedR2Image> & {
    error?: string;
  };
  if (!res.ok || !data.url || !data.key) {
    throw new Error(data.error || "Failed to upload image to R2");
  }
  return {
    url: data.url,
    key: data.key,
    contentType: data.contentType || "image/jpeg",
    size: data.size || 0,
  };
}

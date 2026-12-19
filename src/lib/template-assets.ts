import fs from "node:fs";
import path from "node:path";
import templatesData from "@/data/templates.json";
import type { TemplateItem } from "@/lib/constants";

const STORAGE_ROOT = path.join(process.cwd(), "storage");
const TEMPLATES_STORAGE_DIR = path.join(STORAGE_ROOT, "templates");
const EXPORTS_STORAGE_DIR = path.join(STORAGE_ROOT, "exports");
const FONTS_STORAGE_DIR = path.join(STORAGE_ROOT, "fonts");

const inflightDownloads = new Map<string, Promise<string>>();

export function getStorageDirs() {
  fs.mkdirSync(TEMPLATES_STORAGE_DIR, { recursive: true });
  fs.mkdirSync(EXPORTS_STORAGE_DIR, { recursive: true });
  fs.mkdirSync(FONTS_STORAGE_DIR, { recursive: true });
  return {
    root: STORAGE_ROOT,
    templates: TEMPLATES_STORAGE_DIR,
    exports: EXPORTS_STORAGE_DIR,
    fonts: FONTS_STORAGE_DIR,
  };
}

export function findTemplateByIdOrSlug(idOrSlug: string): TemplateItem | null {
  const clean = idOrSlug.trim();
  const list = templatesData as unknown as TemplateItem[];
  return (
    list.find((t) => t._id === clean || t.slug === clean) || null
  );
}

function sanitizeId(id: string): string {
  return id.replace(/[^a-zA-Z0-9_-]/g, "");
}

async function downloadToFileAtomic(url: string, destPath: string): Promise<string> {
  if (fs.existsSync(destPath) && fs.statSync(destPath).size > 256) {
    return destPath;
  }

  const existing = inflightDownloads.get(destPath);
  if (existing) return existing;

  const task = (async () => {
    fs.mkdirSync(path.dirname(destPath), { recursive: true });
    const tmpPath = `${destPath}.${process.pid}.${Date.now()}.tmp`;
    try {
      const res = await fetch(url, {
        headers: { "User-Agent": "Mozilla/5.0 (InviteBazar Renderer)" },
        cache: "no-store",
      });
      if (!res.ok) {
        throw new Error(`Failed to download ${url}: HTTP ${res.status}`);
      }
      const arrayBuf = await res.arrayBuffer();
      fs.writeFileSync(tmpPath, Buffer.from(arrayBuf));
      fs.renameSync(tmpPath, destPath);
      return destPath;
    } catch (err) {
      try {
        if (fs.existsSync(tmpPath)) fs.unlinkSync(tmpPath);
      } catch {
        // ignore cleanup error
      }
      throw err;
    } finally {
      inflightDownloads.delete(destPath);
    }
  })();

  inflightDownloads.set(destPath, task);
  return task;
}

function resolveLocalPublicAsset(url?: string): string | null {
  if (!url || !url.startsWith("/")) return null;
  const rel = url.replace(/^\/+/, "");
  const full = path.resolve(process.cwd(), "public", rel);
  const publicRoot = path.resolve(process.cwd(), "public");
  if (!full.startsWith(publicRoot)) return null;
  if (fs.existsSync(full) && fs.statSync(full).size > 64) {
    return full;
  }
  return null;
}

export async function ensureTemplateSource(idOrSlug: string): Promise<{
  template: TemplateItem;
  filePath: string;
}> {
  const template = findTemplateByIdOrSlug(idOrSlug);
  if (!template) {
    throw new Error(`Template not found: ${idOrSlug}`);
  }
  const localPath = resolveLocalPublicAsset(template.s3JsonUrl);
  if (localPath) {
    return { template, filePath: localPath };
  }

  const safeId = sanitizeId(template._id);
  const dirs = getStorageDirs();
  const destPath = path.join(dirs.templates, safeId, "source.json");
  const url =
    template.s3JsonUrl ||
    `https://d3u6p79xhaw6jk.cloudfront.net/templates/${safeId}/source.json`;

  await downloadToFileAtomic(url, destPath);
  return { template, filePath: destPath };
}

export async function ensureTemplateHdVideo(idOrSlug: string): Promise<{
  template: TemplateItem;
  filePath: string;
}> {
  const template = findTemplateByIdOrSlug(idOrSlug);
  if (!template) {
    throw new Error(`Template not found: ${idOrSlug}`);
  }
  const localPath = resolveLocalPublicAsset(template.s3HDVideoUrl || template.s3VideoUrl);
  if (localPath) {
    return { template, filePath: localPath };
  }

  const safeId = sanitizeId(template._id);
  const dirs = getStorageDirs();
  const destPath = path.join(dirs.templates, safeId, "hd-video.mp4");
  const url =
    template.s3HDVideoUrl ||
    `https://d3u6p79xhaw6jk.cloudfront.net/templates/${safeId}/hd-video.mp4`;

  await downloadToFileAtomic(url, destPath);
  return { template, filePath: destPath };
}

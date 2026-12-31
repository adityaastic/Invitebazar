import fs from "node:fs";
import fsp from "node:fs/promises";
import path from "node:path";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import type { ReadableStream as NodeWebReadableStream } from "node:stream/web";
import { findTemplateBySlugOrId } from "@/lib/catalog";
import type { TemplateItem } from "@/lib/constants";

const STORAGE_ROOT = path.join(process.cwd(), "storage");
const TEMPLATES_STORAGE_DIR = path.join(STORAGE_ROOT, "templates");
const EXPORTS_STORAGE_DIR = path.join(STORAGE_ROOT, "exports");
const FONTS_STORAGE_DIR = path.join(STORAGE_ROOT, "fonts");

const PUBLIC_ROOT = path.resolve(process.cwd(), "public");
const inflightDownloads = new Map<string, Promise<string>>();
let dirsInitialized = false;

export function getStorageDirs() {
  if (!dirsInitialized) {
    fs.mkdirSync(TEMPLATES_STORAGE_DIR, { recursive: true });
    fs.mkdirSync(EXPORTS_STORAGE_DIR, { recursive: true });
    fs.mkdirSync(FONTS_STORAGE_DIR, { recursive: true });
    dirsInitialized = true;
  }
  return {
    root: STORAGE_ROOT,
    templates: TEMPLATES_STORAGE_DIR,
    exports: EXPORTS_STORAGE_DIR,
    fonts: FONTS_STORAGE_DIR,
  };
}

export function findTemplateByIdOrSlug(idOrSlug: string): TemplateItem | null {
  return findTemplateBySlugOrId(idOrSlug) ?? null;
}

function sanitizeId(id: string): string {
  return id.replace(/[^a-zA-Z0-9_-]/g, "");
}

async function fileSizeIfExists(filePath: string): Promise<number> {
  try {
    const st = await fsp.stat(filePath);
    return st.isFile() ? st.size : 0;
  } catch {
    return 0;
  }
}

/**
 * Streams remote template assets directly to disk (~64 KB RAM footprint even for 90 MB HD videos)
 * instead of buffering the full file in Node.js heap memory.
 */
async function downloadToFileAtomic(url: string, destPath: string): Promise<string> {
  if ((await fileSizeIfExists(destPath)) > 256) {
    // Touch atime/mtime asynchronously for LRU cache eviction ordering
    const now = new Date();
    void fsp.utimes(destPath, now, now).catch(() => {});
    return destPath;
  }

  const existing = inflightDownloads.get(destPath);
  if (existing) return existing;

  const task = (async () => {
    await fsp.mkdir(path.dirname(destPath), { recursive: true });
    const tmpPath = `${destPath}.${process.pid}.${Date.now()}.tmp`;
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 90_000);
    try {
      const res = await fetch(url, {
        headers: { "User-Agent": "Mozilla/5.0 (InviteBazar Renderer)" },
        cache: "no-store",
        signal: controller.signal,
      });
      if (!res.ok || !res.body) {
        throw new Error(`Failed to download asset: HTTP ${res.status}`);
      }
      const nodeReadable = Readable.fromWeb(
        res.body as unknown as NodeWebReadableStream
      );
      const writeStream = fs.createWriteStream(tmpPath, {
        highWaterMark: 64 * 1024,
      });
      await pipeline(nodeReadable, writeStream);
      await fsp.rename(tmpPath, destPath);
      scheduleTemplateCacheCleanup();
      return destPath;
    } catch (err) {
      await fsp.unlink(tmpPath).catch(() => {});
      throw err;
    } finally {
      clearTimeout(timeout);
      inflightDownloads.delete(destPath);
    }
  })();

  inflightDownloads.set(destPath, task);
  return task;
}

async function resolveLocalPublicAsset(url?: string): Promise<string | null> {
  if (!url || !url.startsWith("/")) return null;
  const rel = url.replace(/^\/+/, "");
  const full = path.resolve(PUBLIC_ROOT, rel);
  if (!full.startsWith(PUBLIC_ROOT + path.sep)) return null;
  if ((await fileSizeIfExists(full)) > 64) {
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
    throw new Error("Template not found");
  }
  const localPath = await resolveLocalPublicAsset(template.s3JsonUrl);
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
    throw new Error("Template not found");
  }
  const localPath = await resolveLocalPublicAsset(
    template.s3HDVideoUrl || template.s3VideoUrl
  );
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

/* -------------------------------------------------------------------------- */
/* Bounded Disk Storage Pruning (Exports + Remote Template Cache)             */
/* -------------------------------------------------------------------------- */

const EXPORT_MAX_AGE_MS = 48 * 60 * 60 * 1000; // 48 hours
const EXPORT_MAX_TOTAL_BYTES =
  Math.max(256, Number(process.env.EXPORT_CACHE_MAX_MB) || 1536) * 1024 * 1024;
const TEMPLATE_CACHE_MAX_BYTES =
  Math.max(256, Number(process.env.TEMPLATE_CACHE_MAX_MB) || 1536) * 1024 * 1024;
const PRUNE_INTERVAL_MS = 30 * 60 * 1000;

let lastExportsPruneAt = 0;
let lastTemplatesPruneAt = 0;

export function scheduleStaleExportsCleanup(): void {
  const now = Date.now();
  if (now - lastExportsPruneAt < PRUNE_INTERVAL_MS) return;
  lastExportsPruneAt = now;

  void (async () => {
    try {
      const dirs = getStorageDirs();
      const entries = await fsp.readdir(dirs.exports);
      const files: { fullPath: string; mtimeMs: number; size: number }[] = [];

      for (const name of entries) {
        if (!name.endsWith(".mp4") && !name.startsWith("payload-")) continue;
        const fullPath = path.join(dirs.exports, name);
        try {
          const st = await fsp.stat(fullPath);
          if (!st.isFile()) continue;
          if (name.startsWith("payload-") && now - st.mtimeMs > 60 * 60 * 1000) {
            await fsp.unlink(fullPath).catch(() => {});
            continue;
          }
          if (now - st.mtimeMs > EXPORT_MAX_AGE_MS) {
            await fsp.unlink(fullPath).catch(() => {});
            continue;
          }
          files.push({ fullPath, mtimeMs: st.mtimeMs, size: st.size });
        } catch {
          // ignore race condition if file already removed
        }
      }

      let totalBytes = files.reduce((acc, f) => acc + f.size, 0);
      if (totalBytes > EXPORT_MAX_TOTAL_BYTES) {
        files.sort((a, b) => a.mtimeMs - b.mtimeMs);
        for (const f of files) {
          if (totalBytes <= EXPORT_MAX_TOTAL_BYTES * 0.8) break;
          await fsp.unlink(f.fullPath).catch(() => {});
          totalBytes -= f.size;
        }
      }
    } catch {
      // non-fatal cleanup error
    }
  })();
}

/**
 * Evicts least-recently-used cached CloudFront hd-video.mp4 files if storage/templates
 * exceeds TEMPLATE_CACHE_MAX_BYTES (default 1.5 GB), keeping small VPS disks safe.
 */
export function scheduleTemplateCacheCleanup(): void {
  const now = Date.now();
  if (now - lastTemplatesPruneAt < PRUNE_INTERVAL_MS) return;
  lastTemplatesPruneAt = now;

  void (async () => {
    try {
      const dirs = getStorageDirs();
      const folders = await fsp.readdir(dirs.templates);
      const cachedVideos: { fullPath: string; mtimeMs: number; size: number }[] = [];

      for (const folder of folders) {
        const vidPath = path.join(dirs.templates, folder, "hd-video.mp4");
        try {
          const st = await fsp.stat(vidPath);
          if (st.isFile()) {
            cachedVideos.push({
              fullPath: vidPath,
              mtimeMs: st.mtimeMs,
              size: st.size,
            });
          }
        } catch {
          // folder may only contain source.json
        }
      }

      let totalBytes = cachedVideos.reduce((acc, f) => acc + f.size, 0);
      if (totalBytes > TEMPLATE_CACHE_MAX_BYTES) {
        cachedVideos.sort((a, b) => a.mtimeMs - b.mtimeMs);
        for (const f of cachedVideos) {
          if (totalBytes <= TEMPLATE_CACHE_MAX_BYTES * 0.75) break;
          await fsp.unlink(f.fullPath).catch(() => {});
          totalBytes -= f.size;
        }
      }
    } catch {
      // non-fatal cleanup error
    }
  })();
}

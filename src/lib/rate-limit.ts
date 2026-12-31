import net from "node:net";

const MAX_STORE_ENTRIES = 10_000;

interface RateLimitBucket {
  count: number;
  resetAt: number;
}

const rateLimitStore = new Map<string, RateLimitBucket>();

function pruneExpiredBuckets(now: number): void {
  if (rateLimitStore.size < 2000) return;
  for (const [key, bucket] of rateLimitStore.entries()) {
    if (bucket.resetAt <= now) {
      rateLimitStore.delete(key);
    }
  }
  // Hard cap to prevent memory exhaustion under distributed flood
  if (rateLimitStore.size > MAX_STORE_ENTRIES) {
    const excess = rateLimitStore.size - Math.floor(MAX_STORE_ENTRIES * 0.75);
    let removed = 0;
    for (const key of rateLimitStore.keys()) {
      rateLimitStore.delete(key);
      removed += 1;
      if (removed >= excess) break;
    }
  }
}

function extractValidIp(raw?: string | null): string | null {
  if (!raw) return null;
  const trimmed = raw.trim().replace(/^\[|\]$/g, "");
  if (!trimmed || trimmed.length > 64) return null;
  return net.isIP(trimmed) ? trimmed : null;
}

/**
 * Extracts a validated client IP address while minimizing spoofability:
 * - Only trusts `cf-connecting-ip` when Cloudflare `cf-ray` is also present.
 * - Prefers platform-managed proxy headers (`x-vercel-forwarded-for`, `x-real-ip`).
 * - Falls back to the rightmost valid IP in `x-forwarded-for` (appended by the trusted edge proxy,
 *   not the client-spoofable leftmost value).
 */
export function getClientIp(req: Request): string {
  if (req.headers.get("cf-ray")) {
    const cfIp = extractValidIp(req.headers.get("cf-connecting-ip"));
    if (cfIp) return cfIp;
  }

  const vercelIp = extractValidIp(req.headers.get("x-vercel-forwarded-for"));
  if (vercelIp) return vercelIp;

  const realIp = extractValidIp(req.headers.get("x-real-ip"));
  if (realIp) return realIp;

  const xff = req.headers.get("x-forwarded-for");
  if (xff) {
    const parts = xff.split(",");
    for (let i = parts.length - 1; i >= 0; i -= 1) {
      const candidate = extractValidIp(parts[i]);
      if (candidate) return candidate;
    }
  }

  return "unknown";
}

/**
 * Streaming JSON body reader that enforces a strict byte cap even when
 * `Transfer-Encoding: chunked` omits the `Content-Length` header.
 */
export async function readJsonWithLimit<T = unknown>(
  req: Request,
  maxBytes: number
): Promise<
  | { ok: true; data: T }
  | { ok: false; status: 400 | 413; error: string }
> {
  const declaredLen = Number(req.headers.get("content-length") || 0);
  if (Number.isFinite(declaredLen) && declaredLen > maxBytes) {
    return { ok: false, status: 413, error: "Request payload too large." };
  }

  if (!req.body) {
    return { ok: false, status: 400, error: "Empty request body." };
  }

  const reader = req.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;

  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (!value) continue;
      total += value.byteLength;
      if (total > maxBytes) {
        await reader.cancel().catch(() => {});
        return { ok: false, status: 413, error: "Request payload too large." };
      }
      chunks.push(value);
    }
  } catch {
    return { ok: false, status: 400, error: "Failed to read request body." };
  }

  const combined = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    combined.set(chunk, offset);
    offset += chunk.byteLength;
  }

  const text = new TextDecoder("utf-8").decode(combined);
  try {
    const data = JSON.parse(text) as T;
    return { ok: true, data };
  } catch {
    return { ok: false, status: 400, error: "Invalid JSON payload." };
  }
}

/**
 * Defense-in-depth CSRF check for cookie-authenticated state-changing endpoints.
 * Blocks cross-site browser requests via Fetch Metadata (`Sec-Fetch-Site`) and `Origin`/`Referer`.
 */
export function isSameOriginRequest(req: Request): boolean {
  const fetchSite = (req.headers.get("sec-fetch-site") || "").trim().toLowerCase();
  if (fetchSite === "cross-site") {
    return false;
  }

  const allowedHosts = new Set<string>();
  try {
    allowedHosts.add(new URL(req.url).host.toLowerCase());
  } catch {
    // ignore malformed req.url
  }
  const hostHeader = (req.headers.get("host") || "").trim().toLowerCase();
  if (hostHeader) allowedHosts.add(hostHeader);
  const configuredAppUrl = process.env.NEXT_PUBLIC_APP_URL?.trim();
  if (configuredAppUrl) {
    try {
      allowedHosts.add(new URL(configuredAppUrl).host.toLowerCase());
    } catch {
      // ignore invalid env URL
    }
  }

  const origin = req.headers.get("origin")?.trim();
  if (origin && origin !== "null") {
    try {
      const originHost = new URL(origin).host.toLowerCase();
      return allowedHosts.has(originHost);
    } catch {
      return false;
    }
  }

  const referer = req.headers.get("referer")?.trim();
  if (referer) {
    try {
      const refHost = new URL(referer).host.toLowerCase();
      return allowedHosts.has(refHost);
    } catch {
      return false;
    }
  }

  // If origin === "null" (e.g. sandboxed iframe / opaque origin), reject
  if (origin === "null") {
    return false;
  }

  return true;
}

export function checkRateLimit(params: {
  key: string;
  limit: number;
  windowMs: number;
}): {
  allowed: boolean;
  remaining: number;
  retryAfterSeconds: number;
} {
  const now = Date.now();
  pruneExpiredBuckets(now);

  const existing = rateLimitStore.get(params.key);
  if (!existing || existing.resetAt <= now) {
    rateLimitStore.set(params.key, {
      count: 1,
      resetAt: now + params.windowMs,
    });
    return {
      allowed: true,
      remaining: Math.max(0, params.limit - 1),
      retryAfterSeconds: 0,
    };
  }

  if (existing.count >= params.limit) {
    return {
      allowed: false,
      remaining: 0,
      retryAfterSeconds: Math.max(1, Math.ceil((existing.resetAt - now) / 1000)),
    };
  }

  existing.count += 1;
  return {
    allowed: true,
    remaining: Math.max(0, params.limit - existing.count),
    retryAfterSeconds: 0,
  };
}

const FORBIDDEN_KEYS = new Set(["__proto__", "constructor", "prototype"]);

/**
 * Strips prototype-pollution & MongoDB operator keys and caps entry count/lengths.
 */
export function sanitizeStringMap(
  input: unknown,
  options?: { maxEntries?: number; maxKeyLength?: number; maxValueLength?: number }
): Record<string, string> {
  const maxEntries = options?.maxEntries ?? 120;
  const maxKeyLength = options?.maxKeyLength ?? 120;
  const maxValueLength = options?.maxValueLength ?? 2000;

  if (!input || typeof input !== "object" || Array.isArray(input)) {
    return {};
  }

  const out: Record<string, string> = {};
  let count = 0;
  for (const [rawKey, rawVal] of Object.entries(input as Record<string, unknown>)) {
    if (count >= maxEntries) break;
    if (
      !rawKey ||
      rawKey.length > maxKeyLength ||
      FORBIDDEN_KEYS.has(rawKey) ||
      rawKey.startsWith("$")
    ) {
      continue;
    }
    if (typeof rawVal !== "string") continue;
    // Allow slightly larger value only for valid data:image URLs (up to 4 MB), otherwise cap text
    const limit = rawVal.startsWith("data:image/") ? 4 * 1024 * 1024 : maxValueLength;
    out[rawKey] = rawVal.slice(0, limit);
    count += 1;
  }
  return out;
}

export function sanitizeStyleOverrides(
  input: unknown
): Record<
  string,
  {
    fontFamily?: string;
    color?: string;
    fontSizeScale?: number;
    bold?: boolean;
    italic?: boolean;
    align?: "left" | "center" | "right";
  }
> {
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    return {};
  }

  const out: Record<
    string,
    {
      fontFamily?: string;
      color?: string;
      fontSizeScale?: number;
      bold?: boolean;
      italic?: boolean;
      align?: "left" | "center" | "right";
    }
  > = {};

  let count = 0;
  for (const [rawKey, rawVal] of Object.entries(input as Record<string, unknown>)) {
    if (count >= 120) break;
    if (
      !rawKey ||
      rawKey.length > 120 ||
      FORBIDDEN_KEYS.has(rawKey) ||
      rawKey.startsWith("$")
    ) {
      continue;
    }
    if (!rawVal || typeof rawVal !== "object" || Array.isArray(rawVal)) continue;

    const v = rawVal as Record<string, unknown>;
    const clean: {
      fontFamily?: string;
      color?: string;
      fontSizeScale?: number;
      bold?: boolean;
      italic?: boolean;
      align?: "left" | "center" | "right";
    } = {};

    if (typeof v.fontFamily === "string" && v.fontFamily.trim()) {
      clean.fontFamily = v.fontFamily.trim().replace(/[^a-zA-Z0-9 _-]/g, "").slice(0, 64);
    }
    if (typeof v.color === "string" && /^(#[0-9a-fA-F]{3,8}|rgba?\([\d.,\s]+\))$/.test(v.color.trim())) {
      clean.color = v.color.trim().slice(0, 40);
    }
    if (typeof v.fontSizeScale === "number" && Number.isFinite(v.fontSizeScale)) {
      clean.fontSizeScale = Math.min(3, Math.max(0.4, v.fontSizeScale));
    }
    if (typeof v.bold === "boolean") {
      clean.bold = v.bold;
    }
    if (typeof v.italic === "boolean") {
      clean.italic = v.italic;
    }
    if (v.align === "left" || v.align === "center" || v.align === "right") {
      clean.align = v.align;
    }

    if (Object.keys(clean).length > 0) {
      out[rawKey] = clean;
      count += 1;
    }
  }
  return out;
}

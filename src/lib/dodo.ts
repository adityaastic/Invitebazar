import fs from "node:fs";
import path from "node:path";
import DodoPayments from "dodopayments";
import { connectToDatabase } from "@/lib/mongodb";
import { CouponModel } from "@/models";

export type DodoEnvironment = "live_mode" | "test_mode";

export function getDodoEnvironment(): DodoEnvironment {
  return process.env.DODO_PAYMENTS_ENVIRONMENT === "live_mode"
    ? "live_mode"
    : "test_mode";
}

export function isDodoConfigured(): boolean {
  return Boolean(process.env.DODO_PAYMENTS_API_KEY?.trim());
}

export function getDodoClient(): DodoPayments {
  const apiKey = process.env.DODO_PAYMENTS_API_KEY?.trim();
  if (!apiKey) {
    throw new Error(
      "DODO_PAYMENTS_API_KEY is not configured. Add it to your environment variables."
    );
  }
  return new DodoPayments({
    bearerToken: apiKey,
    webhookKey: process.env.DODO_PAYMENTS_WEBHOOK_KEY?.trim() || undefined,
    environment: getDodoEnvironment(),
  });
}

export function getAppBaseUrl(request?: Request): string {
  const configured = process.env.NEXT_PUBLIC_APP_URL?.trim();
  if (configured) {
    return configured.replace(/\/+$/, "");
  }
  const vercelHost = process.env.VERCEL_URL?.trim().toLowerCase().replace(/^https?:\/\//, "").replace(/\/.*$/, "");
  if (request) {
    try {
      const url = new URL(request.url);
      const hostname = url.hostname.toLowerCase();
      const isLocalDev =
        process.env.NODE_ENV !== "production" &&
        (hostname === "localhost" || hostname === "127.0.0.1");
      const isTrustedHost =
        isLocalDev ||
        hostname === "invitebazar.in" ||
        hostname === "www.invitebazar.in" ||
        Boolean(vercelHost && hostname === vercelHost);
      if (isTrustedHost && (url.protocol === "https:" || (isLocalDev && url.protocol === "http:"))) {
        return `${url.protocol}//${url.host}`;
      }
    } catch {
      // fall through to canonical production origin
    }
  }
  return "https://invitebazar.in";
}

/**
 * Server-side coupon calculation so prices are NEVER trusted from the browser.
 */
export function computeServerCouponDiscount(
  subtotalInr: number,
  rawCouponCode?: string
): {
  valid: boolean;
  code?: string;
  discountInr: number;
  finalAmountInr: number;
} {
  const code = (rawCouponCode || "").trim().toUpperCase();
  if (!code) {
    return { valid: false, discountInr: 0, finalAmountInr: subtotalInr };
  }

  let discountInr = 0;
  let valid = false;

  if (code === "WELCOME50" || code === "HALF50") {
    discountInr = Math.round(subtotalInr * 0.5);
    valid = true;
  } else if (code === "INVITE20" || code === "SAVE20") {
    discountInr = Math.round(subtotalInr * 0.2);
    valid = true;
  } else if (code === "FLAT100") {
    discountInr = Math.min(subtotalInr, 100);
    valid = true;
  } else if (
    code === "FREE100" &&
    process.env.NODE_ENV !== "production" &&
    getDodoEnvironment() !== "live_mode"
  ) {
    discountInr = subtotalInr;
    valid = true;
  }

  const finalAmountInr = Math.max(0, subtotalInr - discountInr);
  return {
    valid,
    code: valid ? code : undefined,
    discountInr: valid ? discountInr : 0,
    finalAmountInr,
  };
}

/**
 * MongoDB-backed coupon calculation (checks dynamic `coupons` collection first,
 * falling back to built-in default codes if DB is unavailable or coupon isn't in DB).
 */
export async function computeServerCouponDiscountDb(
  subtotalInr: number,
  rawCouponCode?: string
): Promise<{
  valid: boolean;
  code?: string;
  discountType?: "percentage" | "flat";
  discountValue?: number;
  discountInr: number;
  finalAmountInr: number;
  error?: string;
}> {
  const code = (rawCouponCode || "").trim().toUpperCase();
  if (!code) {
    return { valid: false, discountInr: 0, finalAmountInr: subtotalInr };
  }

  try {
    const conn = await connectToDatabase();
    if (conn) {
      const coupon = await CouponModel.findOne({ code }).lean();
      if (coupon) {
        if (!coupon.active) {
          return {
            valid: false,
            discountInr: 0,
            finalAmountInr: subtotalInr,
            error: "This coupon code is no longer active.",
          };
        }
        if (coupon.expiresAt && new Date(coupon.expiresAt).getTime() < Date.now()) {
          return {
            valid: false,
            discountInr: 0,
            finalAmountInr: subtotalInr,
            error: "This coupon code has expired.",
          };
        }
        if (coupon.maxUses && coupon.usedCount >= coupon.maxUses) {
          return {
            valid: false,
            discountInr: 0,
            finalAmountInr: subtotalInr,
            error: "This coupon has reached its usage limit.",
          };
        }
        if (coupon.minOrderInr && subtotalInr < coupon.minOrderInr) {
          return {
            valid: false,
            discountInr: 0,
            finalAmountInr: subtotalInr,
            error: `Minimum order of ₹${coupon.minOrderInr} required for this coupon.`,
          };
        }

        const discountInr =
          coupon.type === "percentage"
            ? Math.round((subtotalInr * Math.min(100, coupon.value)) / 100)
            : Math.min(subtotalInr, coupon.value);
        const finalAmountInr = Math.max(0, subtotalInr - discountInr);

        return {
          valid: true,
          code: coupon.code,
          discountType: coupon.type,
          discountValue: coupon.value,
          discountInr,
          finalAmountInr,
        };
      }
    }
  } catch (err) {
    console.warn("[dodo] MongoDB coupon lookup fallback:", err);
  }

  const fallback = computeServerCouponDiscount(subtotalInr, code);
  return {
    ...fallback,
    error: fallback.valid ? undefined : "Invalid or expired coupon code.",
  };
}

interface ResolvedDodoProduct {
  productId: string;
  usePayWhatYouWantAmount: boolean;
}

const PRODUCT_CACHE_FILE = path.join(
  process.cwd(),
  "storage",
  "dodo-products-cache.json"
);

// Per-environment in-memory cache of fixed-price INR products (keyed by minor unit paise)
let cachedProducts: {
  env: DodoEnvironment;
  fetchedAt: number;
  byExactPaise: Map<number, string>;
} | null = null;

// Deduplicate concurrent creations & product catalog syncs
const inflightCreates = new Map<string, Promise<string>>();
let inflightProductSync: Promise<Map<number, string>> | null = null;

function readDiskProductCache(env: DodoEnvironment): Record<string, string> {
  try {
    if (!fs.existsSync(PRODUCT_CACHE_FILE)) return {};
    const parsed = JSON.parse(fs.readFileSync(PRODUCT_CACHE_FILE, "utf8")) as Record<
      string,
      Record<string, string>
    >;
    return parsed[env] && typeof parsed[env] === "object" ? parsed[env] : {};
  } catch {
    return {};
  }
}

function writeDiskProductCache(
  env: DodoEnvironment,
  byExactPaise: Map<number, string>
): void {
  try {
    fs.mkdirSync(path.dirname(PRODUCT_CACHE_FILE), { recursive: true });
    let all: Record<string, Record<string, string>> = {};
    if (fs.existsSync(PRODUCT_CACHE_FILE)) {
      try {
        all = JSON.parse(fs.readFileSync(PRODUCT_CACHE_FILE, "utf8"));
      } catch {
        all = {};
      }
    }
    const envObj: Record<string, string> = {};
    for (const [paise, productId] of byExactPaise.entries()) {
      envObj[String(paise)] = productId;
    }
    all[env] = envObj;
    const tmp = `${PRODUCT_CACHE_FILE}.${process.pid}.${Date.now()}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(all, null, 2), "utf8");
    fs.renameSync(tmp, PRODUCT_CACHE_FILE);
  } catch (err) {
    console.warn("[dodo] Failed to persist product cache:", err);
  }
}

function parseEnvProductMap(): Record<string, string> {
  const raw = process.env.DODO_PRODUCT_ID_MAP?.trim();
  if (!raw) return {};
  try {
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === "object") {
      return parsed as Record<string, string>;
    }
  } catch (err) {
    console.warn("[dodo] Invalid DODO_PRODUCT_ID_MAP JSON:", err);
  }
  return {};
}

async function syncProductsFromDodo(
  client: DodoPayments,
  env: DodoEnvironment
): Promise<Map<number, string>> {
  const now = Date.now();
  if (
    cachedProducts &&
    cachedProducts.env === env &&
    now - cachedProducts.fetchedAt < 600_000
  ) {
    return cachedProducts.byExactPaise;
  }

  if (inflightProductSync) {
    return inflightProductSync;
  }

  inflightProductSync = (async () => {
    const byExactPaise = new Map<number, string>();

    // Hydrate known disk mappings first
    const disk = readDiskProductCache(env);
    for (const [k, v] of Object.entries(disk)) {
      const n = Number(k);
      if (Number.isFinite(n) && n > 0 && typeof v === "string" && v) {
        byExactPaise.set(n, v);
      }
    }

    // Refresh from live/test Dodo account so existing products are always reused
    for await (const prod of client.products.list()) {
      const currency = String(prod.currency || "").toUpperCase();
      if (currency !== "INR") continue;
      if (prod.is_recurring) continue;
      const pDetail = prod.price_detail as
        | { pay_what_you_want?: boolean }
        | undefined;
      if (pDetail?.pay_what_you_want) continue;

      if (typeof prod.price === "number" && prod.price > 0) {
        byExactPaise.set(prod.price, prod.product_id);
      }
    }

    cachedProducts = { env, fetchedAt: Date.now(), byExactPaise };
    writeDiskProductCache(env, byExactPaise);
    return byExactPaise;
  })().finally(() => {
    inflightProductSync = null;
  });

  return inflightProductSync;
}

/**
 * Resolves a fixed-price INR Dodo Payments `product_id` for any server-calculated price
 * (including dynamically updated Admin Panel prices or discounted coupon totals).
 *
 * Resolution order:
 *   1. Explicit `DODO_PRODUCT_ID_MAP` env JSON override (optional)
 *   2. Exact-price INR one-time product already in Dodo Payments (cached in memory + disk)
 *   3. Auto-creates a fixed-price INR `digital_products` item in Dodo Payments on demand
 *      so new Admin Panel prices & discounts work automatically with locked checkout amounts.
 */
export async function resolveDodoProductForPrice(params: {
  client: DodoPayments;
  amountInr: number;
  itemSlug?: string;
}): Promise<ResolvedDodoProduct> {
  const { client, amountInr, itemSlug } = params;
  const amountPaise = Math.round(amountInr * 100);
  if (!Number.isFinite(amountPaise) || amountPaise <= 0) {
    throw new Error(`Invalid checkout amount: ₹${amountInr}`);
  }

  // 1. Optional explicit env override
  const envMap = parseEnvProductMap();
  if (itemSlug && envMap[itemSlug]) {
    return { productId: envMap[itemSlug], usePayWhatYouWantAmount: false };
  }
  if (envMap[String(amountInr)]) {
    return {
      productId: envMap[String(amountInr)],
      usePayWhatYouWantAmount: false,
    };
  }

  // 2. Check existing INR products in Dodo account
  const env = getDodoEnvironment();
  const byExactPaise = await syncProductsFromDodo(client, env);
  const existing = byExactPaise.get(amountPaise);
  if (existing) {
    return { productId: existing, usePayWhatYouWantAmount: false };
  }

  // 3. Auto-create a locked fixed-price INR digital product on demand (deduplicated)
  const inflightKey = `${env}:${amountPaise}`;
  let pending = inflightCreates.get(inflightKey);
  if (!pending) {
    pending = (async () => {
      const created = await client.products.create({
        name: `InviteBazar HD Video Invitation (₹${amountInr})`,
        description:
          "Full HD 1080p watermark-free customized video invitation with instant download & WhatsApp support.",
        tax_category: "digital_products",
        price: {
          type: "one_time_price",
          currency: "INR",
          price: amountPaise,
          discount: 0,
          purchasing_power_parity: false,
          tax_inclusive: true,
        },
        metadata: {
          brand: "InviteBazar",
          tier_inr: String(amountInr),
          auto_managed: "true",
        },
      });
      byExactPaise.set(amountPaise, created.product_id);
      if (cachedProducts && cachedProducts.env === env) {
        cachedProducts.byExactPaise.set(amountPaise, created.product_id);
      }
      writeDiskProductCache(env, byExactPaise);
      return created.product_id;
    })().finally(() => {
      inflightCreates.delete(inflightKey);
    });
    inflightCreates.set(inflightKey, pending);
  }

  const productId = await pending;
  return { productId, usePayWhatYouWantAmount: false };
}

import DodoPayments from "dodopayments";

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
  if (request) {
    const url = new URL(request.url);
    return `${url.protocol}//${url.host}`;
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
  } else if (code === "FREE100") {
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

interface ResolvedDodoProduct {
  productId: string;
  usePayWhatYouWantAmount: boolean;
}

// Short-lived in-memory cache of Dodo products by INR minor unit (paise)
let cachedProducts: {
  fetchedAt: number;
  byExactPaise: Map<number, string>;
  pwywProductId?: string;
} | null = null;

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

/**
 * Resolves a Dodo Payments `product_id` for a server-calculated INR amount (in whole rupees).
 * Priority:
 *   1. Explicit `DODO_PRODUCT_ID_MAP` env JSON by slug or exact INR amount (e.g. "449")
 *   2. Exact-price INR one-time product already created in Dodo Payments account
 *   3. `DODO_DEFAULT_PRODUCT_ID` env var (pay-what-you-want product where server passes `amount` in paise)
 */
export async function resolveDodoProductForPrice(params: {
  client: DodoPayments;
  amountInr: number;
  itemSlug?: string;
}): Promise<ResolvedDodoProduct> {
  const { client, amountInr, itemSlug } = params;
  const amountPaise = Math.round(amountInr * 100);

  // 1. Explicit allowlist map in env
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

  // 2. Inspect products in Dodo account (cached for 60s)
  const now = Date.now();
  if (!cachedProducts || now - cachedProducts.fetchedAt > 60_000) {
    const byExactPaise = new Map<number, string>();
    let pwywProductId: string | undefined;

    for await (const prod of client.products.list()) {
      const currency = String(prod.currency || "").toUpperCase();
      if (currency !== "INR") continue;
      if (prod.is_recurring) continue;

      if (typeof prod.price === "number" && prod.price > 0) {
        if (!byExactPaise.has(prod.price)) {
          byExactPaise.set(prod.price, prod.product_id);
        }
      }
      const pDetail = prod.price_detail as
        | { pay_what_you_want?: boolean }
        | undefined;
      if (pDetail?.pay_what_you_want && !pwywProductId) {
        pwywProductId = prod.product_id;
      }
    }

    cachedProducts = { fetchedAt: now, byExactPaise, pwywProductId };
  }

  const exactMatch = cachedProducts.byExactPaise.get(amountPaise);
  if (exactMatch) {
    return { productId: exactMatch, usePayWhatYouWantAmount: false };
  }

  // 3. Explicit pay-what-you-want default product
  const defaultProdId =
    process.env.DODO_DEFAULT_PRODUCT_ID?.trim() || cachedProducts.pwywProductId;
  if (defaultProdId) {
    return { productId: defaultProdId, usePayWhatYouWantAmount: true };
  }

  throw new Error(
    `No Dodo Payments product found for ₹${amountInr} INR (${getDodoEnvironment()}). ` +
      `Create products in your Dodo Dashboard or run \`node scripts/setup-dodo-products.mjs --apply\`, ` +
      `or set DODO_PRODUCT_ID_MAP / DODO_DEFAULT_PRODUCT_ID in your environment variables.`
  );
}

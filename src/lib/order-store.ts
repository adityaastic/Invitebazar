import fs from "node:fs";
import path from "node:path";

export type ServerOrderStatus =
  | "pending"
  | "paid"
  | "failed"
  | "cancelled"
  | "refunded";

export interface ServerOrderRecord {
  orderId: string;
  itemType: "template" | "bundle";
  templateId: string;
  templateSlug: string;
  templateTitle: string;
  thumbnailUrl: string;
  s3VideoUrl: string;
  exportFormat: "video" | "png";
  currency: "INR";
  subtotalInr: number;
  discountInr: number;
  amountInr: number;
  couponCode?: string;
  customer: {
    firstName: string;
    lastName: string;
    email: string;
    phone: string;
  };
  customization: Record<string, string>;
  styleOverrides?: Record<
    string,
    { fontFamily?: string; color?: string; fontSizeScale?: number }
  >;
  status: ServerOrderStatus;
  dodoSessionId?: string;
  dodoPaymentId?: string;
  dodoCustomerId?: string;
  dodoProductId?: string;
  exportedVideoUrl?: string;
  createdAt: string;
  updatedAt: string;
  paidAt?: string;
}

interface StoreFileShape {
  orders: Record<string, ServerOrderRecord>;
  processedWebhookIds: Record<string, string>;
}

const ORDERS_FILE = path.join(process.cwd(), "storage", "orders.json");

function ensureStoreLoaded(): StoreFileShape {
  try {
    if (fs.existsSync(ORDERS_FILE)) {
      const raw = fs.readFileSync(ORDERS_FILE, "utf8");
      const parsed = JSON.parse(raw) as Partial<StoreFileShape>;
      return {
        orders: parsed.orders && typeof parsed.orders === "object" ? parsed.orders : {},
        processedWebhookIds:
          parsed.processedWebhookIds && typeof parsed.processedWebhookIds === "object"
            ? parsed.processedWebhookIds
            : {},
      };
    }
  } catch (err) {
    console.error("[order-store] Failed to read orders.json:", err);
  }
  return { orders: {}, processedWebhookIds: {} };
}

function persistStore(store: StoreFileShape): void {
  fs.mkdirSync(path.dirname(ORDERS_FILE), { recursive: true });
  const tmp = `${ORDERS_FILE}.${process.pid}.${Date.now()}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(store, null, 2), "utf8");
  fs.renameSync(tmp, ORDERS_FILE);
}

export function createServerOrder(
  record: Omit<ServerOrderRecord, "createdAt" | "updatedAt">
): ServerOrderRecord {
  const store = ensureStoreLoaded();
  const now = new Date().toISOString();
  const full: ServerOrderRecord = {
    ...record,
    createdAt: now,
    updatedAt: now,
  };
  store.orders[full.orderId] = full;
  persistStore(store);
  return full;
}

export function getServerOrder(orderId: string): ServerOrderRecord | null {
  if (!orderId) return null;
  const store = ensureStoreLoaded();
  return store.orders[orderId] ?? null;
}

export function findServerOrderBySessionOrPayment(params: {
  sessionId?: string | null;
  paymentId?: string | null;
}): ServerOrderRecord | null {
  const store = ensureStoreLoaded();
  const all = Object.values(store.orders);
  if (params.paymentId) {
    const byPay = all.find((o) => o.dodoPaymentId === params.paymentId);
    if (byPay) return byPay;
  }
  if (params.sessionId) {
    const bySession = all.find((o) => o.dodoSessionId === params.sessionId);
    if (bySession) return bySession;
  }
  return null;
}

export function updateServerOrder(
  orderId: string,
  patch: Partial<ServerOrderRecord>
): ServerOrderRecord | null {
  const store = ensureStoreLoaded();
  const existing = store.orders[orderId];
  if (!existing) return null;
  const updated: ServerOrderRecord = {
    ...existing,
    ...patch,
    orderId: existing.orderId,
    updatedAt: new Date().toISOString(),
  };
  store.orders[orderId] = updated;
  persistStore(store);
  return updated;
}

/**
 * Claims a webhook-id atomically in storage for idempotent processing.
 * Returns true if newly claimed, false if already processed.
 */
export function claimWebhookAndUpdateOrder(
  webhookId: string,
  eventType: string,
  updater: (store: StoreFileShape) => void
): { duplicate: boolean } {
  const store = ensureStoreLoaded();
  if (webhookId && store.processedWebhookIds[webhookId]) {
    return { duplicate: true };
  }
  updater(store);
  if (webhookId) {
    store.processedWebhookIds[webhookId] = `${eventType}@${new Date().toISOString()}`;
  }
  persistStore(store);
  return { duplicate: false };
}

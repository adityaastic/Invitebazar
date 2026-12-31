import fs from "node:fs";
import path from "node:path";
import { connectToDatabase } from "@/lib/mongodb";
import { OrderModel, WebhookEventModel, type IOrderDoc } from "@/models";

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

function docToRecord(doc: IOrderDoc | Record<string, unknown>): ServerOrderRecord {
  const d = doc as Record<string, unknown>;
  const toIso = (val: unknown): string | undefined => {
    if (!val) return undefined;
    if (val instanceof Date) return val.toISOString();
    return String(val);
  };
  const cust = (d.customer as Record<string, string>) || {};
  return {
    orderId: String(d.orderId || ""),
    itemType: d.itemType === "bundle" ? "bundle" : "template",
    templateId: String(d.templateId || ""),
    templateSlug: String(d.templateSlug || ""),
    templateTitle: String(d.templateTitle || ""),
    thumbnailUrl: String(d.thumbnailUrl || ""),
    s3VideoUrl: String(d.s3VideoUrl || ""),
    exportFormat: d.exportFormat === "png" ? "png" : "video",
    currency: "INR",
    subtotalInr: Number(d.subtotalInr || 0),
    discountInr: Number(d.discountInr || 0),
    amountInr: Number(d.amountInr || 0),
    couponCode: d.couponCode ? String(d.couponCode) : undefined,
    customer: {
      firstName: cust.firstName || "",
      lastName: cust.lastName || "",
      email: cust.email || "",
      phone: cust.phone || "",
    },
    customization: (d.customization as Record<string, string>) || {},
    styleOverrides:
      (d.styleOverrides as ServerOrderRecord["styleOverrides"]) || undefined,
    status: (d.status as ServerOrderStatus) || "pending",
    dodoSessionId: d.dodoSessionId ? String(d.dodoSessionId) : undefined,
    dodoPaymentId: d.dodoPaymentId ? String(d.dodoPaymentId) : undefined,
    dodoCustomerId: d.dodoCustomerId ? String(d.dodoCustomerId) : undefined,
    dodoProductId: d.dodoProductId ? String(d.dodoProductId) : undefined,
    exportedVideoUrl: d.exportedVideoUrl ? String(d.exportedVideoUrl) : undefined,
    createdAt: toIso(d.createdAt) || new Date().toISOString(),
    updatedAt: toIso(d.updatedAt) || new Date().toISOString(),
    paidAt: toIso(d.paidAt),
  };
}

function ensureDiskStoreLoaded(): StoreFileShape {
  try {
    if (fs.existsSync(ORDERS_FILE)) {
      const raw = fs.readFileSync(ORDERS_FILE, "utf8");
      const parsed = JSON.parse(raw) as Partial<StoreFileShape>;
      return {
        orders:
          parsed.orders && typeof parsed.orders === "object" ? parsed.orders : {},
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

function persistDiskStore(store: StoreFileShape): void {
  fs.mkdirSync(path.dirname(ORDERS_FILE), { recursive: true });
  const tmp = `${ORDERS_FILE}.${process.pid}.${Date.now()}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(store, null, 2), "utf8");
  fs.renameSync(tmp, ORDERS_FILE);
}

export async function createServerOrder(
  record: Omit<ServerOrderRecord, "createdAt" | "updatedAt">
): Promise<ServerOrderRecord> {
  try {
    const conn = await connectToDatabase();
    if (conn) {
      const created = await OrderModel.create({
        ...record,
        customer: {
          ...record.customer,
          email: record.customer.email.trim().toLowerCase(),
        },
        paidAt: record.paidAt ? new Date(record.paidAt) : undefined,
      });
      return docToRecord(created.toObject());
    }
  } catch (err) {
    console.error("[order-store] MongoDB createServerOrder fallback:", err);
  }

  const store = ensureDiskStoreLoaded();
  const now = new Date().toISOString();
  const full: ServerOrderRecord = {
    ...record,
    createdAt: now,
    updatedAt: now,
  };
  store.orders[full.orderId] = full;
  persistDiskStore(store);
  return full;
}

export async function getServerOrder(
  orderId: string
): Promise<ServerOrderRecord | null> {
  if (!orderId) return null;

  try {
    const conn = await connectToDatabase();
    if (conn) {
      const doc = await OrderModel.findOne({ orderId }).lean();
      return doc ? docToRecord(doc) : null;
    }
  } catch (err) {
    console.error("[order-store] MongoDB getServerOrder fallback:", err);
  }

  const store = ensureDiskStoreLoaded();
  return store.orders[orderId] ?? null;
}

export async function findServerOrderBySessionOrPayment(params: {
  sessionId?: string | null;
  paymentId?: string | null;
}): Promise<ServerOrderRecord | null> {
  try {
    const conn = await connectToDatabase();
    if (conn) {
      if (params.paymentId) {
        const byPay = await OrderModel.findOne({
          dodoPaymentId: params.paymentId,
        }).lean();
        if (byPay) return docToRecord(byPay);
      }
      if (params.sessionId) {
        const bySession = await OrderModel.findOne({
          dodoSessionId: params.sessionId,
        }).lean();
        if (bySession) return docToRecord(bySession);
      }
      return null;
    }
  } catch (err) {
    console.error("[order-store] MongoDB findServerOrder fallback:", err);
  }

  const store = ensureDiskStoreLoaded();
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

export async function updateServerOrder(
  orderId: string,
  patch: Partial<ServerOrderRecord>
): Promise<ServerOrderRecord | null> {
  if (!orderId) return null;

  try {
    const conn = await connectToDatabase();
    if (conn) {
      const safePatch: Record<string, unknown> = { ...patch };
      delete safePatch.orderId;
      delete safePatch.createdAt;
      if (typeof safePatch.paidAt === "string") {
        safePatch.paidAt = new Date(safePatch.paidAt);
      }
      const doc = await OrderModel.findOneAndUpdate(
        { orderId },
        { $set: safePatch },
        { new: true }
      ).lean();
      return doc ? docToRecord(doc) : null;
    }
  } catch (err) {
    console.error("[order-store] MongoDB updateServerOrder fallback:", err);
  }

  const store = ensureDiskStoreLoaded();
  const existing = store.orders[orderId];
  if (!existing) return null;
  const updated: ServerOrderRecord = {
    ...existing,
    ...patch,
    orderId: existing.orderId,
    updatedAt: new Date().toISOString(),
  };
  store.orders[orderId] = updated;
  persistDiskStore(store);
  return updated;
}

/**
 * Atomically transitions an order to "paid" only if it is not already paid.
 * Returns `transitionedToPaid: true` for the single caller that performed the transition
 * (preventing double-counting coupon usage between webhook & verify endpoints).
 */
export async function markServerOrderPaid(
  orderId: string,
  patch: {
    paidAt?: string;
    dodoPaymentId?: string;
    dodoCustomerId?: string;
  }
): Promise<{ order: ServerOrderRecord | null; transitionedToPaid: boolean }> {
  if (!orderId) return { order: null, transitionedToPaid: false };

  const paidAtIso = patch.paidAt || new Date().toISOString();

  try {
    const conn = await connectToDatabase();
    if (conn) {
      const setFields: Record<string, unknown> = {
        status: "paid",
        paidAt: new Date(paidAtIso),
      };
      if (patch.dodoPaymentId) setFields.dodoPaymentId = patch.dodoPaymentId;
      if (patch.dodoCustomerId) setFields.dodoCustomerId = patch.dodoCustomerId;

      const updated = await OrderModel.findOneAndUpdate(
        { orderId, status: { $ne: "paid" } },
        { $set: setFields },
        { new: true }
      ).lean();

      if (updated) {
        return { order: docToRecord(updated), transitionedToPaid: true };
      }

      const existing = await OrderModel.findOne({ orderId }).lean();
      return {
        order: existing ? docToRecord(existing) : null,
        transitionedToPaid: false,
      };
    }
  } catch (err) {
    console.error("[order-store] MongoDB markServerOrderPaid fallback:", err);
  }

  const store = ensureDiskStoreLoaded();
  const existing = store.orders[orderId];
  if (!existing) return { order: null, transitionedToPaid: false };
  if (existing.status === "paid") {
    return { order: existing, transitionedToPaid: false };
  }
  const updated: ServerOrderRecord = {
    ...existing,
    status: "paid",
    paidAt: existing.paidAt || paidAtIso,
    ...(patch.dodoPaymentId ? { dodoPaymentId: patch.dodoPaymentId } : {}),
    ...(patch.dodoCustomerId ? { dodoCustomerId: patch.dodoCustomerId } : {}),
    updatedAt: new Date().toISOString(),
  };
  store.orders[orderId] = updated;
  persistDiskStore(store);
  return { order: updated, transitionedToPaid: true };
}

export async function listServerOrdersByEmail(
  emailRaw: string
): Promise<ServerOrderRecord[]> {
  const email = String(emailRaw || "").trim().toLowerCase();
  if (!email) return [];

  try {
    const conn = await connectToDatabase();
    if (conn) {
      const docs = await OrderModel.find({
        "customer.email": email,
        status: "paid",
      })
        .sort({ createdAt: -1 })
        .limit(100)
        .lean();
      return docs.map((d) => docToRecord(d));
    }
  } catch (err) {
    console.error("[order-store] MongoDB listServerOrdersByEmail fallback:", err);
  }

  const store = ensureDiskStoreLoaded();
  return Object.values(store.orders)
    .filter((o) => o.customer.email.toLowerCase() === email && o.status === "paid")
    .sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1));
}

/**
 * Claims a webhook-id atomically in MongoDB (unique index) or disk fallback for idempotency.
 */
export async function claimWebhookEvent(
  webhookId: string,
  eventType: string
): Promise<{ duplicate: boolean }> {
  if (!webhookId) {
    return { duplicate: false };
  }

  try {
    const conn = await connectToDatabase();
    if (conn) {
      try {
        await WebhookEventModel.create({
          webhookId,
          eventType,
          processedAt: new Date(),
        });
        return { duplicate: false };
      } catch (err: unknown) {
        const mongoErr = err as { code?: number };
        if (mongoErr?.code === 11000) {
          return { duplicate: true };
        }
        throw err;
      }
    }
  } catch (err) {
    console.error("[order-store] MongoDB claimWebhookEvent fallback:", err);
  }

  const store = ensureDiskStoreLoaded();
  if (store.processedWebhookIds[webhookId]) {
    return { duplicate: true };
  }
  store.processedWebhookIds[webhookId] = `${eventType}@${new Date().toISOString()}`;
  persistDiskStore(store);
  return { duplicate: false };
}

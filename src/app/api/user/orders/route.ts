import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { SESSION_COOKIE_NAME, verifySessionToken } from "@/lib/auth";
import { listServerOrdersByEmail } from "@/lib/order-store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const cookieStore = await cookies();
    const user = verifySessionToken(
      cookieStore.get(SESSION_COOKIE_NAME)?.value
    );
    if (!user) {
      return NextResponse.json({ orders: [] }, { status: 401 });
    }

    const serverOrders = await listServerOrdersByEmail(user.email);
    const orders = serverOrders.map((o) => ({
      _id: o.orderId,
      orderSlug: o.orderId,
      itemType: o.itemType,
      templateId: o.templateId,
      templateSlug: o.templateSlug,
      templateTitle: o.templateTitle,
      thumbnailUrl: o.thumbnailUrl,
      s3VideoUrl: o.exportedVideoUrl || o.s3VideoUrl,
      amount: o.amountInr,
      subtotal: o.subtotalInr,
      discount: o.discountInr,
      couponCode: o.couponCode,
      customer: o.customer,
      customization: o.customization || {},
      styleOverrides: o.styleOverrides || {},
      status: "completed" as const,
      createdAt: o.paidAt || o.createdAt,
    }));

    return NextResponse.json({ orders });
  } catch (err) {
    console.error("[api/user/orders] GET error:", err);
    return NextResponse.json(
      { error: "Failed to load orders." },
      { status: 500 }
    );
  }
}

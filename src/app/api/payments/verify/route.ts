import { NextResponse } from "next/server";
import { getDodoClient, isDodoConfigured } from "@/lib/dodo";
import {
  findServerOrderBySessionOrPayment,
  getServerOrder,
  updateServerOrder,
} from "@/lib/order-store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Authoritative server-side payment verification.
 * Never trusts return_url query parameters (`status=succeeded`) as proof of payment —
 * reads verified webhook state in MongoDB/order-store, or verifies directly against Dodo API.
 */
export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const orderId = (searchParams.get("order_id") || "").trim();
  const paymentId = (searchParams.get("payment_id") || "").trim();

  let order =
    (orderId ? await getServerOrder(orderId) : null) ||
    (await findServerOrderBySessionOrPayment({ paymentId }));

  if (!order) {
    return NextResponse.json(
      { status: "not_found", error: "Order not found." },
      { status: 404 }
    );
  }

  // If webhook already confirmed payment or terminal status, return immediately.
  if (order.status === "paid" || order.status === "refunded") {
    return NextResponse.json({ status: order.status, order });
  }

  // Otherwise perform an authoritative server-side API read from Dodo Payments.
  if (isDodoConfigured()) {
    try {
      const client = getDodoClient();

      // 1. Check checkout session status if we have dodoSessionId
      if (order.dodoSessionId) {
        const sessionStatus = await client.checkoutSessions.retrieve(
          order.dodoSessionId
        );
        const payStatus = String(sessionStatus.payment_status || "").toLowerCase();
        const resolvedPayId = sessionStatus.payment_id || paymentId || undefined;

        if (payStatus === "succeeded") {
          order =
            (await updateServerOrder(order.orderId, {
              status: "paid",
              paidAt: new Date().toISOString(),
              ...(resolvedPayId ? { dodoPaymentId: resolvedPayId } : {}),
            })) || order;
        } else if (payStatus === "failed") {
          order =
            (await updateServerOrder(order.orderId, {
              status: "failed",
              ...(resolvedPayId ? { dodoPaymentId: resolvedPayId } : {}),
            })) || order;
        } else if (payStatus === "cancelled") {
          order =
            (await updateServerOrder(order.orderId, {
              status: "cancelled",
              ...(resolvedPayId ? { dodoPaymentId: resolvedPayId } : {}),
            })) || order;
        }
      } else if (paymentId) {
        // 2. Fallback: verify payment directly and check metadata.order_id match
        const payment = await client.payments.retrieve(paymentId);
        const metaOrderId = payment.metadata?.order_id;
        if (!metaOrderId || metaOrderId === order.orderId) {
          const payStatus = String(payment.status || "").toLowerCase();
          if (payStatus === "succeeded") {
            order =
              (await updateServerOrder(order.orderId, {
                status: "paid",
                paidAt: new Date().toISOString(),
                dodoPaymentId: payment.payment_id,
                dodoCustomerId: payment.customer?.customer_id,
              })) || order;
          } else if (payStatus === "failed") {
            order =
              (await updateServerOrder(order.orderId, {
                status: "failed",
                dodoPaymentId: payment.payment_id,
              })) || order;
          }
        }
      }
    } catch (err) {
      console.warn("[api/payments/verify] Dodo status lookup error:", err);
    }
  }

  return NextResponse.json({
    status: order.status,
    order,
  });
}

import { NextResponse } from "next/server";
import type DodoPayments from "dodopayments";
import { getDodoClient } from "@/lib/dodo";
import { connectToDatabase } from "@/lib/mongodb";
import { CouponModel } from "@/models";
import {
  claimWebhookEvent,
  findServerOrderBySessionOrPayment,
  getServerOrder,
  markServerOrderPaid,
  updateServerOrder,
} from "@/lib/order-store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const webhookKey = process.env.DODO_PAYMENTS_WEBHOOK_KEY?.trim();
  if (!webhookKey) {
    console.error("[api/webhook/dodo] DODO_PAYMENTS_WEBHOOK_KEY is not set.");
    return NextResponse.json(
      { error: "Webhook secret not configured." },
      { status: 500 }
    );
  }

  // Must verify on the exact raw bytes, never re-serialized JSON.
  const rawBody = await request.text();
  const webhookId = request.headers.get("webhook-id") ?? "";
  const webhookSignature = request.headers.get("webhook-signature") ?? "";
  const webhookTimestamp = request.headers.get("webhook-timestamp") ?? "";

  let event: DodoPayments.UnwrapWebhookEvent;
  try {
    const client = getDodoClient();
    event = client.webhooks.unwrap(rawBody, {
      headers: {
        "webhook-id": webhookId,
        "webhook-signature": webhookSignature,
        "webhook-timestamp": webhookTimestamp,
      },
    });
  } catch (err) {
    console.warn("[api/webhook/dodo] Invalid webhook signature:", err);
    return NextResponse.json({ error: "Invalid signature" }, { status: 401 });
  }

  try {
    const { duplicate } = await claimWebhookEvent(webhookId, event.type);
    if (duplicate) {
      return NextResponse.json({ received: true, duplicate: true });
    }

    const data = event.data as unknown as {
      payment_id?: string;
      total_amount?: number;
      currency?: string;
      customer?: { customer_id?: string };
      metadata?: Record<string, string>;
    };
    const orderId = data?.metadata?.order_id;
    const paymentId = data?.payment_id;
    const customerId = data?.customer?.customer_id;
    const paidAmountPaise = data?.total_amount;

    const targetOrder =
      (orderId ? await getServerOrder(orderId) : null) ||
      (paymentId
        ? await findServerOrderBySessionOrPayment({ paymentId })
        : null);

    if (!targetOrder) {
      console.log(
        `[api/webhook/dodo] Verified ${event.type} (no local order match for order_id=${orderId || "n/a"}, payment_id=${paymentId || "n/a"})`
      );
      return NextResponse.json({ received: true, duplicate: false });
    }

    const now = new Date().toISOString();
    switch (event.type) {
      case "payment.succeeded": {
        const expectedPaise = Math.round(targetOrder.amountInr * 100);
        const paidCurrency = String(data?.currency || "").toUpperCase();
        if (paidCurrency && paidCurrency !== "INR") {
          console.error(
            `[api/webhook/dodo] Currency mismatch for ${targetOrder.orderId}: received=${paidCurrency}, expected=INR`
          );
          break;
        }
        if (
          expectedPaise > 0 &&
          (typeof paidAmountPaise !== "number" ||
            !Number.isFinite(paidAmountPaise) ||
            paidAmountPaise < expectedPaise)
        ) {
          console.error(
            `[api/webhook/dodo] Payment amount mismatch for ${targetOrder.orderId}: received=${paidAmountPaise}, expected=${expectedPaise}`
          );
          break;
        }
        const { transitionedToPaid } = await markServerOrderPaid(targetOrder.orderId, {
          paidAt: targetOrder.paidAt || now,
          ...(paymentId ? { dodoPaymentId: paymentId } : {}),
          ...(customerId ? { dodoCustomerId: customerId } : {}),
        });
        if (transitionedToPaid && targetOrder.couponCode) {
          try {
            const conn = await connectToDatabase();
            if (conn) {
              await CouponModel.updateOne(
                { code: targetOrder.couponCode.toUpperCase() },
                { $inc: { usedCount: 1 } }
              );
            }
          } catch {
            // non-fatal coupon counter increment
          }
        }
        break;
      }

      case "payment.failed":
        if (targetOrder.status !== "paid") {
          await updateServerOrder(targetOrder.orderId, {
            status: "failed",
            ...(paymentId ? { dodoPaymentId: paymentId } : {}),
          });
        }
        break;

      case "payment.cancelled":
        if (targetOrder.status !== "paid") {
          await updateServerOrder(targetOrder.orderId, {
            status: "cancelled",
            ...(paymentId ? { dodoPaymentId: paymentId } : {}),
          });
        }
        break;

      case "refund.succeeded":
        await updateServerOrder(targetOrder.orderId, {
          status: "refunded",
        });
        break;

      default:
        break;
    }

    return NextResponse.json({ received: true, duplicate: false });
  } catch (err) {
    console.error("[api/webhook/dodo] Processing failed:", err);
    return NextResponse.json(
      { error: "Webhook processing failed" },
      { status: 500 }
    );
  }
}

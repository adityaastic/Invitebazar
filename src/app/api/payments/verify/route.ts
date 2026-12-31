import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import {
  createOrderAccessToken,
  getVerifiedSessionUser,
  SESSION_COOKIE_NAME,
  verifyOrderAccessToken,
} from "@/lib/auth";
import { getDodoClient, isDodoConfigured } from "@/lib/dodo";
import { connectToDatabase } from "@/lib/mongodb";
import {
  findServerOrderBySessionOrPayment,
  getServerOrder,
  markServerOrderPaid,
  updateServerOrder,
} from "@/lib/order-store";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";
import { CouponModel } from "@/models";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

async function incrementCouponUsageIfNeeded(couponCode?: string) {
  if (!couponCode) return;
  try {
    const conn = await connectToDatabase();
    if (conn) {
      await CouponModel.updateOne(
        { code: couponCode.toUpperCase() },
        { $inc: { usedCount: 1 } }
      );
    }
  } catch {
    // non-fatal coupon counter increment
  }
}

/**
 * Authoritative server-side payment verification.
 * Never trusts return_url query parameters (`status=succeeded`) as proof of payment —
 * reads verified webhook state in MongoDB/order-store, or verifies directly against Dodo API.
 */
export async function GET(request: Request) {
  const ip = getClientIp(request);
  const rl = checkRateLimit({
    key: `pay-verify:${ip}`,
    limit: 60,
    windowMs: 5 * 60 * 1000,
  });
  if (!rl.allowed) {
    return NextResponse.json(
      { error: "Too many verification requests. Please wait a moment." },
      { status: 429 }
    );
  }

  const { searchParams } = new URL(request.url);
  const orderId = (searchParams.get("order_id") || "").trim().slice(0, 64);
  const paymentId = (searchParams.get("payment_id") || "").trim().slice(0, 128);
  const tokenParam = (searchParams.get("token") || "").trim();

  let order =
    (orderId ? await getServerOrder(orderId) : null) ||
    (paymentId ? await findServerOrderBySessionOrPayment({ paymentId }) : null);

  if (!order) {
    return NextResponse.json(
      { status: "not_found", error: "Order not found." },
      { status: 404 }
    );
  }

  // Check authorization BEFORE exposing any order data or querying Dodo Payments API
  const cookieStore = await cookies();
  const sessionUser = await getVerifiedSessionUser(
    cookieStore.get(SESSION_COOKIE_NAME)?.value
  );
  const isOwnerSession = Boolean(
    sessionUser &&
      (sessionUser.role === "admin" ||
        sessionUser.email.toLowerCase() === order.customer.email.toLowerCase())
  );
  const hasValidOrderToken = verifyOrderAccessToken(tokenParam, order.orderId);
  if (!isOwnerSession && !hasValidOrderToken) {
    return NextResponse.json(
      { error: "Unauthorized to access this order." },
      { status: 403 }
    );
  }

  // If webhook already confirmed payment or terminal status, return immediately.
  if (order.status === "paid" || order.status === "refunded") {
    return NextResponse.json({
      status: order.status,
      order,
      orderToken: createOrderAccessToken(order.orderId),
      authorized: true,
    });
  }

  // Otherwise perform an authoritative server-side API read from Dodo Payments.
  if (isDodoConfigured()) {
    try {
      const client = getDodoClient();
      const expectedPaise = Math.round(order.amountInr * 100);

      // 1. Check checkout session status if we have dodoSessionId
      if (order.dodoSessionId) {
        const sessionStatus = await client.checkoutSessions.retrieve(
          order.dodoSessionId
        );
        const payStatus = String(sessionStatus.payment_status || "").toLowerCase();
        const resolvedPayId = sessionStatus.payment_id || undefined;

        if (payStatus === "succeeded") {
          let amountVerified = expectedPaise <= 0;
          if (resolvedPayId) {
            try {
              const payDetails = await client.payments.retrieve(resolvedPayId);
              const payRaw = payDetails as unknown as {
                total_amount?: number;
                currency?: string;
              };
              const paidAmt = payRaw.total_amount;
              const paidCurrency = String(payRaw.currency || "").toUpperCase();
              const currencyOk = !paidCurrency || paidCurrency === "INR";
              const amtOk =
                typeof paidAmt === "number" &&
                Number.isFinite(paidAmt) &&
                paidAmt >= expectedPaise;
              if (!currencyOk || !amtOk) {
                console.warn(
                  `[api/payments/verify] Payment verification mismatch for ${order.orderId}: paid=${paidAmt} ${paidCurrency}, expected=${expectedPaise} INR`
                );
                amountVerified = false;
              } else {
                amountVerified = true;
              }
            } catch (payErr) {
              console.warn(
                `[api/payments/verify] Could not verify payment details for ${order.orderId}:`,
                payErr
              );
              amountVerified = false;
            }
          }
          if (amountVerified) {
            const { order: paidOrder, transitionedToPaid } =
              await markServerOrderPaid(order.orderId, {
                paidAt: new Date().toISOString(),
                ...(resolvedPayId ? { dodoPaymentId: resolvedPayId } : {}),
              });
            if (paidOrder) order = paidOrder;
            if (transitionedToPaid) {
              await incrementCouponUsageIfNeeded(order.couponCode);
            }
          }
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
        // 2. Fallback: verify payment directly — strictly require metadata.order_id, currency INR, AND amount match
        const payment = await client.payments.retrieve(paymentId);
        const metaOrderId = payment.metadata?.order_id;
        const payRaw = payment as unknown as {
          total_amount?: number;
          currency?: string;
        };
        const paidAmt = payRaw.total_amount;
        const paidCurrency = String(payRaw.currency || "").toUpperCase();
        const currencyOk = !paidCurrency || paidCurrency === "INR";
        const amountOk =
          expectedPaise <= 0 ||
          (typeof paidAmt === "number" &&
            Number.isFinite(paidAmt) &&
            paidAmt >= expectedPaise);

        if (metaOrderId && metaOrderId === order.orderId && currencyOk && amountOk) {
          const payStatus = String(payment.status || "").toLowerCase();
          if (payStatus === "succeeded") {
            const { order: paidOrder, transitionedToPaid } =
              await markServerOrderPaid(order.orderId, {
                paidAt: new Date().toISOString(),
                dodoPaymentId: payment.payment_id,
                dodoCustomerId: payment.customer?.customer_id,
              });
            if (paidOrder) order = paidOrder;
            if (transitionedToPaid) {
              await incrementCouponUsageIfNeeded(order.couponCode);
            }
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
    orderToken: createOrderAccessToken(order.orderId),
    authorized: true,
  });
}

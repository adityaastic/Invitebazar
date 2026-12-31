"use client";

import React, { Suspense, useEffect, useState, useCallback, useRef } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import {
  CheckCircle2,
  Download,
  ArrowRight,
  Loader2,
  AlertCircle,
  RefreshCw,
} from "lucide-react";
import { useAppStore } from "@/lib/store";

interface VerifiedOrder {
  orderId: string;
  itemType: "template" | "bundle";
  templateId: string;
  templateSlug: string;
  templateTitle: string;
  thumbnailUrl: string;
  s3VideoUrl: string;
  exportFormat: "video" | "png";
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
  status: "pending" | "paid" | "failed" | "cancelled" | "refunded";
  dodoPaymentId?: string;
}

function PaymentResponseContent() {
  const searchParams = useSearchParams();
  const orderIdParam =
    searchParams.get("order_id") || searchParams.get("orderId") || "";
  const paymentIdParam = searchParams.get("payment_id") || "";
  const tokenParam = searchParams.get("token") || "";

  const { orders, createOrder, showToast } = useAppStore();

  const [verifyState, setVerifyState] = useState<
    "verifying" | "paid" | "pending" | "failed" | "not_found"
  >("verifying");
  const [order, setOrder] = useState<VerifiedOrder | null>(null);
  const [orderToken, setOrderToken] = useState<string>(tokenParam);
  const [isRendering, setIsRendering] = useState(false);
  const [downloadUrl, setDownloadUrl] = useState<string>("");
  const syncedOrderRef = useRef<string | null>(null);

  const checkVerification = useCallback(async () => {
    if (!orderIdParam && !paymentIdParam) {
      setVerifyState("not_found");
      return "not_found";
    }

    try {
      const qs = new URLSearchParams();
      if (orderIdParam) qs.set("order_id", orderIdParam);
      if (paymentIdParam) qs.set("payment_id", paymentIdParam);
      if (tokenParam) qs.set("token", tokenParam);

      const res = await fetch(`/api/payments/verify?${qs.toString()}`, {
        cache: "no-store",
      });
      if (res.status === 404 || res.status === 401 || res.status === 403) {
        setVerifyState("not_found");
        return "not_found";
      }

      const data = (await res.json()) as {
        status?: VerifiedOrder["status"];
        order?: VerifiedOrder;
        orderToken?: string;
      };

      if (data.order) {
        setOrder(data.order);
      }
      if (data.orderToken) {
        setOrderToken(data.orderToken);
      }

      if (data.status === "paid") {
        setVerifyState("paid");
        return "paid";
      }
      if (
        data.status === "failed" ||
        data.status === "cancelled" ||
        data.status === "refunded"
      ) {
        setVerifyState("failed");
        return "failed";
      }

      setVerifyState("pending");
      return "pending";
    } catch {
      setVerifyState("pending");
      return "pending";
    }
  }, [orderIdParam, paymentIdParam, tokenParam]);

  // Poll server-side verification until paid/failed (never grant access from return_url query params alone)
  useEffect(() => {
    let active = true;
    let attempts = 0;
    let timer: ReturnType<typeof setTimeout> | undefined;

    const poll = async () => {
      const status = await checkVerification();
      if (!active) return;
      attempts += 1;
      if (status === "pending" && attempts < 12) {
        timer = setTimeout(poll, 2500);
      }
    };

    poll();
    return () => {
      active = false;
      if (timer) clearTimeout(timer);
    };
  }, [checkVerification]);

  // Sync confirmed paid order into client /orders list once
  useEffect(() => {
    if (verifyState !== "paid" || !order) return;
    if (syncedOrderRef.current === order.orderId) return;
    syncedOrderRef.current = order.orderId;

    const alreadyStored = orders.some(
      (o) => o.orderSlug === order.orderId || o._id === order.orderId
    );
    if (!alreadyStored) {
      createOrder({
        _id: order.orderId,
        orderSlug: order.orderId,
        orderToken: orderToken || tokenParam || undefined,
        itemType: order.itemType,
        templateId: order.templateId,
        templateSlug: order.templateSlug,
        templateTitle: order.templateTitle,
        thumbnailUrl: order.thumbnailUrl,
        s3VideoUrl: downloadUrl || order.s3VideoUrl,
        subtotal: order.subtotalInr,
        discount: order.discountInr,
        amount: order.amountInr,
        couponCode: order.couponCode,
        customer: order.customer || { firstName: "", lastName: "", email: "", phone: "" },
        customization: order.customization || {},
        styleOverrides: order.styleOverrides,
      });
    }
  }, [verifyState, order, orders, createOrder, downloadUrl, orderToken, tokenParam]);

  const handleRenderAndDownload = async () => {
    if (!order || order.itemType !== "template") return;
    if (downloadUrl) {
      const a = document.createElement("a");
      a.href = downloadUrl;
      a.download = `${order.templateSlug || "invitation"}-hd.mp4`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      return;
    }

    setIsRendering(true);
    try {
      showToast("Rendering your watermark-free Full HD 1080p MP4...", "info");
      const res = await fetch("/api/render-video", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          orderId: order.orderId,
          orderToken: orderToken || tokenParam || undefined,
          quality: "hd",
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        downloadUrl?: string;
        filename?: string;
        error?: string;
      };
      if (!res.ok || !data.downloadUrl) {
        throw new Error(data.error || "Render failed");
      }
      setDownloadUrl(data.downloadUrl);
      const a = document.createElement("a");
      a.href = data.downloadUrl;
      a.download = data.filename || `${order.templateSlug || "invitation"}-hd.mp4`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      showToast("Full HD watermark-free video ready!", "success");
    } catch (err) {
      console.error("HD render error:", err);
      showToast(
        err instanceof Error
          ? err.message
          : "Could not render video. Please retry.",
        "error"
      );
    } finally {
      setIsRendering(false);
    }
  };

  return (
    <div className="min-h-[75vh] bg-[#f5f5f5] flex items-center justify-center py-12 px-4">
      <div className="bg-white rounded-3xl border border-gray-100 shadow-xl p-8 max-w-md w-full text-center space-y-5">
        {verifyState === "verifying" || verifyState === "pending" ? (
          <>
            <div className="w-16 h-16 rounded-full bg-orange-50 text-[#ff5e62] flex items-center justify-center mx-auto">
              <Loader2 className="w-8 h-8 animate-spin" />
            </div>
            <h1 className="text-2xl font-bold text-[#212121]">
              Confirming Your Payment...
            </h1>
            <p className="text-xs sm:text-sm text-gray-600 leading-relaxed">
              We&apos;re verifying your payment for order{" "}
              <span className="font-mono font-bold text-[#212121]">
                #{order?.orderId || orderIdParam || "PENDING"}
              </span>{" "}
              with Dodo Payments. This usually takes a few seconds.
            </p>
            <button
              type="button"
              onClick={() => checkVerification()}
              className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl border border-gray-200 text-xs sm:text-sm font-semibold text-gray-700 hover:border-[#ff5e62] cursor-pointer"
            >
              <RefreshCw className="w-4 h-4" />
              Check Status Again
            </button>
          </>
        ) : verifyState === "paid" && order ? (
          <>
            <div className="w-16 h-16 rounded-full bg-emerald-50 text-emerald-600 flex items-center justify-center mx-auto">
              <CheckCircle2 className="w-9 h-9" />
            </div>
            <h1 className="text-2xl font-bold text-[#212121]">
              Payment Confirmed!
            </h1>
            <p className="text-xs sm:text-sm text-gray-600 leading-relaxed">
              Your Full HD watermark-free order{" "}
              <span className="font-mono font-bold text-[#212121]">
                #{order.orderId}
              </span>{" "}
              for <span className="font-semibold text-[#212121]">{order.templateTitle}</span>{" "}
              is unlocked and ready for download.
            </p>
            {order.dodoPaymentId && (
              <p className="text-[11px] text-gray-400 font-mono">
                Payment Ref: {order.dodoPaymentId}
              </p>
            )}
            <div className="flex flex-col gap-3 pt-2">
              {order.itemType === "template" && (
                <button
                  type="button"
                  onClick={handleRenderAndDownload}
                  disabled={isRendering}
                  className="w-full py-3 px-4 rounded-xl text-white text-xs sm:text-sm font-bold flex items-center justify-center gap-2 shadow hover:opacity-95 transition cursor-pointer disabled:opacity-60"
                  style={{
                    background:
                      "linear-gradient(90deg, var(--brand-start), var(--brand-end))",
                  }}
                >
                  {isRendering ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      Rendering Full HD Video...
                    </>
                  ) : (
                    <>
                      <Download className="w-4 h-4" />
                      Download Full HD Video (No Watermark)
                    </>
                  )}
                </button>
              )}
              <div className="flex flex-col sm:flex-row gap-3">
                <Link
                  href="/orders"
                  className="flex-1 py-2.5 px-4 rounded-xl border border-gray-200 text-gray-700 hover:border-[#ff5e62] text-xs sm:text-sm font-semibold flex items-center justify-center gap-1.5"
                >
                  Go to My Orders
                </Link>
                <Link
                  href="/"
                  className="py-2.5 px-4 rounded-xl border border-gray-200 text-gray-700 hover:border-[#ff5e62] text-xs sm:text-sm font-semibold flex items-center justify-center gap-1.5"
                >
                  Home
                  <ArrowRight className="w-4 h-4" />
                </Link>
              </div>
            </div>
          </>
        ) : (
          <>
            <div className="w-16 h-16 rounded-full bg-red-50 text-red-600 flex items-center justify-center mx-auto">
              <AlertCircle className="w-9 h-9" />
            </div>
            <h1 className="text-2xl font-bold text-[#212121]">
              {verifyState === "not_found"
                ? "Order Not Found"
                : "Payment Not Completed"}
            </h1>
            <p className="text-xs sm:text-sm text-gray-600 leading-relaxed">
              {verifyState === "not_found"
                ? "We couldn't find that order reference. Please check your Orders page or retry from the template editor."
                : "Your payment was cancelled or failed. No watermark-free download was unlocked — you can retry checkout anytime."}
            </p>
            <div className="flex flex-col sm:flex-row gap-3 pt-2">
              <Link
                href={
                  order?.templateSlug
                    ? `/template/${order.templateSlug}`
                    : "/category"
                }
                className="flex-1 py-3 px-4 rounded-xl text-white text-xs sm:text-sm font-bold flex items-center justify-center gap-2 shadow"
                style={{
                  background:
                    "linear-gradient(90deg, var(--brand-start), var(--brand-end))",
                }}
              >
                Try Again
                <ArrowRight className="w-4 h-4" />
              </Link>
              <Link
                href="/"
                className="py-3 px-4 rounded-xl border border-gray-200 text-gray-700 hover:border-[#ff5e62] text-xs sm:text-sm font-semibold flex items-center justify-center"
              >
                Home
              </Link>
            </div>
          </>
        )}
      </div>
    </div>
  );
}

export default function PaymentResponsePage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-[70vh] flex items-center justify-center text-gray-500">
          Verifying payment...
        </div>
      }
    >
      <PaymentResponseContent />
    </Suspense>
  );
}

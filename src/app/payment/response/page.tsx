"use client";

import React, { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import { CheckCircle2, Download, ArrowRight } from "lucide-react";

function PaymentResponseContent() {
  const searchParams = useSearchParams();
  const orderId = searchParams.get("orderId") || "ORD-SUCCESS";
  const status = searchParams.get("status") || "success";

  return (
    <div className="min-h-[75vh] bg-[#f5f5f5] flex items-center justify-center py-12 px-4">
      <div className="bg-white rounded-3xl border border-gray-100 shadow-xl p-8 max-w-md w-full text-center space-y-5">
        <div className="w-16 h-16 rounded-full bg-emerald-50 text-emerald-600 flex items-center justify-center mx-auto">
          <CheckCircle2 className="w-9 h-9" />
        </div>
        <h1 className="text-2xl font-bold text-[#212121]">
          {status === "success" ? "Payment Successful!" : "Order Status Updated"}
        </h1>
        <p className="text-xs sm:text-sm text-gray-600 leading-relaxed">
          Your Full HD watermark-free invitation order{" "}
          <span className="font-mono font-bold text-[#212121]">#{orderId}</span> has been processed and is ready for instant download.
        </p>
        <div className="flex flex-col sm:flex-row gap-3 pt-2">
          <Link
            href="/orders"
            className="flex-1 py-3 px-4 rounded-xl brand-gradient-bg text-white text-xs sm:text-sm font-bold flex items-center justify-center gap-2 shadow"
          >
            <Download className="w-4 h-4" />
            Go to My Downloads
          </Link>
          <Link
            href="/"
            className="py-3 px-4 rounded-xl border border-gray-200 text-gray-700 hover:border-[#ff5e62] text-xs sm:text-sm font-semibold flex items-center justify-center gap-1.5"
          >
            Home
            <ArrowRight className="w-4 h-4" />
          </Link>
        </div>
      </div>
    </div>
  );
}

export default function PaymentResponsePage() {
  return (
    <Suspense fallback={<div className="min-h-[70vh] flex items-center justify-center text-gray-500">Verifying payment...</div>}>
      <PaymentResponseContent />
    </Suspense>
  );
}

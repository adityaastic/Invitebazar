import { NextResponse } from "next/server";
import { computeServerCouponDiscountDb } from "@/lib/dodo";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  try {
    const body = (await req.json().catch(() => null)) as {
      code?: string;
      subtotalInr?: number;
    } | null;

    const code = String(body?.code || "").trim().toUpperCase();
    const subtotalInr = Math.max(0, Number(body?.subtotalInr) || 0);

    if (!code) {
      return NextResponse.json(
        { valid: false, error: "Please enter a coupon code." },
        { status: 400 }
      );
    }

    const result = await computeServerCouponDiscountDb(subtotalInr, code);
    return NextResponse.json(result, { status: result.valid ? 200 : 400 });
  } catch (err) {
    console.error("[api/coupons/validate] Error:", err);
    return NextResponse.json(
      { valid: false, error: "Could not validate coupon right now." },
      { status: 500 }
    );
  }
}

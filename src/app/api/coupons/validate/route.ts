import { NextResponse } from "next/server";
import { computeServerCouponDiscountDb } from "@/lib/dodo";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  try {
    const ip = getClientIp(req);
    const rl = checkRateLimit({
      key: `coupon:${ip}`,
      limit: 30,
      windowMs: 5 * 60 * 1000,
    });
    if (!rl.allowed) {
      return NextResponse.json(
        { valid: false, error: "Too many coupon attempts. Please wait a few minutes." },
        { status: 429 }
      );
    }

    const body = (await req.json().catch(() => null)) as {
      code?: string;
      subtotalInr?: number;
    } | null;

    const code = String(body?.code || "").trim().toUpperCase().slice(0, 40);
    const subtotalInr = Math.min(1_000_000, Math.max(0, Number(body?.subtotalInr) || 0));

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

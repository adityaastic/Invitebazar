import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { getVerifiedSessionUser, SESSION_COOKIE_NAME } from "@/lib/auth";
import { connectToDatabase, isMongoConfigured } from "@/lib/mongodb";
import {
  CouponModel,
  DraftModel,
  InquiryModel,
  OrderModel,
  TemplateModel,
  UserModel,
} from "@/models";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  if (!isMongoConfigured()) {
    return NextResponse.json(
      { ok: false, connected: false },
      { status: 503 }
    );
  }

  try {
    const conn = await connectToDatabase();
    if (!conn || conn.connection.readyState !== 1) {
      return NextResponse.json(
        { ok: false, connected: false },
        { status: 503 }
      );
    }

    // Only expose internal collection counts and database name to authenticated admins
    const cookieStore = await cookies();
    const sessionUser = await getVerifiedSessionUser(
      cookieStore.get(SESSION_COOKIE_NAME)?.value
    );
    if (sessionUser?.role !== "admin") {
      return NextResponse.json({
        ok: true,
        connected: true,
      });
    }

    const [users, templates, coupons, drafts, orders, inquiries] =
      await Promise.all([
        UserModel.countDocuments(),
        TemplateModel.countDocuments(),
        CouponModel.countDocuments(),
        DraftModel.countDocuments(),
        OrderModel.countDocuments(),
        InquiryModel.countDocuments(),
      ]);

    return NextResponse.json({
      ok: true,
      connected: true,
      db: conn.connection.name,
      counts: { users, templates, coupons, drafts, orders, inquiries },
    });
  } catch (err) {
    console.error("[api/health/db] Health check error:", err);
    return NextResponse.json(
      { ok: false, connected: false, error: "Database health check failed" },
      { status: 500 }
    );
  }
}

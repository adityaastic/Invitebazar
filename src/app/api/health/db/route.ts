import { NextResponse } from "next/server";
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
      { ok: false, connected: false, error: "MONGODB_URI is not configured" },
      { status: 503 }
    );
  }

  try {
    const conn = await connectToDatabase();
    if (!conn || conn.connection.readyState !== 1) {
      return NextResponse.json(
        { ok: false, connected: false, error: "Database not connected" },
        { status: 503 }
      );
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
    const message = err instanceof Error ? err.message : "DB health check failed";
    return NextResponse.json(
      { ok: false, connected: false, error: message },
      { status: 500 }
    );
  }
}

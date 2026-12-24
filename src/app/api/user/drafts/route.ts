import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { SESSION_COOKIE_NAME, verifySessionToken } from "@/lib/auth";
import { connectToDatabase } from "@/lib/mongodb";
import { DraftModel } from "@/models";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

async function requireUser() {
  const cookieStore = await cookies();
  return verifySessionToken(cookieStore.get(SESSION_COOKIE_NAME)?.value);
}

export async function GET() {
  try {
    const user = await requireUser();
    if (!user) {
      return NextResponse.json({ drafts: [] }, { status: 401 });
    }

    const conn = await connectToDatabase();
    if (!conn) {
      return NextResponse.json({ drafts: [], source: "local" });
    }

    const docs = await DraftModel.find({ userEmail: user.email })
      .sort({ updatedAt: -1 })
      .limit(20)
      .lean();

    const drafts = docs.map((d) => ({
      _id: d.draftId,
      templateId: d.templateId,
      templateSlug: d.templateSlug,
      templateTitle: d.templateTitle,
      thumbnailUrl: d.thumbnailUrl,
      price: d.price,
      discountPrice: d.discountPrice,
      customization: d.customization || {},
      styleOverrides: d.styleOverrides || {},
      createdAt:
        d.createdAt instanceof Date
          ? d.createdAt.toISOString()
          : String(d.createdAt),
      updatedAt:
        d.updatedAt instanceof Date
          ? d.updatedAt.toISOString()
          : String(d.updatedAt),
    }));

    return NextResponse.json({ drafts, source: "mongodb" });
  } catch (err) {
    console.error("[api/user/drafts] GET error:", err);
    return NextResponse.json(
      { error: "Failed to load drafts." },
      { status: 500 }
    );
  }
}

export async function POST(req: Request) {
  try {
    const user = await requireUser();
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = (await req.json().catch(() => null)) as {
      _id?: string;
      templateId?: string;
      templateSlug?: string;
      templateTitle?: string;
      thumbnailUrl?: string;
      price?: number;
      discountPrice?: number;
      customization?: Record<string, string>;
      styleOverrides?: Record<
        string,
        { fontFamily?: string; color?: string; fontSizeScale?: number }
      >;
      replaceDraftId?: string;
    } | null;

    if (!body?.templateId || !body?.templateSlug || !body?.templateTitle) {
      return NextResponse.json(
        { error: "templateId, templateSlug, and templateTitle are required." },
        { status: 400 }
      );
    }

    const conn = await connectToDatabase();
    if (!conn) {
      return NextResponse.json({ ok: true, persisted: false });
    }

    const draftId = body.replaceDraftId || body._id || `draft_${Date.now()}`;

    if (!body.replaceDraftId) {
      const count = await DraftModel.countDocuments({ userEmail: user.email });
      const exists = await DraftModel.exists({ draftId, userEmail: user.email });
      if (!exists && count >= 10) {
        return NextResponse.json(
          { error: "You can only have up to 10 drafts at a time." },
          { status: 400 }
        );
      }
    }

    const doc = await DraftModel.findOneAndUpdate(
      { draftId, userEmail: user.email },
      {
        $set: {
          templateId: body.templateId,
          templateSlug: body.templateSlug,
          templateTitle: body.templateTitle,
          thumbnailUrl: body.thumbnailUrl || "",
          price: Number(body.price) || 0,
          discountPrice: body.discountPrice,
          customization: body.customization || {},
          styleOverrides: body.styleOverrides || {},
        },
        $setOnInsert: {
          draftId,
          userEmail: user.email,
        },
      },
      { upsert: true, new: true }
    ).lean();

    return NextResponse.json({
      ok: true,
      persisted: true,
      draft: doc
        ? {
            _id: doc.draftId,
            templateId: doc.templateId,
            templateSlug: doc.templateSlug,
            templateTitle: doc.templateTitle,
            thumbnailUrl: doc.thumbnailUrl,
            price: doc.price,
            discountPrice: doc.discountPrice,
            customization: doc.customization || {},
            styleOverrides: doc.styleOverrides || {},
            createdAt: doc.createdAt.toISOString(),
            updatedAt: doc.updatedAt.toISOString(),
          }
        : null,
    });
  } catch (err) {
    console.error("[api/user/drafts] POST error:", err);
    return NextResponse.json(
      { error: "Failed to save draft." },
      { status: 500 }
    );
  }
}

export async function DELETE(req: Request) {
  try {
    const user = await requireUser();
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const { searchParams } = new URL(req.url);
    const draftId = (searchParams.get("draftId") || "").trim();
    if (!draftId) {
      return NextResponse.json(
        { error: "draftId query parameter is required." },
        { status: 400 }
      );
    }

    const conn = await connectToDatabase();
    if (conn) {
      await DraftModel.deleteOne({ draftId, userEmail: user.email });
    }

    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("[api/user/drafts] DELETE error:", err);
    return NextResponse.json(
      { error: "Failed to delete draft." },
      { status: 500 }
    );
  }
}

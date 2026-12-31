import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { SESSION_COOKIE_NAME, verifySessionToken } from "@/lib/auth";
import { connectToDatabase } from "@/lib/mongodb";
import {
  isSameOriginRequest,
  readJsonWithLimit,
  sanitizeStringMap,
  sanitizeStyleOverrides,
} from "@/lib/rate-limit";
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
    if (!isSameOriginRequest(req)) {
      return NextResponse.json(
        { error: "Forbidden cross-origin request." },
        { status: 403 }
      );
    }

    const user = await requireUser();
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const parsed = await readJsonWithLimit<{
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
    }>(req, 5 * 1024 * 1024);
    if (!parsed.ok) {
      return NextResponse.json({ error: parsed.error }, { status: parsed.status });
    }
    const body = parsed.data;

    const templateId =
      typeof body?.templateId === "string"
        ? body.templateId.trim().replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 100)
        : "";
    const templateSlug =
      typeof body?.templateSlug === "string"
        ? body.templateSlug.trim().replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 160)
        : "";
    const templateTitle =
      typeof body?.templateTitle === "string" ? body.templateTitle.trim().slice(0, 200) : "";

    if (!templateId || !templateSlug || !templateTitle) {
      return NextResponse.json(
        { error: "Valid templateId, templateSlug, and templateTitle are required." },
        { status: 400 }
      );
    }

    const conn = await connectToDatabase();
    if (!conn) {
      return NextResponse.json({ ok: true, persisted: false });
    }

    const rawReplaceId =
      typeof body?.replaceDraftId === "string" ? body.replaceDraftId.trim() : "";
    const rawId = typeof body?._id === "string" ? body._id.trim() : "";
    const rawDraftId = rawReplaceId || rawId || `draft_${Date.now()}`;
    const draftId = rawDraftId.replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 80) || `draft_${Date.now()}`;

    if (!rawReplaceId) {
      const count = await DraftModel.countDocuments({ userEmail: user.email });
      const exists = await DraftModel.exists({ draftId, userEmail: user.email });
      if (!exists && count >= 10) {
        return NextResponse.json(
          { error: "You can only have up to 10 drafts at a time." },
          { status: 400 }
        );
      }
    }

    const rawThumbnail =
      typeof body?.thumbnailUrl === "string" ? body.thumbnailUrl.trim().slice(0, 500) : "";
    const safeThumbnail =
      rawThumbnail.startsWith("/") && !rawThumbnail.startsWith("//")
        ? rawThumbnail
        : /^https:\/\/[^\s<>"]+$/i.test(rawThumbnail)
          ? rawThumbnail
          : "";
    const safePrice = Number.isFinite(Number(body?.price))
      ? Math.max(0, Math.min(1_000_000, Number(body?.price)))
      : 0;
    const safeDiscount =
      body?.discountPrice !== undefined && Number.isFinite(Number(body.discountPrice))
        ? Math.max(0, Math.min(1_000_000, Number(body.discountPrice)))
        : undefined;
    const safeCustomization = sanitizeStringMap(body?.customization);
    const safeStyleOverrides = sanitizeStyleOverrides(body?.styleOverrides);

    const doc = await DraftModel.findOneAndUpdate(
      { draftId, userEmail: user.email },
      {
        $set: {
          templateId,
          templateSlug,
          templateTitle,
          thumbnailUrl: safeThumbnail,
          price: safePrice,
          discountPrice: safeDiscount,
          customization: safeCustomization,
          styleOverrides: safeStyleOverrides,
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
    if (!isSameOriginRequest(req)) {
      return NextResponse.json(
        { error: "Forbidden cross-origin request." },
        { status: 403 }
      );
    }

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

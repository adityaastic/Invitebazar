import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { findTemplateBySlugOrId } from "@/lib/catalog";
import { FESTIVAL_BUNDLES_DATA } from "@/lib/constants";
import {
  computeServerCouponDiscountDb,
  getAppBaseUrl,
  getDodoClient,
  getDodoEnvironment,
  isDodoConfigured,
  resolveDodoProductForPrice,
} from "@/lib/dodo";
import { connectToDatabase } from "@/lib/mongodb";
import { TemplateModel } from "@/models";
import { createServerOrder, updateServerOrder } from "@/lib/order-store";
import { r2ImageUrl } from "@/lib/media";

interface CheckoutRequestBody {
  itemType?: "template" | "bundle";
  templateId?: string;
  templateSlug?: string;
  bundleSlug?: string;
  exportFormat?: "video" | "png";
  couponCode?: string;
  customer?: {
    firstName?: string;
    lastName?: string;
    email?: string;
    phone?: string;
  };
  customization?: Record<string, string>;
  styleOverrides?: Record<
    string,
    { fontFamily?: string; color?: string; fontSizeScale?: number }
  >;
}

export async function POST(request: Request) {
  try {
    const body = (await request.json().catch(() => null)) as CheckoutRequestBody | null;
    if (!body) {
      return NextResponse.json(
        { error: "Invalid request payload." },
        { status: 400 }
      );
    }

    const firstName = (body.customer?.firstName || "").trim();
    const lastName = (body.customer?.lastName || "").trim();
    const email = (body.customer?.email || "").trim().toLowerCase();
    const phone = (body.customer?.phone || "").trim();

    if (!firstName || !email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return NextResponse.json(
        { error: "Valid customer name and email are required." },
        { status: 400 }
      );
    }

    const itemType: "template" | "bundle" =
      body.itemType === "bundle" || Boolean(body.bundleSlug)
        ? "bundle"
        : "template";

    let itemId = "";
    let itemSlug = "";
    let itemTitle = "";
    let thumbnailUrl = r2ImageUrl("/categories/wedding.jpg");
    let s3VideoUrl = "";
    let subtotalInr = 0;

    if (itemType === "bundle") {
      const bundle = FESTIVAL_BUNDLES_DATA.find(
        (b) => b.slug === body.bundleSlug
      );
      if (!bundle) {
        return NextResponse.json(
          { error: "Unknown festival bundle." },
          { status: 404 }
        );
      }
      itemId = `bundle_${bundle.slug}`;
      itemSlug = bundle.slug;
      itemTitle = bundle.title;
      subtotalInr = bundle.price;
    } else {
      const lookup = body.templateSlug || body.templateId || "";
      const template = findTemplateBySlugOrId(lookup);
      if (!template) {
        return NextResponse.json(
          { error: "Unknown invitation template." },
          { status: 404 }
        );
      }
      itemId = template._id;
      itemSlug = template.slug;
      itemTitle = template.title;
      thumbnailUrl = template.thumbnailUrl;
      s3VideoUrl = template.s3VideoUrl;
      subtotalInr =
        template.discountPrice && template.discountPrice > 0
          ? template.discountPrice
          : template.price;

      // Prefer live MongoDB price override if present (supports future Admin Panel edits without redeploy)
      try {
        const conn = await connectToDatabase();
        if (conn) {
          const dbTpl = await TemplateModel.findOne({
            $or: [{ templateId: template._id }, { slug: template.slug }],
          }).lean();
          if (dbTpl) {
            subtotalInr =
              dbTpl.discountPrice && dbTpl.discountPrice > 0
                ? dbTpl.discountPrice
                : dbTpl.price;
          }
        }
      } catch {
        // fallback to static catalog price
      }
    }

    const coupon = await computeServerCouponDiscountDb(subtotalInr, body.couponCode);
    const orderId = `IB-${Date.now().toString(36).toUpperCase()}-${crypto
      .randomBytes(3)
      .toString("hex")
      .toUpperCase()}`;

    const exportFormat: "video" | "png" =
      body.exportFormat === "png" ? "png" : "video";

    // Free coupon (e.g. FREE100 in test_mode): mark paid immediately on server without redirecting
    if (coupon.finalAmountInr <= 0) {
      const freeOrder = await createServerOrder({
        orderId,
        itemType,
        templateId: itemId,
        templateSlug: itemSlug,
        templateTitle: itemTitle,
        thumbnailUrl,
        s3VideoUrl,
        exportFormat,
        currency: "INR",
        subtotalInr,
        discountInr: coupon.discountInr,
        amountInr: 0,
        couponCode: coupon.code,
        customer: { firstName, lastName, email, phone },
        customization: body.customization || {},
        styleOverrides: body.styleOverrides,
        status: "paid",
        paidAt: new Date().toISOString(),
      });

      return NextResponse.json({
        freeOrder: true,
        orderId: freeOrder.orderId,
        returnUrl: `/payment/response?order_id=${encodeURIComponent(freeOrder.orderId)}`,
      });
    }

    if (!isDodoConfigured()) {
      return NextResponse.json(
        {
          error:
            "Dodo Payments is not configured on the server yet. Set DODO_PAYMENTS_API_KEY in your environment variables.",
        },
        { status: 503 }
      );
    }

    const client = getDodoClient();
    const resolvedProduct = await resolveDodoProductForPrice({
      client,
      amountInr: coupon.finalAmountInr,
      itemSlug,
    });

    await createServerOrder({
      orderId,
      itemType,
      templateId: itemId,
      templateSlug: itemSlug,
      templateTitle: itemTitle,
      thumbnailUrl,
      s3VideoUrl,
      exportFormat,
      currency: "INR",
      subtotalInr,
      discountInr: coupon.discountInr,
      amountInr: coupon.finalAmountInr,
      couponCode: coupon.code,
      customer: { firstName, lastName, email, phone },
      customization: body.customization || {},
      styleOverrides: body.styleOverrides,
      status: "pending",
      dodoProductId: resolvedProduct.productId,
    });

    const baseUrl = getAppBaseUrl(request);
    const returnUrl = `${baseUrl}/payment/response?order_id=${encodeURIComponent(orderId)}`;
    const fullName = [firstName, lastName].filter(Boolean).join(" ").trim();

    const productCartItem = resolvedProduct.usePayWhatYouWantAmount
      ? {
          product_id: resolvedProduct.productId,
          quantity: 1,
          amount: Math.round(coupon.finalAmountInr * 100),
        }
      : {
          product_id: resolvedProduct.productId,
          quantity: 1,
        };

    const session = await client.checkoutSessions.create({
      product_cart: [productCartItem],
      customer: {
        email,
        name: fullName || firstName,
        ...(phone ? { phone_number: phone } : {}),
      },
      billing_address: {
        country: "IN",
      },
      billing_currency: "INR",
      metadata: {
        order_id: orderId,
        item_type: itemType,
        template_id: itemId,
        template_slug: itemSlug,
        amount_inr: String(coupon.finalAmountInr),
        ...(coupon.code ? { coupon_code: coupon.code } : {}),
      },
      feature_flags: {
        allow_discount_code: true,
        allow_phone_number_collection: true,
      },
      customization: {
        theme: "light",
        show_order_details: true,
      },
      return_url: returnUrl,
    });

    await updateServerOrder(orderId, {
      dodoSessionId: session.session_id,
    });

    if (!session.checkout_url) {
      return NextResponse.json(
        { error: "Dodo Payments did not return a checkout URL." },
        { status: 502 }
      );
    }

    return NextResponse.json({
      checkoutUrl: session.checkout_url,
      sessionId: session.session_id,
      orderId,
      environment: getDodoEnvironment(),
    });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to start Dodo checkout.";
    console.error("[api/checkout/dodo] Error:", err);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

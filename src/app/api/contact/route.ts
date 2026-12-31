import { NextRequest, NextResponse } from "next/server";
import { isValidEmail } from "@/lib/auth";
import { isSmtpConfigured, sendContactInquiryEmail } from "@/lib/mailer";
import { connectToDatabase } from "@/lib/mongodb";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";
import { InquiryModel } from "@/models";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    const ip = getClientIp(req);
    const rl = checkRateLimit({
      key: `contact:${ip}`,
      limit: 5,
      windowMs: 15 * 60 * 1000,
    });
    if (!rl.allowed) {
      return NextResponse.json(
        {
          success: false,
          message: "Too many inquiries submitted. Please wait a few minutes before trying again.",
        },
        { status: 429 }
      );
    }

    const body = (await req.json().catch(() => null)) as {
      name?: string;
      email?: string;
      phone?: string;
      subject?: string;
      message?: string;
    } | null;

    const name = String(body?.name || "").trim().slice(0, 100);
    const email = String(body?.email || "").trim().toLowerCase().slice(0, 254);
    const phone = String(body?.phone || "").trim().slice(0, 30);
    const subject = String(body?.subject || "General Inquiry").trim().slice(0, 120);
    const message = String(body?.message || "").trim().slice(0, 3000);

    if (!name || !email || !message) {
      return NextResponse.json(
        { success: false, message: "Name, email, and message are required." },
        { status: 400 }
      );
    }

    if (!isValidEmail(email)) {
      return NextResponse.json(
        { success: false, message: "Please provide a valid email address." },
        { status: 400 }
      );
    }

    const ticketId = `INQ-${Date.now().toString(36).toUpperCase()}`;

    // Persist inquiry in MongoDB
    try {
      const conn = await connectToDatabase();
      if (conn) {
        await InquiryModel.create({
          ticketId,
          name,
          email,
          phone,
          subject,
          message,
          status: "new",
        });
      }
    } catch (dbErr) {
      console.warn("[api/contact] MongoDB save failed:", dbErr);
    }

    // Send email notification via Gmail SMTP
    if (isSmtpConfigured()) {
      await sendContactInquiryEmail({
        name,
        email,
        phone,
        subject,
        message,
        ticketId,
      });
    }

    return NextResponse.json({
      success: true,
      message: "Inquiry received successfully.",
      ticketId,
      data: { name, email, phone, subject },
    });
  } catch (err) {
    console.error("[api/contact] Failed to process inquiry:", err);
    return NextResponse.json(
      {
        success: false,
        message: "Could not send your message right now. Please WhatsApp us at +91 87370 29643.",
      },
      { status: 500 }
    );
  }
}

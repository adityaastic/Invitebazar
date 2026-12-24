import { NextRequest, NextResponse } from "next/server";
import { isValidEmail } from "@/lib/auth";
import { isSmtpConfigured, sendContactInquiryEmail } from "@/lib/mailer";
import { connectToDatabase } from "@/lib/mongodb";
import { InquiryModel } from "@/models";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json().catch(() => null)) as {
      name?: string;
      email?: string;
      phone?: string;
      subject?: string;
      message?: string;
    } | null;

    const name = String(body?.name || "").trim();
    const email = String(body?.email || "").trim().toLowerCase();
    const phone = String(body?.phone || "").trim();
    const subject = String(body?.subject || "General Inquiry").trim();
    const message = String(body?.message || "").trim();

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

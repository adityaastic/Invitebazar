import { NextResponse } from "next/server";
import {
  checkOtpSendCooldown,
  createOtpChallenge,
  generateSixDigitOtp,
  isValidEmail,
  markOtpSent,
  normalizeEmail,
  OTP_COOLDOWN_SECONDS,
  OTP_TTL_SECONDS,
} from "@/lib/auth";
import { isSmtpConfigured, sendOtpEmail } from "@/lib/mailer";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  try {
    const ip = getClientIp(req);
    const ipLimit = checkRateLimit({
      key: `otp-send:${ip}`,
      limit: 10,
      windowMs: 15 * 60 * 1000,
    });
    if (!ipLimit.allowed) {
      return NextResponse.json(
        {
          error: `Too many OTP requests. Please wait ${ipLimit.retryAfterSeconds}s before trying again.`,
          retryAfterSeconds: ipLimit.retryAfterSeconds,
        },
        { status: 429 }
      );
    }
    const body = (await req.json().catch(() => ({}))) as {
      email?: string;
      name?: string;
      phone?: string;
    };

    const email = normalizeEmail(body.email || "");
    if (!isValidEmail(email)) {
      return NextResponse.json(
        { error: "Please enter a valid email address." },
        { status: 400 }
      );
    }

    if (!isSmtpConfigured()) {
      return NextResponse.json(
        {
          error: "Email login is temporarily unavailable. Please try again later.",
        },
        { status: 503 }
      );
    }

    const cooldown = checkOtpSendCooldown(email);
    if (!cooldown.allowed) {
      return NextResponse.json(
        {
          error: `Please wait ${cooldown.retryAfterSeconds}s before requesting another OTP.`,
          retryAfterSeconds: cooldown.retryAfterSeconds,
        },
        { status: 429 }
      );
    }

    const otp = generateSixDigitOtp();
    const challengeToken = createOtpChallenge({
      email,
      otp,
      name: body.name,
      phone: body.phone,
    });

    await sendOtpEmail({
      to: email,
      otp,
      name: body.name,
    });

    markOtpSent(email);

    return NextResponse.json({
      ok: true,
      challengeToken,
      expiresInSeconds: OTP_TTL_SECONDS,
      cooldownSeconds: OTP_COOLDOWN_SECONDS,
    });
  } catch (err) {
    console.error("[auth/send-otp] SMTP send error:", err);
    return NextResponse.json(
      { error: "Could not send verification email right now. Please try again in a moment." },
      { status: 500 }
    );
  }
}

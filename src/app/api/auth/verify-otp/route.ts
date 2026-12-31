import { NextResponse } from "next/server";
import {
  createSessionToken,
  getSessionCookieOptions,
  isValidEmail,
  normalizeEmail,
  SESSION_COOKIE_NAME,
  upsertAuthUser,
  verifyOtpChallenge,
} from "@/lib/auth";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  try {
    const ip = getClientIp(req);
    const ipLimit = checkRateLimit({
      key: `otp-verify:${ip}`,
      limit: 20,
      windowMs: 15 * 60 * 1000,
    });
    if (!ipLimit.allowed) {
      return NextResponse.json(
        { error: "Too many verification attempts. Please wait a few minutes." },
        { status: 429 }
      );
    }
    const body = (await req.json().catch(() => ({}))) as {
      email?: string;
      otp?: string;
      challengeToken?: string;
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

    const emailLimit = checkRateLimit({
      key: `otp-verify-email:${email}`,
      limit: 10,
      windowMs: 15 * 60 * 1000,
    });
    if (!emailLimit.allowed) {
      return NextResponse.json(
        { error: "Too many verification attempts for this email. Please wait a few minutes." },
        { status: 429 }
      );
    }

    const verification = await verifyOtpChallenge({
      challengeToken: body.challengeToken || "",
      email,
      otp: body.otp || "",
    });

    if (!verification.ok) {
      return NextResponse.json(
        { error: verification.error },
        { status: 400 }
      );
    }

    const user = await upsertAuthUser({
      email: verification.email,
      name: body.name || verification.name,
      phone: body.phone || verification.phone,
    });

    const sessionToken = createSessionToken(user);
    const res = NextResponse.json({
      ok: true,
      user,
    });

    res.cookies.set(SESSION_COOKIE_NAME, sessionToken, getSessionCookieOptions());
    return res;
  } catch (err) {
    console.error("[auth/verify-otp] Error:", err);
    return NextResponse.json(
      { error: "Verification failed. Please request a new OTP and try again." },
      { status: 500 }
    );
  }
}

import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import {
  findAuthUserByEmail,
  SESSION_COOKIE_NAME,
  verifySessionToken,
} from "@/lib/auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const cookieStore = await cookies();
    const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;
    const sessionUser = verifySessionToken(token);
    if (!sessionUser) {
      return NextResponse.json({ authenticated: false, user: null });
    }
    const dbUser = await findAuthUserByEmail(sessionUser.email);
    return NextResponse.json({
      authenticated: true,
      user: dbUser || sessionUser,
    });
  } catch {
    return NextResponse.json({ authenticated: false, user: null });
  }
}

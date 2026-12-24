import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import {
  createSessionToken,
  getSessionCookieOptions,
  SESSION_COOKIE_NAME,
  updateAuthUserProfile,
  verifySessionToken,
} from "@/lib/auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function PATCH(req: Request) {
  try {
    const cookieStore = await cookies();
    const sessionUser = verifySessionToken(
      cookieStore.get(SESSION_COOKIE_NAME)?.value
    );
    if (!sessionUser) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = (await req.json().catch(() => ({}))) as {
      firstName?: string;
      lastName?: string;
      phone?: string;
    };

    const updated = await updateAuthUserProfile(sessionUser.email, {
      firstName: body.firstName,
      lastName: body.lastName,
      phone: body.phone,
    });

    if (!updated) {
      return NextResponse.json(
        { error: "Could not update profile." },
        { status: 404 }
      );
    }

    const res = NextResponse.json({ ok: true, user: updated });
    res.cookies.set(
      SESSION_COOKIE_NAME,
      createSessionToken(updated),
      getSessionCookieOptions()
    );
    return res;
  } catch (err) {
    console.error("[api/user/profile] PATCH error:", err);
    return NextResponse.json(
      { error: "Failed to update profile." },
      { status: 500 }
    );
  }
}

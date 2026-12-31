import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Zero-DB liveness probe for load balancers, Docker HEALTHCHECK, Render, Railway, PM2 & Nginx.
 */
export async function GET() {
  return NextResponse.json(
    {
      ok: true,
      status: "healthy",
      uptimeSec: Math.floor(process.uptime()),
    },
    {
      status: 200,
      headers: {
        "Cache-Control": "no-store",
      },
    }
  );
}

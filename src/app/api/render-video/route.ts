import crypto from "node:crypto";
import fsp from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { spawn } from "node:child_process";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import {
  createExportDownloadToken,
  getVerifiedSessionUser,
  SESSION_COOKIE_NAME,
  verifyOrderAccessToken,
} from "@/lib/auth";
import { getServerOrder, updateServerOrder } from "@/lib/order-store";
import {
  checkRateLimit,
  getClientIp,
  isSameOriginRequest,
  readJsonWithLimit,
  sanitizeStringMap,
  sanitizeStyleOverrides,
} from "@/lib/rate-limit";
import {
  ensureTemplateHdVideo,
  ensureTemplateSource,
  getStorageDirs,
  scheduleStaleExportsCleanup,
} from "@/lib/template-assets";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const CPU_COUNT = Math.max(1, os.cpus()?.length || 1);
const MAX_CONCURRENT_RENDERS = Math.max(
  1,
  Number(process.env.MAX_CONCURRENT_RENDERS) || (CPU_COUNT <= 2 ? 1 : 2)
);
const RENDER_TIMEOUT_MS = 180_000;
let activeRenders = 0;

export async function POST(req: Request) {
  let slotAcquired = false;
  let payloadPathToClean: string | null = null;
  let outPathToCleanOnFail: string | null = null;

  try {
    if (!isSameOriginRequest(req)) {
      return NextResponse.json(
        { error: "Forbidden cross-origin request." },
        { status: 403 }
      );
    }

    const ip = getClientIp(req);
    const rl = checkRateLimit({
      key: `render:${ip}`,
      limit: 10,
      windowMs: 15 * 60 * 1000,
    });
    if (!rl.allowed) {
      return NextResponse.json(
        { error: "Too many render requests. Please wait a few minutes." },
        { status: 429 }
      );
    }

    const parsedBody = await readJsonWithLimit<{
      orderId?: string;
      orderToken?: string;
      quality?: string;
    }>(req, 64 * 1024);
    if (!parsedBody.ok) {
      return NextResponse.json(
        { error: parsedBody.error },
        { status: parsedBody.status }
      );
    }
    const body = parsedBody.data;

    const orderId = String(body?.orderId || "").trim().slice(0, 64);
    const orderToken = String(body?.orderToken || "").trim();

    if (!orderId) {
      return NextResponse.json(
        { error: "A paid orderId is required to export a Full-HD watermark-free video." },
        { status: 403 }
      );
    }

    const order = await getServerOrder(orderId);
    if (!order) {
      return NextResponse.json({ error: "Order not found." }, { status: 404 });
    }
    if (order.status !== "paid") {
      return NextResponse.json(
        { error: "Payment must be completed before downloading the Full-HD video." },
        { status: 402 }
      );
    }
    if (order.itemType !== "template") {
      return NextResponse.json(
        { error: "Video rendering is only supported for template orders." },
        { status: 400 }
      );
    }

    // Authorize caller: authenticated owner/admin (re-verified against DB) OR signed order access token
    const cookieStore = await cookies();
    const sessionUser = await getVerifiedSessionUser(
      cookieStore.get(SESSION_COOKIE_NAME)?.value
    );
    const isOwnerSession = Boolean(
      sessionUser &&
        (sessionUser.role === "admin" ||
          sessionUser.email.toLowerCase() === order.customer.email.toLowerCase())
    );
    const hasValidToken = verifyOrderAccessToken(orderToken, order.orderId);
    if (!isOwnerSession && !hasValidToken) {
      return NextResponse.json(
        { error: "Unauthorized to render this order." },
        { status: 403 }
      );
    }

    const dirs = getStorageDirs();

    // Reuse cached rendered file for this paid order if it still exists on disk
    if (order.exportedVideoUrl && order.exportedVideoUrl.startsWith("/api/exports/")) {
      const rawExisting = order.exportedVideoUrl
        .replace(/^\/api\/exports\//, "")
        .split("?")[0];
      const existingName = path.basename(decodeURIComponent(rawExisting));
      if (/^[a-zA-Z0-9_-]{3,160}\.mp4$/.test(existingName)) {
        const existingPath = path.join(dirs.exports, existingName);
        const existingStat = await fsp.stat(existingPath).catch(() => null);
        if (existingStat && existingStat.isFile()) {
          const dlToken = createExportDownloadToken(existingName);
          return NextResponse.json({
            filename: existingName,
            downloadUrl: `/api/exports/${encodeURIComponent(existingName)}?token=${encodeURIComponent(dlToken)}`,
            sizeMb: (existingStat.size / (1024 * 1024)).toFixed(2),
            quality: "hd",
            cached: true,
          });
        }
      }
    }

    if (activeRenders >= MAX_CONCURRENT_RENDERS) {
      return NextResponse.json(
        { error: "Renderer is busy with other exports. Please retry in a few seconds." },
        { status: 429 }
      );
    }
    activeRenders += 1;
    slotAcquired = true;

    // Always render from the authoritative server-stored order customization (never untrusted client templateId)
    const templateId = order.templateId;
    const values = sanitizeStringMap(order.customization);
    const styleOverrides = sanitizeStyleOverrides(order.styleOverrides);
    const quality =
      body?.quality === "preview" || body?.quality === "fast" ? body.quality : "hd";

    const [{ template, filePath: sourcePath }, { filePath: videoPath }] =
      await Promise.all([
        ensureTemplateSource(templateId),
        ensureTemplateHdVideo(templateId),
      ]);

    const stamp = `${Date.now()}-${crypto.randomBytes(6).toString("hex")}`;
    const safeSlug = (template.slug || template._id || "invitation")
      .replace(/[^a-zA-Z0-9_-]/g, "-")
      .slice(0, 80);
    const filename = `${safeSlug}-${stamp}.mp4`;
    const outPath = path.join(dirs.exports, filename);
    const payloadPath = path.join(dirs.exports, `payload-${stamp}.json`);
    payloadPathToClean = payloadPath;
    outPathToCleanOnFail = outPath;

    await fsp.writeFile(
      payloadPath,
      JSON.stringify({ values, styleOverrides, quality }, null, 2),
      "utf-8"
    );

    const scriptPath = path.join(process.cwd(), "scripts", "render_invitation.py");
    const scriptArgs = [
      scriptPath,
      "--source",
      sourcePath,
      "--video",
      videoPath,
      "--payload",
      payloadPath,
      "--fonts-dir",
      dirs.fonts,
      "--out",
      outPath,
    ];

    const runPython = (bin: string) =>
      new Promise<{
        code: number | null;
        stderr: string;
        enoent?: boolean;
        timedOut?: boolean;
      }>((resolve) => {
        const child = spawn(bin, scriptArgs, { windowsHide: true });
        // Run background video export at below-normal priority so web traffic stays responsive
        if (child.pid) {
          try {
            os.setPriority(child.pid, os.constants.priority.PRIORITY_BELOW_NORMAL);
          } catch {
            // ignore on restricted sandboxes/containers
          }
        }
        let errOut = "";
        let timedOut = false;

        const timer = setTimeout(() => {
          timedOut = true;
          try {
            child.kill("SIGKILL");
          } catch {
            // ignore kill error
          }
        }, RENDER_TIMEOUT_MS);

        child.stderr.on("data", (d) => {
          if (errOut.length < 8192) {
            errOut += d.toString();
          }
        });
        child.on("error", (err: NodeJS.ErrnoException) => {
          clearTimeout(timer);
          resolve({ code: -1, stderr: err.message, enoent: err.code === "ENOENT" });
        });
        child.on("close", (exitCode) => {
          clearTimeout(timer);
          resolve({ code: exitCode, stderr: errOut, timedOut });
        });
      });

    const primaryBin =
      process.env.PYTHON_BIN?.trim() ||
      (process.platform === "win32" ? "python" : "python3");
    let result = await runPython(primaryBin);
    if (result.enoent && primaryBin !== "python") {
      result = await runPython("python");
    }

    await fsp.unlink(payloadPath).catch(() => {});

    if (result.timedOut) {
      console.error(`[api/render-video] Render timed out for order=${order.orderId}`);
      return NextResponse.json(
        { error: "Video rendering timed out. Please try again." },
        { status: 504 }
      );
    }

    const outStat = await fsp.stat(outPath).catch(() => null);
    if (result.code !== 0 || !outStat || !outStat.isFile()) {
      console.error(
        `[api/render-video] Renderer failed (code=${result.code}) for order=${order.orderId}:`,
        result.stderr
      );
      return NextResponse.json(
        { error: "Failed to render Full-HD video. Please try again shortly." },
        { status: 500 }
      );
    }

    const baseExportPath = `/api/exports/${encodeURIComponent(filename)}`;
    outPathToCleanOnFail = null;
    await updateServerOrder(order.orderId, {
      exportedVideoUrl: baseExportPath,
    }).catch(() => null);

    scheduleStaleExportsCleanup();

    const dlToken = createExportDownloadToken(filename);
    return NextResponse.json({
      filename,
      downloadUrl: `${baseExportPath}?token=${encodeURIComponent(dlToken)}`,
      sizeMb: (outStat.size / (1024 * 1024)).toFixed(2),
      quality,
    });
  } catch (err) {
    console.error("[api/render-video] Unexpected error:", err);
    return NextResponse.json(
      { error: "Failed to render video. Please try again." },
      { status: 500 }
    );
  } finally {
    if (payloadPathToClean) {
      await fsp.unlink(payloadPathToClean).catch(() => {});
    }
    if (outPathToCleanOnFail) {
      await fsp.unlink(outPathToCleanOnFail).catch(() => {});
    }
    if (slotAcquired) {
      activeRenders = Math.max(0, activeRenders - 1);
    }
  }
}

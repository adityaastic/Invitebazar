import fs from "node:fs";
import path from "node:path";
import { spawn } from "node:child_process";
import { NextResponse } from "next/server";
import {
  ensureTemplateHdVideo,
  ensureTemplateSource,
  getStorageDirs,
} from "@/lib/template-assets";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const templateId = String(body.templateId || "").trim();
    const values =
      body.values && typeof body.values === "object" ? body.values : {};
    const styleOverrides =
      body.styleOverrides && typeof body.styleOverrides === "object"
        ? body.styleOverrides
        : {};
    const quality =
      body.quality === "preview" || body.quality === "fast" ? body.quality : "hd";

    if (!templateId) {
      return NextResponse.json(
        { error: "templateId is required" },
        { status: 400 }
      );
    }

    const [{ template, filePath: sourcePath }, { filePath: videoPath }] =
      await Promise.all([
        ensureTemplateSource(templateId),
        ensureTemplateHdVideo(templateId),
      ]);

    const dirs = getStorageDirs();
    const stamp = Date.now();
    const safeSlug = (template.slug || template._id || "invitation").replace(
      /[^a-zA-Z0-9_-]/g,
      "-"
    );
    const filename = `${safeSlug}-${stamp}.mp4`;
    const outPath = path.join(dirs.exports, filename);
    const payloadPath = path.join(dirs.exports, `payload-${stamp}.json`);

    fs.writeFileSync(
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
      new Promise<{ code: number | null; stderr: string; enoent?: boolean }>(
        (resolve) => {
          const child = spawn(bin, scriptArgs);
          let errOut = "";
          child.stderr.on("data", (d) => {
            errOut += d.toString();
          });
          child.on("error", (err: NodeJS.ErrnoException) => {
            resolve({ code: -1, stderr: err.message, enoent: err.code === "ENOENT" });
          });
          child.on("close", (exitCode) => {
            resolve({ code: exitCode, stderr: errOut });
          });
        }
      );

    const primaryBin =
      process.env.PYTHON_BIN?.trim() ||
      (process.platform === "win32" ? "python" : "python3");
    let result = await runPython(primaryBin);
    if (result.enoent && primaryBin !== "python") {
      result = await runPython("python");
    }
    const { code, stderr } = result;

    try {
      if (fs.existsSync(payloadPath)) fs.unlinkSync(payloadPath);
    } catch {
      // ignore temp cleanup failure
    }

    if (code !== 0 || !fs.existsSync(outPath)) {
      return NextResponse.json(
        { error: stderr || `Video renderer exited with code ${code}` },
        { status: 500 }
      );
    }

    const stat = fs.statSync(outPath);
    return NextResponse.json({
      filename,
      downloadUrl: `/api/exports/${encodeURIComponent(filename)}`,
      sizeMb: (stat.size / (1024 * 1024)).toFixed(2),
      quality,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to render video";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

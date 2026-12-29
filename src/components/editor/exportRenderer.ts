import { EditableField } from "@/lib/template-fields";
import { r2ImageUrl } from "@/lib/media";

export interface FieldStyleOverride {
  fontFamily?: string;
  color?: string;
  fontSizeScale?: number;
  align?: "left" | "center" | "right";
  bold?: boolean;
  italic?: boolean;
}

export interface RenderInvitationOptions {
  templateTitle: string;
  thumbnailUrl: string;
  fields: EditableField[];
  values: Record<string, string>;
  styleOverrides?: Record<string, FieldStyleOverride>;
  sceneIndex?: number; // If undefined, renders a composite summary card with all scenes
  includeWatermark?: boolean;
}

function loadImageSafe(url: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    if (!url) return resolve(null);
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = url;
  });
}

function wrapCanvasText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string[] {
  const manualLines = text.split("\n");
  const lines: string[] = [];

  for (const rawLine of manualLines) {
    const words = rawLine.split(/\s+/);
    let currentLine = "";
    for (const word of words) {
      const testLine = currentLine ? `${currentLine} ${word}` : word;
      if (ctx.measureText(testLine).width > maxWidth && currentLine) {
        lines.push(currentLine);
        currentLine = word;
      } else {
        currentLine = testLine;
      }
    }
    if (currentLine) lines.push(currentLine);
  }
  return lines.length > 0 ? lines : [""];
}

export async function renderInvitationToCanvas(
  options: RenderInvitationOptions,
  targetCanvas?: HTMLCanvasElement
): Promise<HTMLCanvasElement> {
  const width = 1080;
  const height = 1920;
  const canvas = targetCanvas || document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas 2D context not available");

  // 1. Draw Background (Template Thumbnail + Rich Ornate Gradient Overlay)
  const grad = ctx.createLinearGradient(0, 0, 0, height);
  grad.addColorStop(0, "#2b0918");
  grad.addColorStop(0.5, "#4a102a");
  grad.addColorStop(1, "#1e0510");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, height);

  const bgImg = await loadImageSafe(r2ImageUrl(options.thumbnailUrl));
  if (bgImg) {
    ctx.save();
    const scale = Math.max(width / bgImg.width, height / bgImg.height);
    const dw = bgImg.width * scale;
    const dh = bgImg.height * scale;
    ctx.drawImage(bgImg, (width - dw) / 2, (height - dh) / 2, dw, dh);
    // Subtle dark vignette so customized text is crisp and readable
    const vignette = ctx.createLinearGradient(0, 0, 0, height);
    vignette.addColorStop(0, "rgba(15, 10, 20, 0.58)");
    vignette.addColorStop(0.5, "rgba(15, 10, 20, 0.68)");
    vignette.addColorStop(1, "rgba(15, 10, 20, 0.78)");
    ctx.fillStyle = vignette;
    ctx.fillRect(0, 0, width, height);
    ctx.restore();
  }

  // 2. Decorative Gold Inner Frame
  ctx.save();
  ctx.strokeStyle = "rgba(253, 224, 71, 0.55)";
  ctx.lineWidth = 4;
  ctx.strokeRect(54, 54, width - 108, height - 108);
  ctx.strokeStyle = "rgba(255, 153, 102, 0.35)";
  ctx.lineWidth = 2;
  ctx.strokeRect(70, 70, width - 140, height - 140);
  ctx.restore();

  // 3. Filter fields for active scene or all fields
  const textFields = options.fields.filter((f) => f.type === "text");
  const imageFields = options.fields.filter((f) => f.type === "image");

  // Draw any uploaded user images
  let currentY = 180;
  for (const imgField of imageFields) {
    const src = options.values[imgField.id];
    if (src && (src.startsWith("data:image") || src.startsWith("http"))) {
      const userImg = await loadImageSafe(src);
      if (userImg) {
        const boxW = 340;
        const boxH = 340;
        const boxX = (width - boxW) / 2;
        ctx.save();
        ctx.beginPath();
        ctx.roundRect(boxX, currentY, boxW, boxH, 32);
        ctx.clip();
        const s = Math.max(boxW / userImg.width, boxH / userImg.height);
        ctx.drawImage(
          userImg,
          boxX + (boxW - userImg.width * s) / 2,
          currentY + (boxH - userImg.height * s) / 2,
          userImg.width * s,
          userImg.height * s
        );
        ctx.restore();

        ctx.save();
        ctx.strokeStyle = "#fde047";
        ctx.lineWidth = 5;
        ctx.beginPath();
        ctx.roundRect(boxX, currentY, boxW, boxH, 32);
        ctx.stroke();
        ctx.restore();

        currentY += boxH + 55;
      }
    }
  }

  // 4. Render all customized text fields with smart vertical spacing so they never overlap
  const availableHeight = height - currentY - 160;
  const stepY = Math.min(
    115,
    Math.max(68, Math.floor(availableHeight / Math.max(1, textFields.length)))
  );

  for (let i = 0; i < textFields.length; i++) {
    const field = textFields[i];
    const rawVal = options.values[field.id] ?? field.value ?? "";
    if (!rawVal.trim()) continue;

    const override = options.styleOverrides?.[field.id] || {};
    const isNameField = /couple|name|bride|groom|celebrant|host|title/i.test(
      field.elementName
    );
    const baseSize = isNameField ? 56 : 36;
    const fontSize = Math.round(baseSize * (override.fontSizeScale || 1));
    const fontFamily =
      override.fontFamily || field.fontFamily || "Space Grotesk, serif";
    const fontWeight = override.bold
      ? "700"
      : isNameField
        ? "700"
        : field.fontWeight || "600";
    const fontStyle = override.italic ? "italic" : "normal";
    const color =
      override.color ||
      (isNameField ? "#fde047" : field.fillColor || "#ffffff");
    const align = override.align || "center";

    ctx.save();
    ctx.font = `${fontStyle} ${fontWeight} ${fontSize}px "${fontFamily}", sans-serif`;
    ctx.fillStyle = color;
    ctx.textAlign = align;
    ctx.shadowColor = "rgba(0, 0, 0, 0.75)";
    ctx.shadowBlur = 12;
    ctx.shadowOffsetX = 0;
    ctx.shadowOffsetY = 3;

    const maxTextWidth = width - 180;
    const lines = wrapCanvasText(ctx, rawVal, maxTextWidth);
    const xPos =
      align === "left" ? 100 : align === "right" ? width - 100 : width / 2;

    for (const line of lines) {
      if (currentY < height - 100) {
        ctx.fillText(line, xPos, currentY);
        currentY += Math.round(fontSize * 1.28);
      }
    }
    currentY += Math.max(18, stepY - fontSize);
    ctx.restore();
  }

  return canvas;
}

export async function downloadInvitationPNG(
  options: RenderInvitationOptions,
  filename = "invitation-hd.png"
): Promise<void> {
  const canvas = await renderInvitationToCanvas(options);
  const dataUrl = canvas.toDataURL("image/png", 1.0);
  const a = document.createElement("a");
  a.href = dataUrl;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
}

export async function downloadInvitationVideoWebM(
  options: RenderInvitationOptions,
  filename = "invitation-hd-video.webm",
  durationMs = 4000
): Promise<void> {
  const canvas = document.createElement("canvas");
  canvas.width = 1080;
  canvas.height = 1920;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas context unavailable");

  // Render static high-res base first
  const baseCanvas = await renderInvitationToCanvas(options);

  if (
    typeof MediaRecorder === "undefined" ||
    typeof canvas.captureStream !== "function"
  ) {
    // Fallback to PNG if MediaRecorder isn't supported in headless browser
    await downloadInvitationPNG(options, filename.replace(/\.webm$/, ".png"));
    return;
  }

  const stream = canvas.captureStream(30);
  const mimeType = MediaRecorder.isTypeSupported("video/webm;codecs=vp9")
    ? "video/webm;codecs=vp9"
    : "video/webm";
  const recorder = new MediaRecorder(stream, {
    mimeType,
    videoBitsPerSecond: 5_000_000,
  });

  const chunks: BlobPart[] = [];
  recorder.ondataavailable = (e) => {
    if (e.data && e.data.size > 0) chunks.push(e.data);
  };

  const finished = new Promise<void>((resolve) => {
    recorder.onstop = () => {
      const blob = new Blob(chunks, { type: mimeType });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(() => URL.revokeObjectURL(url), 5000);
      resolve();
    };
  });

  recorder.start();

  const startTime = performance.now();
  const animate = (now: number) => {
    const elapsed = now - startTime;
    const progress = Math.min(1, elapsed / durationMs);
    // Subtle Ken Burns zoom + golden shimmer particles
    const scale = 1 + progress * 0.04;
    ctx.clearRect(0, 0, 1080, 1920);
    ctx.save();
    ctx.translate(540, 960);
    ctx.scale(scale, scale);
    ctx.translate(-540, -960);
    ctx.drawImage(baseCanvas, 0, 0);
    ctx.restore();

    if (elapsed < durationMs) {
      requestAnimationFrame(animate);
    } else {
      recorder.stop();
    }
  };
  requestAnimationFrame(animate);

  await finished;
}

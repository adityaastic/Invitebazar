import type { FieldStyleOverride } from "@/components/editor/exportRenderer";
import { r2ImageUrl } from "@/lib/media";
import { resolveFontFamily } from "@/lib/fonts";

export interface KeyframeStop {
  time: number;
  value: number;
  easing?: string;
}

export interface ElementAnimation {
  type: string;
  time: number | "end";
  duration: number;
  easing?: string;
  reversed?: boolean;
  split?: "line" | "word" | "letter" | string;
  order?: "random" | "normal" | string;
  scope?: string;
}

export interface GradientStop {
  offset: number;
  color: string;
}

export interface CompositionTransform {
  startTime: number;
  endTime: number;
  width: number;
  height: number;
  xAnchor: number;
  yAnchor: number;
  baseX: number;
  baseY: number;
  baseScaleX: number;
  baseScaleY: number;
  baseRotation: number;
  xKeyframes: KeyframeStop[];
  yKeyframes: KeyframeStop[];
  scaleXKeyframes: KeyframeStop[];
  scaleYKeyframes: KeyframeStop[];
  rotationKeyframes: KeyframeStop[];
  opacity: number;
  opacityKeyframes: KeyframeStop[];
  animations: ElementAnimation[];
}

export interface RenderElement {
  id: string;
  name: string;
  fieldId: string; // Matches EditableField.id: `${name}.text` or `${name}.source`
  type: "text" | "image" | "shape";
  dynamic: boolean;
  track: number;
  startTime: number;
  endTime: number;
  ancestorTransforms: CompositionTransform[];
  // Static + keyframed geometry in source canvas coordinates (e.g. 1080x1920)
  parentLeft: number;
  parentTop: number;
  baseX: number;
  baseY: number;
  baseWidth: number;
  baseHeight: number;
  xAnchor: number;
  yAnchor: number;
  xKeyframes: KeyframeStop[];
  yKeyframes: KeyframeStop[];
  scaleXKeyframes: KeyframeStop[];
  scaleYKeyframes: KeyframeStop[];
  baseRotation: number;
  rotationKeyframes: KeyframeStop[];
  opacityKeyframes: KeyframeStop[];
  // Resolved initial box (for non-keyframed fallback)
  boxLeft: number;
  boxTop: number;
  boxWidth: number;
  boxHeight: number;
  // Text styling
  text: string;
  fontFamily: string;
  fontWeight: number;
  fontItalic: boolean;
  fontSize?: number;
  fontSizeMax?: number;
  lineHeight: number;
  letterSpacing: number;
  textTransform?: string;
  xAlignment: number; // 0 = left, 0.5 = center, 1 = right
  yAlignment: number; // 0 = top, 0.5 = middle, 1 = bottom
  fillColor: string;
  fillGradient?: {
    stops: GradientStop[];
    x0: number;
    y0: number;
    x1: number;
    y1: number;
  };
  strokeColor?: string;
  strokeWidth: number;
  shadowColor?: string;
  shadowBlur: number;
  shadowX: number;
  shadowY: number;
  // Image / shape styling
  source?: string;
  shapePath?: string;
  colorOverlay?: string;
  borderRadius?: number;
  opacity: number;
  animations: ElementAnimation[];
}

export interface RenderSceneSummary {
  index: number;
  name: string;
  startTime: number;
  endTime: number;
  previewTime: number;
}

export interface ParsedRenderScript {
  width: number;
  height: number;
  fps: number;
  duration: number;
  rootScaleX: KeyframeStop[];
  rootScaleY: KeyframeStop[];
  elements: RenderElement[];
  fonts: string[];
  scenes: RenderSceneSummary[];
  /** Precomputed once at parse time — avoids full-script string joins & regexes at 30–60fps */
  hasGaneshCue?: boolean;
}

function parsePct(val: unknown, fallback: number): number {
  if (typeof val === "number" && Number.isFinite(val)) {
    return val > 1 ? val / 100 : val;
  }
  if (typeof val === "string") {
    const m = /^(-?[\d.]+)\s*%$/.exec(val.trim());
    if (m) return parseFloat(m[1]) / 100;
    const n = parseFloat(val);
    if (Number.isFinite(n)) return n > 1 ? n / 100 : n;
  }
  return fallback;
}

function parseDim(
  val: unknown,
  total: number,
  fallback: number,
  vminBase = 1080
): number {
  if (val == null) return fallback;
  if (typeof val === "number" && Number.isFinite(val)) return val;
  if (typeof val === "string") {
    const s = val.trim();
    const pct = /^(-?[\d.]+)\s*%$/.exec(s);
    if (pct) return (parseFloat(pct[1]) / 100) * total;
    const vmin = /^(-?[\d.]+)\s*vmin$/i.exec(s);
    if (vmin) return (parseFloat(vmin[1]) / 100) * vminBase;
    const px = /^(-?[\d.]+)\s*(?:px)?$/i.exec(s);
    if (px) return parseFloat(px[1]);
  }
  return fallback;
}

function parseDimKeyframes(
  val: unknown,
  total: number,
  fallback: number,
  elDuration = 10,
  vminBase = 1080
): {
  base: number;
  keyframes: KeyframeStop[];
} {
  if (Array.isArray(val)) {
    const stops: KeyframeStop[] = [];
    for (const item of val) {
      if (item && typeof item === "object") {
        const obj = item as Record<string, unknown>;
        const t =
          obj.time === "end"
            ? elDuration
            : typeof obj.time === "number"
              ? obj.time
              : 0;
        stops.push({
          time: t,
          value: parseDim(obj.value, total, fallback, vminBase),
          easing: typeof obj.easing === "string" ? obj.easing : "quadratic-in-out",
        });
      }
    }
    stops.sort((a, b) => a.time - b.time);
    return {
      base: stops.length > 0 ? stops[0].value : fallback,
      keyframes: stops,
    };
  }
  return {
    base: parseDim(val, total, fallback, vminBase),
    keyframes: [],
  };
}

function parseRotationDeg(val: unknown): number {
  if (typeof val === "number" && Number.isFinite(val)) return val;
  if (typeof val === "string") {
    const m = /^(-?[\d.]+)\s*(?:°|deg)?$/i.exec(val.trim());
    if (m) return parseFloat(m[1]);
  }
  return 0;
}

function parseRotationKeyframes(
  val: unknown,
  elDuration = 10
): { base: number; keyframes: KeyframeStop[] } {
  if (Array.isArray(val)) {
    const stops: KeyframeStop[] = [];
    for (const item of val) {
      if (item && typeof item === "object") {
        const obj = item as Record<string, unknown>;
        const t =
          obj.time === "end"
            ? elDuration
            : typeof obj.time === "number"
              ? obj.time
              : 0;
        stops.push({
          time: t,
          value: parseRotationDeg(obj.value),
          easing: typeof obj.easing === "string" ? obj.easing : "quadratic-in-out",
        });
      }
    }
    stops.sort((a, b) => a.time - b.time);
    return {
      base: stops.length > 0 ? stops[0].value : 0,
      keyframes: stops,
    };
  }
  return { base: parseRotationDeg(val), keyframes: [] };
}

function parseOpacityKeyframes(
  val: unknown,
  elDuration = 10
): { base: number; keyframes: KeyframeStop[] } {
  if (Array.isArray(val)) {
    const stops: KeyframeStop[] = [];
    for (const item of val) {
      if (item && typeof item === "object") {
        const obj = item as Record<string, unknown>;
        const t =
          obj.time === "end"
            ? elDuration
            : typeof obj.time === "number"
              ? obj.time
              : 0;
        stops.push({
          time: t,
          value: parsePct(obj.value, 1),
          easing: typeof obj.easing === "string" ? obj.easing : "quadratic-in-out",
        });
      }
    }
    stops.sort((a, b) => a.time - b.time);
    return {
      base: stops.length > 0 ? stops[0].value : 1,
      keyframes: stops,
    };
  }
  return { base: parsePct(val, 1), keyframes: [] };
}

function parseFontSize(val: unknown, canvasW: number, canvasH: number): number | undefined {
  if (val == null) return undefined;
  if (Array.isArray(val) && val.length > 0 && typeof val[0] === "object" && val[0] !== null) {
    return parseFontSize((val[0] as Record<string, unknown>).value, canvasW, canvasH);
  }
  if (typeof val === "number" && Number.isFinite(val)) return val;
  if (typeof val === "string") {
    const s = val.trim();
    const vmin = /^([\d.]+)\s*vmin$/i.exec(s);
    if (vmin) return (parseFloat(vmin[1]) / 100) * Math.min(canvasW, canvasH);
    const vh = /^([\d.]+)\s*vh$/i.exec(s);
    if (vh) return (parseFloat(vh[1]) / 100) * canvasH;
    const vw = /^([\d.]+)\s*vw$/i.exec(s);
    if (vw) return (parseFloat(vw[1]) / 100) * canvasW;
    const px = /^([\d.]+)\s*(?:px|pt)?$/i.exec(s);
    if (px) return parseFloat(px[1]);
  }
  return undefined;
}

function parseScaleValue(val: unknown): number {
  if (typeof val === "number" && Number.isFinite(val)) return val > 10 ? val / 100 : val;
  if (typeof val === "string") {
    const m = /^(-?[\d.]+)\s*%$/.exec(val.trim());
    if (m) return parseFloat(m[1]) / 100;
    const n = parseFloat(val);
    if (Number.isFinite(n)) return n > 10 ? n / 100 : n;
  }
  return 1;
}

function parseScaleKeyframes(
  val: unknown,
  elDuration = 10
): {
  base: number;
  keyframes: KeyframeStop[];
} {
  if (Array.isArray(val)) {
    const stops: KeyframeStop[] = [];
    for (const item of val) {
      if (item && typeof item === "object") {
        const obj = item as Record<string, unknown>;
        const t =
          obj.time === "end"
            ? elDuration
            : typeof obj.time === "number"
              ? obj.time
              : 0;
        stops.push({
          time: t,
          value: parseScaleValue(obj.value),
          easing: typeof obj.easing === "string" ? obj.easing : "quadratic-in-out",
        });
      }
    }
    stops.sort((a, b) => a.time - b.time);
    return {
      base: stops.length > 0 ? stops[0].value : 1,
      keyframes: stops,
    };
  }
  return {
    base: parseScaleValue(val),
    keyframes: [],
  };
}

function applyEasing(p: number, easing?: string): number {
  const t = Math.max(0, Math.min(1, p));
  switch (easing) {
    case "linear":
      return t;
    case "quadratic-in":
      return t * t;
    case "quadratic-in-out":
      return t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
    case "cubic-out":
      return 1 - Math.pow(1 - t, 3);
    case "quadratic-out":
    default:
      return 1 - (1 - t) * (1 - t);
  }
}

export function sampleKeyframes(stops: KeyframeStop[], t: number, fallback = 1): number {
  if (stops.length === 0) return fallback;
  if (t <= stops[0].time) return stops[0].value;
  if (t >= stops[stops.length - 1].time) return stops[stops.length - 1].value;
  for (let i = 0; i < stops.length - 1; i++) {
    const a = stops[i];
    const b = stops[i + 1];
    if (t >= a.time && t <= b.time) {
      const span = Math.max(1e-5, b.time - a.time);
      const rawP = (t - a.time) / span;
      const p = applyEasing(rawP, b.easing || a.easing || "linear");
      return a.value + (b.value - a.value) * p;
    }
  }
  return fallback;
}

function resolveElementBoxAtTime(el: RenderElement, t: number): {
  boxLeft: number;
  boxTop: number;
  boxWidth: number;
  boxHeight: number;
  scaleX: number;
  scaleY: number;
} {
  const localT = t - el.startTime;
  const curX = sampleKeyframes(el.xKeyframes, localT, el.baseX);
  const curY = sampleKeyframes(el.yKeyframes, localT, el.baseY);
  const curScaleX = sampleKeyframes(el.scaleXKeyframes, localT, 1);
  const curScaleY = sampleKeyframes(el.scaleYKeyframes, localT, 1);
  const boxWidth = Math.max(16, el.baseWidth * curScaleX);
  const boxHeight = Math.max(16, el.baseHeight * curScaleY);
  const boxLeft = el.parentLeft + curX - el.xAnchor * boxWidth;
  const boxTop = el.parentTop + curY - el.yAnchor * boxHeight;
  return { boxLeft, boxTop, boxWidth, boxHeight, scaleX: curScaleX, scaleY: curScaleY };
}

function parseFill(el: Record<string, unknown>): {
  color: string;
  gradient?: RenderElement["fillGradient"];
} {
  const fc = el.fill_color;
  if (typeof fc === "string") {
    return { color: fc };
  }
  if (Array.isArray(fc) && fc.length > 0) {
    const stops: GradientStop[] = [];
    for (let i = 0; i < fc.length; i++) {
      const item = fc[i] as Record<string, unknown>;
      if (item && typeof item.color === "string") {
        stops.push({
          offset: parsePct(item.offset, i / Math.max(1, fc.length - 1)),
          color: item.color,
        });
      }
    }
    if (stops.length >= 2) {
      return {
        color: stops[0].color,
        gradient: {
          stops,
          x0: parsePct(el.fill_x0, 0.5),
          y0: parsePct(el.fill_y0, 0),
          x1: parsePct(el.fill_x1, 0.5),
          y1: parsePct(el.fill_y1, 1),
        },
      };
    }
    if (stops.length === 1) {
      return { color: stops[0].color };
    }
  }
  return { color: "#ffffff" };
}

function parseAnimations(raw: unknown): ElementAnimation[] {
  if (!Array.isArray(raw)) return [];
  const list: ElementAnimation[] = [];
  for (const a of raw) {
    if (!a || typeof a !== "object") continue;
    const obj = a as Record<string, unknown>;
    const timeVal = obj.time === "end" ? "end" : typeof obj.time === "number" ? obj.time : 0;
    list.push({
      type: String(obj.type || "fade"),
      time: timeVal,
      duration: typeof obj.duration === "number" && obj.duration > 0 ? obj.duration : 0.7,
      easing: typeof obj.easing === "string" ? obj.easing : "quadratic-out",
      reversed: Boolean(obj.reversed || timeVal === "end"),
      split: typeof obj.split === "string" ? obj.split : undefined,
      order: typeof obj.order === "string" ? obj.order : undefined,
      scope: typeof obj.scope === "string" ? obj.scope : undefined,
    });
  }
  return list;
}

export function parseRenderScript(
  rawJson: Record<string, unknown>,
  fallbackDuration = 20
): ParsedRenderScript {
  const src = (rawJson.source as Record<string, unknown>) || rawJson;
  const width = typeof src.width === "number" ? src.width : 1080;
  const height = typeof src.height === "number" ? src.height : 1920;
  const vminBase = Math.min(width, height);
  const fps = typeof src.frame_rate === "number" ? src.frame_rate : 30;
  const explicitDuration =
    typeof src.duration === "number" && src.duration > 0 ? src.duration : 0;

  const rootScaleX: KeyframeStop[] = [];
  const rootScaleY: KeyframeStop[] = [];
  let maxTime = explicitDuration > 0 ? explicitDuration : fallbackDuration;
  const elements: RenderElement[] = [];
  const fontSet = new Set<string>();
  const sceneMap = new Map<string, RenderSceneSummary>();
  const seenFieldIds = new Map<string, number>();

  const allocateFieldId = (
    rawName: string,
    suffix: "text" | "source",
    isDynamic: boolean
  ) => {
    const baseKey = `${rawName}.${suffix}`;
    if (!isDynamic) return baseKey;
    const count = (seenFieldIds.get(baseKey) || 0) + 1;
    seenFieldIds.set(baseKey, count);
    return count === 1 ? baseKey : `${rawName}#${count}.${suffix}`;
  };

  function walk(
    els: Record<string, unknown>[],
    parentLeft: number,
    parentTop: number,
    parentW: number,
    parentH: number,
    parentStart: number,
    parentEnd: number,
    depth: number,
    ancestors: CompositionTransform[]
  ) {
    for (const el of els) {
      const tp = String(el.type || "");
      const name = String(el.name || el.id || "Element");
      const relTime = typeof el.time === "number" ? el.time : 0;
      const startTime = parentStart + relTime;
      const hasDur = typeof el.duration === "number" && el.duration > 0;
      const rawEnd = hasDur ? startTime + Number(el.duration) : parentEnd;
      const endTime = Number.isFinite(parentEnd) ? Math.min(parentEnd, rawEnd) : rawEnd;
      const elDuration = Number.isFinite(endTime)
        ? Math.max(0.1, endTime - startTime)
        : explicitDuration || fallbackDuration;

      if (Number.isFinite(endTime) && endTime > maxTime) {
        maxTime = endTime;
      }

      const sxParsed = parseScaleKeyframes(el.x_scale, elDuration);
      const syParsed = parseScaleKeyframes(el.y_scale, elDuration);
      const xParsed = parseDimKeyframes(el.x, parentW, parentW * 0.5, elDuration, vminBase);
      const yParsed = parseDimKeyframes(el.y, parentH, parentH * 0.5, elDuration, vminBase);
      const rotParsed = parseRotationKeyframes(
        el.z_rotation ?? el.rotation,
        elDuration
      );
      const opParsed = parseOpacityKeyframes(el.opacity, elDuration);

      const rawW = parseDim(
        el.width,
        parentW,
        tp === "image" ? parentW * 0.4 : tp === "shape" ? parentW * 0.3 : parentW,
        vminBase
      );
      const rawH = parseDim(
        el.height,
        parentH,
        tp === "image" ? parentH * 0.25 : tp === "shape" ? 0 : parentH * 0.08,
        vminBase
      );
      // If scale is static, bake into baseWidth/baseHeight; if keyframed, keep baseWidth unscaled and apply scaleKeyframes at runtime
      const baseWidth = sxParsed.keyframes.length > 0 ? rawW : rawW * sxParsed.base;
      const baseHeight = syParsed.keyframes.length > 0 ? rawH : rawH * syParsed.base;

      const xAnchor = parsePct(el.x_anchor, 0.5);
      const yAnchor = parsePct(el.y_anchor, 0.5);

      const minBoxDim = tp === "shape" ? 0 : 16;
      const initW = Math.max(
        minBoxDim,
        baseWidth * (sxParsed.keyframes.length > 0 ? sxParsed.base : 1)
      );
      const initH = Math.max(
        minBoxDim,
        baseHeight * (syParsed.keyframes.length > 0 ? syParsed.base : 1)
      );
      const boxLeft = parentLeft + xParsed.base - xAnchor * initW;
      const boxTop = parentTop + yParsed.base - yAnchor * initH;

      if (tp === "composition") {
        const compW = el.width != null ? parseDim(el.width, parentW, parentW, vminBase) : parentW;
        const compH = el.height != null ? parseDim(el.height, parentH, parentH, vminBase) : parentH;
        const compAnims = parseAnimations(el.animations);
        const hasAnimatedTransform =
          xParsed.keyframes.length > 0 ||
          yParsed.keyframes.length > 0 ||
          sxParsed.keyframes.length > 0 ||
          syParsed.keyframes.length > 0 ||
          sxParsed.base !== 1 ||
          syParsed.base !== 1 ||
          rotParsed.base !== 0 ||
          rotParsed.keyframes.length > 0 ||
          opParsed.base !== 1 ||
          opParsed.keyframes.length > 0 ||
          compAnims.length > 0;

        let nextAncestors = ancestors;
        let childParentLeft =
          el.x != null ? parentLeft + xParsed.base - xAnchor * compW : parentLeft;
        let childParentTop =
          el.y != null ? parentTop + yParsed.base - yAnchor * compH : parentTop;

        if (hasAnimatedTransform) {
          nextAncestors = [
            ...ancestors,
            {
              startTime,
              endTime: Number.isFinite(endTime)
                ? endTime
                : explicitDuration || maxTime || fallbackDuration,
              width: compW,
              height: compH,
              xAnchor,
              yAnchor,
              baseX: parentLeft + (el.x != null ? xParsed.base : xAnchor * compW),
              baseY: parentTop + (el.y != null ? yParsed.base : yAnchor * compH),
              baseScaleX: sxParsed.base,
              baseScaleY: syParsed.base,
              baseRotation: rotParsed.base,
              xKeyframes: xParsed.keyframes.map((k) => ({
                ...k,
                value: parentLeft + k.value,
              })),
              yKeyframes: yParsed.keyframes.map((k) => ({
                ...k,
                value: parentTop + k.value,
              })),
              scaleXKeyframes: sxParsed.keyframes,
              scaleYKeyframes: syParsed.keyframes,
              rotationKeyframes: rotParsed.keyframes,
              opacity: opParsed.base,
              opacityKeyframes: opParsed.keyframes,
              animations: compAnims,
            },
          ];
          childParentLeft = 0;
          childParentTop = 0;
        }

        const children = Array.isArray(el.elements)
          ? (el.elements as Record<string, unknown>[])
          : [];

        const hasDynamicDescendant = (nodes: Record<string, unknown>[]): boolean =>
          nodes.some(
            (n) =>
              Boolean(n.dynamic) ||
              (Array.isArray(n.elements) &&
                hasDynamicDescendant(n.elements as Record<string, unknown>[]))
          );

        if (typeof el.time === "number" && hasDynamicDescendant(children)) {
          const sceneEnd = Number.isFinite(endTime) ? endTime : startTime + 6;
          const sceneSpan = Math.max(0.5, sceneEnd - startTime);
          const sceneKey = `${startTime.toFixed(2)}_${sceneEnd.toFixed(2)}`;
          if (!sceneMap.has(sceneKey)) {
            const safeEndOffset = Math.min(0.5, sceneSpan * 0.25);
            sceneMap.set(sceneKey, {
              index: sceneMap.size,
              name,
              startTime,
              endTime: sceneEnd,
              previewTime: Math.min(
                sceneEnd - safeEndOffset,
                startTime + Math.min(6.8, sceneSpan * 0.52)
              ),
            });
          }
        }

        walk(
          children,
          childParentLeft,
          childParentTop,
          compW,
          compH,
          startTime,
          endTime,
          depth + 1,
          nextAncestors
        );
        continue;
      }

      if (tp === "text") {
        const rawFontFamily =
          typeof el.font_family === "string" ? el.font_family.trim() : "Cinzel";
        const fontFamily = resolveFontFamily(rawFontFamily);
        if (fontFamily) fontSet.add(fontFamily);

        const rawWeight = el.font_weight;
        let fontWeight = 500;
        if (typeof rawWeight === "number") fontWeight = rawWeight;
        else if (typeof rawWeight === "string") {
          const n = parseInt(rawWeight, 10);
          if (Number.isFinite(n)) fontWeight = n;
          else if (/bold/i.test(rawWeight)) fontWeight = 700;
        }

        const fill = parseFill(el);
        const lineHeightPct = parsePct(el.line_height, 1.2);
        const lineHeight =
          lineHeightPct < 0.6 ? 1.2 : lineHeightPct > 3 ? lineHeightPct / 100 : lineHeightPct;
        const isDynamic = Boolean(el.dynamic);

        elements.push({
          id: String(el.id || `${name}_${elements.length}`),
          name,
          fieldId: allocateFieldId(name, "text", isDynamic),
          type: "text",
          dynamic: isDynamic,
          track: typeof el.track === "number" ? el.track : 10,
          startTime,
          endTime: Number.isFinite(endTime) ? endTime : Number.POSITIVE_INFINITY,
          ancestorTransforms: ancestors,
          parentLeft,
          parentTop,
          baseX: xParsed.base,
          baseY: yParsed.base,
          baseWidth: Math.max(20, baseWidth),
          baseHeight: Math.max(16, baseHeight),
          xAnchor,
          yAnchor,
          xKeyframes: xParsed.keyframes,
          yKeyframes: yParsed.keyframes,
          scaleXKeyframes: sxParsed.keyframes,
          scaleYKeyframes: syParsed.keyframes,
          baseRotation: rotParsed.base,
          rotationKeyframes: rotParsed.keyframes,
          opacityKeyframes: opParsed.keyframes,
          boxLeft,
          boxTop,
          boxWidth: Math.max(20, initW),
          boxHeight: Math.max(16, initH),
          text: typeof el.text === "string" ? el.text : "",
          fontFamily,
          fontWeight,
          fontItalic: String(el.font_style || "").toLowerCase() === "italic",
          fontSize: parseFontSize(el.font_size, width, height),
          fontSizeMax: parseFontSize(el.font_size_maximum, width, height),
          lineHeight,
          letterSpacing:
            typeof el.letter_spacing === "string"
              ? parsePct(el.letter_spacing, 0)
              : typeof el.letter_spacing === "number"
                ? el.letter_spacing / 100
                : 0,
          textTransform: typeof el.text_transform === "string" ? el.text_transform : undefined,
          xAlignment: parsePct(el.x_alignment, 0.5),
          yAlignment: parsePct(el.y_alignment, 0.5),
          fillColor: fill.color,
          fillGradient: fill.gradient,
          strokeColor: typeof el.stroke_color === "string" ? el.stroke_color : undefined,
          strokeWidth: parseFontSize(el.stroke_width, width, height) || 0,
          shadowColor: typeof el.shadow_color === "string" ? el.shadow_color : undefined,
          shadowBlur: parseFontSize(el.shadow_blur, width, height) || 0,
          shadowX: parseFontSize(el.shadow_x, width, height) || 0,
          shadowY: parseFontSize(el.shadow_y, width, height) || 0,
          opacity: opParsed.base,
          animations: parseAnimations(el.animations),
        });
      } else if (tp === "image") {
        const isDynamic = Boolean(el.dynamic);
        const rawSrc = typeof el.source === "string" ? el.source : "";
        elements.push({
          id: String(el.id || `${name}_${elements.length}`),
          name,
          fieldId: allocateFieldId(name, "source", isDynamic),
          type: "image",
          dynamic: isDynamic,
          track: typeof el.track === "number" ? el.track : 5,
          startTime,
          endTime: Number.isFinite(endTime) ? endTime : Number.POSITIVE_INFINITY,
          ancestorTransforms: ancestors,
          parentLeft,
          parentTop,
          baseX: xParsed.base,
          baseY: yParsed.base,
          baseWidth: Math.max(16, baseWidth),
          baseHeight: Math.max(16, baseHeight),
          xAnchor,
          yAnchor,
          xKeyframes: xParsed.keyframes,
          yKeyframes: yParsed.keyframes,
          scaleXKeyframes: sxParsed.keyframes,
          scaleYKeyframes: syParsed.keyframes,
          baseRotation: rotParsed.base,
          rotationKeyframes: rotParsed.keyframes,
          opacityKeyframes: opParsed.keyframes,
          boxLeft,
          boxTop,
          boxWidth: Math.max(16, initW),
          boxHeight: Math.max(16, initH),
          text: "",
          fontFamily: "Cinzel",
          fontWeight: 500,
          fontItalic: false,
          lineHeight: 1.2,
          letterSpacing: 0,
          xAlignment: 0.5,
          yAlignment: 0.5,
          fillColor: "#ffffff",
          strokeWidth: 0,
          shadowBlur: 0,
          shadowX: 0,
          shadowY: 0,
          source: rawSrc,
          colorOverlay: typeof el.color_overlay === "string" ? el.color_overlay : undefined,
          borderRadius: parseDim(el.border_radius, Math.min(initW, initH), 0, vminBase),
          opacity: opParsed.base,
          animations: parseAnimations(el.animations),
        });
      } else if (tp === "shape") {
        const fill =
          el.fill_color != null ? parseFill(el) : { color: "transparent" };
        elements.push({
          id: String(el.id || `${name}_${elements.length}`),
          name,
          fieldId: `${name}.shape`,
          type: "shape",
          dynamic: false,
          track: typeof el.track === "number" ? el.track : 4,
          startTime,
          endTime: Number.isFinite(endTime) ? endTime : Number.POSITIVE_INFINITY,
          ancestorTransforms: ancestors,
          parentLeft,
          parentTop,
          baseX: xParsed.base,
          baseY: yParsed.base,
          baseWidth: Math.max(0, baseWidth),
          baseHeight: Math.max(0, baseHeight),
          xAnchor,
          yAnchor,
          xKeyframes: xParsed.keyframes,
          yKeyframes: yParsed.keyframes,
          scaleXKeyframes: sxParsed.keyframes,
          scaleYKeyframes: syParsed.keyframes,
          baseRotation: rotParsed.base,
          rotationKeyframes: rotParsed.keyframes,
          opacityKeyframes: opParsed.keyframes,
          boxLeft,
          boxTop,
          boxWidth: Math.max(0, initW),
          boxHeight: Math.max(0, initH),
          text: "",
          fontFamily: "Cinzel",
          fontWeight: 500,
          fontItalic: false,
          lineHeight: 1.2,
          letterSpacing: 0,
          xAlignment: 0.5,
          yAlignment: 0.5,
          fillColor: fill.color,
          fillGradient: fill.gradient,
          strokeColor: typeof el.stroke_color === "string" ? el.stroke_color : undefined,
          strokeWidth: parseFontSize(el.stroke_width, width, height) || 2,
          shadowBlur: 0,
          shadowX: 0,
          shadowY: 0,
          shapePath: typeof el.path === "string" ? el.path : undefined,
          colorOverlay: typeof el.color_overlay === "string" ? el.color_overlay : undefined,
          borderRadius: parseDim(el.border_radius, Math.min(initW || 100, initH || 100), 0, vminBase),
          opacity: opParsed.base,
          animations: parseAnimations(el.animations),
        });
      }
    }
  }

  const rootEls = Array.isArray(src.elements)
    ? (src.elements as Record<string, unknown>[])
    : [];
  walk(rootEls, 0, 0, width, height, 0, Number.POSITIVE_INFINITY, 0, []);

  if (maxTime <= 0) {
    maxTime = fallbackDuration;
  }

  for (const el of elements) {
    if (Number.isFinite(el.startTime) && el.startTime >= maxTime) {
      maxTime = el.startTime + 6;
    }
  }

  for (const el of elements) {
    if (!Number.isFinite(el.endTime) || el.endTime > maxTime) {
      el.endTime = maxTime;
    }
    if (el.endTime <= el.startTime) {
      el.endTime = Math.max(maxTime, el.startTime + 4);
    }
    for (const tr of el.ancestorTransforms) {
      if (!Number.isFinite(tr.endTime) || tr.endTime > maxTime) {
        tr.endTime = maxTime;
      }
    }
  }

  // Pre-sort elements by track once at parse time so frame rendering never sorts per frame
  elements.sort((a, b) => a.track - b.track);

  // Precompute Hindu/Ganesh motif detection once at parse time (never per frame)
  const allScriptText = elements
    .filter((e) => e.type === "text")
    .map((e) => `${e.name} ${e.text}`)
    .join(" ");
  const hasNonHinduCue =
    /\b(nikah|bismillah|allah|quran|mashallah|inshallah|walima|eid|mubarak|christian|church|jesus|christ|holy matrimony|anand karaj|waheguru|ik onkar|gurudwara|sikh|jain|parna|navkar|namokar|mahavir|jinendra|tapasya|tapasvi|derasar|varsitap|paryushan|tirthankar|birthday|baby shower|gender reveal|pool party|cocktail|retirement)\b|(જિનેન્દ્ર|પારણા|તપસ્યા|વર્ષીતપ|દેરાસર|જૈન|जिनेंद्र|पारणा|तपस्या|जैन)/i.test(
      allScriptText
    );
  const hasGaneshCue =
    !hasNonHinduCue &&
    /(श्री\s*गणेश|गणेशाय|ganesh|ganpati|bappa|shlok|namah|mantra|ॐ)/i.test(
      allScriptText
    );

  const scenes = Array.from(sceneMap.values())
    .sort((a, b) => a.startTime - b.startTime)
    .map((sc, i) => ({ ...sc, index: i }));

  return {
    width,
    height,
    fps,
    duration: Math.max(1, maxTime),
    rootScaleX,
    rootScaleY,
    elements,
    fonts: Array.from(fontSet),
    scenes,
    hasGaneshCue,
  };
}

function deterministicHash(str: string, index: number): number {
  let h = 2166136261 ^ index;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return ((h >>> 0) % 1000) / 1000;
}

function applyTransform(text: string, transform?: string): string {
  if (!transform) return text;
  if (transform === "uppercase") return text.toUpperCase();
  if (transform === "lowercase") return text.toLowerCase();
  if (transform === "capitalize") {
    return text.replace(/\b\w/g, (c) => c.toUpperCase());
  }
  return text;
}

function wrapTextToWidth(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  letterSpacingPx: number
): string[] {
  const paragraphs = text.split("\n");
  const lines: string[] = [];

  const measure = (s: string) => {
    if (!s) return 0;
    return ctx.measureText(s).width + Math.max(0, s.length - 1) * letterSpacingPx;
  };

  for (const para of paragraphs) {
    if (!para.trim()) {
      lines.push("");
      continue;
    }
    const words = para.split(/\s+/);
    let current = "";
    for (const word of words) {
      const candidate = current ? `${current} ${word}` : word;
      if (measure(candidate) > maxWidth && current) {
        lines.push(current);
        current = word;
      } else {
        current = candidate;
      }
    }
    if (current) lines.push(current);
  }
  return lines.length ? lines : [""];
}

interface CachedTextLayout {
  fontSize: number;
  lines: string[];
  lineWidths: number[];
  letterSpacingPx: number;
  fontStr: string;
}

const MAX_TEXT_LAYOUT_CACHE = 512;
const textLayoutCache = new Map<string, CachedTextLayout>();

function setTextLayoutCache(key: string, val: CachedTextLayout): void {
  if (textLayoutCache.size >= MAX_TEXT_LAYOUT_CACHE) {
    const oldest = textLayoutCache.keys().next().value;
    if (oldest) textLayoutCache.delete(oldest);
  }
  textLayoutCache.set(key, val);
}

function fitFontSize(
  ctx: CanvasRenderingContext2D,
  text: string,
  el: RenderElement,
  boxWidth: number,
  boxHeight: number,
  fontFamily: string,
  fontWeight: number,
  fontItalic: boolean,
  sizeScale: number,
  fontRevision = 0
): CachedTextLayout {
  const cacheKey = `${el.id}|${text}|${fontFamily}|${fontWeight}|${fontItalic ? 1 : 0}|${sizeScale.toFixed(2)}|${Math.round(boxWidth)}|${Math.round(boxHeight)}|${fontRevision}`;
  const hit = textLayoutCache.get(cacheKey);
  if (hit) return hit;

  const maxAllowed = el.fontSize
    ? el.fontSize
    : Math.min(el.fontSizeMax || boxHeight * 0.96, boxHeight * 1.05, 220);

  let lo = 10;
  let hi = Math.max(12, Math.round(maxAllowed));
  let best = lo;
  let bestLines = [text];

  if (el.fontSize) {
    hi = Math.max(12, Math.round(el.fontSize));
  }

  for (let iter = 0; iter < 11; iter++) {
    const mid = (lo + hi) / 2;
    const lsPx = el.letterSpacing * mid;
    ctx.font = `${fontItalic ? "italic " : ""}${fontWeight} ${mid}px "${fontFamily}", Georgia, serif`;
    const wrapped = wrapTextToWidth(ctx, text, boxWidth * 0.99, lsPx);
    const totalH =
      wrapped.length === 1
        ? mid * Math.min(el.lineHeight, 1.15)
        : mid + (wrapped.length - 1) * mid * el.lineHeight;
    let widest = 0;
    for (const ln of wrapped) {
      const w = ctx.measureText(ln).width + Math.max(0, ln.length - 1) * lsPx;
      if (w > widest) widest = w;
    }
    if (totalH <= boxHeight * 0.94 && widest <= boxWidth * 1.0) {
      best = mid;
      bestLines = wrapped;
      lo = mid + 0.5;
    } else {
      hi = mid - 0.5;
    }
  }

  const finalSize = Math.max(10, best * sizeScale);
  const lsPx = el.letterSpacing * finalSize;
  const fontStr = `${fontItalic ? "italic " : ""}${fontWeight} ${finalSize}px "${fontFamily}", Georgia, serif`;
  ctx.font = fontStr;
  const finalLines =
    Math.abs(sizeScale - 1) > 0.01
      ? wrapTextToWidth(ctx, text, boxWidth * 1.05, lsPx)
      : bestLines;
  const lineWidths = finalLines.map((ln) =>
    ln ? ctx.measureText(ln).width + Math.max(0, ln.length - 1) * lsPx : 0
  );

  const layout: CachedTextLayout = {
    fontSize: finalSize,
    lines: finalLines,
    lineWidths,
    letterSpacingPx: lsPx,
    fontStr,
  };
  setTextLayoutCache(cacheKey, layout);
  return layout;
}

function drawOrnamentalDivider(
  ctx: CanvasRenderingContext2D,
  boxLeft: number,
  boxTop: number,
  boxWidth: number,
  boxHeight: number,
  color: string,
  alpha: number
) {
  const cx = boxLeft + boxWidth / 2;
  const cy = boxTop + boxHeight / 2;
  const halfW = Math.min(180, Math.max(46, Math.min(boxWidth, boxHeight) * 0.72));

  ctx.save();
  ctx.globalAlpha = alpha * 0.8;
  ctx.fillStyle = color;

  const grad = ctx.createLinearGradient(cx - halfW, cy, cx + halfW, cy);
  grad.addColorStop(0, "rgba(0,0,0,0)");
  grad.addColorStop(0.25, color);
  grad.addColorStop(0.5, color);
  grad.addColorStop(0.75, color);
  grad.addColorStop(1, "rgba(0,0,0,0)");
  ctx.strokeStyle = grad;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(cx - halfW, cy);
  ctx.lineTo(cx + halfW, cy);
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(cx, cy - 6);
  ctx.lineTo(cx + 6, cy);
  ctx.lineTo(cx, cy + 6);
  ctx.lineTo(cx - 6, cy);
  ctx.closePath();
  ctx.fill();

  ctx.beginPath();
  ctx.arc(cx - 18, cy, 2.2, 0, Math.PI * 2);
  ctx.arc(cx + 18, cy, 2.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function getStaggeredUnitProgress(
  globalP: number,
  unitIdx: number,
  totalUnits: number,
  seedKey: string,
  randomOrder: boolean
): number {
  if (globalP >= 0.999) return 1;
  if (globalP <= 0.001) return 0;
  if (totalUnits <= 1) return globalP;

  const normIdx = randomOrder
    ? deterministicHash(seedKey, unitIdx)
    : unitIdx / Math.max(1, totalUnits - 1);
  const windowSize = 0.42;
  const start = normIdx * (1 - windowSize);
  const local = (globalP - start) / windowSize;
  return Math.max(0, Math.min(1, local));
}

function computeAnimWindowState(
  animations: ElementAnimation[],
  startTime: number,
  endTime: number,
  t: number
): {
  enterAnim?: ElementAnimation;
  enterP: number;
  exitAnim?: ElementAnimation;
  exitP: number;
} {
  const localT = t - startTime;
  const remaining = endTime - t;

  const enterAnim = animations.find((a) => !a.reversed && a.time !== "end");
  const exitAnim = animations.find((a) => a.reversed || a.time === "end");

  let enterP = 1;
  if (enterAnim) {
    const startOffset = typeof enterAnim.time === "number" ? enterAnim.time : 0;
    const raw = (localT - startOffset) / Math.max(0.05, enterAnim.duration);
    enterP = applyEasing(raw, enterAnim.easing);
  }

  let exitP = 1;
  if (exitAnim) {
    const exitDur = Math.max(0.05, exitAnim.duration);
    const exitStartLocal =
      typeof exitAnim.time === "number" ? exitAnim.time : endTime - startTime - exitDur;
    const exitRemaining = exitStartLocal + exitDur - localT;
    if (localT >= exitStartLocal) {
      const raw = Math.max(0, exitRemaining) / exitDur;
      exitP = applyEasing(raw, exitAnim.easing);
    } else if (remaining < exitDur && exitAnim.time === "end") {
      const raw = remaining / exitDur;
      exitP = applyEasing(raw, exitAnim.easing);
    }
  }

  return { enterAnim, enterP, exitAnim, exitP };
}

function drawShapeElement(
  ctx: CanvasRenderingContext2D,
  el: RenderElement,
  boxLeft: number,
  boxTop: number,
  boxWidth: number,
  boxHeight: number,
  alpha: number,
  animScale = 1
) {
  ctx.save();
  ctx.globalAlpha = alpha;
  const strokeCol = el.strokeColor || el.colorOverlay;
  const fillCol =
    el.fillColor && el.fillColor !== "transparent" ? el.fillColor : undefined;
  const strokeW = Math.max(1.5, el.strokeWidth || 2.5);

  const cx = boxLeft + boxWidth / 2;
  const cy = boxTop + boxHeight / 2;
  if (animScale !== 1) {
    ctx.translate(cx, cy);
    ctx.scale(animScale, animScale);
    ctx.translate(-cx, -cy);
  }

  const rawPath = (el.shapePath || "").trim();
  // Detect simple 2-point line segment path e.g. "M 291.5 505.6 L 291.5 586.5"
  const lineMatch = /^M\s*(-?[\d.]+)\s+(-?[\d.]+)\s+L\s*(-?[\d.]+)\s+(-?[\d.]+)\s*$/i.exec(
    rawPath
  );
  if (lineMatch) {
    const x1 = parseFloat(lineMatch[1]);
    const y1 = parseFloat(lineMatch[2]);
    const x2 = parseFloat(lineMatch[3]);
    const y2 = parseFloat(lineMatch[4]);
    const dx = x2 - x1;
    const dy = y2 - y1;
    const startX = el.parentLeft + el.baseX;
    const startY = el.parentTop + el.baseY;
    ctx.beginPath();
    ctx.moveTo(startX, startY);
    ctx.lineTo(startX + dx, startY + dy);
    ctx.strokeStyle = strokeCol || fillCol || "#d4af37";
    ctx.lineWidth = strokeW;
    ctx.lineCap = "round";
    ctx.stroke();
    ctx.restore();
    return;
  }

  // Horizontal or vertical thin divider shape (e.g. width: 43.3%, height: 0%)
  if (boxHeight <= 2 && boxWidth > 4) {
    ctx.beginPath();
    ctx.moveTo(boxLeft, boxTop);
    ctx.lineTo(boxLeft + boxWidth, boxTop);
    ctx.strokeStyle = strokeCol || fillCol || "#d4af37";
    ctx.lineWidth = strokeW;
    ctx.lineCap = "round";
    ctx.stroke();
    ctx.restore();
    return;
  }
  if (boxWidth <= 2 && boxHeight > 4) {
    ctx.beginPath();
    ctx.moveTo(boxLeft, boxTop);
    ctx.lineTo(boxLeft, boxTop + boxHeight);
    ctx.strokeStyle = strokeCol || fillCol || "#d4af37";
    ctx.lineWidth = strokeW;
    ctx.lineCap = "round";
    ctx.stroke();
    ctx.restore();
    return;
  }

  // Standard rectangle / rounded box shape
  const r = el.borderRadius || 0;
  ctx.beginPath();
  if (r > 0) {
    ctx.roundRect(boxLeft, boxTop, boxWidth, boxHeight, r);
  } else {
    ctx.rect(boxLeft, boxTop, boxWidth, boxHeight);
  }
  if (fillCol) {
    ctx.fillStyle = fillCol;
    ctx.fill();
  }
  if (strokeCol) {
    ctx.strokeStyle = strokeCol;
    ctx.lineWidth = strokeW;
    ctx.stroke();
  }
  ctx.restore();
}

export function renderScriptFrameToCanvas(
  ctx: CanvasRenderingContext2D,
  script: ParsedRenderScript,
  t: number,
  values: Record<string, string>,
  styleOverrides: Record<string, FieldStyleOverride>,
  imageCache: Map<string, HTMLImageElement>,
  fontRevision = 0
) {
  // script.elements is already pre-sorted by track in parseRenderScript()
  let fallbackOrnamentColor = "#9a7b2c";
  for (let i = 0; i < script.elements.length; i++) {
    const e = script.elements[i];
    if (t >= e.startTime && t <= e.endTime && e.type === "text" && e.fillColor) {
      fallbackOrnamentColor = e.fillColor;
      break;
    }
  }

  const scriptHasGaneshCue = Boolean(script.hasGaneshCue);

  for (let idx = 0; idx < script.elements.length; idx++) {
    const el = script.elements[idx];
    if (t < el.startTime || t > el.endTime) continue;
    const { enterAnim, enterP, exitAnim, exitP } = computeAnimWindowState(
      el.animations,
      el.startTime,
      el.endTime,
      t
    );
    const localT = t - el.startTime;
    const baseOpacity = sampleKeyframes(el.opacityKeyframes, localT, el.opacity);

    // Evaluate ancestor composition transforms & composition-level animations
    let ancestorAlpha = 1;
    let skipElement = false;
    if (el.ancestorTransforms && el.ancestorTransforms.length > 0) {
      for (const tr of el.ancestorTransforms) {
        const compLocalT = t - tr.startTime;
        const compOp = sampleKeyframes(tr.opacityKeyframes, compLocalT, tr.opacity);
        const compAnimState = computeAnimWindowState(
          tr.animations,
          tr.startTime,
          tr.endTime,
          t
        );
        ancestorAlpha *= compOp * Math.min(compAnimState.enterP, compAnimState.exitP);
        if (ancestorAlpha <= 0.005) {
          skipElement = true;
          break;
        }
      }
    }
    if (skipElement) continue;

    const combinedAlpha = baseOpacity * ancestorAlpha * Math.min(enterP, exitP);
    if (combinedAlpha <= 0.005) continue;

    ctx.save();
    if (el.ancestorTransforms && el.ancestorTransforms.length > 0) {
      for (const tr of el.ancestorTransforms) {
        const compLocalT = t - tr.startTime;
        const tx = sampleKeyframes(tr.xKeyframes, compLocalT, tr.baseX);
        const ty = sampleKeyframes(tr.yKeyframes, compLocalT, tr.baseY);
        const sx = sampleKeyframes(tr.scaleXKeyframes, compLocalT, tr.baseScaleX);
        const sy = sampleKeyframes(tr.scaleYKeyframes, compLocalT, tr.baseScaleY);
        const rotDeg = sampleKeyframes(
          tr.rotationKeyframes,
          compLocalT,
          tr.baseRotation
        );
        ctx.translate(tx, ty);
        if (rotDeg !== 0) {
          ctx.rotate((rotDeg * Math.PI) / 180);
        }
        ctx.scale(sx, sy);
        ctx.translate(-tr.xAnchor * tr.width, -tr.yAnchor * tr.height);
      }
    }

    const { boxLeft, boxTop, boxWidth, boxHeight } = resolveElementBoxAtTime(el, t);
    const elRotDeg = sampleKeyframes(el.rotationKeyframes, localT, el.baseRotation);
    if (elRotDeg !== 0) {
      const pivotX = boxLeft + el.xAnchor * boxWidth;
      const pivotY = boxTop + el.yAnchor * boxHeight;
      ctx.translate(pivotX, pivotY);
      ctx.rotate((elRotDeg * Math.PI) / 180);
      ctx.translate(-pivotX, -pivotY);
    }

    if (el.type === "shape") {
      const activeAnim =
        enterP < 0.999 ? enterAnim : exitP < 0.999 ? exitAnim : undefined;
      const animP = enterP < 0.999 ? enterP : exitP;
      const animScale =
        activeAnim?.type === "scale" ? 0.1 + 0.9 * animP : 1;
      drawShapeElement(
        ctx,
        el,
        boxLeft,
        boxTop,
        boxWidth,
        boxHeight,
        combinedAlpha,
        animScale
      );
      ctx.restore();
      continue;
    }

    if (el.type === "image") {
      const customSrc = el.dynamic ? values[el.fieldId] : el.source;
      const isUrl =
        typeof customSrc === "string" &&
        (customSrc.startsWith("http://") ||
          customSrc.startsWith("https://") ||
          customSrc.startsWith("data:image") ||
          customSrc.startsWith("/"));

      if (isUrl && customSrc) {
        let img = imageCache.get(customSrc);
        if (!img) {
          img = new Image();
          img.crossOrigin = "anonymous";
          img.src = customSrc;
          imageCache.set(customSrc, img);
        }
        if (img.complete && img.naturalWidth > 0) {
          ctx.save();
          ctx.globalAlpha = combinedAlpha;
          const r = el.borderRadius || 0;
          ctx.beginPath();
          if (r > 0) {
            ctx.roundRect(boxLeft, boxTop, boxWidth, boxHeight, r);
          } else {
            ctx.rect(boxLeft, boxTop, boxWidth, boxHeight);
          }
          ctx.clip();

          const scale = Math.max(
            boxWidth / img.naturalWidth,
            boxHeight / img.naturalHeight
          );
          const dw = img.naturalWidth * scale;
          const dh = img.naturalHeight * scale;
          ctx.drawImage(
            img,
            boxLeft + (boxWidth - dw) / 2,
            boxTop + (boxHeight - dh) / 2,
            dw,
            dh
          );
          ctx.restore();
        }
      } else if (!el.dynamic) {
        const aspect = boxWidth / Math.max(1, boxHeight);
        const cxNorm = (boxLeft + boxWidth / 2) / Math.max(1, script.width);
        const isCentered = cxNorm >= 0.38 && cxNorm <= 0.62;
        const isMedallionBox =
          scriptHasGaneshCue &&
          isCentered &&
          !el.colorOverlay &&
          boxWidth >= 140 &&
          boxHeight >= 140 &&
          boxWidth <= 480 &&
          boxHeight <= 480 &&
          aspect >= 0.65 &&
          aspect <= 1.5;

        if (isMedallionBox) {
          const medallionUrl = r2ImageUrl("/ornaments/ganesh-medallion.png");
          let medImg = imageCache.get(medallionUrl);
          if (!medImg) {
            medImg = new Image();
            medImg.crossOrigin = "anonymous";
            medImg.src = medallionUrl;
            imageCache.set(medallionUrl, medImg);
          }
          if (medImg.complete && medImg.naturalWidth > 0) {
            const size = Math.min(boxWidth, boxHeight) * 0.86;
            const dx = boxLeft + (boxWidth - size) / 2;
            const dy = boxTop + (boxHeight - size) / 2;
            ctx.save();
            ctx.globalAlpha = combinedAlpha;
            ctx.drawImage(medImg, dx, dy, size, size);
            ctx.restore();
          }
        } else if (
          isCentered &&
          (aspect >= 1.7 || (Boolean(el.colorOverlay) && Math.max(boxWidth, boxHeight) <= 280))
        ) {
          const ornamentColor = el.colorOverlay || fallbackOrnamentColor;
          drawOrnamentalDivider(
            ctx,
            boxLeft,
            boxTop,
            boxWidth,
            boxHeight,
            ornamentColor,
            el.colorOverlay ? combinedAlpha : combinedAlpha * 0.55
          );
        }
      }
      ctx.restore();
      continue;
    }

    if (el.type === "text") {
      const rawText = el.dynamic
        ? values[el.fieldId] !== undefined
          ? values[el.fieldId]
          : el.text
        : el.text;
      const text = applyTransform(String(rawText || ""), el.textTransform).trim();
      if (!text) {
        ctx.restore();
        continue;
      }

      const ov = styleOverrides[el.fieldId] || {};
      const fontFamily = resolveFontFamily(ov.fontFamily || el.fontFamily || "Cinzel");
      const fontWeight = ov.bold ? 700 : el.fontWeight;
      const fontItalic = ov.italic ?? el.fontItalic;
      const sizeScale = ov.fontSizeScale || 1;
      const xAlign =
        ov.align === "left"
          ? 0
          : ov.align === "right"
            ? 1
            : ov.align === "center"
              ? 0.5
              : el.xAlignment;

      const { fontSize, lines, lineWidths, letterSpacingPx, fontStr } = fitFontSize(
        ctx,
        text,
        el,
        boxWidth,
        boxHeight,
        fontFamily,
        fontWeight,
        fontItalic,
        sizeScale,
        fontRevision
      );

      ctx.save();
      ctx.font = fontStr;
      ctx.textBaseline = "middle";

      let fillStyle: string | CanvasGradient = ov.color || el.fillColor || "#ffffff";
      if (!ov.color && el.fillGradient && el.fillGradient.stops.length >= 2) {
        const g = el.fillGradient;
        const grad = ctx.createLinearGradient(
          boxLeft + g.x0 * boxWidth,
          boxTop + g.y0 * boxHeight,
          boxLeft + g.x1 * boxWidth,
          boxTop + g.y1 * boxHeight
        );
        for (const s of g.stops) {
          grad.addColorStop(s.offset, s.color);
        }
        fillStyle = grad;
      }
      ctx.fillStyle = fillStyle;

      if (el.shadowColor) {
        ctx.shadowColor = el.shadowColor;
        ctx.shadowBlur = el.shadowBlur || 6;
        ctx.shadowOffsetX = el.shadowX || 0;
        ctx.shadowOffsetY = el.shadowY || 2;
      }

      const lineStep = fontSize * el.lineHeight;
      const totalBlockH =
        lines.length === 1
          ? fontSize
          : fontSize + (lines.length - 1) * lineStep;
      const startY =
        boxTop + (boxHeight - totalBlockH) * el.yAlignment + fontSize / 2;

      const activeAnim = enterP < 0.999 ? enterAnim : exitP < 0.999 ? exitAnim : undefined;
      const animP = enterP < 0.999 ? enterP : exitP;
      const isFly =
        activeAnim?.type === "text-fly" ||
        activeAnim?.type === "text-slide" ||
        activeAnim?.type === "slide";
      const isScale = activeAnim?.type === "text-scale" || activeAnim?.type === "scale";
      const isReveal = activeAnim?.type === "text-reveal";
      const splitMode = activeAnim?.split || "line";
      const isRandom = activeAnim?.order === "random";

      if (isReveal && animP < 0.999) {
        ctx.beginPath();
        ctx.rect(boxLeft - 20, boxTop - 40, (boxWidth + 40) * animP, boxHeight + 80);
        ctx.clip();
      }

      const allCharsCount = lines.reduce((acc, l) => acc + l.length, 0);
      const allWordsCount = lines.reduce(
        (acc, l) => acc + l.split(/\s+/).filter(Boolean).length,
        0
      );
      let charCursor = 0;
      let wordCursor = 0;

      for (let li = 0; li < lines.length; li++) {
        const line = lines[li];
        if (!line) continue;
        const y = startY + li * lineStep;
        const lineW = lineWidths[li];
        const lineLeft = boxLeft + (boxWidth - lineW) * xAlign;

        const isAnimatingPerChar =
          animP < 0.999 &&
          (splitMode === "letter" || isFly) &&
          !isReveal &&
          allCharsCount <= 160;
        const isAnimatingPerWord =
          animP < 0.999 && splitMode === "word" && !isReveal && !isAnimatingPerChar;

        if (isAnimatingPerChar) {
          let x = lineLeft;
          ctx.textAlign = "left";
          for (let ci = 0; ci < line.length; ci++) {
            const ch = line[ci];
            const cw = ctx.measureText(ch).width;
            const up = getStaggeredUnitProgress(
              animP,
              charCursor++,
              allCharsCount,
              el.id,
              isRandom
            );
            if (up > 0.01) {
              ctx.save();
              ctx.globalAlpha = baseOpacity * ancestorAlpha * up;
              const dy = isFly ? (1 - up) * 26 : (1 - up) * 8;
              const sc = isScale ? 0.84 + 0.16 * up : 1;
              if (sc !== 1) {
                ctx.translate(x + cw / 2, y + dy);
                ctx.scale(sc, sc);
                ctx.fillText(ch, -cw / 2, 0);
              } else {
                if (el.strokeColor && el.strokeWidth > 0) {
                  ctx.strokeStyle = el.strokeColor;
                  ctx.lineWidth = el.strokeWidth;
                  ctx.strokeText(ch, x, y + dy);
                }
                ctx.fillText(ch, x, y + dy);
              }
              ctx.restore();
            }
            x += cw + letterSpacingPx;
          }
        } else if (isAnimatingPerWord) {
          const words = line.split(/(\s+)/);
          let x = lineLeft;
          ctx.textAlign = "left";
          for (const token of words) {
            const tw =
              ctx.measureText(token).width +
              Math.max(0, token.length - 1) * letterSpacingPx;
            if (!token.trim()) {
              x += tw + letterSpacingPx;
              continue;
            }
            const up = getStaggeredUnitProgress(
              animP,
              wordCursor++,
              allWordsCount,
              el.id,
              isRandom
            );
            if (up > 0.01) {
              ctx.save();
              ctx.globalAlpha = baseOpacity * ancestorAlpha * up;
              const dy = isFly ? (1 - up) * 22 : (1 - up) * 6;
              if (el.strokeColor && el.strokeWidth > 0) {
                ctx.strokeStyle = el.strokeColor;
                ctx.lineWidth = el.strokeWidth;
                ctx.strokeText(token, x, y + dy);
              }
              ctx.fillText(token, x, y + dy);
              ctx.restore();
            }
            x += tw + letterSpacingPx;
          }
        } else {
          const lp =
            animP < 0.999 && !isReveal
              ? getStaggeredUnitProgress(animP, li, lines.length, el.id, isRandom)
              : animP;
          if (lp <= 0.01) continue;

          ctx.save();
          ctx.globalAlpha = baseOpacity * ancestorAlpha * lp;
          const dy = isFly ? (1 - lp) * 24 : 0;
          const sc = isScale ? 0.85 + 0.15 * lp : 1;

          if (letterSpacingPx === 0 && sc === 1) {
            ctx.textAlign = "left";
            if (el.strokeColor && el.strokeWidth > 0) {
              ctx.strokeStyle = el.strokeColor;
              ctx.lineWidth = el.strokeWidth;
              ctx.strokeText(line, lineLeft, y + dy);
            }
            ctx.fillText(line, lineLeft, y + dy);
          } else {
            ctx.translate(lineLeft + lineW / 2, y + dy);
            if (sc !== 1) ctx.scale(sc, sc);
            ctx.textAlign = "left";
            let x = -lineW / 2;
            for (let ci = 0; ci < line.length; ci++) {
              const ch = line[ci];
              if (el.strokeColor && el.strokeWidth > 0) {
                ctx.strokeStyle = el.strokeColor;
                ctx.lineWidth = el.strokeWidth;
                ctx.strokeText(ch, x, 0);
              }
              ctx.fillText(ch, x, 0);
              x += ctx.measureText(ch).width + letterSpacingPx;
            }
          }
          ctx.restore();
        }
      }

      ctx.restore();
    }
    ctx.restore();
  }
}

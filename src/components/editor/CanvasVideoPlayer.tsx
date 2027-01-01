"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Play,
  Pause,
  RotateCcw,
  Volume2,
  VolumeX,
  Loader2,
  Sparkles,
} from "lucide-react";
import type { FieldStyleOverride } from "./exportRenderer";
import {
  ParsedRenderScript,
  renderScriptFrameToCanvas,
  sampleKeyframes,
} from "@/lib/renderscript";
import { r2ImageUrl } from "@/lib/media";
import {
  buildGoogleFontCssUrl,
  isLoadableGoogleFont,
  resolveFontFamily,
} from "@/lib/fonts";

interface CanvasVideoPlayerProps {
  templateId: string;
  posterUrl: string;
  script: ParsedRenderScript | null;
  fallbackDuration?: number;
  values: Record<string, string>;
  styleOverrides: Record<string, FieldStyleOverride>;
  seekRequest: { time: number; seq: number } | null;
  onTimeChange?: (time: number, duration: number, isPlaying: boolean) => void;
  showWatermark?: boolean;
  hasPendingChanges?: boolean;
  onApplyChanges?: () => void;
}

function formatSeconds(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${String(m).padStart(2, "0")}:${String(rem).padStart(2, "0")}`;
}

function useDynamicGoogleFonts(families: string[]): number {
  const [fontRevision, setFontRevision] = useState(0);
  const resolved = Array.from(
    new Set(
      families
        .map((f) => resolveFontFamily(f))
        .filter((f) => isLoadableGoogleFont(f))
    )
  ).sort();
  const key = resolved.join("|");

  useEffect(() => {
    if (!key) return;
    let cancelled = false;
    const triggerRefresh = () => {
      if (!cancelled) setFontRevision((r) => r + 1);
    };

    const listeners: Array<{ link: HTMLLinkElement; fn: () => void }> = [];

    for (const fam of resolved) {
      const safeId = `invitebazar-gf-${fam.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`;
      let link = document.getElementById(safeId) as HTMLLinkElement | null;
      const href = buildGoogleFontCssUrl(fam);
      if (!link) {
        link = document.createElement("link");
        link.id = safeId;
        link.rel = "stylesheet";
        link.href = href;
        document.head.appendChild(link);
      } else if (link.href !== href) {
        link.href = href;
      }
      link.addEventListener("load", triggerRefresh);
      listeners.push({ link, fn: triggerRefresh });
    }

    if (typeof document !== "undefined" && document.fonts) {
      document.fonts.ready.then(triggerRefresh).catch(() => {});
    }
    return () => {
      cancelled = true;
      for (const { link, fn } of listeners) {
        link.removeEventListener("load", fn);
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  return fontRevision;
}

export default function CanvasVideoPlayer({
  templateId,
  posterUrl,
  script,
  fallbackDuration = 25,
  values,
  styleOverrides,
  seekRequest,
  onTimeChange,
  showWatermark = true,
  hasPendingChanges = false,
  onApplyChanges,
}: CanvasVideoPlayerProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const ctxRef = useRef<CanvasRenderingContext2D | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const posterImgRef = useRef<HTMLImageElement | null>(null);
  const watermarkImgRef = useRef<HTMLImageElement | null>(null);
  const watermarkStripImgRef = useRef<HTMLImageElement | null>(null);
  const watermarkLayerRef = useRef<HTMLCanvasElement | null>(null);
  const watermarkLayerReadyRef = useRef(false);
  const imageCacheRef = useRef<Map<string, HTMLImageElement>>(new Map());
  const lastCleanFrameRef = useRef<HTMLCanvasElement | null>(null);
  const hasCleanFrameRef = useRef(false);
  const lastCleanTimeRef = useRef(0);
  const lastDrawnVideoTimeRef = useRef(-1);
  const pendingSeekRef = useRef<number | null>(null);
  const retryCountRef = useRef(0);
  const timeLabelRef = useRef<HTMLDivElement | null>(null);
  const scrubberRef = useRef<HTMLInputElement | null>(null);
  const drawFrameRef = useRef<(captureSnapshot?: boolean) => void>(() => {});

  const [isPlaying, setIsPlaying] = useState(false);
  const [isMuted, setIsMuted] = useState(false);
  const [isBuffering, setIsBuffering] = useState(true);
  const [isSeeking, setIsSeeking] = useState(false);
  const [videoReady, setVideoReady] = useState(false);
  const [videoError, setVideoError] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(
    script?.duration || fallbackDuration || 25
  );
  const [assetTick, setAssetTick] = useState(0);

  // Refs for zero-rebind canvas rendering
  const scriptRef = useRef(script);
  const valuesRef = useRef(values);
  const stylesRef = useRef(styleOverrides);
  const onTimeChangeRef = useRef(onTimeChange);
  const playingRef = useRef(isPlaying);
  const durationRef = useRef(duration);
  const showWatermarkRef = useRef(showWatermark);
  const fontRevisionRef = useRef(0);

  scriptRef.current = script;
  valuesRef.current = values;
  stylesRef.current = styleOverrides;
  onTimeChangeRef.current = onTimeChange;
  playingRef.current = isPlaying;
  durationRef.current = duration;
  showWatermarkRef.current = showWatermark;

  // Dynamically load every font used in source.json + custom overrides
  const allFontFamilies = useMemo(() => {
    const set = new Set<string>(script?.fonts || []);
    for (const ov of Object.values(styleOverrides)) {
      if (ov?.fontFamily) set.add(ov.fontFamily);
    }
    return Array.from(set);
  }, [script?.fonts, styleOverrides]);

  const fontRevision = useDynamicGoogleFonts(allFontFamilies);
  fontRevisionRef.current = fontRevision;

  // Clean local cached HD background video served from our own Next.js API (zero CORS taint!)
  const cleanVideoUrl = `/api/templates/${encodeURIComponent(templateId)}/video`;

  // Preload fallback poster image
  useEffect(() => {
    if (!posterUrl) return;
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => setAssetTick((x) => x + 1);
    img.src = r2ImageUrl(posterUrl);
    posterImgRef.current = img;
  }, [posterUrl]);

  // Preload InviteBazar envelope icon mark & subtle red strip watermark
  useEffect(() => {
    const wm = new Image();
    wm.crossOrigin = "anonymous";
    wm.onload = () => {
      watermarkLayerReadyRef.current = false;
      setAssetTick((x) => x + 1);
    };
    wm.onerror = () => {
      if (wm.src !== `${window.location.origin}/logo/invitebazar-icon.png`) {
        wm.src = "/logo/invitebazar-icon.png";
      }
    };
    wm.src = r2ImageUrl("/logo/invitebazar-icon.png");
    watermarkImgRef.current = wm;

    const strip = new Image();
    strip.crossOrigin = "anonymous";
    strip.onload = () => {
      watermarkLayerReadyRef.current = false;
      setAssetTick((x) => x + 1);
    };
    strip.onerror = () => {
      if (
        strip.src !==
        `${window.location.origin}/logo/invitebazar-watermark-strip.png`
      ) {
        strip.src = "/logo/invitebazar-watermark-strip.png";
      }
    };
    strip.src = r2ImageUrl("/logo/invitebazar-watermark-strip.png");
    watermarkStripImgRef.current = strip;
  }, []);

  // Build cached offscreen watermark canvas ONCE: ONLY the subtle red strip + top-right icon
  const getWatermarkLayer = useCallback((cw: number, ch: number) => {
    if (
      watermarkLayerReadyRef.current &&
      watermarkLayerRef.current &&
      watermarkLayerRef.current.width === cw &&
      watermarkLayerRef.current.height === ch
    ) {
      return watermarkLayerRef.current;
    }

    const layer = watermarkLayerRef.current || document.createElement("canvas");
    layer.width = cw;
    layer.height = ch;
    const wctx = layer.getContext("2d");
    if (!wctx) return null;

    wctx.clearRect(0, 0, cw, ch);

    // 1. Subtle red horizontal strip watermark (same clean red line as before)
    const strip = watermarkStripImgRef.current;
    if (strip && strip.complete && strip.naturalWidth > 0) {
      wctx.save();
      wctx.globalAlpha = 0.55;
      const scale = Math.max(cw / strip.naturalWidth, ch / strip.naturalHeight);
      const dw = strip.naturalWidth * scale;
      const dh = strip.naturalHeight * scale;
      wctx.drawImage(strip, (cw - dw) / 2, (ch - dh) / 2, dw, dh);
      wctx.restore();
    }

    // 2. Top-right envelope icon only
    const wm = watermarkImgRef.current;
    if (wm && wm.complete && wm.naturalWidth > 0) {
      wctx.save();
      const iconSize = Math.round(cw * 0.115);
      const ix = cw - iconSize - 16;
      const iy = 16;
      wctx.globalAlpha = 0.92;
      wctx.shadowColor = "rgba(0, 0, 0, 0.28)";
      wctx.shadowBlur = 8;
      wctx.shadowOffsetX = 0;
      wctx.shadowOffsetY = 2;
      wctx.drawImage(wm, ix, iy, iconSize, iconSize);
      wctx.restore();
    }

    watermarkLayerRef.current = layer;
    watermarkLayerReadyRef.current = true;
    return layer;
  }, []);

  // Preload any user-uploaded / R2 image values so paused frames redraw as soon as an image loads
  useEffect(() => {
    const urls = new Set<string>();
    for (const val of Object.values(values)) {
      if (
        typeof val === "string" &&
        (val.startsWith("http://") ||
          val.startsWith("https://") ||
          val.startsWith("data:image") ||
          val.startsWith("/"))
      ) {
        urls.add(val);
      }
    }
    urls.add(r2ImageUrl("/ornaments/ganesh-medallion.png"));

    for (const url of urls) {
      if (!imageCacheRef.current.has(url)) {
        const img = new Image();
        img.crossOrigin = "anonymous";
        img.onload = () => setAssetTick((x) => x + 1);
        img.src = url;
        imageCacheRef.current.set(url, img);
      }
    }
  }, [values]);

  // Lightweight SD (540x960) preview canvas compositor — 4x faster on mobile & prevents
  // free 1080p screen-recording; full 1080x1920 watermark-free HD is rendered only after payment.
  const drawSingleFrame = useCallback(
    (captureSnapshot = false) => {
      const canvas = canvasRef.current;
      const video = videoRef.current;
      const sc = scriptRef.current;
      if (!canvas) return;
      if (!ctxRef.current) {
        ctxRef.current = canvas.getContext("2d", { alpha: false });
      }
      const ctx = ctxRef.current;
      if (!ctx) return;

      const cw = canvas.width;
      const ch = canvas.height;
      const hasDecodedLiveFrame = Boolean(
        video && video.readyState >= 2 && !video.seeking
      );
      const t = hasDecodedLiveFrame
        ? video!.currentTime
        : hasCleanFrameRef.current
          ? lastCleanTimeRef.current
          : video
            ? video.currentTime
            : 0;

      // Only snapshot offscreen paused frame when paused/seeking — NEVER double-copy frames during playback!
      if (hasDecodedLiveFrame && video && (captureSnapshot || !playingRef.current)) {
        if (!lastCleanFrameRef.current) {
          const off = document.createElement("canvas");
          off.width = cw;
          off.height = ch;
          lastCleanFrameRef.current = off;
        }
        const offCtx = lastCleanFrameRef.current.getContext("2d", { alpha: false });
        if (offCtx) {
          offCtx.drawImage(video, 0, 0, cw, ch);
          hasCleanFrameRef.current = true;
          lastCleanTimeRef.current = video.currentTime;
        }
      }

      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = playingRef.current ? "medium" : "high";
      ctx.fillStyle = "#111111";
      ctx.fillRect(0, 0, cw, ch);

      // Scale logical RenderScript coordinates (e.g. 1080x1920) down to fast SD preview canvas (540x960)
      const srcW = sc?.width || 1080;
      const srcH = sc?.height || 1920;
      const scaleToCanvasX = cw / srcW;
      const scaleToCanvasY = ch / srcH;

      const zoomX = sc ? sampleKeyframes(sc.rootScaleX, t, 1) : 1;
      const zoomY = sc ? sampleKeyframes(sc.rootScaleY, t, 1) : 1;

      ctx.save();
      ctx.scale(scaleToCanvasX, scaleToCanvasY);
      if (zoomX !== 1 || zoomY !== 1) {
        ctx.translate(srcW / 2, srcH / 2);
        ctx.scale(zoomX, zoomY);
        ctx.translate(-srcW / 2, -srcH / 2);
      }

      if (hasDecodedLiveFrame && video) {
        ctx.drawImage(video, 0, 0, srcW, srcH);
      } else if (hasCleanFrameRef.current && lastCleanFrameRef.current) {
        ctx.drawImage(lastCleanFrameRef.current, 0, 0, srcW, srcH);
      } else if (
        posterImgRef.current &&
        posterImgRef.current.complete &&
        posterImgRef.current.naturalWidth > 0
      ) {
        ctx.drawImage(posterImgRef.current, 0, 0, srcW, srcH);
      }

      if (sc && (hasDecodedLiveFrame || hasCleanFrameRef.current)) {
        renderScriptFrameToCanvas(
          ctx,
          sc,
          t,
          valuesRef.current,
          stylesRef.current,
          imageCacheRef.current,
          fontRevisionRef.current
        );
      }

      ctx.restore();

      if (showWatermarkRef.current) {
        const wmLayer = getWatermarkLayer(cw, ch);
        if (wmLayer) {
          ctx.drawImage(wmLayer, 0, 0);
        }
      }
    },
    [getWatermarkLayer]
  );

  drawFrameRef.current = drawSingleFrame;

  // Update duration and seek to first scene preview frame once script loads
  useEffect(() => {
    const v = videoRef.current;
    const vidDur =
      v && Number.isFinite(v.duration) && v.duration > 0 ? v.duration : 0;
    const nextDur = Math.max(vidDur, script?.duration || 0, fallbackDuration || 0);
    if (nextDur > 0) {
      setDuration(nextDur);
    }
    const firstPreview = script?.scenes?.[0]?.previewTime;
    if (
      pendingSeekRef.current === null &&
      firstPreview &&
      firstPreview > 0 &&
      v &&
      v.paused &&
      v.readyState >= 1 &&
      v.currentTime < 0.25
    ) {
      try {
        v.currentTime = firstPreview;
        setCurrentTime(firstPreview);
        onTimeChangeRef.current?.(firstPreview, nextDur || durationRef.current, false);
      } catch {
        // ignore if video is not seekable yet
      }
    }
  }, [script, fallbackDuration]);

  // Handle external seek requests
  useEffect(() => {
    if (!seekRequest) return;
    const v = videoRef.current;
    const maxD =
      (v && Number.isFinite(v.duration) && v.duration > 0 ? v.duration : 0) ||
      durationRef.current ||
      fallbackDuration ||
      25;
    const target = Math.max(0, Math.min(maxD - 0.05, seekRequest.time));
    setCurrentTime(target);
    onTimeChangeRef.current?.(target, maxD, playingRef.current);

    if (v && v.readyState >= 1) {
      pendingSeekRef.current = null;
      if (Math.abs(v.currentTime - target) > 0.04) {
        try {
          setIsSeeking(true);
          v.currentTime = target;
        } catch {
          pendingSeekRef.current = target;
        }
      } else {
        drawFrameRef.current();
      }
    } else {
      pendingSeekRef.current = target;
    }
  }, [seekRequest, fallbackDuration]);

  // Keep mute state synced
  useEffect(() => {
    if (videoRef.current) {
      videoRef.current.muted = isMuted;
    }
  }, [isMuted]);

  // On-demand single-frame redraw whenever paused state / applied values / fonts / assets update
  // (0% CPU idle when user is typing in the form!)
  useEffect(() => {
    if (!isPlaying) {
      drawFrameRef.current();
    }
  }, [
    isPlaying,
    videoReady,
    isSeeking,
    currentTime,
    script,
    values,
    styleOverrides,
    fontRevision,
    assetTick,
    showWatermark,
  ]);

  // Frame-synced playback loop with ZERO React re-renders during playback!
  // Uses requestVideoFrameCallback when available (draws strictly once per decoded video frame
  // instead of redrawing duplicate frames at 60–120fps) and updates scrubber/timer directly via DOM refs.
  useEffect(() => {
    if (!isPlaying) return;
    const video = videoRef.current as
      | (HTMLVideoElement & {
          requestVideoFrameCallback?: (
            cb: (now: number, meta: { mediaTime: number }) => void
          ) => number;
          cancelVideoFrameCallback?: (handle: number) => void;
        })
      | null;
    if (!video) return;

    let cancelled = false;
    let handle = 0;
    let lastUiSyncMs = 0;
    lastDrawnVideoTimeRef.current = -1;

    const syncUiAndDraw = (forceDraw = false) => {
      if (cancelled) return;
      const curT = video.currentTime;
      if (forceDraw || Math.abs(curT - lastDrawnVideoTimeRef.current) > 0.001) {
        lastDrawnVideoTimeRef.current = curT;
        drawFrameRef.current(false);
      }

      const nowMs = performance.now();
      if (!video.seeking && nowMs - lastUiSyncMs >= 160) {
        lastUiSyncMs = nowMs;
        const vidDur =
          Number.isFinite(video.duration) && video.duration > 0
            ? video.duration
            : durationRef.current;
        if (Math.abs(vidDur - durationRef.current) > 0.25) {
          setDuration(vidDur);
        }
        if (timeLabelRef.current) {
          timeLabelRef.current.textContent = formatSeconds(curT);
        }
        if (scrubberRef.current) {
          scrubberRef.current.value = String(Math.min(curT, vidDur || 20));
        }
        onTimeChangeRef.current?.(curT, vidDur, !video.paused);
      }
    };

    if (typeof video.requestVideoFrameCallback === "function") {
      const onVideoFrame = () => {
        if (cancelled) return;
        syncUiAndDraw(true);
        handle = video.requestVideoFrameCallback!(onVideoFrame);
      };
      // Draw immediate current frame, then lock strictly to decoded video frames
      syncUiAndDraw(true);
      handle = video.requestVideoFrameCallback(onVideoFrame);
      return () => {
        cancelled = true;
        video.cancelVideoFrameCallback?.(handle);
      };
    }

    const tick = () => {
      if (cancelled) return;
      syncUiAndDraw(false);
      handle = requestAnimationFrame(tick);
    };
    handle = requestAnimationFrame(tick);
    return () => {
      cancelled = true;
      cancelAnimationFrame(handle);
    };
  }, [isPlaying]);

  // Auto-pause preview when browser tab is hidden to save mobile battery & server bandwidth
  useEffect(() => {
    if (!isPlaying) return;
    const onVis = () => {
      if (document.visibilityState === "hidden" && videoRef.current) {
        videoRef.current.pause();
      }
    };
    document.addEventListener("visibilitychange", onVis);
    return () => document.removeEventListener("visibilitychange", onVis);
  }, [isPlaying]);

  const startPlaybackWithLatestEdits = (restartFromZero = false) => {
    const v = videoRef.current;
    if (!v) return;
    setVideoError(false);
    if (hasPendingChanges && onApplyChanges) {
      onApplyChanges();
    }
    if (restartFromZero || (v.duration && v.currentTime >= v.duration - 0.1)) {
      v.currentTime = 0;
      setCurrentTime(0);
    }
    if (v.readyState < 3) {
      setIsBuffering(true);
    }
    v.play().catch(() => {
      // Fallback: if browser blocks unmuted playback, seamlessly retry muted so review never fails
      if (!v.muted) {
        v.muted = true;
        setIsMuted(true);
        v.play().catch(() => {
          setIsBuffering(false);
        });
      } else {
        setIsBuffering(false);
      }
    });
  };

  const togglePlay = () => {
    const v = videoRef.current;
    if (!v) return;
    if (v.paused) {
      startPlaybackWithLatestEdits(false);
    } else {
      v.pause();
    }
  };

  const handleRestart = () => {
    startPlaybackWithLatestEdits(true);
  };

  const handleScrub = (val: number) => {
    const v = videoRef.current;
    if (hasPendingChanges && onApplyChanges) {
      onApplyChanges();
    }
    setCurrentTime(val);
    if (v && v.readyState >= 1) {
      v.currentTime = val;
    }
    onTimeChange?.(val, duration, isPlaying);
  };

  return (
    <div className="relative mx-auto w-full max-w-[330px] sm:max-w-[350px] flex flex-col items-center gap-3">
      <div className="relative w-full rounded-[24px] border border-amber-200/50 ring-1 ring-black/10 overflow-hidden aspect-[9/16] bg-[#0d0d10] group shadow-[0_22px_55px_rgba(0,0,0,0.22)]">
        {/* Background video with metadata-only preload to save server bandwidth until play/seek */}
        <video
          ref={videoRef}
          src={cleanVideoUrl}
          playsInline
          preload="metadata"
          aria-hidden="true"
          onLoadStart={() => setIsBuffering(true)}
          onWaiting={() => setIsBuffering(true)}
          onLoadedMetadata={(e) => {
            const d = e.currentTarget.duration;
            const resolvedDur =
              d && Number.isFinite(d)
                ? Math.max(d, scriptRef.current?.duration || 0)
                : durationRef.current;
            if (resolvedDur > 0) {
              setDuration(resolvedDur);
            }

            if (pendingSeekRef.current !== null) {
              const target = Math.max(
                0,
                Math.min(resolvedDur - 0.05, pendingSeekRef.current)
              );
              pendingSeekRef.current = null;
              e.currentTarget.currentTime = target;
              setCurrentTime(target);
              onTimeChangeRef.current?.(
                target,
                resolvedDur,
                !e.currentTarget.paused
              );
              return;
            }

            if (scriptRef.current?.scenes?.[0]) {
              const firstPreview = scriptRef.current.scenes[0].previewTime;
              if (firstPreview > 0 && e.currentTarget.currentTime < 0.2) {
                e.currentTarget.currentTime = firstPreview;
                setCurrentTime(firstPreview);
                onTimeChangeRef.current?.(firstPreview, resolvedDur, false);
              }
            }
          }}
          onDurationChange={(e) => {
            const d = e.currentTarget.duration;
            if (d && Number.isFinite(d)) {
              setDuration(Math.max(d, scriptRef.current?.duration || 0));
            }
          }}
          onSeeking={() => {
            setIsSeeking(true);
          }}
          onSeeked={(e) => {
            setIsSeeking(false);
            setIsBuffering(false);
            setVideoReady(true);
            const cur = e.currentTarget.currentTime;
            const d =
              Number.isFinite(e.currentTarget.duration) &&
              e.currentTarget.duration > 0
                ? e.currentTarget.duration
                : durationRef.current;
            setCurrentTime(cur);
            onTimeChangeRef.current?.(cur, d, !e.currentTarget.paused);
            requestAnimationFrame(() => drawFrameRef.current());
          }}
          onLoadedData={() => {
            setVideoReady(true);
            setIsBuffering(false);
            requestAnimationFrame(() => drawFrameRef.current());
          }}
          onCanPlay={() => {
            setVideoReady(true);
            setVideoError(false);
            setIsBuffering(false);
            setIsSeeking(false);
            requestAnimationFrame(() => drawFrameRef.current(true));
          }}
          onPlaying={() => {
            setVideoReady(true);
            setVideoError(false);
            setIsBuffering(false);
            setIsSeeking(false);
            setIsPlaying(true);
          }}
          onStalled={() => {
            if (playingRef.current) setIsBuffering(true);
          }}
          onError={() => {
            // One-time automatic recovery if network hiccups during preview load
            const v = videoRef.current;
            if (v && retryCountRef.current < 1) {
              retryCountRef.current += 1;
              setIsBuffering(true);
              setTimeout(() => {
                if (videoRef.current) {
                  videoRef.current.load();
                }
              }, 800);
            } else {
              setIsBuffering(false);
              setVideoError(true);
            }
          }}
          onPlay={() => {
            setIsPlaying(true);
            onTimeChange?.(
              videoRef.current?.currentTime || 0,
              videoRef.current?.duration || duration,
              true
            );
          }}
          onPause={() => {
            setIsPlaying(false);
            const curT = videoRef.current?.currentTime || 0;
            setCurrentTime(curT);
            requestAnimationFrame(() => drawFrameRef.current(true));
            onTimeChange?.(
              curT,
              videoRef.current?.duration || duration,
              false
            );
          }}
          onEnded={() => {
            setIsPlaying(false);
            const endT = videoRef.current?.duration || duration;
            setCurrentTime(endT);
            requestAnimationFrame(() => drawFrameRef.current(true));
          }}
          className="pointer-events-none opacity-0 absolute top-0 left-0 w-[2px] h-[2px] -z-10"
        />

        {/* Fast SD Preview Canvas (540x960) — Full HD 1080x1920 watermark-free MP4 unlocks on paid download */}
        <canvas
          ref={canvasRef}
          width={540}
          height={960}
          onClick={togglePlay}
          onContextMenu={(e) => e.preventDefault()}
          className="absolute inset-0 w-full h-full object-cover z-10 cursor-pointer block"
        />

        {/* Loading / buffering indicator (initial load OR active playback stall) */}
        {isBuffering && (!videoReady || isPlaying) && !videoError && (
          <div className="absolute inset-0 z-25 flex flex-col items-center justify-center bg-black/45 backdrop-blur-[1px] text-white px-4 text-center pointer-events-none">
            <Loader2 className="w-7 h-7 animate-spin text-[var(--brand-start)] mb-2" />
            <p className="text-xs font-semibold">
              {videoReady ? "Buffering Preview..." : "Loading Preview..."}
            </p>
            <p className="text-[10px] text-white/75 mt-0.5">
              Final download is Full HD 1080p
            </p>
          </div>
        )}

        {/* Network recovery prompt if video stream fails */}
        {videoError && (
          <div className="absolute inset-0 z-25 flex flex-col items-center justify-center bg-black/70 text-white px-4 text-center gap-2">
            <p className="text-xs font-semibold">Preview stream interrupted</p>
            <button
              type="button"
              onClick={() => {
                retryCountRef.current = 0;
                setVideoError(false);
                setIsBuffering(true);
                videoRef.current?.load();
              }}
              className="px-3.5 py-1.5 rounded-full bg-[var(--brand-end)] text-white text-xs font-semibold cursor-pointer hover:opacity-90"
            >
              Tap to Reload Preview
            </button>
          </div>
        )}

        {/* Subtle seeking badge */}
        {videoReady && isSeeking && !isPlaying && (
          <div className="absolute top-3 left-3 z-30 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-black/65 backdrop-blur-sm text-[10px] font-medium text-white pointer-events-none">
            <Loader2 className="w-3 h-3 animate-spin text-[var(--brand-start)]" />
            <span>Syncing {formatSeconds(currentTime)}</span>
          </div>
        )}

        {/* Center Play Badge when paused & ready */}
        {!isPlaying && videoReady && (
          <button
            type="button"
            onClick={togglePlay}
            aria-label={
              hasPendingChanges
                ? "Apply changes and play video preview"
                : "Play HD video preview"
            }
            className="absolute inset-0 z-20 flex items-center justify-center bg-transparent hover:bg-black/10 transition-colors cursor-pointer"
          >
            <span
              className={`w-14 h-14 rounded-full bg-black/60 backdrop-blur-md border border-white/35 flex items-center justify-center text-white shadow-xl transition-all duration-200 ${
                hasPendingChanges
                  ? "opacity-95 scale-100 ring-4 ring-[#ff9966]/40"
                  : "opacity-0 group-hover:opacity-100 group-hover:scale-105"
              }`}
            >
              <Play size={24} fill="currentColor" className="ml-0.5" />
            </span>
          </button>
        )}

        {/* Standard Preview Badge + Pending Changes Hint */}
        <div className="absolute bottom-14 left-3 right-3 z-30 flex items-center justify-between gap-2 pointer-events-none">
          <span className="px-2.5 py-1 rounded-full bg-black/60 backdrop-blur-md border border-white/15 text-[10px] font-semibold uppercase tracking-[0.14em] text-white/90">
            SD Preview • Watermarked
          </span>
          {hasPendingChanges && !isPlaying && (
            <span className="px-2.5 py-1 rounded-full bg-[#ff5e62]/90 backdrop-blur-md text-[10px] font-semibold text-white shadow-sm">
              Press Play to Preview
            </span>
          )}
        </div>

        {/* Frosted-Glass Video Player Controls Bar */}
        <div className="absolute bottom-0 left-0 right-0 z-40 px-3.5 py-2.5 flex items-center gap-2.5 bg-gradient-to-t from-black/85 via-black/50 to-transparent">
          <button
            type="button"
            onClick={togglePlay}
            aria-label={isPlaying ? "Pause preview" : "Play preview"}
            className="text-white drop-shadow-md hover:text-amber-200 transition-colors cursor-pointer"
          >
            {isPlaying ? (
              <Pause size={18} fill="currentColor" />
            ) : (
              <Play size={18} fill="currentColor" />
            )}
          </button>
          <button
            type="button"
            onClick={handleRestart}
            aria-label="Restart preview"
            className="text-white drop-shadow-md hover:text-amber-200 transition-colors cursor-pointer"
          >
            <RotateCcw size={16} />
          </button>
          <div
            ref={timeLabelRef}
            className="text-white text-[11px] font-medium tabular-nums min-w-[34px] drop-shadow-md"
          >
            {formatSeconds(currentTime)}
          </div>
          <input
            ref={scrubberRef}
            type="range"
            min={0}
            max={duration || 20}
            step={0.05}
            value={Math.min(currentTime, duration || 20)}
            onChange={(e) => handleScrub(Number(e.target.value))}
            aria-label="Seek video timeline"
            className="flex-1 h-1 bg-white/30 rounded-full appearance-none cursor-pointer accent-[#ff5e62]"
          />
          <button
            type="button"
            onClick={() => setIsMuted((m) => !m)}
            aria-label={isMuted ? "Unmute" : "Mute"}
            className="text-white drop-shadow-md hover:text-amber-200 transition-colors cursor-pointer"
          >
            {isMuted ? <VolumeX size={16} /> : <Volume2 size={16} />}
          </button>
        </div>
      </div>

      {/* Clean Apply & Play Preview button (appears whenever edits are waiting) */}
      {hasPendingChanges && (
        <button
          type="button"
          onClick={() => startPlaybackWithLatestEdits(true)}
          className="w-full py-2.5 px-4 rounded-xl text-xs sm:text-sm font-semibold text-white shadow-md hover:opacity-95 active:scale-[0.99] transition-all flex items-center justify-center gap-2 cursor-pointer"
          style={{
            background:
              "linear-gradient(135deg, var(--brand-start), var(--brand-end))",
          }}
        >
          <Sparkles className="w-4 h-4" />
          <span>Play Video with Your Changes</span>
        </button>
      )}
      {/* Subtle SD Preview vs Paid Full-HD clarity line */}
      {showWatermark && (
        <p className="text-[11px] text-center text-muted-foreground leading-snug px-2">
          Fast SD watermarked preview •{" "}
          <span className="font-semibold text-foreground">
            Full HD 1080p (No Watermark)
          </span>{" "}
          unlocked after checkout
        </p>
      )}
    </div>
  );
}

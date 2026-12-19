"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { Play, Pause, RotateCcw, Volume2, VolumeX, Loader2 } from "lucide-react";
import type { FieldStyleOverride } from "./exportRenderer";
import {
  ParsedRenderScript,
  renderScriptFrameToCanvas,
  sampleKeyframes,
} from "@/lib/renderscript";

interface CanvasVideoPlayerProps {
  templateId: string;
  posterUrl: string;
  script: ParsedRenderScript | null;
  values: Record<string, string>;
  styleOverrides: Record<string, FieldStyleOverride>;
  seekRequest: { time: number; seq: number } | null;
  onTimeChange?: (time: number, duration: number, isPlaying: boolean) => void;
  showWatermark?: boolean;
}

function formatSeconds(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${String(m).padStart(2, "0")}:${String(rem).padStart(2, "0")}`;
}

const SKIP_GOOGLE_FONTS = new Set([
  "Georgia",
  "Times New Roman",
  "Trebuchet MS",
  "Palatino Linotype",
  "Verdana",
  "Arial",
  "Helvetica",
  "sans-serif",
  "serif",
  "AMDAVAD UNICODE",
  "Bagnard Sans",
]);

function useDynamicGoogleFonts(families: string[]): number {
  const [fontRevision, setFontRevision] = useState(0);
  const key = families.slice().sort().join("|");

  useEffect(() => {
    if (!key) return;
    const valid = families
      .map((f) => f.trim())
      .filter((f) => f.length > 0 && !SKIP_GOOGLE_FONTS.has(f));
    if (valid.length === 0) return;

    const query = valid
      .map(
        (f) =>
          `family=${encodeURIComponent(f).replace(/%20/g, "+")}:ital,wght@0,400;0,500;0,600;0,700;1,400;1,600`
      )
      .join("&");
    const href = `https://fonts.googleapis.com/css2?${query}&display=swap`;

    const linkId = "invitebazar-dynamic-template-fonts";
    let link = document.getElementById(linkId) as HTMLLinkElement | null;
    if (!link) {
      link = document.createElement("link");
      link.id = linkId;
      link.rel = "stylesheet";
      document.head.appendChild(link);
    }
    if (link.href !== href) {
      link.href = href;
    }

    let cancelled = false;
    const triggerRefresh = () => {
      if (!cancelled) setFontRevision((r) => r + 1);
    };
    link.addEventListener("load", triggerRefresh);
    if (typeof document !== "undefined" && document.fonts) {
      document.fonts.ready.then(triggerRefresh).catch(() => {});
    }
    return () => {
      cancelled = true;
      link?.removeEventListener("load", triggerRefresh);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  return fontRevision;
}

export default function CanvasVideoPlayer({
  templateId,
  posterUrl,
  script,
  values,
  styleOverrides,
  seekRequest,
  onTimeChange,
  showWatermark = true,
}: CanvasVideoPlayerProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const posterImgRef = useRef<HTMLImageElement | null>(null);
  const watermarkImgRef = useRef<HTMLImageElement | null>(null);
  const imageCacheRef = useRef<Map<string, HTMLImageElement>>(new Map());

  const [isPlaying, setIsPlaying] = useState(false);
  const [isMuted, setIsMuted] = useState(false);
  const [isBuffering, setIsBuffering] = useState(true);
  const [videoReady, setVideoReady] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(script?.duration || 20);

  // Refs for zero-rebind 60fps canvas loop
  const scriptRef = useRef(script);
  const valuesRef = useRef(values);
  const stylesRef = useRef(styleOverrides);
  const onTimeChangeRef = useRef(onTimeChange);
  const playingRef = useRef(isPlaying);
  const durationRef = useRef(duration);
  const showWatermarkRef = useRef(showWatermark);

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

  // Clean local cached HD background video served from our own Next.js API (zero CORS taint!)
  const cleanVideoUrl = `/api/templates/${encodeURIComponent(templateId)}/video`;

  // Preload fallback poster image
  useEffect(() => {
    if (!posterUrl) return;
    const img = new Image();
    img.src = posterUrl;
    posterImgRef.current = img;
  }, [posterUrl]);

  // Preload InviteBazar preview watermark image (drawn directly into preview canvas)
  useEffect(() => {
    const wm = new Image();
    wm.src = "/logo/invitebazar-watermark.png";
    watermarkImgRef.current = wm;
  }, []);

  // Update duration and seek to first scene preview frame once script loads
  useEffect(() => {
    if (script?.duration && (!videoRef.current || !videoRef.current.duration)) {
      setDuration(script.duration);
    }
    const firstPreview = script?.scenes?.[0]?.previewTime;
    const v = videoRef.current;
    if (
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
      } catch {
        // ignore if video is not seekable yet
      }
    }
  }, [script]);

  // Handle external seek requests (e.g. clicking a slide or editing a field in a specific scene)
  useEffect(() => {
    if (!seekRequest) return;
    const v = videoRef.current;
    const maxD = v?.duration || durationRef.current || 20;
    const target = Math.max(0, Math.min(maxD - 0.05, seekRequest.time));
    setCurrentTime(target);
    if (v && v.readyState >= 1) {
      try {
        v.currentTime = target;
      } catch {
        // ignore while loading
      }
    }
  }, [seekRequest]);

  // Keep mute state synced
  useEffect(() => {
    if (videoRef.current) {
      videoRef.current.muted = isMuted;
    }
  }, [isMuted]);

  // Main 60fps HTML5 Canvas compositing loop:
  // Draws clean HD video frame + RenderScript animated text & photos INSIDE the canvas!
  useEffect(() => {
    let rafId = 0;
    let uiTick = 0;

    const drawFrame = () => {
      const canvas = canvasRef.current;
      const video = videoRef.current;
      const sc = scriptRef.current;

      if (canvas) {
        const ctx = canvas.getContext("2d");
        if (ctx) {
          const cw = canvas.width;
          const ch = canvas.height;
          const t = video ? video.currentTime : 0;

          ctx.clearRect(0, 0, cw, ch);
          ctx.fillStyle = "#111111";
          ctx.fillRect(0, 0, cw, ch);

          // 1. Scale from logical RenderScript coordinates (e.g. 1080x1920) to canvas size (540x960)
          const srcW = sc?.width || 1080;
          const srcH = sc?.height || 1920;
          const scaleToCanvasX = cw / srcW;
          const scaleToCanvasY = ch / srcH;

          // Root composition Ken Burns zoom (e.g. 100% -> 105%)
          const zoomX = sc ? sampleKeyframes(sc.rootScaleX, t, 1) : 1;
          const zoomY = sc ? sampleKeyframes(sc.rootScaleY, t, 1) : 1;

          ctx.save();
          ctx.scale(scaleToCanvasX, scaleToCanvasY);
          if (zoomX !== 1 || zoomY !== 1) {
            ctx.translate(srcW / 2, srcH / 2);
            ctx.scale(zoomX, zoomY);
            ctx.translate(-srcW / 2, -srcH / 2);
          }

          // 2. Draw clean text-free HD background video frame
          if (video && video.readyState >= 2) {
            ctx.drawImage(video, 0, 0, srcW, srcH);
          } else if (
            posterImgRef.current &&
            posterImgRef.current.complete &&
            posterImgRef.current.naturalWidth > 0
          ) {
            ctx.drawImage(posterImgRef.current, 0, 0, srcW, srcH);
          }

          // 3. Composite all active RenderScript elements (animated text, ornaments, uploaded photos)
          if (sc) {
            renderScriptFrameToCanvas(
              ctx,
              sc,
              t,
              valuesRef.current,
              stylesRef.current,
              imageCacheRef.current
            );
          }

          ctx.restore();

          // 4. Composite InviteBazar preview watermark directly onto preview canvas (desktop + mobile)
          if (showWatermarkRef.current) {
            const wm = watermarkImgRef.current;
            if (wm && wm.complete && wm.naturalWidth > 0) {
              const aspect = wm.naturalWidth / wm.naturalHeight;

              // Subtle diagonal tiled InviteBazar watermarks across the preview frame
              ctx.save();
              ctx.globalAlpha = 0.34;
              const tileW = cw * 0.44;
              const tileH = tileW / aspect;
              const positions: [number, number][] = [
                [cw * 0.28, ch * 0.24],
                [cw * 0.74, ch * 0.38],
                [cw * 0.28, ch * 0.56],
                [cw * 0.74, ch * 0.72],
              ];
              for (const [cx, cy] of positions) {
                ctx.save();
                ctx.translate(cx, cy);
                ctx.rotate((-24 * Math.PI) / 180);
                ctx.drawImage(wm, -tileW / 2, -tileH / 2, tileW, tileH);
                ctx.restore();
              }
              ctx.restore();

              // Crisp top-right frosted InviteBazar badge
              ctx.save();
              const badgeLogoW = cw * 0.28;
              const badgeLogoH = badgeLogoW / aspect;
              const padX = 10;
              const padY = 6;
              const bx = cw - badgeLogoW - padX * 2 - 12;
              const by = 12;
              const bw = badgeLogoW + padX * 2;
              const bh = badgeLogoH + padY * 2;
              const br = bh / 2;
              ctx.fillStyle = "rgba(0, 0, 0, 0.36)";
              ctx.beginPath();
              ctx.moveTo(bx + br, by);
              ctx.arcTo(bx + bw, by, bx + bw, by + bh, br);
              ctx.arcTo(bx + bw, by + bh, bx, by + bh, br);
              ctx.arcTo(bx, by + bh, bx, by, br);
              ctx.arcTo(bx, by, bx + bw, by, br);
              ctx.closePath();
              ctx.fill();
              ctx.globalAlpha = 0.94;
              ctx.drawImage(wm, bx + padX, by + padY, badgeLogoW, badgeLogoH);
              ctx.restore();
            }
          }

          uiTick++;
          if (video && (playingRef.current ? uiTick % 4 === 0 : uiTick % 20 === 0)) {
            setCurrentTime(t);
            onTimeChangeRef.current?.(t, video.duration || durationRef.current, !video.paused);
          }
        }
      }

      rafId = requestAnimationFrame(drawFrame);
    };

    rafId = requestAnimationFrame(drawFrame);
    return () => cancelAnimationFrame(rafId);
  }, [fontRevision]);

  const togglePlay = () => {
    const v = videoRef.current;
    if (!v) return;
    if (v.paused) {
      if (v.duration && v.currentTime >= v.duration - 0.1) {
        v.currentTime = 0;
      }
      v.play().catch(() => {});
    } else {
      v.pause();
    }
  };

  const handleRestart = () => {
    const v = videoRef.current;
    if (!v) return;
    v.currentTime = 0;
    setCurrentTime(0);
    v.play().catch(() => {});
  };

  const handleScrub = (val: number) => {
    const v = videoRef.current;
    setCurrentTime(val);
    if (v && v.readyState >= 1) {
      v.currentTime = val;
    }
    onTimeChange?.(val, duration, isPlaying);
  };

  return (
    <div className="relative mx-auto w-full max-w-[320px]">
      <div className="relative rounded-2xl border border-border/60 overflow-hidden aspect-[9/16] bg-black group shadow-md">
        {/* Hidden clean HD background video with original AAC music */}
        <video
          ref={videoRef}
          src={cleanVideoUrl}
          playsInline
          preload="auto"
          onLoadStart={() => setIsBuffering(true)}
          onWaiting={() => setIsBuffering(true)}
          onLoadedMetadata={(e) => {
            const d = e.currentTarget.duration;
            if (d && Number.isFinite(d)) {
              setDuration(d);
            }
            // Jump to first scene preview time so user immediately sees rendered text inside the video
            if (scriptRef.current?.scenes?.[0]) {
              const firstPreview = scriptRef.current.scenes[0].previewTime;
              if (firstPreview > 0 && e.currentTarget.currentTime < 0.2) {
                e.currentTarget.currentTime = firstPreview;
                setCurrentTime(firstPreview);
              }
            }
          }}
          onLoadedData={() => {
            setVideoReady(true);
            setIsBuffering(false);
          }}
          onCanPlay={() => {
            setVideoReady(true);
            setIsBuffering(false);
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
            onTimeChange?.(
              videoRef.current?.currentTime || 0,
              videoRef.current?.duration || duration,
              false
            );
          }}
          onEnded={() => {
            setIsPlaying(false);
          }}
          className="hidden"
        />

        {/* Internal Composited Video Canvas (540x960 crisp 9:16) */}
        <canvas
          ref={canvasRef}
          width={540}
          height={960}
          onClick={togglePlay}
          onContextMenu={(e) => e.preventDefault()}
          className="absolute inset-0 w-full h-full object-cover z-10 cursor-pointer block"
        />

        {/* Loading indicator while clean HD video caches on first load */}
        {isBuffering && !videoReady && (
          <div className="absolute inset-0 z-25 flex flex-col items-center justify-center bg-black/55 backdrop-blur-[2px] text-white px-4 text-center pointer-events-none">
            <Loader2 className="w-7 h-7 animate-spin text-[var(--brand-start)] mb-2" />
            <p className="text-xs font-semibold">Loading HD Video Engine...</p>
            <p className="text-[10px] text-white/75 mt-0.5">
              Caching clean text-free background
            </p>
          </div>
        )}

        {/* Center Play Badge when paused & ready */}
        {!isPlaying && videoReady && (
          <button
            type="button"
            onClick={togglePlay}
            aria-label="Play live video preview"
            className="absolute inset-0 z-20 flex items-center justify-center bg-black/5 group-hover:bg-black/15 transition-colors cursor-pointer"
          >
            <span className="w-12 h-12 rounded-full bg-black/55 backdrop-blur-sm border border-white/30 flex items-center justify-center text-white shadow-lg group-hover:scale-105 transition-transform">
              <Play size={22} fill="currentColor" className="ml-0.5" />
            </span>
          </button>
        )}

        {/* InviteBazar Preview Bottom Ribbon (all viewports, never included in exported Full HD MP4) */}
        {showWatermark && (
          <img
            src="/logo/invitebazar-watermark-strip.png"
            alt="InviteBazar watermark"
            className="block absolute inset-0 z-30 w-full h-full object-cover opacity-40 pointer-events-none select-none"
          />
        )}

        {/* Preview Quality Badge */}
        <div className="absolute bottom-14 left-3 z-30 px-2.5 py-1 rounded-full bg-black/70 backdrop-blur-sm text-[10px] uppercase tracking-[0.22em] text-white/95 pointer-events-none">
          PREVIEW: LOW QUALITY
        </div>

        {/* Video Player Controls Bar */}
        <div className="absolute bottom-0 left-0 right-0 z-40 px-3 py-2.5 flex items-center gap-2 bg-gradient-to-t from-black/85 via-black/45 to-transparent">
          <button
            type="button"
            onClick={togglePlay}
            aria-label={isPlaying ? "Pause preview" : "Play preview"}
            className="text-white drop-shadow-md hover:text-white/80 transition-colors cursor-pointer"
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
            className="text-white drop-shadow-md hover:text-white/80 transition-colors cursor-pointer"
          >
            <RotateCcw size={16} />
          </button>
          <div className="text-white text-[11px] font-medium min-w-[34px] drop-shadow-md">
            {formatSeconds(currentTime)}
          </div>
          <input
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
            className="text-white drop-shadow-md hover:text-white/80 transition-colors cursor-pointer"
          >
            {isMuted ? <VolumeX size={16} /> : <Volume2 size={16} />}
          </button>
        </div>
      </div>
    </div>
  );
}

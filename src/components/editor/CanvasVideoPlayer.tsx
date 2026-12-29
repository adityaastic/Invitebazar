"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { Play, Pause, RotateCcw, Volume2, VolumeX, Loader2 } from "lucide-react";
import type { FieldStyleOverride } from "./exportRenderer";
import {
  ParsedRenderScript,
  renderScriptFrameToCanvas,
  sampleKeyframes,
} from "@/lib/renderscript";
import { r2ImageUrl } from "@/lib/media";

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
  fallbackDuration = 25,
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
  const lastCleanFrameRef = useRef<HTMLCanvasElement | null>(null);
  const hasCleanFrameRef = useRef(false);
  const lastCleanTimeRef = useRef(0);
  const pendingSeekRef = useRef<number | null>(null);

  const [isPlaying, setIsPlaying] = useState(false);
  const [isMuted, setIsMuted] = useState(false);
  const [isBuffering, setIsBuffering] = useState(true);
  const [isSeeking, setIsSeeking] = useState(false);
  const [videoReady, setVideoReady] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(script?.duration || fallbackDuration || 25);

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
    img.crossOrigin = "anonymous";
    img.src = r2ImageUrl(posterUrl);
    posterImgRef.current = img;
  }, [posterUrl]);

  // Preload InviteBazar envelope icon mark (drawn directly into preview canvas top-right)
  useEffect(() => {
    const wm = new Image();
    wm.crossOrigin = "anonymous";
    wm.src = r2ImageUrl("/logo/invitebazar-icon.png");
    watermarkImgRef.current = wm;
  }, []);

  // Update duration and seek to first scene preview frame once script loads
  useEffect(() => {
    const v = videoRef.current;
    const vidDur = v && Number.isFinite(v.duration) && v.duration > 0 ? v.duration : 0;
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

  // Handle external seek requests (e.g. clicking a slide or editing a field in a specific scene)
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

          if (hasDecodedLiveFrame && video) {
            if (!lastCleanFrameRef.current) {
              const off = document.createElement("canvas");
              off.width = cw;
              off.height = ch;
              lastCleanFrameRef.current = off;
            }
            const offCtx = lastCleanFrameRef.current.getContext("2d");
            if (offCtx) {
              offCtx.drawImage(video, 0, 0, cw, ch);
              hasCleanFrameRef.current = true;
              lastCleanTimeRef.current = video.currentTime;
            }
          }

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

          // 2. Draw clean text-free HD background video frame (NEVER flash baked-in poster after clean video loads)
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

          // 3. Composite all active RenderScript elements (animated text, ornaments, uploaded photos)
          if (sc && (hasDecodedLiveFrame || hasCleanFrameRef.current)) {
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

          // 4. Composite InviteBazar corner logo icon directly onto preview canvas (desktop + mobile)
          if (showWatermarkRef.current) {
            const wm = watermarkImgRef.current;
            if (wm && wm.complete && wm.naturalWidth > 0) {
              ctx.save();
              const iconSize = Math.round(cw * 0.115);
              const ix = cw - iconSize - 16;
              const iy = 16;
              ctx.globalAlpha = 0.92;
              ctx.shadowColor = "rgba(0, 0, 0, 0.28)";
              ctx.shadowBlur = 8;
              ctx.shadowOffsetX = 0;
              ctx.shadowOffsetY = 2;
              ctx.drawImage(wm, ix, iy, iconSize, iconSize);
              ctx.restore();
            }
          }

          uiTick++;
          if (video && !video.seeking && (playingRef.current ? uiTick % 4 === 0 : uiTick % 15 === 0)) {
            const vidDur =
              Number.isFinite(video.duration) && video.duration > 0
                ? video.duration
                : durationRef.current;
            if (Math.abs(vidDur - durationRef.current) > 0.25) {
              setDuration(vidDur);
            }
            setCurrentTime(video.currentTime);
            onTimeChangeRef.current?.(video.currentTime, vidDur, !video.paused);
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
        {/* Clean HD background video with original AAC music (visually invisible, NOT display:none so paused seeks decode eagerly!) */}
        <video
          ref={videoRef}
          src={cleanVideoUrl}
          playsInline
          preload="auto"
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
              onTimeChangeRef.current?.(target, resolvedDur, !e.currentTarget.paused);
              return;
            }

            // Jump to first scene preview time so user immediately sees rendered text inside the video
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
              Number.isFinite(e.currentTarget.duration) && e.currentTarget.duration > 0
                ? e.currentTarget.duration
                : durationRef.current;
            setCurrentTime(cur);
            onTimeChangeRef.current?.(cur, d, !e.currentTarget.paused);
          }}
          onLoadedData={() => {
            setVideoReady(true);
            setIsBuffering(false);
          }}
          onCanPlay={() => {
            setVideoReady(true);
            setIsBuffering(false);
            setIsSeeking(false);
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
          className="pointer-events-none opacity-0 absolute top-0 left-0 w-[2px] h-[2px] -z-10"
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

        {/* Subtle seeking badge when jumping across slides while paused */}
        {videoReady && isSeeking && !isPlaying && (
          <div className="absolute top-3 left-3 z-30 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-black/65 backdrop-blur-sm text-[10px] font-medium text-white pointer-events-none">
            <Loader2 className="w-3 h-3 animate-spin text-[var(--brand-start)]" />
            <span>Syncing {formatSeconds(currentTime)}</span>
          </div>
        )}

        {/* Center Play Badge on hover when paused & ready (keeps preview artwork unobstructed) */}
        {!isPlaying && videoReady && (
          <button
            type="button"
            onClick={togglePlay}
            aria-label="Play live video preview"
            className="absolute inset-0 z-20 flex items-center justify-center bg-transparent hover:bg-black/10 transition-colors cursor-pointer"
          >
            <span className="w-12 h-12 rounded-full bg-black/55 backdrop-blur-sm border border-white/30 flex items-center justify-center text-white shadow-lg opacity-0 group-hover:opacity-100 group-hover:scale-105 transition-all duration-200">
              <Play size={22} fill="currentColor" className="ml-0.5" />
            </span>
          </button>
        )}

        {/* InviteBazar Preview Red Watermark Line (all viewports, never included in exported Full HD MP4) */}
        {showWatermark && (
          <img
            src={r2ImageUrl("/logo/invitebazar-watermark-strip.png")}
            alt="InviteBazar watermark"
            className="block absolute inset-0 z-30 w-full h-full object-cover opacity-55 pointer-events-none select-none"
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

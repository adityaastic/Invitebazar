"use client";

import React, { useState, useRef, useEffect, useCallback } from "react";
import Link from "next/link";
import { Volume2, VolumeX, Play } from "lucide-react";
import { TemplateItem } from "@/lib/constants";
import { r2ImageUrl } from "@/lib/media";
import {
  claimPreviewPlayback,
  releasePreviewPlayback,
} from "@/lib/preview-playback";

function formatDuration(dur?: string): string {
  if (!dur) return "0:20";
  const sec = parseInt(dur, 10);
  if (isNaN(sec) || sec <= 0) return "0:20";
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${m}:${String(s).padStart(2, "0")}`;
}

interface TemplateCardProps {
  template: TemplateItem;
  listName?: string;
}

function TemplateCard({ template }: TemplateCardProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const hoverTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isLoadingVideo, setIsLoadingVideo] = useState(false);
  const [isMuted, setIsMuted] = useState(true);
  const [playbackSpeed, setPlaybackSpeed] = useState<1 | 2>(1);

  const cardId = template._id || template.creatomateTemplateId;
  const href = template.slug
    ? `/template/${template.slug}`
    : `/videos/${template.creatomateTemplateId}`;

  const effectivePrice =
    template.discountPrice && template.discountPrice > 0
      ? template.discountPrice
      : template.price;
  const originalPrice =
    template.discountPrice &&
    template.discountPrice > 0 &&
    template.price > template.discountPrice
      ? template.price
      : Math.round(effectivePrice * 2);
  const discountPct = Math.round(
    ((originalPrice - effectivePrice) / originalPrice) * 100
  );

  const subtitle =
    template.description?.trim() ||
    template.category?.[0]?.categoryName ||
    "";

  const clearHoverTimer = useCallback(() => {
    if (hoverTimerRef.current) {
      clearTimeout(hoverTimerRef.current);
      hoverTimerRef.current = null;
    }
  }, []);

  const stopLocalPlayback = useCallback(() => {
    clearHoverTimer();
    if (videoRef.current) {
      videoRef.current.pause();
      videoRef.current.currentTime = 0;
    }
    setIsPlaying(false);
    setIsLoadingVideo(false);
    setPlaybackSpeed(1);
  }, [clearHoverTimer]);

  useEffect(() => {
    return () => {
      clearHoverTimer();
      releasePreviewPlayback(cardId);
    };
  }, [cardId, clearHoverTimer]);

  // Stop streaming preview video when user switches browser tabs (saves server/CDN bandwidth)
  useEffect(() => {
    if (!isPlaying) return;
    const onVisChange = () => {
      if (document.visibilityState === "hidden") {
        stopLocalPlayback();
        releasePreviewPlayback(cardId);
      }
    };
    document.addEventListener("visibilitychange", onVisChange);
    return () => document.removeEventListener("visibilitychange", onVisChange);
  }, [isPlaying, cardId, stopLocalPlayback]);

  const startPreview = useCallback(() => {
    if (!template.s3VideoUrl) return;
    clearHoverTimer();
    claimPreviewPlayback(cardId, stopLocalPlayback);
    setIsLoadingVideo(true);
    setIsPlaying(true);
  }, [cardId, clearHoverTimer, stopLocalPlayback, template.s3VideoUrl]);

  // 180ms hover intent prevents firing wasted MP4 downloads when cursor sweeps across the grid
  const handleMouseEnter = useCallback(() => {
    if (!template.s3VideoUrl) return;
    clearHoverTimer();
    hoverTimerRef.current = setTimeout(() => {
      startPreview();
    }, 180);
  }, [clearHoverTimer, startPreview, template.s3VideoUrl]);

  const stopPreview = useCallback(() => {
    stopLocalPlayback();
    releasePreviewPlayback(cardId);
  }, [cardId, stopLocalPlayback]);

  useEffect(() => {
    if (isPlaying && videoRef.current) {
      videoRef.current.playbackRate = playbackSpeed;
      videoRef.current.muted = isMuted;
      videoRef.current.play().catch(() => {
        if (videoRef.current) {
          videoRef.current.muted = true;
          setIsMuted(true);
          videoRef.current.play().catch(() => {});
        }
      });
    }
  }, [isPlaying, playbackSpeed, isMuted]);

  const toggleMute = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsMuted((prev) => !prev);
  };

  const toggleSpeed = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setPlaybackSpeed((prev) => (prev === 1 ? 2 : 1));
  };

  const handleCardVideoClick = (e: React.MouseEvent) => {
    if (typeof window !== "undefined" && window.innerWidth < 1024) {
      e.preventDefault();
      if (isPlaying) {
        stopPreview();
      } else {
        startPreview();
      }
    }
  };

  return (
    <Link
      href={href}
      onMouseEnter={handleMouseEnter}
      onMouseLeave={stopPreview}
      className="group flex h-full w-full flex-col overflow-hidden rounded-2xl border border-[var(--border)]/80 bg-[var(--card)] shadow-[0_2px_10px_rgba(24,24,27,0.04)] transition-all duration-300 hover:-translate-y-1 hover:border-[var(--brand-start)]/45 hover:shadow-[0_14px_30px_-10px_rgba(24,24,27,0.14)] cursor-pointer"
      style={{ WebkitTapHighlightColor: "transparent" }}
    >
      {/* 9:16 Video / Thumbnail Container */}
      <div
        onClick={handleCardVideoClick}
        className="relative aspect-[9/16] w-full overflow-hidden bg-black"
      >
        <img
          src={r2ImageUrl(template.thumbnailUrl)}
          alt={template.title}
          loading="lazy"
          decoding="async"
          className={`absolute inset-0 h-full w-full object-cover transition-opacity duration-300 ${
            isPlaying && !isLoadingVideo ? "opacity-0" : "opacity-100"
          }`}
        />

        {isPlaying && template.s3VideoUrl && (
          <video
            ref={videoRef}
            src={template.s3VideoUrl}
            poster={r2ImageUrl(template.thumbnailUrl)}
            preload="metadata"
            playsInline
            loop
            muted={isMuted}
            onPlaying={() => setIsLoadingVideo(false)}
            onWaiting={() => setIsLoadingVideo(true)}
            className="absolute inset-0 z-[5] h-full w-full object-contain transition-opacity duration-300"
          />
        )}

        {/* Loading Spinner */}
        {isLoadingVideo && (
          <div className="pointer-events-none absolute inset-0 z-20 flex items-center justify-center bg-black/20 backdrop-blur-[2px]">
            <div className="h-8 w-8 animate-spin rounded-full border-2 border-white/30 border-t-white" />
          </div>
        )}

        {/* Mobile Center Play Overlay */}
        {!isPlaying && template.s3VideoUrl && (
          <div className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center lg:hidden">
            <span className="flex h-12 w-12 items-center justify-center rounded-full bg-black/45 text-white backdrop-blur-[1px]">
              <Play className="h-5 w-5 fill-current ml-0.5" />
            </span>
          </div>
        )}

        {/* Duration Pill (top-left, hidden when playing) */}
        {!isPlaying && (
          <div className="pointer-events-none absolute left-2 top-2 z-20 rounded-full bg-black/55 backdrop-blur-md px-2 py-1 text-[10.5px] font-semibold leading-none text-white tabular-nums ring-1 ring-white/15">
            {formatDuration(template.duration)}
          </div>
        )}

        {/* Bestseller Badge (bottom-left) */}
        {template.isBestSeller && (
          <div className="pointer-events-none absolute bottom-2 left-2 z-20 rounded-full bg-gradient-to-r from-[var(--brand-start)] to-[var(--brand-end)] px-2 py-1 text-[9.5px] font-bold uppercase leading-none tracking-wider text-white shadow-sm">
            ★ Bestseller
          </div>
        )}

        {/* Hover / Playing Controls: Mute (top-left) & 2X Speed (top-right) */}
        {isPlaying && (
          <>
            <button
              type="button"
              onClick={toggleMute}
              aria-label={isMuted ? "Unmute video" : "Mute video"}
              className="absolute left-2 top-2 z-30 flex h-9 w-9 items-center justify-center rounded-full bg-black/55 text-white transition-colors hover:bg-black/75 cursor-pointer"
            >
              {isMuted ? (
                <VolumeX className="h-4 w-4" />
              ) : (
                <Volume2 className="h-4 w-4" />
              )}
            </button>
            <button
              type="button"
              onClick={toggleSpeed}
              aria-label={
                playbackSpeed === 2 ? "Normal speed (1x)" : "Double speed (2x)"
              }
              className={`absolute right-2 top-2 z-30 flex h-9 w-9 items-center justify-center rounded-full text-[11px] font-bold tabular-nums transition-colors cursor-pointer ${
                playbackSpeed === 2
                  ? "bg-[var(--brand-end)] text-white"
                  : "bg-black/45 text-white/80 hover:bg-black/65 hover:text-white"
              }`}
            >
              2X
            </button>
          </>
        )}
      </div>

      {/* Card Content Body */}
      <div className="flex flex-1 flex-col gap-0.5 p-2.5">
        <h3
          className="h-[18px] cursor-pointer truncate text-[13px] font-semibold leading-[18px] text-[var(--foreground)] group-hover:text-[var(--brand-end)] transition-colors"
          style={{ fontFamily: "var(--font-header)" }}
          title={template.title}
        >
          {template.title}
        </h3>
        <p
          className="h-[14px] truncate text-[10.5px] leading-[14px] text-[var(--muted-foreground)]"
          style={{ fontFamily: "var(--font-body)" }}
        >
          {subtitle}
        </p>

        {/* Price Row */}
        <div className="mt-auto flex flex-wrap items-center gap-x-1.5 gap-y-0.5 pt-1.5">
          <span
            className="text-[14px] font-bold text-[var(--foreground)]"
            style={{ fontFamily: "var(--font-body)" }}
          >
            ₹{effectivePrice}
          </span>
          {originalPrice > effectivePrice && (
            <>
              <span className="text-[10.5px] text-[var(--muted-foreground)] line-through">
                ₹{originalPrice}
              </span>
              <span className="rounded bg-rose-50 px-1.5 py-0.5 text-[9.5px] font-bold leading-none text-[var(--accent)]">
                {discountPct}% OFF
              </span>
            </>
          )}
        </div>

        {/* Customize Now CTA */}
        <span className="mt-2 inline-flex w-full items-center justify-center rounded-lg bg-gradient-to-r from-[var(--brand-start)] to-[var(--brand-end)] px-2.5 py-2 text-[11.5px] font-semibold text-white shadow-xs transition-all duration-200 group-hover:shadow-md group-hover:brightness-105">
          Customize Now
        </span>
      </div>
    </Link>
  );
}

export default React.memo(
  TemplateCard,
  (prev, next) =>
    prev.template._id === next.template._id &&
    prev.template.thumbnailUrl === next.template.thumbnailUrl &&
    prev.template.price === next.template.price &&
    prev.template.discountPrice === next.template.discountPrice
);

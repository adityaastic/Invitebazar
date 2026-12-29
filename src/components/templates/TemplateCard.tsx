"use client";

import React, { useState, useRef, useEffect } from "react";
import Link from "next/link";
import { Volume2, VolumeX, Play } from "lucide-react";
import { TemplateItem } from "@/lib/constants";
import { useAppStore } from "@/lib/store";
import { r2ImageUrl } from "@/lib/media";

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

export default function TemplateCard({ template }: TemplateCardProps) {
  const { currentlyPlayingVideoId, setCurrentlyPlayingVideoId } = useAppStore();

  const videoRef = useRef<HTMLVideoElement | null>(null);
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

  useEffect(() => {
    if (currentlyPlayingVideoId !== cardId && isPlaying) {
      if (videoRef.current) {
        videoRef.current.pause();
        videoRef.current.currentTime = 0;
      }
      setIsPlaying(false);
      setIsLoadingVideo(false);
    }
  }, [currentlyPlayingVideoId, cardId, isPlaying]);

  const startPreview = () => {
    if (!template.s3VideoUrl) return;
    setCurrentlyPlayingVideoId(cardId);
    setIsLoadingVideo(true);
    setIsPlaying(true);
  };

  const stopPreview = () => {
    if (videoRef.current) {
      videoRef.current.pause();
      videoRef.current.currentTime = 0;
    }
    setIsPlaying(false);
    setIsLoadingVideo(false);
    setPlaybackSpeed(1);
    if (currentlyPlayingVideoId === cardId) {
      setCurrentlyPlayingVideoId(null);
    }
  };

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
      onMouseEnter={startPreview}
      onMouseLeave={stopPreview}
      className="group flex h-full w-full flex-col overflow-hidden rounded-xl border border-[var(--border)]/60 bg-[var(--card)] shadow-sm transition-shadow duration-300 hover:shadow-lg cursor-pointer"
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
          className={`absolute inset-0 h-full w-full object-cover transition-opacity duration-300 ${
            isPlaying && !isLoadingVideo ? "opacity-0" : "opacity-100"
          }`}
        />

        {isPlaying && template.s3VideoUrl && (
          <video
            ref={videoRef}
            src={template.s3VideoUrl}
            poster={r2ImageUrl(template.thumbnailUrl)}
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
          <div className="pointer-events-none absolute left-2 top-2 z-20 rounded-md bg-black/60 px-1.5 py-0.5 text-[11px] font-semibold leading-none text-white tabular-nums">
            {formatDuration(template.duration)}
          </div>
        )}

        {/* Bestseller Badge (bottom-left) */}
        {template.isBestSeller && (
          <div className="pointer-events-none absolute bottom-2 left-2 z-20 rounded-md bg-[var(--brand-end)] px-1.5 py-0.5 text-[10px] font-bold uppercase leading-none tracking-wide text-white shadow-sm">
            Bestseller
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
      <div className="flex flex-1 flex-col gap-0.5 p-2">
        <h3
          className="h-[17px] cursor-pointer truncate text-[12.5px] font-semibold leading-[17px] text-[var(--foreground)]"
          style={{ fontFamily: "var(--font-header)" }}
          title={template.title}
        >
          {template.title}
        </h3>
        <p
          className="h-[13px] truncate text-[10px] leading-[13px] text-[var(--muted-foreground)]"
          style={{ fontFamily: "var(--font-body)" }}
        >
          {subtitle}
        </p>

        {/* Price Row */}
        <div className="mt-auto flex flex-wrap items-baseline gap-x-1.5 gap-y-0.5 pt-1">
          <span
            className="text-[13.5px] font-bold text-[var(--foreground)]"
            style={{ fontFamily: "var(--font-body)" }}
          >
            ₹{effectivePrice}
          </span>
          {originalPrice > effectivePrice && (
            <>
              <span className="text-[10px] text-[var(--muted-foreground)] line-through">
                ₹{originalPrice}
              </span>
              <span className="text-[10px] font-semibold text-[var(--accent)]">
                {discountPct}% OFF
              </span>
            </>
          )}
        </div>

        {/* Customize Now CTA */}
        <span className="mt-1.5 inline-flex w-full items-center justify-center rounded-md bg-gradient-to-r from-[var(--brand-start)] to-[var(--brand-end)] px-2 py-[7px] text-[11px] font-semibold text-white shadow-sm transition-transform duration-200 group-hover:scale-[1.02]">
          Customize Now
        </span>
      </div>
    </Link>
  );
}

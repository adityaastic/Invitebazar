"use client";

import React, { useState, useRef, useEffect } from "react";
import Link from "next/link";
import { Volume2, VolumeX, Flame } from "lucide-react";
import { TemplateItem } from "@/lib/constants";
import { useAppStore } from "@/lib/store";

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
  const [isMuted, setIsMuted] = useState(false);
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
    // On mobile/touch devices, tapping the thumbnail toggles video preview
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
      className="group relative rounded-lg sm:rounded-xl overflow-hidden shadow-md hover:shadow-xl transition-all duration-300 border block flex flex-col h-full cursor-pointer w-full bg-[var(--card)] border-[var(--border)]"
      style={{ WebkitTapHighlightColor: "transparent" }}
    >
      {/* 9:16 Video / Thumbnail Container */}
      <div
        onClick={handleCardVideoClick}
        className="relative w-full aspect-[9/16] bg-gray-100 overflow-hidden"
      >
        <img
          src={template.thumbnailUrl}
          alt={template.title}
          loading="lazy"
          className={`w-full h-full object-cover transition-transform duration-300 group-hover:scale-105 ${
            isPlaying && !isLoadingVideo ? "opacity-0" : "opacity-100"
          }`}
        />

        {isPlaying && template.s3VideoUrl && (
          <video
            ref={videoRef}
            src={template.s3VideoUrl}
            poster={template.thumbnailUrl}
            playsInline
            loop
            muted={isMuted}
            onPlaying={() => setIsLoadingVideo(false)}
            onWaiting={() => setIsLoadingVideo(true)}
            className="w-full h-full object-cover absolute inset-0 z-[5]"
          />
        )}

        {/* Loading Spinner */}
        {isLoadingVideo && (
          <div className="absolute inset-0 flex items-center justify-center bg-black/20 backdrop-blur-[2px] z-20 pointer-events-none">
            <div className="w-8 h-8 sm:w-10 sm:h-10 border-3 border-white/30 border-t-white rounded-full animate-spin" />
          </div>
        )}

        {/* Duration Badge (top-left) */}
        <div className="absolute top-1.5 left-1.5 sm:top-2 sm:left-2 bg-black/50 text-white text-[10px] sm:text-xs font-medium px-1.5 py-0.5 sm:px-2 sm:py-1 rounded backdrop-blur-sm z-10 pointer-events-none">
          {formatDuration(template.duration)}
        </div>

        {/* Bestseller Badge (bottom-left) */}
        {template.isBestSeller && (
          <div className="absolute bottom-1.5 left-1.5 sm:bottom-2 sm:left-2 inline-flex items-center gap-0.5 sm:gap-1 bg-gradient-to-r from-amber-500 via-orange-500 to-red-500 text-white text-[9px] sm:text-[11px] font-bold uppercase tracking-wide px-1.5 py-0.5 sm:px-2 sm:py-0.5 rounded-full shadow-md z-10 pointer-events-none">
            <Flame className="w-2.5 h-2.5 sm:w-3 sm:h-3 fill-current shrink-0" />
            <span>Bestseller</span>
          </div>
        )}

        {/* Mute & 2X Speed Controls when playing */}
        {isPlaying && (
          <>
            <button
              type="button"
              onClick={toggleMute}
              aria-label={isMuted ? "Unmute video" : "Mute video"}
              className="absolute top-1.5 right-1.5 sm:top-2 sm:right-2 bg-black/50 hover:bg-black/70 text-white p-1.5 sm:p-2 rounded-full backdrop-blur-sm transition-all duration-200 z-30 flex items-center justify-center cursor-pointer"
            >
              {isMuted ? (
                <VolumeX className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
              ) : (
                <Volume2 className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
              )}
            </button>
            <button
              type="button"
              onClick={toggleSpeed}
              aria-label={playbackSpeed === 2 ? "Normal speed (1x)" : "Double speed (2x)"}
              className="absolute bottom-1.5 right-1.5 sm:bottom-2 sm:right-2 bg-black/50 hover:bg-black/70 text-white px-2 py-1 sm:px-2.5 sm:py-1.5 rounded-full backdrop-blur-sm transition-all duration-200 z-30 flex items-center justify-center text-[10px] sm:text-xs font-semibold cursor-pointer"
            >
              {playbackSpeed === 2 ? "2X" : "1X"}
            </button>
          </>
        )}
      </div>

      {/* Card Body */}
      <div className="p-2.5 sm:p-3 md:p-4 flex flex-col flex-grow">
        <div className="min-h-[2.75rem] sm:min-h-[3.25rem] md:min-h-[3.5rem] mb-1">
          <h3
            className="text-xs sm:text-sm md:text-base font-semibold line-clamp-1 leading-snug"
            style={{
              fontFamily: "var(--font-header)",
              color: "var(--foreground)",
            }}
          >
            {template.title}
          </h3>
          {template.description ? (
            <p
              className="text-[11px] sm:text-xs line-clamp-1 mt-0.5 leading-snug"
              style={{
                color: "var(--muted-foreground)",
                fontFamily: "var(--font-body)",
              }}
            >
              {template.description}
            </p>
          ) : null}
        </div>

        {/* Price Row */}
        <div className="mb-1.5 flex items-baseline gap-1.5 flex-wrap">
          <p
            className="text-sm sm:text-base font-bold"
            style={{
              color: "var(--brand-end)",
              fontFamily: "var(--font-header)",
            }}
          >
            ₹{effectivePrice.toLocaleString("en-IN")}
          </p>
          {originalPrice > effectivePrice && (
            <>
              <span
                className="text-[11px] sm:text-xs line-through"
                style={{
                  color: "var(--muted-foreground)",
                  fontFamily: "var(--font-header)",
                }}
              >
                ₹{originalPrice.toLocaleString("en-IN")}
              </span>
              <span
                className="text-[10px] sm:text-xs font-semibold px-1.5 py-0.5 rounded"
                style={{
                  backgroundColor: "rgba(34, 197, 94, 0.12)",
                  color: "rgb(22, 163, 74)",
                  fontFamily: "var(--font-body)",
                }}
              >
                {discountPct}% OFF
              </span>
            </>
          )}
        </div>

        {/* Customize Now CTA */}
        <div className="mt-auto">
          <div
            className="w-full text-center px-2.5 sm:px-3 md:px-4 py-1.5 sm:py-2 rounded-lg text-white text-[10px] sm:text-xs font-semibold hover:opacity-90 transition-opacity"
            style={{
              background:
                "linear-gradient(90deg, var(--brand-start), var(--brand-end))",
              fontFamily: "var(--font-header)",
            }}
          >
            Customize Now
          </div>
        </div>
      </div>
    </Link>
  );
}

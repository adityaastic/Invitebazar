"use client";

import React, { useState, useRef, useEffect } from "react";
import { X } from "lucide-react";
import { uploadImageFileToR2 } from "@/lib/media";

interface ImageCropperModalProps {
  imageSrc: string;
  isOpen: boolean;
  onClose: () => void;
  onCropComplete: (croppedImageUrl: string) => void;
  aspectRatio?: number;
  title?: string;
  uploadFolder?: string;
}

export default function ImageCropperModal({
  imageSrc,
  isOpen,
  onClose,
  onCropComplete,
  aspectRatio = 0.8,
  title = "Crop Your Photo",
  uploadFolder = "uploads/editor",
}: ImageCropperModalProps) {
  const [zoom, setZoom] = useState(1);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const [dragging, setDragging] = useState(false);
  const [dragStart, setDragStart] = useState({ x: 0, y: 0 });
  const [processing, setProcessing] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");
  const imgRef = useRef<HTMLImageElement | null>(null);

  useEffect(() => {
    if (isOpen) {
      setZoom(1);
      setOffset({ x: 0, y: 0 });
      setErrorMsg("");
    }
  }, [isOpen, imageSrc]);

  if (!isOpen) return null;

  const handleMouseDown = (e: React.MouseEvent) => {
    e.preventDefault();
    setDragging(true);
    setDragStart({ x: e.clientX - offset.x, y: e.clientY - offset.y });
  };

  const handleMouseMove = (e: React.MouseEvent) => {
    if (!dragging) return;
    setOffset({
      x: Math.max(-180, Math.min(180, e.clientX - dragStart.x)),
      y: Math.max(-180, Math.min(180, e.clientY - dragStart.y)),
    });
  };

  const handleMouseUp = () => {
    setDragging(false);
  };

  const handleApplyCrop = async () => {
    setProcessing(true);
    setErrorMsg("");
    try {
      const img = new Image();
      img.crossOrigin = "anonymous";
      await new Promise<void>((resolve, reject) => {
        img.onload = () => resolve();
        img.onerror = (err) => reject(err);
        img.src = imageSrc;
      });

      const outWidth = 800;
      const outHeight = Math.round(outWidth / (aspectRatio || 0.8));
      const canvas = document.createElement("canvas");
      canvas.width = outWidth;
      canvas.height = outHeight;
      const ctx = canvas.getContext("2d");
      if (!ctx) throw new Error("Canvas 2D context unavailable");

      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, outWidth, outHeight);

      const scale = Math.max(outWidth / img.width, outHeight / img.height) * zoom;
      const drawW = img.width * scale;
      const drawH = img.height * scale;
      const dx = (outWidth - drawW) / 2 + offset.x * 1.5;
      const dy = (outHeight - drawH) / 2 + offset.y * 1.5;

      ctx.drawImage(img, dx, dy, drawW, drawH);

      const blob = await new Promise<Blob>((resolve, reject) => {
        canvas.toBlob(
          (b) => (b ? resolve(b) : reject(new Error("Failed to encode cropped image"))),
          "image/jpeg",
          0.9
        );
      });

      const uploaded = await uploadImageFileToR2(blob, {
        folder: uploadFolder,
        filename: "cropped-photo.jpg",
      });
      onCropComplete(uploaded.url);
      onClose();
    } catch (e) {
      console.error("Error cropping/uploading image:", e);
      setErrorMsg(
        e instanceof Error
          ? e.message
          : "Failed to upload cropped photo. Please try again."
      );
    } finally {
      setProcessing(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[2100] flex items-center justify-center bg-black/60 px-4 py-4">
      <div className="w-full max-w-2xl rounded-3xl bg-white shadow-2xl flex flex-col max-h-[90vh] overflow-hidden">
        <div className="flex items-center justify-between border-b border-gray-200 px-6 py-4">
          <h2 className="text-xl font-bold text-gray-900">{title}</h2>
          <button
            type="button"
            onClick={onClose}
            disabled={processing}
            className="rounded-full p-2 hover:bg-gray-100 transition disabled:opacity-50 cursor-pointer"
          >
            <X className="h-5 w-5 text-gray-500" />
          </button>
        </div>

        <div
          onMouseDown={handleMouseDown}
          onMouseMove={handleMouseMove}
          onMouseUp={handleMouseUp}
          onMouseLeave={handleMouseUp}
          className="relative h-[360px] sm:h-[400px] w-full bg-[#030712] overflow-hidden flex items-center justify-center cursor-move select-none"
        >
          <img
            ref={imgRef}
            src={imageSrc}
            alt="Crop preview"
            draggable={false}
            className="max-w-full max-h-full object-contain pointer-events-none transition-transform duration-75"
            style={{
              transform: `translate(${offset.x}px, ${offset.y}px) scale(${zoom})`,
            }}
          />
          {/* Crop Frame Overlay */}
          <div
            className="pointer-events-none border-2 border-white/80 shadow-[0_0_0_9999px_rgba(0,0,0,0.5)] relative"
            style={{
              width: "240px",
              height: `${Math.round(240 / (aspectRatio || 0.8))}px`,
              maxHeight: "320px",
            }}
          >
            <div className="absolute inset-0 grid grid-cols-3 grid-rows-3">
              {[...Array(9)].map((_, i) => (
                <div key={i} className="border border-white/25" />
              ))}
            </div>
          </div>
        </div>

        <div className="border-t border-gray-200 bg-gray-50 p-6">
          <div className="mb-6">
            <label className="block text-sm font-semibold text-gray-700 mb-2">
              Zoom
            </label>
            <input
              type="range"
              value={zoom}
              min={1}
              max={3}
              step={0.1}
              onChange={(e) => setZoom(Number(e.target.value))}
              disabled={processing}
              className="w-full h-2 bg-gray-300 rounded-lg appearance-none cursor-pointer accent-amber-500"
            />
            <p className="mt-1 text-xs text-gray-500">
              {(zoom * 100).toFixed(0)}%
            </p>
          </div>

          {errorMsg && (
            <p className="mb-3 text-xs font-medium text-red-600">{errorMsg}</p>
          )}

          <div className="flex gap-3">
            <button
              type="button"
              onClick={onClose}
              disabled={processing}
              className="flex-1 rounded-xl border border-gray-300 py-3 px-4 text-sm font-semibold text-gray-700 hover:bg-gray-100 transition disabled:opacity-50 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleApplyCrop}
              disabled={processing}
              className="flex-1 rounded-xl bg-amber-600 py-3 px-4 text-sm font-semibold text-white hover:bg-amber-700 transition disabled:opacity-50 flex items-center justify-center gap-2 cursor-pointer"
            >
              {processing && (
                <div className="h-4 w-4 animate-spin rounded-full border-2 border-white border-t-transparent" />
              )}
              {processing ? "Uploading..." : "Save & Apply"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

import React, { useEffect, useRef, useState } from 'react';
import { RotateCcw, ZoomIn, ZoomOut } from 'lucide-react';
import { LIMITS } from '../lib/firebase';

interface ImageCropperModalProps {
  imageSrc: string;
  onCancel: () => void;
  onConfirm: (croppedDataUrl: string) => void;
}

const CROP_SIZE = 240;
const OUTPUT_SIZE = 160;

function getTouchDistance(t1: React.Touch, t2: React.Touch): number {
  return Math.hypot(t2.clientX - t1.clientX, t2.clientY - t1.clientY);
}

function getTouchMidpoint(t1: React.Touch, t2: React.Touch): { x: number; y: number } {
  return {
    x: (t1.clientX + t2.clientX) / 2,
    y: (t1.clientY + t2.clientY) / 2,
  };
}

export const ImageCropperModal: React.FC<ImageCropperModalProps> = ({
  imageSrc,
  onCancel,
  onConfirm,
}) => {
  const imgRef = useRef<HTMLImageElement | null>(null);
  const [natural, setNatural] = useState<{ w: number; h: number }>({ w: 1, h: 1 });
  const [zoom, setZoom] = useState(1);
  const [offset, setOffset] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [processing, setProcessing] = useState(false);

  // Touch pinch/pan tracking refs
  const touchStateRef = useRef<{
    pinching: boolean;
    startDist: number;
    startZoom: number;
    lastMidX: number;
    lastMidY: number;
    panning: boolean;
    lastX: number;
    lastY: number;
  }>({
    pinching: false,
    startDist: 1,
    startZoom: 1,
    lastMidX: 0,
    lastMidY: 0,
    panning: false,
    lastX: 0,
    lastY: 0,
  });

  // Mouse drag ref (desktop fallback)
  const mouseDragRef = useRef<{ active: boolean; lastX: number; lastY: number }>({
    active: false,
    lastX: 0,
    lastY: 0,
  });

  // Base cover scale so the image always fills the circular crop area at zoom = 1
  const baseScale = Math.max(CROP_SIZE / natural.w, CROP_SIZE / natural.h);
  const totalScale = baseScale * zoom;

  const clampOffset = (x: number, y: number, z: number) => {
    const scale = baseScale * z;
    const drawW = natural.w * scale;
    const drawH = natural.h * scale;
    const maxX = Math.max(0, (drawW - CROP_SIZE) / 2);
    const maxY = Math.max(0, (drawH - CROP_SIZE) / 2);
    return {
      x: Math.max(-maxX, Math.min(maxX, x)),
      y: Math.max(-maxY, Math.min(maxY, y)),
    };
  };

  useEffect(() => {
    setOffset((prev) => clampOffset(prev.x, prev.y, zoom));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [zoom, natural.w, natural.h]);

  const handleTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    if (e.touches.length === 2) {
      const dist = getTouchDistance(e.touches[0], e.touches[1]);
      const mid = getTouchMidpoint(e.touches[0], e.touches[1]);
      touchStateRef.current = {
        ...touchStateRef.current,
        pinching: true,
        panning: false,
        startDist: Math.max(10, dist),
        startZoom: zoom,
        lastMidX: mid.x,
        lastMidY: mid.y,
      };
    } else if (e.touches.length === 1) {
      touchStateRef.current = {
        ...touchStateRef.current,
        pinching: false,
        panning: true,
        lastX: e.touches[0].clientX,
        lastY: e.touches[0].clientY,
      };
    }
  };

  const handleTouchMove = (e: React.TouchEvent<HTMLDivElement>) => {
    if (e.touches.length === 2 && touchStateRef.current.pinching) {
      e.preventDefault();
      const dist = getTouchDistance(e.touches[0], e.touches[1]);
      const mid = getTouchMidpoint(e.touches[0], e.touches[1]);
      const nextZoom = Math.max(
        1,
        Math.min(4.5, touchStateRef.current.startZoom * (dist / touchStateRef.current.startDist))
      );
      const dx = mid.x - touchStateRef.current.lastMidX;
      const dy = mid.y - touchStateRef.current.lastMidY;
      touchStateRef.current.lastMidX = mid.x;
      touchStateRef.current.lastMidY = mid.y;

      setZoom(nextZoom);
      setOffset((prev) => clampOffset(prev.x + dx, prev.y + dy, nextZoom));
    } else if (e.touches.length === 1 && touchStateRef.current.panning) {
      e.preventDefault();
      const dx = e.touches[0].clientX - touchStateRef.current.lastX;
      const dy = e.touches[0].clientY - touchStateRef.current.lastY;
      touchStateRef.current.lastX = e.touches[0].clientX;
      touchStateRef.current.lastY = e.touches[0].clientY;
      setOffset((prev) => clampOffset(prev.x + dx, prev.y + dy, zoom));
    }
  };

  const handleTouchEnd = (e: React.TouchEvent<HTMLDivElement>) => {
    if (e.touches.length < 2) {
      touchStateRef.current.pinching = false;
    }
    if (e.touches.length === 1) {
      touchStateRef.current.panning = true;
      touchStateRef.current.lastX = e.touches[0].clientX;
      touchStateRef.current.lastY = e.touches[0].clientY;
    } else if (e.touches.length === 0) {
      touchStateRef.current.panning = false;
    }
  };

  const handleMouseDown = (e: React.MouseEvent<HTMLDivElement>) => {
    mouseDragRef.current = { active: true, lastX: e.clientX, lastY: e.clientY };
  };

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!mouseDragRef.current.active) return;
    const dx = e.clientX - mouseDragRef.current.lastX;
    const dy = e.clientY - mouseDragRef.current.lastY;
    mouseDragRef.current.lastX = e.clientX;
    mouseDragRef.current.lastY = e.clientY;
    setOffset((prev) => clampOffset(prev.x + dx, prev.y + dy, zoom));
  };

  const handleMouseUp = () => {
    mouseDragRef.current.active = false;
  };

  const handleWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    const delta = -e.deltaY * 0.0025;
    setZoom((z) => Math.max(1, Math.min(4.5, z + delta)));
  };

  const handleConfirm = () => {
    const img = imgRef.current;
    if (!img) return;
    setProcessing(true);

    try {
      const canvas = document.createElement('canvas');
      canvas.width = OUTPUT_SIZE;
      canvas.height = OUTPUT_SIZE;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      // Map crop box coords back to original image pixels
      const ratio = OUTPUT_SIZE / CROP_SIZE;
      const drawW = natural.w * totalScale * ratio;
      const drawH = natural.h * totalScale * ratio;
      const drawX = OUTPUT_SIZE / 2 - drawW / 2 + offset.x * ratio;
      const drawY = OUTPUT_SIZE / 2 - drawH / 2 + offset.y * ratio;

      ctx.fillStyle = '#000000';
      ctx.fillRect(0, 0, OUTPUT_SIZE, OUTPUT_SIZE);
      ctx.drawImage(img, drawX, drawY, drawW, drawH);

      // Iteratively ensure JPEG stays compact under Firestore rule limit
      let quality = 0.82;
      let dataUrl = canvas.toDataURL('image/jpeg', quality);
      while (dataUrl.length > LIMITS.PFP_MAX_LEN && quality > 0.35) {
        quality -= 0.1;
        dataUrl = canvas.toDataURL('image/jpeg', quality);
      }

      onConfirm(dataUrl);
    } finally {
      setProcessing(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex flex-col bg-black/95 text-white backdrop-blur-md"
      role="dialog"
      aria-modal="true"
      aria-label="Crop profile photo"
    >
      {/* Top action bar */}
      <div className="flex h-14 shrink-0 items-center justify-between border-b border-white/10 px-4">
        <button
          type="button"
          onClick={onCancel}
          className="text-[15px] text-[#0A84FF] active:opacity-60"
        >
          Cancel
        </button>
        <span className="text-[15px] font-semibold">Move and Scale</span>
        <button
          type="button"
          onClick={handleConfirm}
          disabled={processing}
          className="text-[15px] font-semibold text-[#0A84FF] disabled:opacity-40 active:opacity-60"
        >
          {processing ? 'Saving...' : 'Use Photo'}
        </button>
      </div>

      {/* Interactive Two-Finger Pinch & Drag Stage */}
      <div
        className="relative flex flex-1 touch-none items-center justify-center overflow-hidden select-none"
        onTouchStart={handleTouchStart}
        onTouchMove={handleTouchMove}
        onTouchEnd={handleTouchEnd}
        onTouchCancel={handleTouchEnd}
        onMouseDown={handleMouseDown}
        onMouseMove={handleMouseMove}
        onMouseUp={handleMouseUp}
        onMouseLeave={handleMouseUp}
        onWheel={handleWheel}
      >
        {/* Image rendered under the circular crop window */}
        <div
          className="relative overflow-hidden rounded-full border-2 border-white/85"
          style={{
            width: CROP_SIZE,
            height: CROP_SIZE,
            boxShadow: '0 0 0 9999px rgba(0, 0, 0, 0.72)',
          }}
        >
          <img
            ref={imgRef}
            src={imageSrc}
            alt="Crop preview"
            draggable={false}
            onLoad={(e) => {
              const target = e.currentTarget;
              setNatural({ w: target.naturalWidth || 1, h: target.naturalHeight || 1 });
              setZoom(1);
              setOffset({ x: 0, y: 0 });
            }}
            className="pointer-events-none absolute max-w-none"
            style={{
              width: natural.w * totalScale,
              height: natural.h * totalScale,
              left: CROP_SIZE / 2 - (natural.w * totalScale) / 2 + offset.x,
              top: CROP_SIZE / 2 - (natural.h * totalScale) / 2 + offset.y,
            }}
          />
        </div>

        <p className="pointer-events-none absolute bottom-5 text-[12px] text-[#A1A1A6]">
          Pinch with two fingers to zoom · Drag to position
        </p>
      </div>

      {/* Bottom zoom slider + reset */}
      <div className="flex shrink-0 items-center gap-3 border-t border-white/10 bg-[#111113] px-5 py-4">
        <ZoomOut className="h-4 w-4 shrink-0 text-[#8E8E93]" />
        <input
          type="range"
          min="1"
          max="4.5"
          step="0.02"
          value={zoom}
          onChange={(e) => setZoom(parseFloat(e.target.value))}
          aria-label="Zoom level"
          className="h-1 flex-1 accent-[#0A84FF]"
        />
        <ZoomIn className="h-4 w-4 shrink-0 text-[#8E8E93]" />
        <button
          type="button"
          onClick={() => {
            setZoom(1);
            setOffset({ x: 0, y: 0 });
          }}
          aria-label="Reset crop"
          className="ml-1 flex h-8 w-8 items-center justify-center rounded-full bg-white/10 text-white active:opacity-70"
        >
          <RotateCcw className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );
};

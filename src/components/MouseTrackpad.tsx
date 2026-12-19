import React, { useRef } from 'react';
import { Point } from '../types';

interface MouseTrackpadProps {
  visible: boolean;
  position: Point;
  onPositionChange: (pos: Point) => void;
  onMoveCursorBy: (dx: number, dy: number) => void;
  onClickAtCursor: () => void;
  onClose: () => void;
  isHoveringClickable: boolean;
}

export const MouseTrackpad: React.FC<MouseTrackpadProps> = ({
  visible,
  position,
  onPositionChange,
  onMoveCursorBy,
  onClickAtCursor,
  onClose,
  isHoveringClickable,
}) => {
  const boxRef = useRef<HTMLDivElement | null>(null);
  const boxDragRef = useRef<{ dragging: boolean; offsetX: number; offsetY: number }>({
    dragging: false,
    offsetX: 0,
    offsetY: 0,
  });

  const padDragRef = useRef<{
    active: boolean;
    lastX: number;
    lastY: number;
    totalDist: number;
  }>({
    active: false,
    lastX: 0,
    lastY: 0,
    totalDist: 0,
  });

  if (!visible) return null;

  // Dragging the controller box itself via its header
  const handleBoxPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest('button')) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    boxDragRef.current = {
      dragging: true,
      offsetX: e.clientX - position.x,
      offsetY: e.clientY - position.y,
    };
  };

  const handleBoxPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!boxDragRef.current.dragging) return;
    const width = boxRef.current?.offsetWidth ?? 152;
    const height = boxRef.current?.offsetHeight ?? 130;
    const nextX = Math.max(6, Math.min(window.innerWidth - width - 6, e.clientX - boxDragRef.current.offsetX));
    const nextY = Math.max(6, Math.min(window.innerHeight - height - 6, e.clientY - boxDragRef.current.offsetY));
    onPositionChange({ x: nextX, y: nextY });
  };

  const handleBoxPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    boxDragRef.current.dragging = false;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
  };

  // Dragging inside the trackpad surface moves the red/black virtual cursor
  const handlePadPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    padDragRef.current = {
      active: true,
      lastX: e.clientX,
      lastY: e.clientY,
      totalDist: 0,
    };
  };

  const handlePadPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!padDragRef.current.active) return;
    const dx = e.clientX - padDragRef.current.lastX;
    const dy = e.clientY - padDragRef.current.lastY;
    padDragRef.current.lastX = e.clientX;
    padDragRef.current.lastY = e.clientY;
    padDragRef.current.totalDist += Math.hypot(dx, dy);

    // Slight sensitivity multiplier makes navigating across the full screen effortless
    const sensitivity = 1.65;
    onMoveCursorBy(dx * sensitivity, dy * sensitivity);
  };

  const handlePadPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!padDragRef.current.active) return;
    const movedDistance = padDragRef.current.totalDist;
    padDragRef.current.active = false;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    // Tap / short click inside the pad triggers a real click at the virtual cursor location
    if (movedDistance < 6) {
      onClickAtCursor();
    }
  };

  return (
    <div
      ref={boxRef}
      data-mali-ui="true"
      className="mali-panel fixed z-50 w-[152px] overflow-hidden rounded-[8px]"
      style={{
        left: position.x,
        top: position.y,
      }}
    >
      {/* Draggable header bar */}
      <div
        onPointerDown={handleBoxPointerDown}
        onPointerMove={handleBoxPointerMove}
        onPointerUp={handleBoxPointerUp}
        onPointerCancel={handleBoxPointerUp}
        className="flex cursor-grab items-center justify-between border-b border-[#1e90ff]/45 bg-[#020814] px-2 py-1 active:cursor-grabbing"
      >
        <span className="mali-glow-text-strong text-[10px] font-semibold tracking-wide whitespace-nowrap">
          Mouse Pad
        </span>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close Mouse Pad"
          className="mali-glow-text flex h-4 w-4 items-center justify-center rounded text-[11px] leading-none transition-opacity hover:opacity-80"
        >
          ×
        </button>
      </div>

      {/* Trackpad surface */}
      <div className="bg-black p-1.5">
        <div
          role="application"
          data-trackpad-self="true"
          aria-label="Virtual mouse trackpad. Drag to move cursor, tap to click."
          onPointerDown={handlePadPointerDown}
          onPointerMove={handlePadPointerMove}
          onPointerUp={handlePadPointerUp}
          onPointerCancel={handlePadPointerUp}
          className="relative flex h-[76px] w-full touch-none cursor-crosshair flex-col items-center justify-center rounded-[6px] border border-[#1e90ff]/55 bg-[#030710] transition-shadow hover:shadow-[inset_0_0_12px_rgba(30,144,255,0.22)]"
        >
          <span className="mali-glow-text pointer-events-none text-[9px] font-medium">
            Drag to move
          </span>
          <span className="mali-glow-text pointer-events-none mt-0.5 text-[8px] opacity-75">
            {isHoveringClickable ? 'Tap to click target' : 'Tap to click'}
          </span>
        </div>

        <button
          type="button"
          data-trackpad-self="true"
          onClick={onClickAtCursor}
          className="mali-btn mt-1.5 w-full rounded py-1 text-[9px] font-semibold whitespace-nowrap"
        >
          Click
        </button>
      </div>
    </div>
  );
};

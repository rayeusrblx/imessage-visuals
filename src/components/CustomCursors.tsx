import React from 'react';
import { ClickRipple } from '../types';

/**
 * Red-and-black arrow pointer cursor faithfully matching the 1st cursor attachment.
 * Hotspot (tip of arrow) is at (11, 5) within the 64x64 viewBox.
 */
export const ArrowCursorSvg: React.FC<{ className?: string }> = ({ className = 'w-9 h-9' }) => (
  <svg
    viewBox="0 0 64 64"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    className={className}
    aria-hidden="true"
  >
    <defs>
      <linearGradient id="maliArrowTip" x1="12" y1="6" x2="26" y2="28" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#080808" />
        <stop offset="48%" stopColor="#140202" />
        <stop offset="72%" stopColor="#d90e18" />
        <stop offset="100%" stopColor="#ff1e27" />
      </linearGradient>
      <linearGradient id="maliArrowStem" x1="27" y1="36" x2="42" y2="57" gradientUnits="userSpaceOnUse">
        <stop offset="0%" stopColor="#ff1e27" />
        <stop offset="45%" stopColor="#d40e16" />
        <stop offset="68%" stopColor="#140202" />
        <stop offset="100%" stopColor="#050505" />
      </linearGradient>
      <radialGradient id="maliArrowBody" cx="50%" cy="48%" r="52%">
        <stop offset="0%" stopColor="#ff3b42" />
        <stop offset="65%" stopColor="#ff1a24" />
        <stop offset="100%" stopColor="#b80710" />
      </radialGradient>
      <clipPath id="maliArrowInner">
        <path d="M13 8.5L13.6 41.2L22.6 34.4L29.2 48.2C30.4 50.8 33.4 51.8 35.9 50.6L37.4 49.9C39.9 48.7 40.9 45.7 39.7 43.2L33.2 29.8L44.8 29.4L13 8.5Z" />
      </clipPath>
    </defs>

    {/* Outer crisp dark silhouette */}
    <path
      d="M11 4.8C9.8 4.8 9.2 5.9 9.2 7.2L9.8 43.4C9.8 45.7 12.4 46.9 14.3 45.5L21.5 40.1L27.1 51.8C29.1 56 34.2 57.6 38.3 55.6L40.1 54.7C44.2 52.7 45.8 47.6 43.8 43.5L38.4 32.5L47.3 32.2C49.7 32.1 50.9 29.2 48.9 27.8L12.7 5.3C12.2 5 11.6 4.8 11 4.8Z"
      fill="#050505"
      stroke="#000000"
      strokeWidth="1.5"
      strokeLinejoin="round"
    />

    {/* Inner crimson body clipped cleanly */}
    <g clipPath="url(#maliArrowInner)">
      <rect x="8" y="4" width="44" height="54" fill="url(#maliArrowBody)" />
      {/* Solid black top tip fade */}
      <path d="M11 4L28 19L12 24Z" fill="url(#maliArrowTip)" />
      {/* Solid black bottom handle fade */}
      <path d="M23 36L42 31L46 55L28 56Z" fill="url(#maliArrowStem)" />

      {/* Three-blade swirl emblem centered in arrow body */}
      <g transform="translate(24.5, 27.5) rotate(-18)">
        <path
          d="M0 0 C-3 -4, -9 -5, -13 -3 C-8 -2, -4 0, -1 2 Z"
          fill="#090909"
        />
        <path
          d="M0 0 C4 -3, 7 -8, 6 -13 C4 -8, 2 -4, 0 -1 Z"
          fill="#090909"
        />
        <path
          d="M0 0 C2 5, 0 11, -3 15 C-1 9, 0 4, 1 1 Z"
          fill="#090909"
        />
        {/* Crisp outer curved arc accent */}
        <path
          d="M-11 -4.2 C-5.5 -2.5, -1.5 0, 1.5 5.2"
          stroke="#0a0a0a"
          strokeWidth="1.6"
          strokeLinecap="round"
        />
        <path
          d="M11.2 -5.5 C5.8 -3, 2 -0.5, -1 4"
          stroke="#0a0a0a"
          strokeWidth="1.4"
          strokeLinecap="round"
        />
        <circle cx="0" cy="0" r="2.1" fill="#090909" />
        <circle cx="0" cy="0" r="0.95" fill="#ff262f" />
      </g>
    </g>
  </svg>
);

/**
 * Red-and-black pointing hand cursor faithfully matching the 2nd cursor attachment.
 * Hotspot (tip of raised index finger) is at (25, 6) within the 64x64 viewBox.
 */
export const HandCursorSvg: React.FC<{ className?: string }> = ({ className = 'w-9 h-9' }) => (
  <svg
    viewBox="0 0 64 64"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    className={className}
    aria-hidden="true"
  >
    <defs>
      <radialGradient id="maliHandFill" cx="46%" cy="54%" r="54%">
        <stop offset="0%" stopColor="#ff3d44" />
        <stop offset="68%" stopColor="#ff1923" />
        <stop offset="100%" stopColor="#bd0710" />
      </radialGradient>
    </defs>

    {/* Thick black outer outline matching attached hand silhouette */}
    <path
      d="M25.2 4.2C20.5 4.2 17.5 7.4 17.5 12.2V25.5C16.2 25.1 14.9 25.1 13.7 25.5C9.4 26.8 7.5 30.8 8.3 35.4C9.5 42.3 12.6 50.8 19.6 55.4C24.5 58.6 31.1 59.5 37.3 58.2C47.7 56 54.4 47.4 54.9 36.8C55.1 32.5 52.8 29.2 49.1 28.4C48.3 25.5 45.8 23.7 42.7 23.7C41.8 23.7 41 23.8 40.3 24.1C39.2 21.4 36.7 19.8 33.7 19.8C33.4 19.8 33.1 19.8 32.8 19.9V12.2C32.8 7.4 29.8 4.2 25.2 4.2Z"
      fill="#050505"
      stroke="#000000"
      strokeWidth="1.2"
      strokeLinejoin="round"
    />

    {/* Inner crimson hand */}
    <path
      d="M25.2 8.2C22.9 8.2 21.5 9.8 21.5 12.2V31.5C21.5 32.6 20.5 33.4 19.4 33.1C18.5 32.9 18 32 18 31.1V30.1C17.2 29.2 15.9 28.8 14.8 29.2C12.7 29.8 11.7 32 12.2 34.7C13.3 40.9 15.8 48.2 21.8 52.1C25.8 54.7 31.4 55.4 36.5 54.3C44.9 52.6 50.5 45.7 50.9 36.6C51.1 34.1 49.8 32.4 47.6 32.1C46.3 31.9 45.3 32.8 45 34.1L44.8 34.8C44.5 35.8 43.3 36.1 42.6 35.4C42.1 34.9 42 34.2 42.1 33.6L42.8 29.8C43.1 28.4 42.2 27.6 41 27.6C39.6 27.6 38.7 28.6 38.4 30L37.9 32.2C37.6 33.2 36.3 33.5 35.6 32.8C35.2 32.3 35.1 31.7 35.2 31.1L36.2 25.9C36.4 24.6 35.5 23.7 34.2 23.7C32.8 23.7 31.9 24.6 31.6 26L30.8 29.9C30.6 30.8 29.8 31.3 29 31.1C28.1 30.9 27.7 30 27.9 29.1L28.8 12.2C28.8 9.8 27.5 8.2 25.2 8.2Z"
      fill="url(#maliHandFill)"
    />

    {/* Dark finger crease lines */}
    <path
      d="M28.8 29.5L28.1 33.5"
      stroke="#090909"
      strokeWidth="2.2"
      strokeLinecap="round"
    />
    <path
      d="M35.6 29.2L34.7 34.2"
      stroke="#090909"
      strokeWidth="2.1"
      strokeLinecap="round"
    />
    <path
      d="M42.3 31.5L41.4 36.2"
      stroke="#090909"
      strokeWidth="2"
      strokeLinecap="round"
    />

    {/* Three-blade swirl emblem centered in the palm */}
    <g transform="translate(32.5, 42)">
      {/* Upper sweeping curve toward index */}
      <path
        d="M-1.5 -1 C-3.2 -5.8, -5.2 -10.8, -8.2 -14.8 C-4.2 -11, -1.6 -6.5, 0.8 -1.5 Z"
        fill="#080808"
      />
      {/* Right sweeping blade */}
      <path
        d="M1 -1 C5.8 -3.5, 11.4 -4.5, 17 -2.4 C11.4 -1.6, 6 -0.2, 1.5 1.8 Z"
        fill="#080808"
      />
      {/* Lower-left sweeping blade */}
      <path
        d="M0 1.4 C-0.2 6.8, -3.2 11.5, -7.8 14.5 C-3.8 10.2, -1.8 6.2, -1.5 1.6 Z"
        fill="#080808"
      />
      {/* Bold center hub with crimson pinpoint */}
      <circle cx="0" cy="0" r="3" fill="#080808" />
      <circle cx="0" cy="0" r="1.4" fill="#ff262f" />
    </g>
  </svg>
);

interface VirtualCursorOverlayProps {
  visible: boolean;
  x: number;
  y: number;
  isHoveringClickable: boolean;
  ripples: ClickRipple[];
}

export const VirtualCursorOverlay: React.FC<VirtualCursorOverlayProps> = ({
  visible,
  x,
  y,
  isHoveringClickable,
  ripples,
}) => {
  if (!visible) return null;

  // Hotspot offsets (SVG rendered at 26px x 26px inside 64x64 viewBox)
  const size = 26;
  const scale = size / 64;
  const hotspotX = isHoveringClickable ? 25 * scale : 11 * scale;
  const hotspotY = isHoveringClickable ? 6 * scale : 5 * scale;

  return (
    <div className="pointer-events-none fixed inset-0 z-[9999]" aria-hidden="true">
      {/* Click ripples */}
      {ripples.map((ripple) => (
        <div
          key={ripple.id}
          className="cursor-ripple absolute rounded-full border-[1.5px] border-[#ff2e38]"
          style={{
            left: ripple.x,
            top: ripple.y,
            width: 16,
            height: 16,
            boxShadow: '0 0 8px rgba(255, 30, 39, 0.75)',
          }}
        />
      ))}

      {/* Active custom cursor */}
      <div
        className="absolute will-change-transform"
        style={{
          transform: `translate3d(${x - hotspotX}px, ${y - hotspotY}px, 0)`,
          filter: 'drop-shadow(0 1.5px 4px rgba(0, 0, 0, 0.85))',
        }}
      >
        {isHoveringClickable ? (
          <HandCursorSvg className="h-[26px] w-[26px]" />
        ) : (
          <ArrowCursorSvg className="h-[26px] w-[26px]" />
        )}
      </div>
    </div>
  );
};

/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import { VirtualCursorOverlay } from './components/CustomCursors';
import { MaliVisualsPanel } from './components/MaliVisualsPanel';
import { MouseTrackpad } from './components/MouseTrackpad';
import { PhoneScreen } from './components/PhoneScreen';
import { ChatMessage, ClickRipple, Point, ProfileSettings } from './types';

const PHONE_BASE_W = 375;
const PHONE_BASE_H = 760;
const PANEL_W = 224;
const PAD_W = 152;

function computePhoneScale(vw: number, vh: number): number {
  const heightScale = (vh * 0.84) / PHONE_BASE_H;
  // On tablet/desktop/preview panes, reserve ample pure black background space on both sides for Mali Visuals & Mouse Pad
  const maxVisualWidth =
    vw >= 640 ? Math.min(295, Math.max(205, vw - 440)) : Math.min(vw * 0.84, 320);
  const widthScale = maxVisualWidth / PHONE_BASE_W;
  return Math.max(0.45, Math.min(0.86, Math.min(heightScale, widthScale)));
}

function computeOutsidePosition(panelWidth: number, side: 'right' | 'left', topOffset = 40): Point {
  const vw = typeof window !== 'undefined' ? window.innerWidth : 1280;
  const vh = typeof window !== 'undefined' ? window.innerHeight : 720;
  const phoneEl = typeof document !== 'undefined' ? document.getElementById('portrait-phone-screen') : null;
  const phoneRect = phoneEl?.getBoundingClientRect();

  const scale = computePhoneScale(vw, vh);
  const estimatedPhoneWidth = phoneRect?.width ?? PHONE_BASE_W * scale;
  const phoneLeft = phoneRect?.left ?? (vw - estimatedPhoneWidth) / 2;
  const phoneRight = phoneRect?.right ?? (vw + estimatedPhoneWidth) / 2;

  const rightSpace = vw - phoneRight;
  const leftSpace = phoneLeft;
  const gap = 18;

  let x = vw - panelWidth - 12;
  let y = topOffset;

  if (side === 'right') {
    if (rightSpace >= panelWidth + gap + 6) {
      x = phoneRight + Math.min(28, Math.max(gap, (rightSpace - panelWidth) / 2));
    } else if (leftSpace >= panelWidth + gap + 6) {
      x = phoneLeft - panelWidth - Math.min(28, Math.max(gap, (leftSpace - panelWidth) / 2));
    } else {
      x = Math.max(6, vw - panelWidth - 6);
      y = 84;
    }
  } else {
    if (leftSpace >= panelWidth + gap + 6) {
      x = phoneLeft - panelWidth - Math.min(28, Math.max(gap, (leftSpace - panelWidth) / 2));
    } else if (rightSpace >= panelWidth + gap + 6) {
      x = phoneRight + Math.min(28, Math.max(gap, (rightSpace - panelWidth) / 2));
      y = Math.min(vh - 160, 290);
    } else {
      x = 6;
      y = Math.max(6, vh - 165);
    }
  }

  return {
    x: Math.max(6, Math.min(vw - panelWidth - 6, x)),
    y: Math.max(6, Math.min(vh - 150, y)),
  };
}

function isElementInteractive(el: Element | null): boolean {
  if (!el) return false;
  const interactive = el.closest(
    'button, a, input, textarea, select, label, [role="button"], [role="tab"]'
  );
  if (interactive) {
    if (interactive instanceof HTMLButtonElement && interactive.disabled) return false;
    return true;
  }
  const style = window.getComputedStyle(el);
  return style.cursor === 'pointer';
}

interface QueuedIncoming {
  text: string;
  delaySeconds: number;
}

export default function App() {
  const [profile, setProfile] = useState<ProfileSettings>({
    name: 'Tyler💚',
    avatarUrl: null,
  });

  // Start with no messages sent yet
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [composerText, setComposerText] = useState('');
  const [isOtherTyping, setIsOtherTyping] = useState(false);

  // Dynamic portrait scale so plenty of pure black canvas surrounds the phone
  const [phoneScale, setPhoneScale] = useState<number>(() =>
    computePhoneScale(
      typeof window !== 'undefined' ? window.innerWidth : 1280,
      typeof window !== 'undefined' ? window.innerHeight : 720
    )
  );

  // Mali Visuals draggable panel
  const [isPanelOpen, setIsPanelOpen] = useState(false);
  const [panelPos, setPanelPos] = useState<Point>(() => computeOutsidePosition(PANEL_W, 'right', 48));

  // Virtual mouse & draggable trackpad box
  const [isMouseActive, setIsMouseActive] = useState(false);
  const [trackpadPos, setTrackpadPos] = useState<Point>(() => computeOutsidePosition(PAD_W, 'left', 48));
  const [cursorPos, setCursorPos] = useState<Point>(() => ({
    x: typeof window !== 'undefined' ? Math.round(window.innerWidth / 2) : 640,
    y: typeof window !== 'undefined' ? Math.round(window.innerHeight / 2) : 360,
  }));
  const [isHoveringClickable, setIsHoveringClickable] = useState(false);
  const [ripples, setRipples] = useState<ClickRipple[]>([]);

  const composerInputRef = useRef<HTMLInputElement | null>(null);
  const typingTimerRef = useRef<number | null>(null);
  const incomingQueueRef = useRef<QueuedIncoming[]>([]);
  const isProcessingQueueRef = useRef(false);
  const rippleIdRef = useRef(1);
  const cursorPosRef = useRef<Point>(cursorPos);

  cursorPosRef.current = cursorPos;

  // Keep phone scale, panel & trackpad clamped within bounds on window resize
  useEffect(() => {
    const handleResize = () => {
      setPhoneScale(computePhoneScale(window.innerWidth, window.innerHeight));
      setPanelPos((prev) => ({
        x: Math.max(6, Math.min(window.innerWidth - PANEL_W - 6, prev.x)),
        y: Math.max(6, Math.min(window.innerHeight - 140, prev.y)),
      }));
      setTrackpadPos((prev) => ({
        x: Math.max(6, Math.min(window.innerWidth - PAD_W - 6, prev.x)),
        y: Math.max(6, Math.min(window.innerHeight - 120, prev.y)),
      }));
      setCursorPos((prev) => ({
        x: Math.max(0, Math.min(window.innerWidth - 2, prev.x)),
        y: Math.max(0, Math.min(window.innerHeight - 2, prev.y)),
      }));
    };
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  // Cleanup timer on unmount
  useEffect(() => {
    return () => {
      if (typingTimerRef.current !== null) {
        window.clearTimeout(typingTimerRef.current);
      }
    };
  }, []);

  const processNextIncoming = useCallback(() => {
    const next = incomingQueueRef.current.shift();
    if (!next) {
      isProcessingQueueRef.current = false;
      setIsOtherTyping(false);
      return;
    }

    isProcessingQueueRef.current = true;
    setIsOtherTyping(true);

    const delayMs = Math.max(200, next.delaySeconds * 1000);
    typingTimerRef.current = window.setTimeout(() => {
      typingTimerRef.current = null;
      setMessages((prev) => [
        ...prev,
        {
          id: `them-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          sender: 'them',
          text: next.text,
          timestamp: Date.now(),
        },
      ]);

      if (incomingQueueRef.current.length > 0) {
        // Brief natural beat before next typing bubble starts
        typingTimerRef.current = window.setTimeout(() => {
          processNextIncoming();
        }, 180);
      } else {
        isProcessingQueueRef.current = false;
        setIsOtherTyping(false);
      }
    }, delayMs);
  }, []);

  const handleSendAsThem = useCallback(
    (text: string, delaySeconds: number) => {
      incomingQueueRef.current.push({ text, delaySeconds });
      if (!isProcessingQueueRef.current) {
        processNextIncoming();
      }
    },
    [processNextIncoming]
  );

  const handleCancelTyping = useCallback(() => {
    if (typingTimerRef.current !== null) {
      window.clearTimeout(typingTimerRef.current);
      typingTimerRef.current = null;
    }
    incomingQueueRef.current = [];
    isProcessingQueueRef.current = false;
    setIsOtherTyping(false);
  }, []);

  const handleSendMyMessage = useCallback((text: string) => {
    setMessages((prev) => [
      ...prev,
      {
        id: `me-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        sender: 'me',
        text,
        timestamp: Date.now(),
      },
    ]);
    setComposerText('');
  }, []);

  const handleClearMessages = useCallback(() => {
    handleCancelTyping();
    setMessages([]);
  }, [handleCancelTyping]);

  const handleTogglePanel = useCallback(() => {
    setIsPanelOpen((prev) => {
      const next = !prev;
      if (next) {
        setPanelPos(computeOutsidePosition(PANEL_W, 'right', 48));
      }
      return next;
    });
  }, []);

  const handleToggleMouse = useCallback(() => {
    setIsMouseActive((prev) => {
      const next = !prev;
      if (next) {
        setTrackpadPos(computeOutsidePosition(PAD_W, 'left', 48));
        const startX = Math.round(window.innerWidth / 2);
        const startY = Math.round(window.innerHeight / 2);
        setCursorPos({ x: startX, y: startY });
        const el = document.elementFromPoint(startX, startY);
        setIsHoveringClickable(isElementInteractive(el));
      }
      return next;
    });
  }, []);

  const handleMoveCursorBy = useCallback((dx: number, dy: number) => {
    const nextX = Math.max(0, Math.min(window.innerWidth - 2, cursorPosRef.current.x + dx));
    const nextY = Math.max(0, Math.min(window.innerHeight - 2, cursorPosRef.current.y + dy));
    cursorPosRef.current = { x: nextX, y: nextY };
    setCursorPos({ x: nextX, y: nextY });

    const elUnder = document.elementFromPoint(nextX, nextY);
    setIsHoveringClickable(isElementInteractive(elUnder));
  }, []);

  const handleClickAtCursor = useCallback(() => {
    const { x, y } = cursorPosRef.current;
    const id = rippleIdRef.current++;
    setRipples((prev) => [...prev, { id, x, y }]);
    window.setTimeout(() => {
      setRipples((prev) => prev.filter((r) => r.id !== id));
    }, 380);

    const target = document.elementFromPoint(x, y) as HTMLElement | null;
    if (!target || target.closest('[data-trackpad-self="true"]')) {
      return;
    }

    const interactive = target.closest(
      'button, a, input, textarea, select, label, [role="button"], [role="tab"]'
    ) as HTMLElement | null;

    if (interactive) {
      if (interactive instanceof HTMLInputElement || interactive instanceof HTMLTextAreaElement) {
        interactive.focus();
      }
      interactive.click();
    } else {
      target.dispatchEvent(
        new MouseEvent('click', {
          bubbles: true,
          cancelable: true,
          clientX: x,
          clientY: y,
          view: window,
        })
      );
    }

    // Re-evaluate hover state after click (in case panel opened/closed)
    window.setTimeout(() => {
      const updated = document.elementFromPoint(cursorPosRef.current.x, cursorPosRef.current.y);
      setIsHoveringClickable(isElementInteractive(updated));
    }, 60);
  }, []);

  return (
    <div className="relative flex h-screen w-screen items-center justify-center overflow-hidden bg-black">
      {/* Portrait-only iOS Messages Screen scaled to leave generous black outer background */}
      <div
        className="flex shrink-0 items-center justify-center"
        style={{
          width: PHONE_BASE_W * phoneScale,
          height: PHONE_BASE_H * phoneScale,
        }}
      >
        <div
          className="origin-center will-change-transform"
          style={{
            transform: `scale(${phoneScale})`,
          }}
        >
          <PhoneScreen
            profile={profile}
            messages={messages}
            isOtherTyping={isOtherTyping}
            composerText={composerText}
            onComposerChange={setComposerText}
            onSendMyMessage={handleSendMyMessage}
            onTogglePanel={handleTogglePanel}
            isPanelOpen={isPanelOpen}
            composerInputRef={composerInputRef}
          />
        </div>
      </div>

      {/* Draggable Mali Visuals Control Panel (spawns on the black outer background) */}
      <MaliVisualsPanel
        isOpen={isPanelOpen}
        position={panelPos}
        onPositionChange={setPanelPos}
        onClose={() => setIsPanelOpen(false)}
        profile={profile}
        onProfileChange={setProfile}
        onSendAsThem={handleSendAsThem}
        onSendAsMe={handleSendMyMessage}
        isOtherTyping={isOtherTyping}
        onCancelTyping={handleCancelTyping}
        hasMessages={messages.length > 0}
        onClearMessages={handleClearMessages}
        isMouseActive={isMouseActive}
        onToggleMouse={handleToggleMouse}
        composerText={composerText}
        onComposerTextChange={setComposerText}
        onFocusComposer={() => composerInputRef.current?.focus()}
      />

      {/* Draggable Black + Blue Glow Trackpad Box */}
      <MouseTrackpad
        visible={isMouseActive}
        position={trackpadPos}
        onPositionChange={setTrackpadPos}
        onMoveCursorBy={handleMoveCursorBy}
        onClickAtCursor={handleClickAtCursor}
        onClose={() => setIsMouseActive(false)}
        isHoveringClickable={isHoveringClickable}
      />

      {/* Custom Red & Black Virtual Cursor Overlay */}
      <VirtualCursorOverlay
        visible={isMouseActive}
        x={cursorPos.x}
        y={cursorPos.y}
        isHoveringClickable={isHoveringClickable}
        ripples={ripples}
      />
    </div>
  );
}

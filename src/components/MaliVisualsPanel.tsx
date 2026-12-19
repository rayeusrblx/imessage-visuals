import React, { useEffect, useRef, useState } from 'react';
import { MaliTab, Point, ProfileSettings } from '../types';

interface MaliVisualsPanelProps {
  isOpen: boolean;
  position: Point;
  onPositionChange: (pos: Point) => void;
  onClose: () => void;
  profile: ProfileSettings;
  onProfileChange: (next: ProfileSettings) => void;
  onSendAsThem: (text: string, delaySeconds: number) => void;
  onSendAsMe: (text: string) => void;
  isOtherTyping: boolean;
  onCancelTyping: () => void;
  hasMessages: boolean;
  onClearMessages: () => void;
  isMouseActive: boolean;
  onToggleMouse: () => void;
  composerText: string;
  onComposerTextChange: (val: string) => void;
  onFocusComposer: () => void;
}

const TABS: MaliTab[] = ['Account', 'Message', 'Keyboard & Mouse', 'Fullscreen'];

export const MaliVisualsPanel: React.FC<MaliVisualsPanelProps> = ({
  isOpen,
  position,
  onPositionChange,
  onClose,
  profile,
  onProfileChange,
  onSendAsThem,
  onSendAsMe,
  isOtherTyping,
  onCancelTyping,
  hasMessages,
  onClearMessages,
  isMouseActive,
  onToggleMouse,
  composerText,
  onComposerTextChange,
  onFocusComposer,
}) => {
  const [activeTab, setActiveTab] = useState<MaliTab>('Account');
  const [draftMessage, setDraftMessage] = useState('');
  const [typingSeconds, setTypingSeconds] = useState(3);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [fullscreenNote, setFullscreenNote] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const panelRef = useRef<HTMLDivElement | null>(null);
  const dragStateRef = useRef<{ offsetX: number; offsetY: number; dragging: boolean }>({
    offsetX: 0,
    offsetY: 0,
    dragging: false,
  });

  useEffect(() => {
    const syncFullscreen = () => {
      const active = Boolean(document.fullscreenElement);
      setIsFullscreen(active);
      if (active) setFullscreenNote(null);
    };
    syncFullscreen();
    document.addEventListener('fullscreenchange', syncFullscreen);
    return () => document.removeEventListener('fullscreenchange', syncFullscreen);
  }, []);

  if (!isOpen) return null;

  const handleToggleFullscreen = async () => {
    setFullscreenNote(null);
    try {
      if (document.fullscreenElement) {
        await document.exitFullscreen();
      } else {
        const el = document.documentElement;
        if (!el.requestFullscreen) {
          setFullscreenNote('Fullscreen not supported here.');
          return;
        }
        await el.requestFullscreen();
      }
    } catch {
      setFullscreenNote('Blocked in preview. Open app in a new tab.');
    }
  };

  const handleHeaderPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    // Allow clicking close button without starting drag
    if ((e.target as HTMLElement).closest('button')) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    dragStateRef.current = {
      offsetX: e.clientX - position.x,
      offsetY: e.clientY - position.y,
      dragging: true,
    };
  };

  const handleHeaderPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragStateRef.current.dragging) return;
    const width = panelRef.current?.offsetWidth ?? 224;
    const height = panelRef.current?.offsetHeight ?? 180;
    const nextX = Math.max(6, Math.min(window.innerWidth - width - 6, e.clientX - dragStateRef.current.offsetX));
    const nextY = Math.max(6, Math.min(window.innerHeight - height - 6, e.clientY - dragStateRef.current.offsetY));
    onPositionChange({ x: nextX, y: nextY });
  };

  const handleHeaderPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    dragStateRef.current.dragging = false;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
  };

  const handleAvatarFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        onProfileChange({ ...profile, avatarUrl: reader.result });
      }
    };
    reader.readAsDataURL(file);
    // Reset input so choosing same file again still triggers onChange
    e.target.value = '';
  };

  const handleTriggerSendThem = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = draftMessage.trim();
    if (!cleaned) return;
    onSendAsThem(cleaned, typingSeconds);
    setDraftMessage('');
  };

  const handleTriggerSendMe = () => {
    const cleaned = draftMessage.trim();
    if (!cleaned) return;
    onSendAsMe(cleaned);
    setDraftMessage('');
  };

  return (
    <div
      ref={panelRef}
      data-mali-ui="true"
      className="mali-panel fixed z-50 w-[224px] overflow-hidden rounded-[8px]"
      style={{
        left: position.x,
        top: position.y,
      }}
    >
      {/* Draggable header bar */}
      <div
        onPointerDown={handleHeaderPointerDown}
        onPointerMove={handleHeaderPointerMove}
        onPointerUp={handleHeaderPointerUp}
        onPointerCancel={handleHeaderPointerUp}
        className="flex cursor-grab items-center justify-between border-b border-[#1e90ff]/45 bg-[#020814] px-2 py-1 active:cursor-grabbing"
      >
        <h2 className="mali-glow-text-strong text-[10.5px] font-semibold tracking-wide whitespace-nowrap">
          Mali Visuals
        </h2>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close Mali Visuals"
          className="mali-glow-text flex h-4 w-4 items-center justify-center rounded text-[12px] leading-none transition-opacity hover:opacity-80"
        >
          ×
        </button>
      </div>

      {/* Tabs row */}
      <nav
        aria-label="Mali Visuals tabs"
        className="no-scrollbar flex items-center justify-between overflow-x-auto border-b border-[#1e90ff]/35 bg-black px-1 pt-0.5"
      >
        {TABS.map((tab) => {
          const active = activeTab === tab;
          return (
            <button
              key={tab}
              type="button"
              onClick={() => setActiveTab(tab)}
              className={`mali-glow-text relative shrink-0 whitespace-nowrap px-1 py-1 text-[8px] font-medium transition-colors ${
                active
                  ? 'mali-glow-text-strong border-b-[1.5px] border-[#4db2ff]'
                  : 'opacity-70 hover:opacity-100'
              }`}
            >
              {tab}
            </button>
          );
        })}
      </nav>

      {/* Active tab body */}
      <div className="space-y-2 bg-black p-2">
        {activeTab === 'Account' && (
          <>
            <div className="flex items-center gap-2">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center overflow-hidden rounded-full border border-[#1e90ff]/75 bg-[#8E8E93] text-[14px] font-bold text-white shadow-[0_0_6px_rgba(30,144,255,0.45)]">
                {profile.avatarUrl ? (
                  <img
                    src={profile.avatarUrl}
                    alt={profile.name}
                    referrerPolicy="no-referrer"
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <span>{(profile.name.trim().match(/[A-Za-z0-9]/)?.[0] || 'T').toUpperCase()}</span>
                )}
              </div>

              <div className="flex flex-1 flex-col gap-1">
                <span className="mali-glow-text text-[8.5px] font-medium">Profile Photo</span>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="mali-btn rounded px-1.5 py-0.5 text-[8.5px] font-medium whitespace-nowrap"
                  >
                    Change PFP
                  </button>
                  {profile.avatarUrl && (
                    <button
                      type="button"
                      onClick={() => onProfileChange({ ...profile, avatarUrl: null })}
                      className="mali-btn rounded px-1.5 py-0.5 text-[8.5px] font-medium whitespace-nowrap"
                    >
                      Reset
                    </button>
                  )}
                </div>
              </div>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                onChange={handleAvatarFileChange}
                className="hidden"
              />
            </div>

            <div className="space-y-0.5">
              <label htmlFor="mali-account-name" className="mali-glow-text block text-[8.5px] font-medium">
                Username
              </label>
              <input
                id="mali-account-name"
                type="text"
                value={profile.name}
                onChange={(e) => onProfileChange({ ...profile, name: e.target.value })}
                placeholder="Tyler💚"
                className="mali-input w-full rounded px-1.5 py-1 text-[9.5px]"
              />
            </div>
          </>
        )}

        {activeTab === 'Message' && (
          <form onSubmit={handleTriggerSendThem} className="space-y-2">
            <div className="space-y-0.5">
              <label htmlFor="mali-other-message" className="mali-glow-text block text-[8.5px] font-medium">
                Message Text
              </label>
              <textarea
                id="mali-other-message"
                rows={2}
                value={draftMessage}
                onChange={(e) => setDraftMessage(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault();
                    handleTriggerSendThem(e);
                  }
                }}
                placeholder="Type what they send..."
                className="mali-input w-full resize-none rounded px-1.5 py-1 text-[9.5px]"
              />
            </div>

            <div className="space-y-0.5">
              <div className="flex items-center justify-between">
                <label htmlFor="mali-typing-delay" className="mali-glow-text text-[8.5px] font-medium">
                  Typing Time
                </label>
                <span className="mali-glow-text-strong text-[8.5px] font-semibold tabular-nums">
                  {typingSeconds.toFixed(1)}s
                </span>
              </div>
              <input
                id="mali-typing-delay"
                type="range"
                min="0.5"
                max="15"
                step="0.5"
                value={typingSeconds}
                onChange={(e) => setTypingSeconds(parseFloat(e.target.value))}
                className="mali-range w-full"
              />
            </div>

            <div className="flex items-center gap-1">
              <button
                type="submit"
                className="mali-btn flex-1 rounded px-1.5 py-1 text-[8.5px] font-semibold whitespace-nowrap"
              >
                Send as Them
              </button>
              <button
                type="button"
                onClick={handleTriggerSendMe}
                className="mali-btn rounded px-1.5 py-1 text-[8.5px] font-medium whitespace-nowrap"
              >
                Send as Me
              </button>
            </div>

            {(isOtherTyping || hasMessages) && (
              <div className="flex items-center justify-between border-t border-[#1e90ff]/25 pt-1">
                {isOtherTyping ? (
                  <button
                    type="button"
                    onClick={onCancelTyping}
                    className="mali-glow-text text-[8.5px] underline-offset-2 hover:underline"
                  >
                    Stop typing
                  </button>
                ) : (
                  <span className="mali-glow-text text-[8px] opacity-60">Ready</span>
                )}

                {hasMessages && (
                  <button
                    type="button"
                    onClick={onClearMessages}
                    className="mali-glow-text text-[8.5px] underline-offset-2 hover:underline"
                  >
                    Clear chat
                  </button>
                )}
              </div>
            )}
          </form>
        )}

        {activeTab === 'Keyboard & Mouse' && (
          <div className="space-y-2">
            <button
              type="button"
              onClick={onToggleMouse}
              aria-pressed={isMouseActive}
              className={`mali-btn w-full rounded px-2 py-1.5 text-[9.5px] font-semibold whitespace-nowrap ${
                isMouseActive ? 'mali-btn-active' : ''
              }`}
            >
              {isMouseActive ? 'Deactivate Mouse' : 'Activate Mouse'}
            </button>

            <div className="space-y-1 border-t border-[#1e90ff]/25 pt-1.5">
              <label htmlFor="mali-quick-type" className="mali-glow-text block text-[8.5px] font-medium">
                Quick Keyboard Input
              </label>
              <input
                id="mali-quick-type"
                type="text"
                value={composerText}
                onChange={(e) => onComposerTextChange(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && composerText.trim()) {
                    e.preventDefault();
                    onSendAsMe(composerText.trim());
                    onComposerTextChange('');
                  }
                }}
                placeholder="Type into iMessage..."
                className="mali-input w-full rounded px-1.5 py-1 text-[9.5px]"
              />
              <div className="flex items-center gap-1 pt-0.5">
                <button
                  type="button"
                  onClick={onFocusComposer}
                  className="mali-btn flex-1 rounded px-1.5 py-1 text-[8.5px] font-medium whitespace-nowrap"
                >
                  Focus Input
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (composerText.trim()) {
                      onSendAsMe(composerText.trim());
                      onComposerTextChange('');
                    }
                  }}
                  className="mali-btn flex-1 rounded px-1.5 py-1 text-[8.5px] font-medium whitespace-nowrap"
                >
                  Send
                </button>
              </div>
            </div>
          </div>
        )}
        {activeTab === 'Fullscreen' && (
          <div className="space-y-2">
            <button
              type="button"
              onClick={handleToggleFullscreen}
              aria-pressed={isFullscreen}
              className={`mali-btn w-full rounded px-2 py-2 text-[9.5px] font-semibold whitespace-nowrap ${
                isFullscreen ? 'mali-btn-active' : ''
              }`}
            >
              {isFullscreen ? 'Exit Fullscreen' : 'Enter Fullscreen'}
            </button>
            {fullscreenNote && (
              <p className="mali-glow-text text-center text-[8px] leading-snug opacity-80">
                {fullscreenNote}
              </p>
            )}
          </div>
        )}
      </div>
    </div>
  );
};

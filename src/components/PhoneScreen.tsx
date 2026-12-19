import React, { useEffect, useRef } from 'react';
import { ChatMessage, ProfileSettings } from '../types';

interface PhoneScreenProps {
  profile: ProfileSettings;
  messages: ChatMessage[];
  isOtherTyping: boolean;
  composerText: string;
  onComposerChange: (val: string) => void;
  onSendMyMessage: (text: string) => void;
  onTogglePanel: () => void;
  isPanelOpen: boolean;
  composerInputRef: React.RefObject<HTMLInputElement | null>;
}

/** Authentic iOS solid grey Camera icon matching bottom-left of screenshot */
const IosCameraIcon: React.FC = () => (
  <svg viewBox="0 0 28 24" className="h-[22px] w-[26px]" fill="none" aria-hidden="true">
    <path
      d="M10.2 3L8.5 5.5H4.8C3.25 5.5 2 6.75 2 8.3V18.7C2 20.25 3.25 21.5 4.8 21.5H23.2C24.75 21.5 26 20.25 26 18.7V8.3C26 6.75 24.75 5.5 23.2 5.5H19.5L17.8 3H10.2Z"
      fill="#8E8E93"
    />
    <circle cx="14" cy="13.5" r="4.3" fill="#000000" />
    <circle cx="14" cy="13.5" r="2.7" fill="#8E8E93" />
    <circle cx="21.5" cy="9" r="1" fill="#000000" />
  </svg>
);

/** Authentic iOS grey App Store icon matching bottom-left of screenshot */
const IosAppStoreIcon: React.FC = () => (
  <svg viewBox="0 0 32 24" className="h-[22px] w-[30px]" fill="none" aria-hidden="true">
    <circle cx="12.5" cy="12" r="10.2" fill="#8E8E93" />
    <path
      d="M12.5 6.4L7.7 15.6H9.9L12.5 10.2L15.1 15.6H17.3L12.5 6.4Z"
      fill="#000000"
      opacity="0.12"
    />
    <path
      d="M12.5 6.5L8.2 15.5M12.5 6.5L16.8 15.5M6.9 13.7H18.1"
      stroke="#000000"
      strokeWidth="1.9"
      strokeLinecap="round"
    />
    {/* Subtle secondary overlapping arc mimicking iOS Messages App drawer pill */}
    <path
      d="M23.6 3.9C26.2 5.9 27.6 8.8 27.6 12C27.6 15.2 26.2 18.1 23.6 20.1"
      stroke="#6E6E73"
      strokeWidth="1.8"
      strokeLinecap="round"
    />
  </svg>
);

/** Authentic iOS outline FaceTime video icon matching top-right of screenshot */
const IosFaceTimeIcon: React.FC = () => (
  <svg viewBox="0 0 30 22" className="h-[20px] w-[27px]" fill="none" aria-hidden="true">
    <rect
      x="1.5"
      y="3.2"
      width="17.8"
      height="15.6"
      rx="3.4"
      stroke="#0A84FF"
      strokeWidth="1.9"
    />
    <path
      d="M19.5 8.8L26.8 4.9C27.4 4.58 28.2 5.02 28.2 5.75V16.25C28.2 16.98 27.4 17.42 26.8 17.1L19.5 13.2"
      stroke="#0A84FF"
      strokeWidth="1.9"
      strokeLinejoin="round"
    />
  </svg>
);

/** Authentic iOS thin outline microphone inside iMessage pill */
const IosMicIcon: React.FC = () => (
  <svg viewBox="0 0 18 22" className="h-[18px] w-[15px]" fill="none" aria-hidden="true">
    <rect
      x="5.6"
      y="2"
      width="6.8"
      height="11.2"
      rx="3.4"
      stroke="#6E6E73"
      strokeWidth="1.5"
    />
    <path
      d="M3.2 10.2C3.2 13.45 5.8 16.1 9 16.1C12.2 16.1 14.8 13.45 14.8 10.2"
      stroke="#6E6E73"
      strokeWidth="1.5"
      strokeLinecap="round"
    />
    <path
      d="M9 16.2V19.6M6.4 19.6H11.6"
      stroke="#6E6E73"
      strokeWidth="1.5"
      strokeLinecap="round"
    />
  </svg>
);

/** Outgoing blue bubble tail */
const OutgoingTail: React.FC = () => (
  <svg
    viewBox="0 0 11 16"
    className="pointer-events-none absolute -right-[5px] bottom-0 h-[16px] w-[11px]"
    fill="#1C85FF"
    aria-hidden="true"
  >
    <path d="M0 0C0 6.5 1.8 11.4 5.2 13.8C7.1 15.1 9.2 15.6 10.8 15.4C8.4 14.1 6.7 12.1 5.9 9.2C5.2 6.6 5.1 3.3 5.1 0H0Z" />
  </svg>
);

/** Incoming dark grey bubble tail */
const IncomingTail: React.FC = () => (
  <svg
    viewBox="0 0 11 16"
    className="pointer-events-none absolute -left-[5px] bottom-0 h-[16px] w-[11px]"
    fill="#262629"
    aria-hidden="true"
  >
    <path d="M11 0C11 6.5 9.2 11.4 5.8 13.8C3.9 15.1 1.8 15.6 0.2 15.4C2.6 14.1 4.3 12.1 5.1 9.2C5.8 6.6 5.9 3.3 5.9 0H11Z" />
  </svg>
);

/** Extract clean first character (ignoring emojis/whitespace if possible) */
function getInitial(name: string): string {
  const trimmed = name.trim();
  if (!trimmed) return 'T';
  // Prefer first ASCII/letter character
  const match = trimmed.match(/[A-Za-z0-9]/);
  return match ? match[0].toUpperCase() : Array.from(trimmed)[0].toUpperCase();
}

export const PhoneScreen: React.FC<PhoneScreenProps> = ({
  profile,
  messages,
  isOtherTyping,
  composerText,
  onComposerChange,
  onSendMyMessage,
  onTogglePanel,
  isPanelOpen,
  composerInputRef,
}) => {
  const scrollEndRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    scrollEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [messages.length, isOtherTyping]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = composerText.trim();
    if (!cleaned) return;
    onSendMyMessage(cleaned);
  };

  // Find index of very last outgoing message to display "Delivered" beneath it when appropriate
  const lastMessage = messages[messages.length - 1];
  const showDeliveredIndex =
    !isOtherTyping && lastMessage && lastMessage.sender === 'me' ? messages.length - 1 : -1;

  return (
    <div
      id="portrait-phone-screen"
      className="relative flex h-[760px] w-[375px] flex-col overflow-hidden bg-black"
      style={{
        boxShadow: '0 0 0 1px rgba(255,255,255,0.06)',
      }}
    >
      {/* Top iOS Messages header bar */}
      <header className="relative z-20 flex h-[92px] shrink-0 items-center justify-between border-b border-white/[0.08] bg-[#161618]/95 px-2.5 backdrop-blur-xl">
        {/* Left back chevron */}
        <button
          type="button"
          onClick={() => composerInputRef.current?.blur()}
          aria-label="Back"
          className="flex h-11 w-11 items-center justify-start pl-1 text-[#0A84FF] transition-opacity active:opacity-60"
        >
          <svg viewBox="0 0 14 24" className="h-[22px] w-[13px]" fill="none" aria-hidden="true">
            <path
              d="M11.5 2.5L2.5 12L11.5 21.5"
              stroke="#0A84FF"
              strokeWidth="2.6"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </button>

        {/* Center contact avatar & name */}
        <button
          type="button"
          onClick={onTogglePanel}
          aria-label={`Contact ${profile.name}`}
          className="flex flex-col items-center justify-center transition-opacity active:opacity-75"
        >
          <div className="flex h-[46px] w-[46px] items-center justify-center overflow-hidden rounded-full bg-gradient-to-b from-[#9A9AA0] to-[#7F7F85] text-[22px] font-bold tracking-tight text-white">
            {profile.avatarUrl ? (
              <img
                src={profile.avatarUrl}
                alt={profile.name}
                referrerPolicy="no-referrer"
                className="h-full w-full object-cover"
              />
            ) : (
              <span>{getInitial(profile.name)}</span>
            )}
          </div>
          <div className="mt-[4px] flex items-center gap-[3px] text-[11.5px] font-medium leading-none tracking-[-0.01em] text-white">
            <span className="max-w-[170px] truncate">{profile.name || 'Tyler💚'}</span>
            <svg viewBox="0 0 8 12" className="h-[8px] w-[6px] shrink-0 text-[#8E8E93]" fill="none" aria-hidden="true">
              <path
                d="M1.5 1.5L6 6L1.5 10.5"
                stroke="currentColor"
                strokeWidth="1.6"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </div>
        </button>

        {/* Right FaceTime video calling icon (toggles Mali Visuals UI) */}
        <button
          type="button"
          onClick={onTogglePanel}
          aria-label="Open Mali Visuals"
          aria-pressed={isPanelOpen}
          title="Mali Visuals"
          className="flex h-11 w-11 items-center justify-end pr-1.5 transition-opacity hover:opacity-80 active:opacity-55"
        >
          <IosFaceTimeIcon />
        </button>
      </header>

      {/* Pure black message thread */}
      <main className="no-scrollbar flex flex-1 flex-col overflow-y-auto bg-black px-3 pt-4 pb-2">
        <div className="mt-auto flex flex-col">
          {messages.map((msg, index) => {
            const prev = messages[index - 1];
            const next = messages[index + 1];
            const isSameAsPrev = prev && prev.sender === msg.sender;
            const isLastInGroup = !next || next.sender !== msg.sender || (msg.sender === 'them' && isOtherTyping);
            const isMe = msg.sender === 'me';

            return (
              <div
                key={msg.id}
                className={`message-pop flex flex-col ${isMe ? 'items-end' : 'items-start'} ${
                  isSameAsPrev ? 'mt-[3px]' : index === 0 ? 'mt-0' : 'mt-[10px]'
                }`}
              >
                <div
                  className={`relative max-w-[76%] break-words px-[13px] py-[7px] text-[15.5px] leading-[1.28] tracking-[-0.01em] text-white ${
                    isMe
                      ? 'rounded-[18.5px] bg-[#1C85FF]'
                      : 'rounded-[18.5px] bg-[#262629]'
                  }`}
                >
                  <span>{msg.text}</span>
                  {isLastInGroup && (isMe ? <OutgoingTail /> : <IncomingTail />)}
                </div>

                {index === showDeliveredIndex && (
                  <span className="mt-[4px] mr-[2px] text-[10.5px] font-semibold tracking-[0.005em] text-[#8E8E93]">
                    Delivered
                  </span>
                )}
              </div>
            );
          })}

          {/* Animated iMessage typing bubble faithfully matching Image 2 */}
          {isOtherTyping && (
            <div
              className={`message-pop flex items-start ${
                messages.length > 0 && messages[messages.length - 1].sender === 'them'
                  ? 'mt-[6px]'
                  : messages.length > 0
                  ? 'mt-[12px]'
                  : 'mt-0'
              }`}
            >
              <div className="relative ml-[5px] flex h-[34px] w-[58px] items-center justify-center gap-[5px] rounded-[17px] bg-[#262629]">
                {/* Two signature iOS thought-bubble circles bottom-left */}
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute -left-[2.5px] bottom-[1px] h-[11px] w-[11px] rounded-full bg-[#262629]"
                />
                <span
                  aria-hidden="true"
                  className="pointer-events-none absolute -left-[6.5px] -bottom-[4.5px] h-[5.5px] w-[5.5px] rounded-full bg-[#262629]"
                />

                {/* Three sequentially growing dots */}
                <span className="typing-dot-1 h-[8px] w-[8px] rounded-full bg-[#7c7c82]" />
                <span className="typing-dot-2 h-[8px] w-[8px] rounded-full bg-[#7c7c82]" />
                <span className="typing-dot-3 h-[8px] w-[8px] rounded-full bg-[#7c7c82]" />
              </div>
            </div>
          )}

          <div ref={scrollEndRef} />
        </div>
      </main>

      {/* Bottom iOS Messages composer bar */}
      <footer className="shrink-0 bg-black px-2.5 pt-1.5 pb-3.5">
        <form onSubmit={handleSubmit} className="flex items-center gap-[10px]">
          <button
            type="button"
            onClick={onTogglePanel}
            aria-label="Camera"
            className="flex h-[32px] w-[30px] shrink-0 items-center justify-center transition-opacity active:opacity-60"
          >
            <IosCameraIcon />
          </button>

          <button
            type="button"
            onClick={onTogglePanel}
            aria-label="Apps"
            className="flex h-[32px] w-[30px] shrink-0 items-center justify-center transition-opacity active:opacity-60"
          >
            <IosAppStoreIcon />
          </button>

          <div className="flex h-[35px] flex-1 items-center rounded-full border border-[#3A3A3C] bg-black pl-[14px] pr-[5px]">
            <input
              ref={composerInputRef}
              type="text"
              value={composerText}
              onChange={(e) => onComposerChange(e.target.value)}
              placeholder="iMessage"
              autoComplete="off"
              className="h-full w-full bg-transparent text-[15.5px] text-white placeholder-[#636366] focus:outline-none"
            />
            {composerText.trim().length > 0 ? (
              <button
                type="submit"
                aria-label="Send message"
                className="flex h-[25px] w-[25px] shrink-0 items-center justify-center rounded-full bg-[#1C85FF] text-white transition-transform active:scale-90"
              >
                <svg viewBox="0 0 16 16" className="h-[13px] w-[13px]" fill="none" aria-hidden="true">
                  <path
                    d="M8 13V3M8 3L3.5 7.5M8 3L12.5 7.5"
                    stroke="currentColor"
                    strokeWidth="2.1"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => composerInputRef.current?.focus()}
                aria-label="Dictation"
                className="flex h-[26px] w-[24px] shrink-0 items-center justify-center pr-0.5 transition-opacity active:opacity-60"
              >
                <IosMicIcon />
              </button>
            )}
          </div>
        </form>
      </footer>
    </div>
  );
};

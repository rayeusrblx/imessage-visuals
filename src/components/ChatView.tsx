import React, { useEffect, useRef, useState } from 'react';
import {
  collection,
  limit,
  onSnapshot,
  orderBy,
  query,
} from 'firebase/firestore';
import { Check, Info, Mic, Pencil, Trash2, X } from 'lucide-react';
import { db, handleFirestoreError, LIMITS, OperationType } from '../lib/firebase';
import {
  deleteMessage,
  saveFriendNickname,
  sendTextMessage,
  sendVoiceMessage,
} from '../lib/firestoreService';
import { getCountryByCode } from '../lib/phoneNumbers';
import { ChatThread, MessageItem, UserProfile } from '../types';
import { Avatar } from './Avatar';
import { VoiceNoteBubble } from './VoiceNoteBubble';

interface ChatViewProps {
  currentUserId: string;
  friend: UserProfile;
  customDisplayName: string;
  chatId: string;
  chatThread: ChatThread | null;
  onBack: () => void;
  onRemoveFriend: (pairId: string) => Promise<void>;
}

/** Authentic iOS solid grey Camera icon matching dark-mode iMessage composer */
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

/** Authentic iOS grey App Store icon matching dark-mode iMessage composer */
const IosAppStoreIcon: React.FC = () => (
  <svg viewBox="0 0 32 24" className="h-[22px] w-[30px]" fill="none" aria-hidden="true">
    <circle cx="12.5" cy="12" r="10.2" fill="#8E8E93" />
    <path
      d="M12.5 6.5L8.2 15.5M12.5 6.5L16.8 15.5M6.9 13.7H18.1"
      stroke="#000000"
      strokeWidth="1.9"
      strokeLinecap="round"
    />
    <path
      d="M23.6 3.9C26.2 5.9 27.6 8.8 27.6 12C27.6 15.2 26.2 18.1 23.6 20.1"
      stroke="#6E6E73"
      strokeWidth="1.8"
      strokeLinecap="round"
    />
  </svg>
);

/** Authentic iOS thin outline microphone icon */
const IosMicIcon: React.FC = () => (
  <svg viewBox="0 0 18 22" className="h-[18px] w-[15px]" fill="none" aria-hidden="true">
    <rect x="5.6" y="2" width="6.8" height="11.2" rx="3.4" stroke="#8E8E93" strokeWidth="1.5" />
    <path
      d="M3.2 10.2C3.2 13.45 5.8 16.1 9 16.1C12.2 16.1 14.8 13.45 14.8 10.2"
      stroke="#8E8E93"
      strokeWidth="1.5"
      strokeLinecap="round"
    />
    <path d="M9 16.2V19.6M6.4 19.6H11.6" stroke="#8E8E93" strokeWidth="1.5" strokeLinecap="round" />
  </svg>
);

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

function formatTimer(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  const m = Math.floor(s / 60);
  const rem = s % 60;
  return `${m}:${rem < 10 ? '0' : ''}${rem}`;
}

function chooseAudioMimeType(): string {
  if (typeof MediaRecorder === 'undefined') return '';
  const candidates = [
    'audio/webm;codecs=opus',
    'audio/webm',
    'audio/mp4',
    'audio/ogg;codecs=opus',
  ];
  for (const type of candidates) {
    if (MediaRecorder.isTypeSupported(type)) return type;
  }
  return '';
}

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
      } else {
        reject(new Error('Failed to encode audio.'));
      }
    };
    reader.onerror = () => reject(new Error('Failed to read recorded audio.'));
    reader.readAsDataURL(blob);
  });
}

export const ChatView: React.FC<ChatViewProps> = ({
  currentUserId,
  friend,
  customDisplayName,
  chatId,
  chatThread,
  onBack,
  onRemoveFriend,
}) => {
  const effectiveName = customDisplayName || friend.displayName;
  const [messages, setMessages] = useState<MessageItem[]>([]);
  const [loading, setLoading] = useState(Boolean(chatThread));
  const [composerText, setComposerText] = useState('');
  const [sending, setSending] = useState(false);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);

  // Friend Info / Rename Sheet
  const [showInfo, setShowInfo] = useState(false);
  const [nicknameDraft, setNicknameDraft] = useState(customDisplayName);
  const [savingNick, setSavingNick] = useState(false);
  const [removingFriend, setRemovingFriend] = useState(false);

  // Voice Note recording state
  const [isRecording, setIsRecording] = useState(false);
  const [recordSeconds, setRecordSeconds] = useState(0);
  const [levels, setLevels] = useState<number[]>(() => Array(14).fill(0.18));

  const recorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const recordStartRef = useRef<number>(0);
  const timerRef = useRef<number | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const rafRef = useRef<number | null>(null);
  const cancelNextRef = useRef(false);
  const scrollEndRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    setNicknameDraft(customDisplayName);
  }, [customDisplayName, showInfo]);

  const hasChatThread = Boolean(chatThread);

  // Subscribe to messages only once chat document exists
  useEffect(() => {
    if (!hasChatThread) {
      setMessages([]);
      setLoading(false);
      return;
    }

    setLoading(true);
    const path = `chats/${chatId}/messages`;
    const q = query(
      collection(db, 'chats', chatId, 'messages'),
      orderBy('createdAt', 'asc'),
      limit(100)
    );

    const unsub = onSnapshot(
      q,
      (snap) => {
        const list: MessageItem[] = snap.docs.map((d) => {
          const data = d.data();
          return {
            id: d.id,
            senderId: data.senderId,
            type: data.type === 'voice' ? 'voice' : 'text',
            text: data.text || '',
            audioData: data.audioData || '',
            audioDuration: typeof data.audioDuration === 'number' ? data.audioDuration : 0,
            createdAt: data.createdAt ?? null,
          };
        });
        setMessages(list);
        setLoading(false);
      },
      (err) => {
        setLoading(false);
        handleFirestoreError(err, OperationType.LIST, path);
      }
    );

    return unsub;
  }, [chatId, hasChatThread]);

  useEffect(() => {
    scrollEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [messages.length]);

  const stopMediaResources = () => {
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (audioCtxRef.current) {
      void audioCtxRef.current.close().catch(() => {});
      audioCtxRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    recorderRef.current = null;
    setIsRecording(false);
    setRecordSeconds(0);
    setLevels(Array(14).fill(0.18));
  };

  useEffect(() => {
    return () => {
      cancelNextRef.current = true;
      if (recorderRef.current && recorderRef.current.state !== 'inactive') {
        recorderRef.current.stop();
      }
      stopMediaResources();
    };
  }, []);

  const handleSendText = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = composerText.trim();
    if (!cleaned || sending) return;

    setErrorBanner(null);
    setSending(true);
    setComposerText('');
    try {
      await sendTextMessage(
        chatId,
        [currentUserId, friend.uid],
        currentUserId,
        cleaned,
        Boolean(chatThread)
      );
    } catch (err) {
      setComposerText(cleaned);
      setErrorBanner(err instanceof Error ? err.message : 'Failed to send message.');
    } finally {
      setSending(false);
    }
  };

  const startRecording = async () => {
    setErrorBanner(null);
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      setErrorBanner('Voice recording is not supported on this browser.');
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;

      const mimeType = chooseAudioMimeType();
      const options: MediaRecorderOptions = { audioBitsPerSecond: 24000 };
      if (mimeType) options.mimeType = mimeType;

      const recorder = new MediaRecorder(stream, options);
      recorderRef.current = recorder;
      chunksRef.current = [];
      cancelNextRef.current = false;

      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) chunksRef.current.push(ev.data);
      };

      recorder.onstop = async () => {
        const shouldCancel = cancelNextRef.current;
        const elapsed = (Date.now() - recordStartRef.current) / 1000;
        const recordedMime = recorder.mimeType || mimeType || 'audio/webm';
        const blobs = [...chunksRef.current];
        stopMediaResources();

        if (shouldCancel || blobs.length === 0 || elapsed < 0.35) {
          return;
        }

        try {
          setSending(true);
          const cleanMime = recordedMime.split(';')[0] || 'audio/webm';
          const rawBlob = new Blob(blobs, { type: cleanMime });
          const dataUrl = await blobToDataUrl(rawBlob);
          if (dataUrl.length > LIMITS.VOICE_DATA_MAX_LEN) {
            setErrorBanner('Voice note is too long. Try keeping it under 20 seconds.');
            return;
          }
          await sendVoiceMessage(
            chatId,
            [currentUserId, friend.uid],
            currentUserId,
            dataUrl,
            Math.min(LIMITS.VOICE_MAX_SECONDS, elapsed),
            Boolean(chatThread)
          );
        } catch (err) {
          setErrorBanner(err instanceof Error ? err.message : 'Could not send voice note.');
        } finally {
          setSending(false);
        }
      };

      // Live audio visualizer
      try {
        const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        const ctx = new AudioCtx();
        audioCtxRef.current = ctx;
        const source = ctx.createMediaStreamSource(stream);
        const analyser = ctx.createAnalyser();
        analyser.fftSize = 64;
        source.connect(analyser);
        const freqData = new Uint8Array(analyser.frequencyBinCount);

        const updateLevels = () => {
          analyser.getByteFrequencyData(freqData);
          const avg = freqData.reduce((acc, v) => acc + v, 0) / freqData.length / 255;
          setLevels((prev) => [...prev.slice(1), Math.max(0.16, Math.min(1, avg * 2.2))]);
          rafRef.current = requestAnimationFrame(updateLevels);
        };
        rafRef.current = requestAnimationFrame(updateLevels);
      } catch {
        // Visualizer optional; recording still works
      }

      recordStartRef.current = Date.now();
      setRecordSeconds(0);
      setIsRecording(true);
      recorder.start(250);

      timerRef.current = window.setInterval(() => {
        const elapsed = (Date.now() - recordStartRef.current) / 1000;
        setRecordSeconds(elapsed);
        if (elapsed >= LIMITS.VOICE_MAX_SECONDS && recorder.state !== 'inactive') {
          recorder.stop();
        }
      }, 200);
    } catch {
      stopMediaResources();
      setErrorBanner('Microphone access denied. Allow mic permission to send voice notes.');
    }
  };

  const handleStopAndSendVoice = () => {
    cancelNextRef.current = false;
    if (recorderRef.current && recorderRef.current.state !== 'inactive') {
      recorderRef.current.stop();
    }
  };

  const handleCancelVoice = () => {
    cancelNextRef.current = true;
    if (recorderRef.current && recorderRef.current.state !== 'inactive') {
      recorderRef.current.stop();
    } else {
      stopMediaResources();
    }
  };

  const handleSaveNickname = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingNick(true);
    setErrorBanner(null);
    try {
      await saveFriendNickname(currentUserId, friend.uid, nicknameDraft);
      setShowInfo(false);
    } catch (err) {
      setErrorBanner(err instanceof Error ? err.message : 'Could not update display name.');
    } finally {
      setSavingNick(false);
    }
  };

  const lastMessage = messages[messages.length - 1];
  const showDeliveredIndex =
    lastMessage && lastMessage.senderId === currentUserId ? messages.length - 1 : -1;

  return (
    <div className="relative flex h-full w-full flex-col overflow-hidden bg-black text-white">
      {/* Exact dark-mode iOS Messages chat header */}
      <header className="relative z-20 flex h-[92px] shrink-0 items-center justify-between border-b border-white/[0.08] bg-[#161618]/95 px-2.5 backdrop-blur-xl">
        <button
          type="button"
          onClick={onBack}
          aria-label="Back to Home"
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

        {/* Center contact avatar + effective Display Name */}
        <button
          type="button"
          onClick={() => setShowInfo(true)}
          aria-label={`View ${effectiveName} details`}
          className="flex flex-col items-center justify-center transition-opacity active:opacity-75"
        >
          <Avatar src={friend.pfpUrl} name={effectiveName} size="lg" />
          <div className="mt-[4px] flex items-center gap-[3px] text-[12px] font-medium leading-none tracking-[-0.01em] text-white">
            <span className="max-w-[180px] truncate">{effectiveName}</span>
            <svg
              viewBox="0 0 8 12"
              className="h-[8px] w-[6px] shrink-0 text-[#8E8E93]"
              fill="none"
              aria-hidden="true"
            >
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

        {/* Info / Rename trigger */}
        <button
          type="button"
          onClick={() => setShowInfo(true)}
          aria-label="Friend info and rename"
          className="flex h-11 w-11 items-center justify-end pr-1.5 text-[#0A84FF] transition-opacity active:opacity-60"
        >
          <Info className="h-[21px] w-[21px]" strokeWidth={1.8} />
        </button>
      </header>

      {/* Conversation thread */}
      <main className="no-scrollbar flex flex-1 flex-col overflow-y-auto bg-black px-3 pt-4 pb-2">
        {loading ? (
          <div className="flex flex-1 items-center justify-center">
            <span className="text-[13px] text-[#8E8E93]">Loading messages...</span>
          </div>
        ) : (
          <div className="mt-auto flex flex-col">
            {messages.length === 0 && (
              <div className="mb-6 flex flex-col items-center text-center">
                <Avatar src={friend.pfpUrl} name={effectiveName} size="xl" />
                <p className="mt-2.5 text-[16px] font-semibold text-white">{effectiveName}</p>
                <p className="mt-0.5 text-[12.5px] text-[#8E8E93]">@{friend.username}</p>
                {friend.description && (
                  <p className="mt-2 max-w-[260px] text-[12.5px] text-[#A1A1A6]">
                    {friend.description}
                  </p>
                )}
              </div>
            )}

            {messages.map((msg, index) => {
              const prev = messages[index - 1];
              const next = messages[index + 1];
              const isSameAsPrev = prev && prev.senderId === msg.senderId;
              const isLastInGroup = !next || next.senderId !== msg.senderId;
              const isMe = msg.senderId === currentUserId;

              return (
                <div
                  key={msg.id}
                  className={`message-pop group flex flex-col ${
                    isMe ? 'items-end' : 'items-start'
                  } ${isSameAsPrev ? 'mt-[3px]' : index === 0 ? 'mt-0' : 'mt-[10px]'}`}
                >
                  <div className="flex max-w-[82%] items-center gap-1.5">
                    {isMe && (
                      <button
                        type="button"
                        onClick={() => void deleteMessage(chatId, msg.id)}
                        aria-label="Delete message"
                        className="hidden h-6 w-6 shrink-0 items-center justify-center rounded-full text-[#6E6E73] hover:bg-white/10 hover:text-[#FF453A] group-hover:flex"
                      >
                        <Trash2 className="h-3 w-3" />
                      </button>
                    )}

                    <div
                      className={`relative break-words px-[13px] py-[7px] text-[15.5px] leading-[1.28] tracking-[-0.01em] text-white ${
                        isMe
                          ? 'rounded-[18.5px] bg-[#1C85FF]'
                          : 'rounded-[18.5px] bg-[#262629]'
                      }`}
                    >
                      {msg.type === 'voice' ? (
                        <VoiceNoteBubble
                          audioData={msg.audioData}
                          duration={msg.audioDuration}
                          isMe={isMe}
                          seedKey={msg.id}
                        />
                      ) : (
                        <span>{msg.text}</span>
                      )}
                      {isLastInGroup && (isMe ? <OutgoingTail /> : <IncomingTail />)}
                    </div>
                  </div>

                  {index === showDeliveredIndex && (
                    <span className="mt-[4px] mr-[2px] text-[10.5px] font-semibold tracking-[0.005em] text-[#8E8E93]">
                      Delivered
                    </span>
                  )}
                </div>
              );
            })}
            <div ref={scrollEndRef} />
          </div>
        )}
      </main>

      {/* Inline error hint */}
      {errorBanner && (
        <div className="flex items-center justify-between border-t border-white/10 bg-[#1C1C1E] px-3 py-1.5 text-[12px] text-[#FF453A]">
          <span className="truncate pr-2">{errorBanner}</span>
          <button
            type="button"
            onClick={() => setErrorBanner(null)}
            aria-label="Dismiss error"
            className="text-[#8E8E93]"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* Bottom dark-mode iOS Messages composer bar */}
      <footer className="shrink-0 bg-black px-2.5 pt-1.5 pb-3.5">
        {isRecording ? (
          <div className="flex h-[38px] items-center gap-2 rounded-full border border-[#FF453A]/60 bg-[#160B0B] pl-2 pr-1.5">
            <button
              type="button"
              onClick={handleCancelVoice}
              aria-label="Cancel voice note"
              className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-white/10 text-[#FF453A] active:opacity-70"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>

            <span className="text-[12.5px] font-semibold text-[#FF453A] tabular-nums">
              {formatTimer(recordSeconds)}
            </span>

            <div className="flex flex-1 items-center justify-center gap-[3px] overflow-hidden">
              {levels.map((lvl, idx) => (
                <span
                  key={idx}
                  className="w-[2.5px] rounded-full bg-[#FF453A] transition-all duration-75"
                  style={{ height: `${Math.max(4, Math.round(lvl * 22))}px` }}
                />
              ))}
            </div>

            <button
              type="button"
              onClick={handleStopAndSendVoice}
              aria-label="Send voice note"
              className="flex h-[27px] w-[27px] shrink-0 items-center justify-center rounded-full bg-[#1C85FF] text-white transition-transform active:scale-90"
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
          </div>
        ) : (
          <form onSubmit={handleSendText} className="flex items-center gap-[10px]">
            <button
              type="button"
              onClick={() => void startRecording()}
              aria-label="Record voice note"
              className="flex h-[32px] w-[30px] shrink-0 items-center justify-center transition-opacity active:opacity-60"
            >
              <IosCameraIcon />
            </button>

            <button
              type="button"
              onClick={() => setShowInfo(true)}
              aria-label="Friend options"
              className="flex h-[32px] w-[30px] shrink-0 items-center justify-center transition-opacity active:opacity-60"
            >
              <IosAppStoreIcon />
            </button>

            <div className="flex h-[36px] flex-1 items-center rounded-full border border-[#3A3A3C] bg-black pl-[14px] pr-[5px]">
              <input
                ref={inputRef}
                type="text"
                value={composerText}
                onChange={(e) => setComposerText(e.target.value)}
                placeholder="iMessage"
                autoComplete="off"
                maxLength={LIMITS.MESSAGE_TEXT_MAX}
                className="h-full w-full bg-transparent text-[15.5px] text-white placeholder-[#636366] focus:outline-none"
              />
              {composerText.trim().length > 0 ? (
                <button
                  type="submit"
                  disabled={sending}
                  aria-label="Send message"
                  className="flex h-[26px] w-[26px] shrink-0 items-center justify-center rounded-full bg-[#1C85FF] text-white transition-transform active:scale-90 disabled:opacity-50"
                >
                  <svg
                    viewBox="0 0 16 16"
                    className="h-[13px] w-[13px]"
                    fill="none"
                    aria-hidden="true"
                  >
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
                  onClick={() => void startRecording()}
                  disabled={sending}
                  aria-label="Record voice note"
                  title="Record voice note"
                  className="flex h-[28px] w-[26px] shrink-0 items-center justify-center pr-0.5 transition-opacity hover:opacity-80 active:opacity-50 disabled:opacity-40"
                >
                  <IosMicIcon />
                </button>
              )}
            </div>
          </form>
        )}
      </footer>

      {/* Friend Info & Custom Display Name Sheet */}
      {showInfo && (
        <div
          className="fixed inset-0 z-40 flex items-end justify-center bg-black/70 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-label="Friend details"
        >
          <div className="w-full max-w-[440px] overflow-hidden rounded-t-[24px] border-t border-white/10 bg-[#161618] pb-6">
            {/* Banner preview */}
            <div className="relative h-28 w-full bg-gradient-to-br from-[#1C2A45] via-[#131823] to-[#0E0E10]">
              {friend.bannerUrl && (
                <img
                  src={friend.bannerUrl}
                  alt={`${effectiveName} banner`}
                  className="h-full w-full object-cover"
                />
              )}
              <button
                type="button"
                onClick={() => setShowInfo(false)}
                aria-label="Close"
                className="absolute top-3 right-3 flex h-8 w-8 items-center justify-center rounded-full bg-black/55 text-white backdrop-blur-sm"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="-mt-10 flex flex-col items-center px-5">
              <Avatar
                src={friend.pfpUrl}
                name={effectiveName}
                size="xl"
                className="ring-4 ring-[#161618]"
              />
              <h2 className="mt-2 text-[19px] font-bold text-white">{effectiveName}</h2>
              <p className="text-[13px] text-[#8E8E93]">@{friend.username}</p>
              {friend.phoneNumber && (
                <p className="mt-1 flex items-center gap-1.5 text-[12.5px] font-medium text-[#0A84FF] tabular-nums">
                  <span aria-hidden="true">{getCountryByCode(friend.phoneCountry).flag}</span>
                  <span>{friend.phoneNumber}</span>
                </p>
              )}
              {customDisplayName && customDisplayName !== friend.displayName && (
                <p className="mt-0.5 text-[11.5px] text-[#6E6E73]">
                  Original name: {friend.displayName}
                </p>
              )}
              {friend.description && (
                <p className="mt-2.5 text-center text-[13.5px] leading-snug text-[#D1D1D6]">
                  {friend.description}
                </p>
              )}
            </div>

            {/* Change friend Display Name form */}
            <form onSubmit={handleSaveNickname} className="mt-5 px-5">
              <label
                htmlFor="friend-nickname-input"
                className="mb-1.5 flex items-center gap-1.5 text-[12px] font-medium text-[#8E8E93]"
              >
                <Pencil className="h-3.5 w-3.5" />
                <span>Friend Display Name (only you see this)</span>
              </label>
              <div className="flex items-center gap-2">
                <input
                  id="friend-nickname-input"
                  type="text"
                  value={nicknameDraft}
                  onChange={(e) => setNicknameDraft(e.target.value)}
                  maxLength={LIMITS.DISPLAY_NAME_MAX}
                  placeholder={friend.displayName}
                  className="h-10 flex-1 rounded-xl border border-white/10 bg-[#0A0A0C] px-3 text-[14.5px] text-white placeholder-[#636366] focus:border-[#0A84FF] focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={savingNick}
                  className="flex h-10 items-center gap-1 rounded-xl bg-[#0A84FF] px-4 text-[14px] font-semibold text-white active:opacity-80 disabled:opacity-50"
                >
                  <Check className="h-4 w-4" />
                  <span>Save</span>
                </button>
              </div>
              {customDisplayName && (
                <button
                  type="button"
                  onClick={async () => {
                    setSavingNick(true);
                    try {
                      await saveFriendNickname(currentUserId, friend.uid, '');
                      setNicknameDraft('');
                      setShowInfo(false);
                    } finally {
                      setSavingNick(false);
                    }
                  }}
                  className="mt-2 text-[12.5px] text-[#0A84FF]"
                >
                  Reset to original name
                </button>
              )}
            </form>

            {/* Quick Voice Note / Remove Friend */}
            <div className="mt-5 flex flex-col gap-2 border-t border-white/[0.08] px-5 pt-4">
              <button
                type="button"
                onClick={() => {
                  setShowInfo(false);
                  void startRecording();
                }}
                className="flex h-10 w-full items-center justify-center gap-2 rounded-xl bg-white/[0.07] text-[14px] font-medium text-white active:opacity-75"
              >
                <Mic className="h-4 w-4 text-[#0A84FF]" />
                <span>Send Voice Note</span>
              </button>
              <button
                type="button"
                disabled={removingFriend}
                onClick={async () => {
                  setRemovingFriend(true);
                  try {
                    await onRemoveFriend(chatId);
                    setShowInfo(false);
                    onBack();
                  } finally {
                    setRemovingFriend(false);
                  }
                }}
                className="flex h-10 w-full items-center justify-center rounded-xl bg-[#FF453A]/15 text-[14px] font-medium text-[#FF453A] active:opacity-75 disabled:opacity-50"
              >
                {removingFriend ? 'Removing...' : 'Remove Friend'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

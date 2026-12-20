import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Pause, Play } from 'lucide-react';

interface VoiceNoteBubbleProps {
  audioData: string;
  duration: number;
  isMe: boolean;
  seedKey: string;
}

function formatSeconds(sec: number): string {
  const safe = Math.max(0, Math.round(sec));
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  return `${m}:${s < 10 ? '0' : ''}${s}`;
}

export const VoiceNoteBubble: React.FC<VoiceNoteBubbleProps> = ({
  audioData,
  duration,
  isMe,
  seedKey,
}) => {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [effectiveDuration, setEffectiveDuration] = useState(duration || 1);
  const [error, setError] = useState(false);

  // Deterministic pseudo-random waveform bars per message
  const bars = useMemo(() => {
    let hash = 2166136261;
    for (let i = 0; i < seedKey.length; i++) {
      hash ^= seedKey.charCodeAt(i);
      hash = Math.imul(hash, 16777619);
    }
    const result: number[] = [];
    for (let i = 0; i < 20; i++) {
      hash = Math.imul(hash ^ (i + 13), 16777619);
      const val = ((hash >>> 0) % 70) + 25;
      result.push(val);
    }
    return result;
  }, [seedKey]);

  useEffect(() => {
    const audio = new Audio(audioData);
    audioRef.current = audio;

    const onLoaded = () => {
      if (Number.isFinite(audio.duration) && audio.duration > 0) {
        setEffectiveDuration(audio.duration);
      }
    };
    const onTime = () => setCurrentTime(audio.currentTime);
    const onEnded = () => {
      setIsPlaying(false);
      setCurrentTime(0);
    };
    const onError = () => {
      setIsPlaying(false);
      setError(true);
    };

    audio.addEventListener('loadedmetadata', onLoaded);
    audio.addEventListener('timeupdate', onTime);
    audio.addEventListener('ended', onEnded);
    audio.addEventListener('error', onError);

    return () => {
      audio.pause();
      audio.removeEventListener('loadedmetadata', onLoaded);
      audio.removeEventListener('timeupdate', onTime);
      audio.removeEventListener('ended', onEnded);
      audio.removeEventListener('error', onError);
    };
  }, [audioData]);

  const togglePlay = async () => {
    const audio = audioRef.current;
    if (!audio || error) return;
    if (isPlaying) {
      audio.pause();
      setIsPlaying(false);
    } else {
      try {
        await audio.play();
        setIsPlaying(true);
      } catch {
        setError(true);
      }
    }
  };

  const progress = effectiveDuration > 0 ? Math.min(1, currentTime / effectiveDuration) : 0;

  return (
    <div className="flex items-center gap-2.5 py-0.5 pr-1">
      <button
        type="button"
        onClick={togglePlay}
        disabled={error}
        aria-label={isPlaying ? 'Pause voice note' : 'Play voice note'}
        className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full transition-transform active:scale-90 ${
          isMe ? 'bg-white text-[#1C85FF]' : 'bg-[#0A84FF] text-white'
        } ${error ? 'opacity-50' : ''}`}
      >
        {isPlaying ? (
          <Pause className="h-3.5 w-3.5 fill-current" />
        ) : (
          <Play className="ml-0.5 h-3.5 w-3.5 fill-current" />
        )}
      </button>

      <div className="flex items-center gap-[2.5px]">
        {bars.map((heightPct, idx) => {
          const barProgress = (idx + 1) / bars.length;
          const active = barProgress <= progress || (isPlaying && idx === Math.floor(progress * bars.length));
          return (
            <button
              key={idx}
              type="button"
              aria-label={`Seek voice note to ${Math.round(barProgress * 100)}%`}
              onClick={() => {
                if (!audioRef.current || !Number.isFinite(effectiveDuration)) return;
                const nextTime = barProgress * effectiveDuration;
                audioRef.current.currentTime = nextTime;
                setCurrentTime(nextTime);
              }}
              className={`w-[2.5px] rounded-full transition-colors ${
                active
                  ? 'bg-white'
                  : isMe
                  ? 'bg-white/45'
                  : 'bg-white/35'
              }`}
              style={{ height: `${Math.max(5, Math.round((heightPct / 100) * 20))}px` }}
            />
          );
        })}
      </div>

      <span
        className={`ml-0.5 text-[11px] font-medium tabular-nums ${
          isMe ? 'text-white/90' : 'text-[#A1A1A6]'
        }`}
      >
        {error ? 'Err' : formatSeconds(isPlaying ? currentTime : duration || effectiveDuration)}
      </span>
    </div>
  );
};

import {
  Loader2,
  Pause,
  Play,
  SkipBack,
  SkipForward,
  Volume2,
  X,
  RotateCcw,
} from 'lucide-react';
import { useEffect, useRef } from 'react';
import { UI_COPY, type AudioSection, type Locale } from '../data/cvData';

interface AudioPlayerBarProps {
  locale: Locale;
  isOpen: boolean;
  sections: AudioSection[];
  currentIndex: number;
  isPlaying: boolean;
  isLoading: boolean;
  currentTime: number;
  duration: number;
  /** The playing element, read every animation frame so the bar glides instead of ticking. */
  audio: HTMLAudioElement | null;
  playbackRate: number;
  error: string | null;
  onTogglePlay: () => void;
  onPrev: () => void;
  onNext: () => void;
  onSeek: (time: number) => void;
  onCycleRate: () => void;
  onRetry: () => void;
  onClose: () => void;
}

function formatTime(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '0:00';
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

export function AudioPlayerBar({
  locale,
  isOpen,
  sections,
  currentIndex,
  isPlaying,
  isLoading,
  currentTime,
  duration,
  audio,
  playbackRate,
  error,
  onTogglePlay,
  onPrev,
  onNext,
  onSeek,
  onCycleRate,
  onRetry,
  onClose,
}: AudioPlayerBarProps) {
  const fillRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!isOpen || !isPlaying || !audio) return;
    let frame = 0;
    const tick = () => {
      const fill = fillRef.current;
      if (fill && audio.duration > 0) {
        fill.style.width = `${Math.min(100, (audio.currentTime / audio.duration) * 100)}%`;
      }
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [isOpen, isPlaying, audio]);

  if (!isOpen) return null;

  const copy = UI_COPY[locale].player;
  const section = sections[currentIndex] ?? sections[0];
  const progress = duration > 0 ? Math.min(100, (currentTime / duration) * 100) : 0;
  const hasPrev = currentIndex > 0;
  const hasNext = currentIndex < sections.length - 1;

  return (
    <aside
      aria-label={copy.ariaLabel}
      className="glass animate-glass-in fixed inset-x-2 bottom-2 z-40 mx-auto max-w-[1200px] overflow-hidden rounded-[28px] sm:inset-x-4 sm:bottom-4"
    >
      {/* Interactive top hairline progress bar for effortless scrubbing on mobile & desktop */}
      <div className="relative h-1 w-full bg-[#0B0B12]/8">
        <div
          ref={fillRef}
          className="h-full rounded-r-full bg-gradient-to-r from-[#6F84F6] to-[#2340E8]"
          style={{ width: `${progress}%` }}
        />
        <input
          type="range"
          min={0}
          max={duration || 1}
          step={0.1}
          value={Math.min(currentTime, duration || 1)}
          onChange={(e) => onSeek(Number(e.target.value))}
          disabled={isLoading || duration <= 0}
          aria-label={copy.seekAria}
          className="absolute inset-0 -top-2 h-5 w-full cursor-pointer opacity-0 disabled:cursor-default"
        />
      </div>

      <div className="mx-auto flex max-w-[1200px] items-center justify-between gap-3 px-4 py-2.5 sm:px-6 sm:py-3">
        {/* Left: Active section metadata */}
        <div className="flex min-w-0 items-center gap-3">
          <div
            className="hidden h-9 w-9 shrink-0 items-center justify-center border border-[#E4E4E7] bg-white text-[#2340E8] sm:flex"
            aria-hidden="true"
          >
            {isPlaying && !isLoading ? (
              <div className="flex h-3.5 items-end gap-[2.5px]">
                <span className="audio-bar-1 w-[2.5px] h-full bg-[#2340E8] origin-bottom" />
                <span className="audio-bar-2 w-[2.5px] h-full bg-[#2340E8] origin-bottom" />
                <span className="audio-bar-3 w-[2.5px] h-full bg-[#2340E8] origin-bottom" />
              </div>
            ) : (
              <Volume2 className="h-4 w-4" />
            )}
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2 text-xs text-[#5E5E63] font-mono tabular-nums">
              <span className="text-[#2340E8] font-medium">
                {section.index} / 0{sections.length}
              </span>
              <span aria-hidden="true">·</span>
              <span className="truncate font-sans text-[#5E5E63]">
                {error
                  ? copy.errorLabel
                  : isLoading
                    ? copy.synthesizing
                    : isPlaying
                      ? copy.playing
                      : copy.paused}
              </span>
            </div>
            <p className="truncate font-serif text-sm font-semibold text-[#0B0B12] sm:text-base">
              {section.shortTitle}
            </p>
          </div>
        </div>

        {/* Center: Primary playback controls */}
        <div className="flex shrink-0 items-center gap-1.5 sm:gap-2.5">
          {error ? (
            <button
              type="button"
              onClick={onRetry}
              className="inline-flex h-10 items-center gap-2 btn-primary rounded-full px-3.5 text-xs font-medium text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2340E8] whitespace-nowrap shrink-0 cursor-pointer"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              {copy.retry}
            </button>
          ) : (
            <>
              <button
                type="button"
                onClick={onPrev}
                disabled={!hasPrev}
                aria-label={copy.prevSection}
                title={copy.prevSection}
                className="inline-flex rounded-full h-10 w-10 items-center justify-center text-[#0B0B12] transition-all hover:bg-[#EEEEF0] disabled:opacity-30 disabled:hover:bg-transparent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2340E8] cursor-pointer disabled:cursor-not-allowed"
              >
                <SkipBack className="h-4 w-4" />
              </button>

              <button
                type="button"
                onClick={onTogglePlay}
                disabled={isLoading}
                aria-label={isPlaying ? copy.pauseSection : copy.playSection}
                className="inline-flex h-10 w-10 sm:h-11 sm:w-11 items-center justify-center btn-primary rounded-full text-white disabled:opacity-80 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2340E8] cursor-pointer"
              >
                {isLoading ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : isPlaying ? (
                  <Pause className="h-4 w-4 fill-current" />
                ) : (
                  <Play className="h-4 w-4 fill-current translate-x-[1px]" />
                )}
              </button>

              <button
                type="button"
                onClick={onNext}
                disabled={!hasNext}
                aria-label={copy.nextSection}
                title={copy.nextSection}
                className="inline-flex rounded-full h-10 items-center gap-1.5 px-2.5 text-xs font-medium text-[#0B0B12] transition-all hover:bg-[#EEEEF0] disabled:opacity-30 disabled:hover:bg-transparent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2340E8] whitespace-nowrap shrink-0 cursor-pointer disabled:cursor-not-allowed"
              >
                <span className="hidden md:inline">{copy.nextSection}</span>
                <SkipForward className="h-4 w-4" />
              </button>
            </>
          )}
        </div>

        {/* Right: Timecode, speed, close */}
        <div className="flex shrink-0 items-center gap-2 sm:gap-4">
          <div className="hidden items-center gap-1.5 font-mono text-xs tabular-nums text-[#5E5E63] sm:flex">
            <span className="text-[#0B0B12]">{formatTime(currentTime)}</span>
            <span aria-hidden="true">/</span>
            <span>{formatTime(duration)}</span>
          </div>

          <button
            type="button"
            onClick={onCycleRate}
            aria-label={`${copy.rateAria} ${playbackRate}x`}
            title={copy.rateTitle}
            className="hidden h-8 min-w-[44px] items-center justify-center border border-[#D4D4D8] bg-white px-2 font-mono text-xs tabular-nums text-[#0B0B12] transition-colors hover:border-[#0B0B12] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2340E8] sm:inline-flex cursor-pointer"
          >
            {playbackRate}×
          </button>

          <button
            type="button"
            onClick={onClose}
            aria-label={copy.closeAria}
            title={copy.closeTitle}
            className="inline-flex rounded-full h-10 w-10 items-center justify-center text-[#5E5E63] transition-all hover:bg-[#EEEEF0] hover:text-[#0B0B12] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2340E8] cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      {error && (
        <div className="border-t border-red-200 bg-red-50 px-4 py-1.5 text-center text-xs text-red-800">
          {error}
        </div>
      )}
    </aside>
  );
}

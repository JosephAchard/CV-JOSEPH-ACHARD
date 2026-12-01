import { useCallback, useEffect, useRef, useState, type CSSProperties } from 'react';
import {
  ArrowUpRight,
  Check,
  Copy,
  Download,
  Loader2,
  Mail,
  Mic,
  Pause,
  Phone,
  Play,
  Volume2,
} from 'lucide-react';
import {
  AUDIO_SECTIONS_BY_LOCALE,
  CV_PROFILE_BY_LOCALE,
  EDUCATION_BY_LOCALE,
  EXPERIENCES_BY_LOCALE,
  LANGUAGES_BY_LOCALE,
  SKILLS_BY_LOCALE,
  SOFTWARE_TOOLS_BY_LOCALE,
  UI_COPY,
  type Locale,
  type SectionId,
} from './data/cvData';
import { AudioPlayerBar } from './components/AudioPlayerBar';
import { LiveInterviewModal } from './components/LiveInterviewModal';
import { VOICE_API_BASE } from './config';

const PLAYBACK_RATES = [1, 1.15, 1.25] as const;

/** Inline style setting the --d animation delay used by .fade-up / [data-reveal] */
const delay = (ms: number) => ({ '--d': `${ms}ms` }) as CSSProperties;

export default function App() {
  const [locale, setLocale] = useState<Locale>('fr');
  const [playerOpen, setPlayerOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isLoadingAudio, setIsLoadingAudio] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [rateIndex, setRateIndex] = useState(0);
  const [audioError, setAudioError] = useState<string | null>(null);

  const [liveModalOpen, setLiveModalOpen] = useState(false);
  const [copiedField, setCopiedField] = useState<'email' | 'phone' | null>(
    null
  );

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const blobCacheRef = useRef<Map<string, string>>(new Map());
  const inFlightCacheRef = useRef<Map<string, Promise<string>>>(new Map());
  const requestVersionRef = useRef(0);
  const activeIndexRef = useRef(0);
  const localeRef = useRef<Locale>('fr');
  const rateRef = useRef<number>(PLAYBACK_RATES[0]);

  const playbackRate = PLAYBACK_RATES[rateIndex];
  const profile = CV_PROFILE_BY_LOCALE[locale];
  const experiences = EXPERIENCES_BY_LOCALE[locale];
  const education = EDUCATION_BY_LOCALE[locale];
  const softwareTools = SOFTWARE_TOOLS_BY_LOCALE[locale];
  const skillsList = SKILLS_BY_LOCALE[locale];
  const languagesList = LANGUAGES_BY_LOCALE[locale];
  const audioSections = AUDIO_SECTIONS_BY_LOCALE[locale];
  const ui = UI_COPY[locale];

  useEffect(() => {
    activeIndexRef.current = activeIndex;
  }, [activeIndex]);

  useEffect(() => {
    localeRef.current = locale;
    document.documentElement.lang = locale;
    document.title = UI_COPY[locale].pageTitle;
  }, [locale]);

  useEffect(() => {
    rateRef.current = playbackRate;
    if (audioRef.current) {
      audioRef.current.playbackRate = playbackRate;
    }
  }, [playbackRate]);

  // Fetch or reuse cached WAV blob URL from the voice API (/tts) (gemini-3.8-flash-tts)
  const fetchSectionAudioUrl = useCallback(
    async (index: number, targetLocale: Locale): Promise<string> => {
      const sections = AUDIO_SECTIONS_BY_LOCALE[targetLocale];
      const section = sections[index];
      const cacheKey = `${targetLocale}:${section.id}`;

      const existing = blobCacheRef.current.get(cacheKey);
      if (existing) return existing;

      const inFlight = inFlightCacheRef.current.get(cacheKey);
      if (inFlight) return inFlight;

      const promise = (async () => {
        const res = await fetch(`${VOICE_API_BASE}/tts`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            sectionId: section.id,
            text: section.speechText,
            voiceName: 'Puck',
            lang: targetLocale,
          }),
        });

        if (!res.ok) {
          let errMsg =
            targetLocale === 'en'
              ? `Server error (${res.status}) while generating audio.`
              : `Erreur serveur (${res.status}) lors de la génération audio.`;
          try {
            const payload = await res.json();
            if (payload?.error) errMsg = payload.error;
          } catch {
            // Keep fallback message
          }
          throw new Error(errMsg);
        }

        const blob = await res.blob();
        const url = URL.createObjectURL(blob);
        blobCacheRef.current.set(cacheKey, url);
        return url;
      })();

      inFlightCacheRef.current.set(cacheKey, promise);
      try {
        return await promise;
      } finally {
        inFlightCacheRef.current.delete(cacheKey);
      }
    },
    []
  );

  // Quietly prefetch the next chapter so "Section suivante" and auto-advance are instant
  const prefetchSection = useCallback(
    (index: number, targetLocale: Locale) => {
      const sections = AUDIO_SECTIONS_BY_LOCALE[targetLocale];
      if (index < 0 || index >= sections.length) return;
      const section = sections[index];
      const cacheKey = `${targetLocale}:${section.id}`;
      if (
        blobCacheRef.current.has(cacheKey) ||
        inFlightCacheRef.current.has(cacheKey)
      ) {
        return;
      }
      fetchSectionAudioUrl(index, targetLocale).catch(() => {
        // Silent prefetch failure; real error surfaces only if user actually plays it
      });
    },
    [fetchSectionAudioUrl]
  );

  const scrollToSection = useCallback((sectionId: SectionId) => {
    const el = document.getElementById(sectionId);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }, []);

  const playSectionByIndex = useCallback(
    async (
      index: number,
      shouldScroll = true,
      explicitLocale?: Locale
    ) => {
      const targetLocale = explicitLocale ?? localeRef.current;
      const sections = AUDIO_SECTIONS_BY_LOCALE[targetLocale];
      if (index < 0 || index >= sections.length) return;

      const version = ++requestVersionRef.current;
      const section = sections[index];

      setPlayerOpen(true);
      setActiveIndex(index);
      setAudioError(null);
      setCurrentTime(0);
      setDuration(0);

      if (shouldScroll) {
        scrollToSection(section.id);
      }

      const audio = audioRef.current;
      if (audio) {
        audio.pause();
      }

      setIsLoadingAudio(true);
      setIsPlaying(false);

      try {
        const audioUrl = await fetchSectionAudioUrl(index, targetLocale);
        if (requestVersionRef.current !== version) return;

        const el = audioRef.current;
        if (!el) return;

        el.src = audioUrl;
        el.playbackRate = rateRef.current;
        el.currentTime = 0;

        await el.play();
        if (requestVersionRef.current !== version) return;

        setIsLoadingAudio(false);
        setIsPlaying(true);

        prefetchSection(index + 1, targetLocale);
      } catch (err) {
        if (requestVersionRef.current !== version) return;
        setIsLoadingAudio(false);
        setIsPlaying(false);
        setAudioError(
          err instanceof Error
            ? err.message
            : UI_COPY[targetLocale].player.genericAudioError
        );
      }
    },
    [fetchSectionAudioUrl, prefetchSection, scrollToSection]
  );

  const handleLocaleChange = useCallback(
    (nextLocale: Locale) => {
      if (nextLocale === locale) return;
      localeRef.current = nextLocale;
      setLocale(nextLocale);

      if (playerOpen) {
        const wasPlaying = isPlaying || isLoadingAudio;
        if (wasPlaying) {
          void playSectionByIndex(activeIndexRef.current, false, nextLocale);
        } else {
          requestVersionRef.current++;
          if (audioRef.current) {
            audioRef.current.pause();
            audioRef.current.removeAttribute('src');
            audioRef.current.load();
          }
          setCurrentTime(0);
          setDuration(0);
          setAudioError(null);
        }
      }
    },
    [isLoadingAudio, isPlaying, locale, playSectionByIndex, playerOpen]
  );

  const handleTogglePlay = useCallback(() => {
    const audio = audioRef.current;
    if (!playerOpen) {
      void playSectionByIndex(0, false);
      return;
    }

    if (audioError) {
      void playSectionByIndex(activeIndexRef.current, false);
      return;
    }

    if (!audio || !audio.src) {
      void playSectionByIndex(activeIndexRef.current, false);
      return;
    }

    if (audio.paused) {
      audio
        .play()
        .then(() => setIsPlaying(true))
        .catch(() => {
          void playSectionByIndex(activeIndexRef.current, false);
        });
    } else {
      audio.pause();
      setIsPlaying(false);
    }
  }, [audioError, playSectionByIndex, playerOpen]);

  const handleSectionListenClick = useCallback(
    (sectionId: SectionId) => {
      const idx = AUDIO_SECTIONS_BY_LOCALE[localeRef.current].findIndex(
        (s) => s.id === sectionId
      );
      if (idx === -1) return;

      if (playerOpen && activeIndex === idx && !audioError) {
        handleTogglePlay();
      } else {
        void playSectionByIndex(idx, false);
      }
    },
    [activeIndex, audioError, handleTogglePlay, playSectionByIndex, playerOpen]
  );

  const handlePrevSection = useCallback(() => {
    if (activeIndexRef.current > 0) {
      void playSectionByIndex(activeIndexRef.current - 1, true);
    }
  }, [playSectionByIndex]);

  const handleNextSection = useCallback(() => {
    const total = AUDIO_SECTIONS_BY_LOCALE[localeRef.current].length;
    if (activeIndexRef.current < total - 1) {
      void playSectionByIndex(activeIndexRef.current + 1, true);
    }
  }, [playSectionByIndex]);

  const handleSeek = useCallback((time: number) => {
    const audio = audioRef.current;
    if (!audio) return;
    audio.currentTime = time;
    setCurrentTime(time);
  }, []);

  const handleClosePlayer = useCallback(() => {
    requestVersionRef.current++;
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
    }
    setIsPlaying(false);
    setIsLoadingAudio(false);
    setPlayerOpen(false);
    setAudioError(null);
  }, []);

  const handleOpenLiveModal = useCallback(() => {
    if (audioRef.current && !audioRef.current.paused) {
      audioRef.current.pause();
      setIsPlaying(false);
    }
    setLiveModalOpen(true);
  }, []);

  const handleCopy = useCallback(
    async (value: string, field: 'email' | 'phone') => {
      try {
        await navigator.clipboard.writeText(value);
        setCopiedField(field);
        window.setTimeout(() => {
          setCopiedField((curr) => (curr === field ? null : curr));
        }, 2000);
      } catch {
        // Clipboard unavailable
      }
    },
    []
  );

  // Wire HTMLAudioElement events
  useEffect(() => {
    const audio = new Audio();
    audio.preload = 'auto';
    audioRef.current = audio;

    const onTimeUpdate = () => setCurrentTime(audio.currentTime);
    const onLoadedMetadata = () => {
      if (Number.isFinite(audio.duration)) {
        setDuration(audio.duration);
      }
    };
    const onEnded = () => {
      const next = activeIndexRef.current + 1;
      const total = AUDIO_SECTIONS_BY_LOCALE[localeRef.current].length;
      if (next < total) {
        void playSectionByIndex(next, true, localeRef.current);
      } else {
        setIsPlaying(false);
      }
    };
    const onPause = () => setIsPlaying(false);
    const onPlay = () => setIsPlaying(true);

    audio.addEventListener('timeupdate', onTimeUpdate);
    audio.addEventListener('loadedmetadata', onLoadedMetadata);
    audio.addEventListener('ended', onEnded);
    audio.addEventListener('pause', onPause);
    audio.addEventListener('play', onPlay);

    return () => {
      audio.pause();
      audio.removeEventListener('timeupdate', onTimeUpdate);
      audio.removeEventListener('loadedmetadata', onLoadedMetadata);
      audio.removeEventListener('ended', onEnded);
      audio.removeEventListener('pause', onPause);
      audio.removeEventListener('play', onPlay);
      for (const url of blobCacheRef.current.values()) {
        URL.revokeObjectURL(url);
      }
      blobCacheRef.current.clear();
    };
  }, [playSectionByIndex]);

  useEffect(() => {
    const nodes = document.querySelectorAll<HTMLElement>('[data-reveal]:not(.is-visible)');
    if (!('IntersectionObserver' in window)) {
      nodes.forEach((n) => n.classList.add('is-visible'));
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            entry.target.classList.add('is-visible');
            observer.unobserve(entry.target);
          }
        }
      },
      { rootMargin: '0px 0px -8% 0px', threshold: 0.12 }
    );
    nodes.forEach((n) => observer.observe(n));
    return () => observer.disconnect();
  }, [locale]);

  const activeSectionId = playerOpen
    ? audioSections[activeIndex]?.id ?? null
    : null;

  return (
    <div
      className={`relative min-h-screen overflow-x-clip bg-[#FBFBFD] text-[#0B0B12] ${
        playerOpen ? 'pb-28' : ''
      }`}
    >
      <div className="ambient" aria-hidden="true">
        <span />
        <span />
        <span />
      </div>

      {/* Top Bar Contract: strictly 3 zones separated by gap-8 */}
      <header className="sticky top-0 z-30 px-3 pt-3 sm:px-6">
        <div className="glass mx-auto flex max-w-[1200px] items-center justify-between gap-4 rounded-full py-2 pr-2 pl-5 sm:gap-8 sm:pl-6">
          {/* Zone 1: Single text element wordmark */}
          <a
            href="#presentation"
            className="font-serif text-xl font-semibold tracking-tight text-[#0B0B12] whitespace-nowrap shrink-0"
          >
            Joseph <span className="italic">Achard</span>
            <span className="text-[#2340E8]">.</span>
          </a>

          {/* Zone 2: 5 concise single-line navigation links */}
          <nav
            aria-label={ui.navAriaLabel}
            className="hidden lg:flex items-center gap-1 text-sm font-medium text-[#5E5E63]"
          >
            {audioSections.map((sec) => {
              const isReadingThis = activeSectionId === sec.id;
              return (
                <a
                  key={sec.id}
                  href={`#${sec.id}`}
                  className={`relative rounded-full px-3.5 py-1.5 transition-colors hover:bg-white/70 hover:text-[#0B0B12] whitespace-nowrap shrink-0 ${
                    isReadingThis ? 'bg-white/80 text-[#2340E8]' : ''
                  }`}
                >
                  {sec.label}

                </a>
              );
            })}
          </nav>

          {/* Zone 3: 1 primary CTA button */}
          <button
            type="button"
            onClick={handleTogglePlay}
            className="inline-flex h-10 items-center gap-2 btn-primary rounded-full px-4 text-xs font-medium text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2340E8] whitespace-nowrap shrink-0 cursor-pointer"
          >
            {isLoadingAudio ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : isPlaying ? (
              <Pause className="h-3.5 w-3.5 fill-current" />
            ) : (
              <Play className="h-3.5 w-3.5 fill-current" />
            )}
            <span>{isPlaying ? ui.pauseShort : ui.listenCv}</span>
          </button>
        </div>
      </header>

      <main className="relative z-10 mx-auto max-w-[1200px] px-4 sm:px-6">
        {/* Editorial Masthead Bar with bilingual FR / EN switcher */}
        <div className="flex flex-wrap items-center justify-between gap-4 border-b-[1.5px] border-[#0B0B12] pt-7 pb-3">
          <div className="flex flex-1 flex-wrap items-center justify-between gap-x-8 gap-y-1 text-[11px] font-semibold uppercase tracking-[0.18em] text-[#0B0B12]">
            <span>{ui.curriculumLabel}</span>
            <span className="text-[#2340E8]">{profile.edition}</span>
            <span className="hidden md:inline">{profile.domain}</span>
          </div>

          <div
            role="group"
            aria-label="Language / Langue"
            className="glass inline-flex items-center rounded-full p-1"
          >
            <button
              type="button"
              onClick={() => handleLocaleChange('fr')}
              aria-pressed={locale === 'fr'}
              className={`h-8 rounded-full px-3.5 text-xs font-medium transition-all duration-300 whitespace-nowrap shrink-0 cursor-pointer ${
                locale === 'fr'
                  ? 'bg-[#0B0B12] text-white shadow-[0_4px_12px_-4px_rgba(11,11,18,0.5)]'
                  : 'text-[#5E5E63] hover:text-[#0B0B12]'
              }`}
            >
              Français
            </button>
            <button
              type="button"
              onClick={() => handleLocaleChange('en')}
              aria-pressed={locale === 'en'}
              className={`h-8 rounded-full px-3.5 text-xs font-medium transition-all duration-300 whitespace-nowrap shrink-0 cursor-pointer ${
                locale === 'en'
                  ? 'bg-[#0B0B12] text-white shadow-[0_4px_12px_-4px_rgba(11,11,18,0.5)]'
                  : 'text-[#5E5E63] hover:text-[#0B0B12]'
              }`}
            >
              English
            </button>
          </div>
        </div>

        {/* Mobile / tablet section shortcuts (the header nav is desktop-only) */}
        <nav
          aria-label={ui.navAriaLabel}
          className="-mx-4 mt-4 flex gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none] sm:-mx-6 sm:px-6 lg:hidden [&::-webkit-scrollbar]:hidden"
        >
          {audioSections.map((sec) => (
            <a
              key={sec.id}
              href={`#${sec.id}`}
              className={`btn-glass inline-flex h-9 shrink-0 items-center rounded-full px-4 text-xs font-medium whitespace-nowrap ${
                activeSectionId === sec.id ? 'text-[#2340E8]' : ''
              }`}
            >
              {sec.label}
            </a>
          ))}
        </nav>

        {/* SECTION 01: PRÉSENTATION / ABOUT (HERO SPLIT) */}
        <section
          id="presentation"
          className={`py-12 lg:py-16 transition-colors duration-200 ${
            activeSectionId === 'presentation' ? 'scroll-mt-20' : ''
          }`}
        >
          <div className="grid grid-cols-1 items-stretch gap-10 lg:grid-cols-12 lg:gap-12">
            {/* Left Column: Monumental editorial display + presentation + vocal actions */}
            <div className="flex flex-col justify-between lg:col-span-7">
              <div>
                <div className="flex items-center gap-2.5 text-xs text-[#5E5E63]">
                  <span className="font-mono text-[#2340E8]">01</span>
                  <span aria-hidden="true">·</span>
                  <span>{ui.heroKickerPresentation}</span>
                  <span aria-hidden="true">·</span>
                  <span>{ui.heroKickerSchool}</span>
                </div>

                <h1 className="mt-4 font-serif text-[clamp(4rem,9vw,7.5rem)] leading-[0.9] tracking-[-0.03em] text-[#0B0B12]">
                  <span className="line-mask">
                    <span className="font-light" style={delay(80)}>
                      {profile.firstName}
                    </span>
                  </span>
                  <span className="line-mask -ml-[0.04em] pr-[0.12em]">
                    <span className="italic font-black" style={delay(220)}>
                      {profile.lastName}
                      <span className="dot-pop text-[#2340E8]" style={delay(900)}>
                        .
                      </span>
                    </span>
                  </span>
                </h1>

                <p style={delay(450)} className="fade-up mt-8 max-w-[36ch] font-serif text-xl font-light leading-[1.5] text-[#0B0B12] sm:text-2xl">
                  {profile.headlineLead}
                </p>

                <p style={delay(560)} className="fade-up mt-5 max-w-[54ch] text-sm leading-relaxed text-[#5E5E63] sm:text-base">
                  {profile.objective}
                </p>
              </div>

              {/* Vocal CTAs */}
              <div style={delay(680)} className="fade-up mt-9 flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={handleTogglePlay}
                  className="inline-flex h-12 items-center gap-2.5 btn-primary rounded-full px-6 text-sm font-medium text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2340E8] whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {isLoadingAudio ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : isPlaying ? (
                    <Pause className="h-4 w-4 fill-current" />
                  ) : (
                    <Play className="h-4 w-4 fill-current" />
                  )}
                  <span>{isPlaying ? ui.pauseReading : ui.listenCv}</span>
                </button>

                <button
                  type="button"
                  onClick={handleOpenLiveModal}
                  className="inline-flex h-12 items-center gap-2.5 btn-glass rounded-full px-5 text-sm font-medium text-[#0B0B12] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2340E8] whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Mic className="h-4 w-4" />
                  <span>{ui.liveInterview}</span>
                </button>
              </div>
            </div>

            {/* Right Column: Editorial Audio Chapter Studio Console */}
            <div style={delay(400)} className="fade-up lg:col-span-5">
              <div className="glass flex h-full flex-col justify-between rounded-[28px] p-5 sm:p-7">
                <div>
                  <div className="flex items-baseline justify-between border-b border-[#E4E4E7] pb-4">
                    <div>
                      <h2 className="font-serif text-lg font-semibold text-[#0B0B12]">
                        {ui.vocalSummaryTitle}
                      </h2>
                      <p className="mt-0.5 text-xs text-[#5E5E63]">
                        {ui.vocalSummarySubtitle}
                      </p>
                    </div>
                    <span className="font-mono text-xs tabular-nums text-[#5E5E63]">
                      {ui.chaptersCount}
                    </span>
                  </div>

                  {/* Interactive 5-section tracklist */}
                  <ol className="mt-2 divide-y divide-[#EEEEF0]">
                    {audioSections.map((sec, idx) => {
                      const isCurrent = playerOpen && activeIndex === idx;
                      const isCurrentPlaying = isCurrent && isPlaying;
                      const isCurrentLoading = isCurrent && isLoadingAudio;

                      return (
                        <li key={sec.id}>
                          <button
                            type="button"
                            onClick={() => handleSectionListenClick(sec.id)}
                            className={`group flex w-full items-center justify-between gap-4 py-3.5 text-left transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2340E8] cursor-pointer ${
                              isCurrent
                                ? 'text-[#2340E8]'
                                : 'text-[#0B0B12] hover:text-[#2340E8]'
                            }`}
                          >
                            <div className="flex min-w-0 items-center gap-3.5">
                              <span
                                className={`font-mono text-xs tabular-nums ${
                                  isCurrent
                                    ? 'text-[#2340E8] font-medium'
                                    : 'text-[#5E5E63]'
                                }`}
                              >
                                {sec.index}
                              </span>
                              <span className="truncate text-sm font-medium">
                                {sec.shortTitle}
                              </span>
                            </div>

                            <div className="flex shrink-0 items-center gap-3">
                              <span className="font-mono text-xs tabular-nums text-[#5E5E63]">
                                {sec.durationHint}
                              </span>
                              <span
                                className={`flex h-8 w-8 items-center justify-center rounded-full border transition-all duration-300 group-hover:scale-110 ${
                                  isCurrent
                                    ? 'border-transparent btn-primary'
                                    : 'border-[#0B0B12]/10 bg-white/80 text-[#0B0B12] group-hover:border-[#2340E8]/40 group-hover:text-[#2340E8]'
                                }`}
                                aria-hidden="true"
                              >
                                {isCurrentLoading ? (
                                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                ) : isCurrentPlaying ? (
                                  <div className="flex h-3 items-end gap-[2px]">
                                    <span className="audio-bar-1 w-[2px] h-full bg-white origin-bottom" />
                                    <span className="audio-bar-2 w-[2px] h-full bg-white origin-bottom" />
                                    <span className="audio-bar-3 w-[2px] h-full bg-white origin-bottom" />
                                  </div>
                                ) : (
                                  <Play className="h-3 w-3 fill-current translate-x-[0.5px]" />
                                )}
                              </span>
                            </div>
                          </button>
                        </li>
                      );
                    })}
                  </ol>
                </div>

                {/* Bottom link to original PDF CV */}
                <div className="mt-6 flex items-center justify-between gap-4 border-t border-[#E4E4E7] pt-4 text-xs">
                  <span className="text-[#5E5E63]">{ui.printableVersion}</span>
                  <a
                    href={profile.pdfUrl}
                    download="CV_Joseph_Achard.pdf"
                    className="inline-flex items-center gap-1.5 font-medium text-[#0B0B12] transition-colors hover:text-[#2340E8] whitespace-nowrap shrink-0"
                  >
                    <Download className="h-3.5 w-3.5" />
                    {ui.downloadPdf}
                  </a>
                </div>
              </div>
            </div>
          </div>

          {/* Full-width Editorial Coordinates Strip (below the Hero split) */}
          <div data-reveal className="glass mt-12 grid grid-cols-1 gap-4 rounded-3xl px-5 py-4 text-sm sm:grid-cols-2 sm:px-6 lg:grid-cols-4">
            <button
              type="button"
              onClick={() => handleCopy(profile.email, 'email')}
              className="flex items-center gap-2 text-left text-[#0B0B12] transition-colors hover:text-[#2340E8] cursor-pointer"
              title={ui.copyEmailAria}
            >
              <Mail className="h-4 w-4 shrink-0 text-[#5E5E63]" />
              <span className="truncate">{profile.email}</span>
              {copiedField === 'email' && (
                <span className="font-mono text-xs text-[#2340E8] shrink-0">
                  {ui.copied}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => handleCopy(profile.phone, 'phone')}
              className="flex items-center gap-2 text-left font-mono text-[13px] tabular-nums text-[#0B0B12] transition-colors hover:text-[#2340E8] cursor-pointer"
              title={ui.copyPhoneAria}
            >
              <Phone className="h-4 w-4 shrink-0 text-[#5E5E63]" />
              <span>{profile.phone}</span>
              {copiedField === 'phone' && (
                <span className="font-sans text-xs text-[#2340E8]">
                  {ui.copied}
                </span>
              )}
            </button>

            <div className="flex items-center gap-2 text-[#5E5E63]">
              <span className="font-medium text-[#0B0B12]">
                {profile.location}
              </span>
              <span aria-hidden="true">·</span>
              <span>{profile.country}</span>
            </div>

            <div className="flex items-center lg:justify-end">
              <a
                href={profile.pdfUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 font-medium text-[#2340E8] transition-colors hover:text-[#1A2FC0] whitespace-nowrap shrink-0"
              >
                <span>{ui.openOriginalPdf}</span>
                <ArrowUpRight className="h-4 w-4" />
              </a>
            </div>
          </div>
        </section>

        {/* SECTION 02: EXPÉRIENCES / EXPERIENCE */}
        <section
          id="experiences"
          className="border-b border-[#E4E4E7] py-16 lg:py-20"
        >
          <div data-reveal className="flex flex-wrap items-end justify-between gap-4 pb-10">
            <div>
              <p className="font-mono text-xs text-[#2340E8]">02</p>
              <h2 className="mt-1.5 font-serif text-3xl font-semibold tracking-tight text-[#0B0B12] sm:text-4xl">
                {ui.sectionExperiences}
              </h2>
            </div>

            <SectionAudioButton
              locale={locale}
              sectionId="experiences"
              activeSectionId={activeSectionId}
              isPlaying={isPlaying}
              isLoading={isLoadingAudio}
              onClick={handleSectionListenClick}
            />
          </div>

          <div
            className={`divide-y divide-[#E4E4E7] border-t border-[#E4E4E7] transition-colors ${
              activeSectionId === 'experiences'
                ? 'glass rounded-3xl px-6 -mx-6 ring-1 ring-[#2340E8]/25'
                : ''
            }`}
          >
            {experiences.map((exp, i) => (
              <article
                data-reveal
                style={delay(i * 90)}
                key={`${exp.period}-${exp.organization}`}
                className="grid grid-cols-1 gap-4 py-8 md:grid-cols-12 md:gap-8"
              >
                <div className="md:col-span-3">
                  <p className="font-mono text-sm font-medium tabular-nums text-[#2340E8]">
                    {exp.period}
                  </p>
                  {exp.location && (
                    <p className="mt-1 text-xs text-[#5E5E63]">{exp.location}</p>
                  )}
                </div>

                <div className="md:col-span-9">
                  <h3 className="text-lg font-semibold text-[#0B0B12] sm:text-xl">
                    {exp.organization}
                    <span className="mx-2 font-normal text-[#919194]">—</span>
                    <span className="font-medium text-[#37373D]">
                      {exp.role}
                    </span>
                  </h3>
                  <p className="mt-2.5 max-w-[65ch] text-base leading-relaxed text-[#37373D]">
                    {exp.summary}
                  </p>
                  {exp.highlights.length > 0 && (
                  <ul className="mt-3.5 space-y-1.5 text-sm text-[#5E5E63]">
                    {exp.highlights.map((item) => (
                      <li key={item} className="flex items-baseline gap-2.5">
                        <span
                          aria-hidden="true"
                          className="text-[#2340E8] select-none"
                        >
                          –
                        </span>
                        <span>{item}</span>
                      </li>
                    ))}
                  </ul>
                  )}
                </div>
              </article>
            ))}
          </div>
        </section>

        {/* SECTION 03: FORMATION & SAVOIR-FAIRE / EDUCATION & EXPERTISE */}
        <section
          id="formation"
          className="border-b border-[#E4E4E7] py-16 lg:py-20"
        >
          <div data-reveal className="flex flex-wrap items-end justify-between gap-4 pb-10">
            <div>
              <p className="font-mono text-xs text-[#2340E8]">03</p>
              <h2 className="mt-1.5 font-serif text-3xl font-semibold tracking-tight text-[#0B0B12] sm:text-4xl">
                {ui.sectionEducationAndSkills}
              </h2>
            </div>

            <SectionAudioButton
              locale={locale}
              sectionId="formation"
              activeSectionId={activeSectionId}
              isPlaying={isPlaying}
              isLoading={isLoadingAudio}
              onClick={handleSectionListenClick}
            />
          </div>

          <div
            className={`grid grid-cols-1 gap-12 lg:grid-cols-12 lg:gap-10 transition-colors ${
              activeSectionId === 'formation'
                ? 'glass rounded-3xl p-6 -mx-6 ring-1 ring-[#2340E8]/25'
                : ''
            }`}
          >
            {/* Left 7 columns: Formation */}
            <div className="lg:col-span-7">
              <div className="divide-y divide-[#E4E4E7] border-t border-[#E4E4E7]">
                {education.map((edu, i) => (
                  <article
                    data-reveal
                    style={delay(i * 90)}
                    key={`${edu.period}-${edu.school}`}
                    className="grid grid-cols-1 gap-3 py-7 sm:grid-cols-12 sm:gap-6"
                  >
                    <div className="sm:col-span-3">
                      <p className="font-mono text-sm font-medium tabular-nums text-[#2340E8]">
                        {edu.period}
                      </p>
                    </div>
                    <div className="sm:col-span-9">
                      <h3 className="text-lg font-semibold text-[#0B0B12]">
                        {edu.degree}
                      </h3>
                      <p className="mt-1 text-sm text-[#5E5E63]">
                        <span className="font-medium text-[#0B0B12]">
                          {edu.school}
                        </span>
                        <span aria-hidden="true" className="mx-1.5">
                          ·
                        </span>
                        <span>{edu.location}</span>
                      </p>
                      {edu.detail && (
                        <p className="mt-2.5 text-sm leading-relaxed text-[#5E5E63]">
                          {edu.detail}
                        </p>
                      )}
                    </div>
                  </article>
                ))}
              </div>
            </div>

            {/* Right 5 columns: Savoir-faire & Langues */}
            <div data-reveal style={delay(150)} className="space-y-10 border-t border-[#E4E4E7] pt-8 lg:col-span-5 lg:border-t-0 lg:border-l lg:pl-10 lg:pt-0">
              <div>
                <h3 className="font-serif text-xl font-semibold text-[#0B0B12]">
                  {ui.skillsHeading}
                </h3>
                <ul className="mt-4 divide-y divide-[#EEEEF0] border-y border-[#EEEEF0]">
                  {skillsList.map((skill) => (
                    <li
                      key={skill}
                      className="py-3 text-sm font-medium text-[#37373D]"
                    >
                      {skill}
                    </li>
                  ))}
                </ul>
              </div>

              <div>
                <h3 className="font-serif text-xl font-semibold text-[#0B0B12]">
                  {ui.languagesHeading}
                </h3>
                <dl className="mt-4 space-y-3">
                  {languagesList.map((lang) => (
                    <div
                      key={lang.name}
                      className="flex items-baseline justify-between gap-4 border-b border-[#EEEEF0] pb-2.5 text-sm"
                    >
                      <dt className="font-medium text-[#0B0B12]">
                        {lang.name}
                      </dt>
                      <dd className="text-right text-[#5E5E63]">
                        {lang.level}
                      </dd>
                    </div>
                  ))}
                </dl>
              </div>
            </div>
          </div>
        </section>

        {/* SECTION 04: LOGICIELS / SOFTWARE */}
        <section
          id="logiciels"
          className="border-b border-[#E4E4E7] py-16 lg:py-20"
        >
          <div data-reveal className="flex flex-wrap items-end justify-between gap-4 pb-10">
            <div>
              <p className="font-mono text-xs text-[#2340E8]">04</p>
              <h2 className="mt-1.5 font-serif text-3xl font-semibold tracking-tight text-[#0B0B12] sm:text-4xl">
                {ui.sectionSoftware}
              </h2>
              <p className="mt-2 text-sm text-[#5E5E63]">
                {ui.softwareSubtitle}
              </p>
            </div>

            <SectionAudioButton
              locale={locale}
              sectionId="logiciels"
              activeSectionId={activeSectionId}
              isPlaying={isPlaying}
              isLoading={isLoadingAudio}
              onClick={handleSectionListenClick}
            />
          </div>

          <div
            className={`grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 lg:grid-cols-5 ${
              activeSectionId === 'logiciels' ? 'rounded-3xl ring-1 ring-[#2340E8]/30 ring-offset-8 ring-offset-transparent' : ''
            }`}
          >
            {softwareTools.map((tool, i) => (
              <article
                data-reveal
                style={delay(i * 80)}
                key={tool.name}
                className="glass group flex flex-col justify-between rounded-3xl p-5 transition-transform duration-500 ease-[cubic-bezier(0.16,1,0.3,1)] hover:-translate-y-1.5 sm:p-6"
              >
                <div>
                  <div className="flex items-center justify-between gap-3">
                    <span
                      aria-hidden="true"
                      className="inline-flex h-12 w-12 items-center justify-center rounded-2xl bg-[#0B0B12] font-serif text-lg font-semibold tracking-tight text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.25),0_8px_20px_-8px_rgba(11,11,18,0.6)] transition-transform duration-500 group-hover:rotate-[-6deg] group-hover:scale-105"
                    >
                      {tool.code}
                    </span>
                    <span className="font-mono text-[11px] text-[#2340E8]">
                      Adobe
                    </span>
                  </div>

                  <h3 className="mt-5 text-base font-semibold text-[#0B0B12]">
                    {tool.name}
                  </h3>
                </div>
              </article>
            ))}
          </div>
        </section>

        {/* SECTION 05: CONTACT */}
        <section id="contact" className="py-16 lg:py-20">
          <div data-reveal className="flex flex-wrap items-end justify-between gap-4 pb-10">
            <div>
              <p className="font-mono text-xs text-[#2340E8]">05</p>
              <h2 className="mt-1.5 font-serif text-3xl font-semibold tracking-tight text-[#0B0B12] sm:text-4xl">
                {ui.sectionContact}
              </h2>
            </div>

            <SectionAudioButton
              locale={locale}
              sectionId="contact"
              activeSectionId={activeSectionId}
              isPlaying={isPlaying}
              isLoading={isLoadingAudio}
              onClick={handleSectionListenClick}
            />
          </div>

          <div
            data-reveal
            className={`glass grid grid-cols-1 gap-10 rounded-[32px] p-6 sm:p-10 lg:grid-cols-12 lg:items-center ${
              activeSectionId === 'contact' ? 'ring-1 ring-[#2340E8]/30' : ''
            }`}
          >
            <div className="lg:col-span-7">
              <p className="font-serif text-2xl italic text-[#2340E8] sm:text-3xl">
                {profile.motto}
              </p>
              <p className="mt-4 max-w-[54ch] text-base leading-relaxed text-[#37373D]">
                {ui.contactBody}
              </p>

              <div className="mt-7 flex flex-wrap items-center gap-3">
                <a
                  href={`mailto:${profile.email}`}
                  className="inline-flex h-11 items-center gap-2 btn-primary rounded-full px-5 text-sm font-medium text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2340E8] whitespace-nowrap shrink-0"
                >
                  <Mail className="h-4 w-4" />
                  <span>{ui.sendEmail}</span>
                </a>

                <button
                  type="button"
                  onClick={handleOpenLiveModal}
                  className="inline-flex h-11 items-center gap-2 btn-glass rounded-full px-5 text-sm font-medium text-[#0B0B12] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2340E8] whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Mic className="h-4 w-4" />
                  <span>{ui.askOutLoud}</span>
                </button>
              </div>
            </div>

            <div className="space-y-4 border-t border-[#E4E4E7] pt-6 lg:col-span-5 lg:border-t-0 lg:border-l lg:pt-0 lg:pl-10">
              <div className="flex items-center justify-between gap-3 border-b border-[#EEEEF0] pb-4">
                <div className="min-w-0">
                  <p className="text-xs text-[#5E5E63]">{ui.emailLabel}</p>
                  <a
                    href={`mailto:${profile.email}`}
                    className="mt-0.5 block truncate text-sm font-medium text-[#0B0B12] hover:text-[#2340E8]"
                  >
                    {profile.email}
                  </a>
                </div>
                <button
                  type="button"
                  onClick={() => handleCopy(profile.email, 'email')}
                  aria-label={ui.copyEmailAria}
                  className="inline-flex h-10 w-10 shrink-0 items-center justify-center btn-glass rounded-full text-[#5E5E63] cursor-pointer"
                >
                  {copiedField === 'email' ? (
                    <Check className="h-4 w-4 text-[#2340E8]" />
                  ) : (
                    <Copy className="h-4 w-4" />
                  )}
                </button>
              </div>

              <div className="flex items-center justify-between gap-3 border-b border-[#EEEEF0] pb-4">
                <div>
                  <p className="text-xs text-[#5E5E63]">{ui.phoneLabel}</p>
                  <a
                    href={`tel:${profile.phoneHref}`}
                    className="mt-0.5 block font-mono text-sm font-medium tabular-nums text-[#0B0B12] hover:text-[#2340E8]"
                  >
                    {profile.phone}
                  </a>
                </div>
                <button
                  type="button"
                  onClick={() => handleCopy(profile.phone, 'phone')}
                  aria-label={ui.copyPhoneAria}
                  className="inline-flex h-10 w-10 shrink-0 items-center justify-center btn-glass rounded-full text-[#5E5E63] cursor-pointer"
                >
                  {copiedField === 'phone' ? (
                    <Check className="h-4 w-4 text-[#2340E8]" />
                  ) : (
                    <Copy className="h-4 w-4" />
                  )}
                </button>
              </div>

              <div className="flex items-center justify-between gap-3 pt-1">
                <div>
                  <p className="text-xs text-[#5E5E63]">{ui.locationLabel}</p>
                  <p className="mt-0.5 text-sm font-medium text-[#0B0B12]">
                    {profile.mobility}
                  </p>
                </div>
                <a
                  href={profile.pdfUrl}
                  download="CV_Joseph_Achard.pdf"
                  className="inline-flex h-10 items-center gap-1.5 btn-glass rounded-full px-3 text-xs font-medium text-[#0B0B12] whitespace-nowrap shrink-0"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>PDF</span>
                </a>
              </div>
            </div>
          </div>
        </section>
      </main>

      {/* Quiet Editorial Footer */}
      <footer className="relative z-10 mt-8 border-t border-[#0B0B12]/10 bg-white/60 backdrop-blur-xl">
        <div className="mx-auto flex max-w-[1200px] flex-wrap items-center justify-between gap-4 px-6 py-8 text-xs text-[#5E5E63]">
          <p>{ui.footerCopyright}</p>
          <a
            href="#presentation"
            className="font-medium text-[#0B0B12] transition-colors hover:text-[#2340E8]"
          >
            {ui.backToTop}
          </a>
        </div>
      </footer>

      {/* Docked Audio Player Bar (gemini-3.8-flash-tts) */}
      <AudioPlayerBar
        locale={locale}
        isOpen={playerOpen}
        sections={audioSections}
        currentIndex={activeIndex}
        isPlaying={isPlaying}
        isLoading={isLoadingAudio}
        currentTime={currentTime}
        duration={duration}
        playbackRate={playbackRate}
        error={audioError}
        onTogglePlay={handleTogglePlay}
        onPrev={handlePrevSection}
        onNext={handleNextSection}
        onSeek={handleSeek}
        onCycleRate={() =>
          setRateIndex((prev) => (prev + 1) % PLAYBACK_RATES.length)
        }
        onRetry={() => void playSectionByIndex(activeIndex, false)}
        onClose={handleClosePlayer}
      />

      {/* Real-Time Voice Conversation Modal (gemini-3.8-live) */}
      <LiveInterviewModal
        locale={locale}
        isOpen={liveModalOpen}
        onClose={() => setLiveModalOpen(false)}
      />
    </div>
  );
}

interface SectionAudioButtonProps {
  locale: Locale;
  sectionId: SectionId;
  activeSectionId: SectionId | null;
  isPlaying: boolean;
  isLoading: boolean;
  onClick: (id: SectionId) => void;
}

function SectionAudioButton({
  locale,
  sectionId,
  activeSectionId,
  isPlaying,
  isLoading,
  onClick,
}: SectionAudioButtonProps) {
  const ui = UI_COPY[locale];
  const isCurrent = activeSectionId === sectionId;
  const isCurrentPlaying = isCurrent && isPlaying;
  const isCurrentLoading = isCurrent && isLoading;

  return (
    <button
      type="button"
      onClick={() => onClick(sectionId)}
      className={`inline-flex h-10 items-center gap-2 rounded-full px-4 text-xs font-medium focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2340E8] whitespace-nowrap shrink-0 cursor-pointer ${
        isCurrent
          ? 'btn-primary'
          : 'btn-glass'
      }`}
    >
      {isCurrentLoading ? (
        <Loader2 className="h-3.5 w-3.5 animate-spin" />
      ) : isCurrentPlaying ? (
        <Pause className="h-3.5 w-3.5 fill-current" />
      ) : (
        <Volume2 className="h-3.5 w-3.5" />
      )}
      <span>
        {isCurrentLoading
          ? ui.loadingAudio
          : isCurrentPlaying
            ? ui.pauseShort
            : ui.listenSection}
      </span>
    </button>
  );
}

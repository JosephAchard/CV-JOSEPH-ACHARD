import { useCallback, useEffect, useRef, useState, type CSSProperties } from 'react';
import {
  Check,
  Copy,
  Download,
  Loader2,
  Mail,
  MapPin,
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
  type AudioSection,
  type Locale,
  type SectionId,
} from './data/cvData';
import { AudioPlayerBar } from './components/AudioPlayerBar';
import { LiveInterviewModal } from './components/LiveInterviewModal';
import { VOICE_API_BASE } from './config';

const PLAYBACK_RATES = [1, 1.15, 1.25] as const;

/** Inline style setting the --d delay used by the hero load sequence */
const delay = (ms: number) => ({ '--d': `${ms}ms` }) as CSSProperties;

/** File name of a pre-recorded chapter in public/audio, e.g. `fr-experiences-1a2b3c4d5e.m4a`. */
async function audioFileName(locale: Locale, section: AudioSection): Promise<string> {
  const digest = await crypto.subtle.digest(
    'SHA-256',
    new TextEncoder().encode(section.speechText)
  );
  const hex = [...new Uint8Array(digest)]
    .slice(0, 5)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
  return `${locale}-${section.id}-${hex}.m4a`;
}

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
        // Pre-recorded, checked clips ship with the site; their name carries a hash of the
        // text, so an edited chapter never plays a stale recording.
        try {
          const staticRes = await fetch(
            `${import.meta.env.BASE_URL}audio/${await audioFileName(targetLocale, section)}`
          );
          if (staticRes.ok && staticRes.headers.get('content-type')?.startsWith('audio/')) {
            const url = URL.createObjectURL(await staticRes.blob());
            blobCacheRef.current.set(cacheKey, url);
            return url;
          }
        } catch {
          // Fall through to live synthesis
        }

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

  const activeSectionId = playerOpen
    ? audioSections[activeIndex]?.id ?? null
    : null;

  const languageSwitch = (
    <div
      role="group"
      aria-label="Language / Langue"
      className="inline-flex items-center rounded-full bg-[#0B0B12]/[0.05] p-0.5"
    >
      {(['fr', 'en'] as const).map((code) => (
        <button
          key={code}
          type="button"
          onClick={() => handleLocaleChange(code)}
          aria-pressed={locale === code}
          lang={code}
          className={`h-8 rounded-full px-3 text-xs font-medium transition-colors duration-200 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2340E8] ${
            locale === code
              ? 'bg-white text-[#0B0B12] shadow-[0_1px_3px_rgba(11,11,18,0.18)]'
              : 'text-[#5E5E63] hover:text-[#0B0B12]'
          }`}
        >
          {code === 'fr' ? 'FR' : 'EN'}
        </button>
      ))}
    </div>
  );

  return (
    <div
      className={`min-h-screen overflow-x-clip bg-white text-[#0B0B12] ${
        playerOpen ? 'pb-48' : 'pb-24'
      }`}
    >
      {/* Floating glass bar: content scrolls underneath it */}
      <header className="sticky top-0 z-30 px-3 pt-3 sm:px-6">
        <div className="glass mx-auto flex max-w-[1120px] items-center justify-between gap-3 rounded-full py-1.5 pr-1.5 pl-5">
          <a
            href="#presentation"
            className="font-serif text-lg font-semibold tracking-tight whitespace-nowrap"
          >
            Joseph <span className="italic">Achard</span>
            <span className="text-[#2340E8]">.</span>
          </a>

          <nav
            aria-label={ui.navAriaLabel}
            className="hidden items-center gap-1 text-sm text-[#5E5E63] lg:flex"
          >
            {audioSections.map((sec) => (
              <a
                key={sec.id}
                href={`#${sec.id}`}
                className={`rounded-full px-3 py-1.5 transition-colors hover:text-[#0B0B12] ${
                  activeSectionId === sec.id ? 'text-[#2340E8]' : ''
                }`}
              >
                {sec.label}
              </a>
            ))}
          </nav>

          <div className="flex items-center gap-2">
            {languageSwitch}
            <button
              type="button"
              onClick={handleTogglePlay}
              aria-label={isPlaying ? ui.pauseShort : ui.listenCv}
              className="btn-primary inline-flex h-10 items-center gap-2 rounded-full px-3.5 text-xs font-medium sm:px-4 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2340E8] cursor-pointer"
            >
              {isLoadingAudio ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : isPlaying ? (
                <Pause className="h-3.5 w-3.5 fill-current" />
              ) : (
                <Play className="h-3.5 w-3.5 fill-current" />
              )}
              <span className="hidden sm:inline">
                {isPlaying ? ui.pauseShort : ui.listenCv}
              </span>
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-[1120px] px-5 sm:px-8">
        {/* HERO: the name, as on the printed CV, beside the CV's voice */}
        <section
          id="presentation"
          className="grid grid-cols-1 gap-12 pt-14 pb-16 sm:pt-20 lg:grid-cols-12 lg:gap-10 lg:pt-24 lg:pb-24"
        >
          <div className="lg:col-span-7">
            <h1 className="font-serif text-[clamp(4.25rem,12vw,8.5rem)] leading-[0.86] tracking-[-0.035em]">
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

            <p
              style={delay(450)}
              className="fade-up mt-9 max-w-[30ch] font-serif text-[1.375rem] font-light leading-[1.45] sm:text-[1.625rem]"
            >
              {profile.headlineLead}
            </p>

            <p
              style={delay(560)}
              className="fade-up mt-5 max-w-[46ch] text-[15px] leading-relaxed text-[#5E5E63]"
            >
              {profile.objective}
            </p>

            <div
              style={delay(680)}
              className="fade-up mt-9 flex flex-wrap items-center gap-3"
            >
              <button
                type="button"
                onClick={handleOpenLiveModal}
                className="btn-primary inline-flex h-12 items-center gap-2.5 rounded-full px-6 text-sm font-medium focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2340E8] cursor-pointer"
              >
                <Mic className="h-4 w-4" />
                <span>{ui.liveInterview}</span>
              </button>
              <a
                href={profile.pdfUrl}
                download="CV_Joseph_Achard.pdf"
                className="btn-glass inline-flex h-12 items-center gap-2 rounded-full px-5 text-sm font-medium focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2340E8]"
              >
                <Download className="h-4 w-4" />
                <span>{ui.downloadPdf}</span>
              </a>
            </div>
          </div>

          {/* The CV's voice: chapter list on glass, over a blue "sound" disc */}
          <div style={delay(400)} className="fade-up relative lg:col-span-5 lg:pt-4">
            <div
              aria-hidden="true"
              className={`sound-disc ${isPlaying ? 'is-playing' : ''}`}
            />
            <div className="glass relative rounded-[30px] p-5 sm:p-6">
              <div className="flex items-start justify-between gap-4 px-1">
                <div>
                  <h2 className="font-serif text-xl font-semibold">
                    {ui.vocalSummaryTitle}
                  </h2>
                  <p className="mt-1 text-[13px] text-[#5E5E63]">
                    {ui.vocalSummarySubtitle}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleTogglePlay}
                  aria-label={isPlaying ? ui.pauseReading : ui.listenCv}
                  className="btn-primary inline-flex h-12 w-12 shrink-0 items-center justify-center rounded-full focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2340E8] cursor-pointer"
                >
                  {isLoadingAudio ? (
                    <Loader2 className="h-5 w-5 animate-spin" />
                  ) : isPlaying ? (
                    <Pause className="h-5 w-5 fill-current" />
                  ) : (
                    <Play className="h-5 w-5 translate-x-[1px] fill-current" />
                  )}
                </button>
              </div>

              <ol className="mt-5 space-y-1">
                {audioSections.map((sec, idx) => {
                  const isCurrent = playerOpen && activeIndex === idx;
                  const isCurrentPlaying = isCurrent && isPlaying;
                  const isCurrentLoading = isCurrent && isLoadingAudio;
                  return (
                    <li key={sec.id}>
                      <button
                        type="button"
                        onClick={() => handleSectionListenClick(sec.id)}
                        aria-current={isCurrent ? 'true' : undefined}
                        className={`flex w-full items-center gap-3 rounded-2xl px-3 py-2.5 text-left transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-[#2340E8] ${
                          isCurrent
                            ? 'bg-white text-[#2340E8] shadow-[0_1px_3px_rgba(11,11,18,0.1)]'
                            : 'hover:bg-white/70'
                        }`}
                      >
                        <span className="w-4 text-xs tabular-nums text-[#919194]">
                          {idx + 1}
                        </span>
                        <span className="min-w-0 flex-1 truncate text-sm font-medium">
                          {sec.shortTitle}
                        </span>
                        <span className="flex w-10 shrink-0 justify-end text-xs tabular-nums text-[#5E5E63]">
                          {isCurrentLoading ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin text-[#2340E8]" />
                          ) : isCurrentPlaying ? (
                            <span className="flex h-3 items-end gap-[2px]" aria-hidden="true">
                              <span className="audio-bar-1 h-full w-[2px] origin-bottom bg-[#2340E8]" />
                              <span className="audio-bar-2 h-full w-[2px] origin-bottom bg-[#2340E8]" />
                              <span className="audio-bar-3 h-full w-[2px] origin-bottom bg-[#2340E8]" />
                            </span>
                          ) : (
                            sec.durationHint.replace('~', '')
                          )}
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ol>
            </div>
          </div>
        </section>

        {/* Contact pills: copy the e-mail, call, see where Joseph is based */}
        <div className="flex flex-wrap gap-2.5">
          <button
            type="button"
            onClick={() => handleCopy(profile.email, 'email')}
            title={ui.copyEmailAria}
            className="btn-glass inline-flex h-11 min-w-0 max-w-full items-center gap-2 rounded-full px-4 text-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2340E8] cursor-pointer"
          >
            {copiedField === 'email' ? (
              <Check className="h-4 w-4 shrink-0 text-[#2340E8]" />
            ) : (
              <Mail className="h-4 w-4 shrink-0 text-[#5E5E63]" />
            )}
            <span className="truncate">
              {copiedField === 'email' ? ui.copied : profile.email}
            </span>
          </button>
          <a
            href={`tel:${profile.phoneHref}`}
            className="btn-glass inline-flex h-11 items-center gap-2 rounded-full px-4 text-sm tabular-nums focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2340E8]"
          >
            <Phone className="h-4 w-4 shrink-0 text-[#5E5E63]" />
            <span>{profile.phone}</span>
          </a>
          <span className="glass inline-flex h-11 items-center gap-2 rounded-full px-4 text-sm text-[#37373D]">
            <MapPin className="h-4 w-4 shrink-0 text-[#5E5E63]" />
            <span>{profile.location}</span>
          </span>
        </div>

        {/* THE CV BODY: same two columns as the printed page */}
        <div className="grid grid-cols-1 lg:grid-cols-12 lg:gap-x-16">
          <div className="lg:col-span-7">
            <section id="experiences" className="pt-14 lg:pt-16">
              <SectionHeading
                title={ui.sectionExperiences}
                locale={locale}
                sectionId="experiences"
                activeSectionId={activeSectionId}
                isPlaying={isPlaying}
                isLoading={isLoadingAudio}
                onListen={handleSectionListenClick}
              />
              <ol className="mt-8 space-y-8">
                {experiences.map((exp) => (
                  <li
                    key={`${exp.period}-${exp.organization}`}
                    className="grid grid-cols-[5.5rem_1fr] gap-x-4 sm:grid-cols-[7rem_1fr]"
                  >
                    <p className="pt-[3px] text-sm font-semibold tabular-nums text-[#2340E8]">
                      {exp.period}
                    </p>
                    <div>
                      <h3 className="text-[17px] font-semibold">
                        {exp.organization}
                      </h3>
                      <p className="text-[15px] text-[#37373D]">
                        {exp.location ? `${exp.role}, ${exp.location}` : exp.role}
                      </p>
                      <p className="mt-2 max-w-[56ch] text-[15px] leading-relaxed text-[#5E5E63]">
                        {exp.summary}
                      </p>
                    </div>
                  </li>
                ))}
              </ol>
            </section>

            <section id="formation" className="pt-16 pb-4">
              <SectionHeading
                title={ui.sectionEducation}
                locale={locale}
                sectionId="formation"
                activeSectionId={activeSectionId}
                isPlaying={isPlaying}
                isLoading={isLoadingAudio}
                onListen={handleSectionListenClick}
              />
              <ol className="mt-8 space-y-6">
                {education.map((edu) => (
                  <li
                    key={`${edu.period}-${edu.school}`}
                    className="grid grid-cols-[5.5rem_1fr] gap-x-4 sm:grid-cols-[7rem_1fr]"
                  >
                    <p className="pt-[3px] text-sm font-semibold tabular-nums text-[#2340E8]">
                      {edu.period}
                    </p>
                    <div>
                      <h3 className="text-[17px] font-semibold">{edu.degree}</h3>
                      <p className="text-[15px] text-[#5E5E63]">
                        {edu.school}, {edu.location}
                      </p>
                    </div>
                  </li>
                ))}
              </ol>
            </section>
          </div>

          <aside className="space-y-14 pt-16 lg:col-span-5 lg:pl-4">
            <section id="logiciels">
              <SectionHeading
                title={ui.skillsHeading}
                locale={locale}
                sectionId="logiciels"
                activeSectionId={activeSectionId}
                isPlaying={isPlaying}
                isLoading={isLoadingAudio}
                onListen={handleSectionListenClick}
              />
              <ul className="mt-5 space-y-2 text-[15px] text-[#37373D]">
                {skillsList.map((skill) => (
                  <li key={skill}>{skill}</li>
                ))}
              </ul>
            </section>

            <section>
              <h2 className="font-serif text-[1.75rem] font-semibold tracking-tight sm:text-[2rem]">
                {ui.sectionSoftware}
              </h2>
              <ul className="mt-5 space-y-2 text-[15px] text-[#37373D]">
                {softwareTools.map((tool) => (
                  <li key={tool.name}>{tool.name}</li>
                ))}
              </ul>
            </section>

            <section>
              <h2 className="font-serif text-[1.75rem] font-semibold tracking-tight sm:text-[2rem]">
                {ui.languagesHeading}
              </h2>
              <dl className="mt-5 grid grid-cols-[auto_1fr] gap-x-6 gap-y-2 text-[15px]">
                {languagesList.map((lang) => (
                  <div key={lang.name} className="contents">
                    <dt className="text-[#37373D]">{lang.name}</dt>
                    <dd className="text-[#5E5E63]">{lang.level}</dd>
                  </div>
                ))}
              </dl>
            </section>
          </aside>
        </div>

        {/* CONTACT: the motto from the CV, then the ways to reach Joseph */}
        <section
          id="contact"
          className="pt-28 pb-24 lg:pt-36"
        >
          <div className="grid grid-cols-1 gap-10 lg:grid-cols-12">
            <div className="lg:col-span-7">
              <p className="font-serif text-[clamp(2rem,5vw,3.25rem)] leading-[1.1] font-light italic text-[#2340E8]">
                {profile.motto}
              </p>
              <p className="mt-6 max-w-[48ch] text-[15px] leading-relaxed text-[#37373D]">
                {ui.contactBody}
              </p>
            </div>

            <div className="lg:col-span-5 lg:pl-20">
              <SectionHeading
                title={ui.sectionContact}
                locale={locale}
                sectionId="contact"
                activeSectionId={activeSectionId}
                isPlaying={isPlaying}
                isLoading={isLoadingAudio}
                onListen={handleSectionListenClick}
              />
              <dl className="mt-6 space-y-4 text-[15px]">
                <div>
                  <dt className="text-[13px] text-[#5E5E63]">{ui.emailLabel}</dt>
                  <dd className="mt-0.5 flex items-center gap-2">
                    <a
                      href={`mailto:${profile.email}`}
                      className="font-medium transition-colors hover:text-[#2340E8]"
                    >
                      {profile.email}
                    </a>
                    <button
                      type="button"
                      onClick={() => handleCopy(profile.email, 'email')}
                      aria-label={ui.copyEmailAria}
                      className="inline-flex h-8 w-8 items-center justify-center rounded-full text-[#5E5E63] transition-colors hover:bg-[#0B0B12]/[0.05] hover:text-[#0B0B12] cursor-pointer"
                    >
                      {copiedField === 'email' ? (
                        <Check className="h-3.5 w-3.5 text-[#2340E8]" />
                      ) : (
                        <Copy className="h-3.5 w-3.5" />
                      )}
                    </button>
                  </dd>
                </div>
                <div>
                  <dt className="text-[13px] text-[#5E5E63]">{ui.phoneLabel}</dt>
                  <dd className="mt-0.5 flex items-center gap-2">
                    <a
                      href={`tel:${profile.phoneHref}`}
                      className="font-medium tabular-nums transition-colors hover:text-[#2340E8]"
                    >
                      {profile.phone}
                    </a>
                    <button
                      type="button"
                      onClick={() => handleCopy(profile.phone, 'phone')}
                      aria-label={ui.copyPhoneAria}
                      className="inline-flex h-8 w-8 items-center justify-center rounded-full text-[#5E5E63] transition-colors hover:bg-[#0B0B12]/[0.05] hover:text-[#0B0B12] cursor-pointer"
                    >
                      {copiedField === 'phone' ? (
                        <Check className="h-3.5 w-3.5 text-[#2340E8]" />
                      ) : (
                        <Copy className="h-3.5 w-3.5" />
                      )}
                    </button>
                  </dd>
                </div>
              </dl>

              <div className="mt-8 flex flex-wrap gap-3">
                <a
                  href={`mailto:${profile.email}`}
                  className="btn-primary inline-flex h-11 items-center gap-2 rounded-full px-5 text-sm font-medium focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2340E8]"
                >
                  <Mail className="h-4 w-4" />
                  <span>{ui.sendEmail}</span>
                </a>
                <button
                  type="button"
                  onClick={handleOpenLiveModal}
                  className="btn-glass inline-flex h-11 items-center gap-2 rounded-full px-5 text-sm font-medium focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2340E8] cursor-pointer"
                >
                  <Mic className="h-4 w-4" />
                  <span>{ui.askOutLoud}</span>
                </button>
              </div>
            </div>
          </div>
        </section>
      </main>

      <footer>
        <div className="mx-auto flex max-w-[1120px] flex-wrap items-center justify-between gap-4 px-5 py-8 text-[13px] text-[#5E5E63] sm:px-8">
          <p>{ui.footerCopyright}</p>
          <a href="#presentation" className="transition-colors hover:text-[#0B0B12]">
            {ui.backToTop}
          </a>
        </div>
      </footer>

      {/* Floating "ask me" button: always within reach, lifted above the audio player */}
      {!liveModalOpen && (
        <div
          className={`fixed right-3 z-30 transition-[bottom] duration-500 ease-[cubic-bezier(0.16,1,0.3,1)] sm:right-6 ${
            playerOpen ? 'bottom-[98px] sm:bottom-[112px]' : 'bottom-4 sm:bottom-6'
          }`}
        >
          <div className="animate-glass-in mic-ping rounded-full">
            <button
              type="button"
              onClick={handleOpenLiveModal}
              className="btn-primary inline-flex h-14 cursor-pointer items-center gap-2.5 rounded-full pl-2 pr-5 text-[15px] font-semibold focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#2340E8]"
            >
              <span className="grid h-10 w-10 place-items-center rounded-full bg-white/20 ring-1 ring-white/30">
                <Mic className="h-[18px] w-[18px]" aria-hidden="true" />
              </span>
              {ui.floatingAsk}
            </button>
          </div>
        </div>
      )}

      <AudioPlayerBar
        locale={locale}
        isOpen={playerOpen}
        sections={audioSections}
        currentIndex={activeIndex}
        isPlaying={isPlaying}
        isLoading={isLoadingAudio}
        currentTime={currentTime}
        duration={duration}
        audio={audioRef.current}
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

      <LiveInterviewModal
        locale={locale}
        isOpen={liveModalOpen}
        onClose={() => setLiveModalOpen(false)}
      />
    </div>
  );
}

interface SectionHeadingProps {
  title: string;
  locale: Locale;
  sectionId: SectionId;
  activeSectionId: SectionId | null;
  isPlaying: boolean;
  isLoading: boolean;
  onListen: (id: SectionId) => void;
}

/** Section title with a small "listen" control that plays that part of the CV */
function SectionHeading({
  title,
  locale,
  sectionId,
  activeSectionId,
  isPlaying,
  isLoading,
  onListen,
}: SectionHeadingProps) {
  const ui = UI_COPY[locale];
  const isCurrent = activeSectionId === sectionId;
  const isCurrentPlaying = isCurrent && isPlaying;
  const isCurrentLoading = isCurrent && isLoading;

  return (
    <div className="flex items-center justify-between gap-4">
      <h2 className="font-serif text-[1.75rem] font-semibold tracking-tight sm:text-[2rem]">
        {title}
      </h2>
      <button
        type="button"
        onClick={() => onListen(sectionId)}
        className={`inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full px-3.5 text-xs font-medium focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2340E8] cursor-pointer ${
          isCurrent ? 'btn-primary' : 'btn-glass'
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
    </div>
  );
}

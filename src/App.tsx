import { useCallback, useEffect, useRef, useState } from 'react';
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
  AUDIO_SECTIONS,
  CV_PROFILE,
  EDUCATION,
  EXPERIENCES,
  LANGUAGES_LIST,
  SKILLS_LIST,
  SOFTWARE_TOOLS,
  type SectionId,
} from './data/cvData';
import { AudioPlayerBar } from './components/AudioPlayerBar';
import { LiveInterviewModal } from './components/LiveInterviewModal';

const PLAYBACK_RATES = [1, 1.15, 1.25] as const;

export default function App() {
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
  const blobCacheRef = useRef<Map<SectionId, string>>(new Map());
  const inFlightCacheRef = useRef<Map<SectionId, Promise<string>>>(new Map());
  const requestVersionRef = useRef(0);
  const activeIndexRef = useRef(0);
  const rateRef = useRef<number>(PLAYBACK_RATES[0]);

  const playbackRate = PLAYBACK_RATES[rateIndex];

  useEffect(() => {
    activeIndexRef.current = activeIndex;
  }, [activeIndex]);

  useEffect(() => {
    rateRef.current = playbackRate;
    if (audioRef.current) {
      audioRef.current.playbackRate = playbackRate;
    }
  }, [playbackRate]);

  // Fetch or reuse cached WAV blob URL from /api/tts (gemini-3.8-flash-tts)
  const fetchSectionAudioUrl = useCallback(
    async (index: number): Promise<string> => {
      const section = AUDIO_SECTIONS[index];
      const existing = blobCacheRef.current.get(section.id);
      if (existing) return existing;

      const inFlight = inFlightCacheRef.current.get(section.id);
      if (inFlight) return inFlight;

      const promise = (async () => {
        const res = await fetch('/api/tts', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            sectionId: section.id,
            text: section.speechText,
            voiceName: 'Puck',
          }),
        });

        if (!res.ok) {
          let errMsg = `Erreur serveur (${res.status}) lors de la génération audio.`;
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
        blobCacheRef.current.set(section.id, url);
        return url;
      })();

      inFlightCacheRef.current.set(section.id, promise);
      try {
        return await promise;
      } finally {
        inFlightCacheRef.current.delete(section.id);
      }
    },
    []
  );

  // Quietly prefetch the next chapter so "Section suivante" and auto-advance are instant
  const prefetchSection = useCallback(
    (index: number) => {
      if (index < 0 || index >= AUDIO_SECTIONS.length) return;
      const section = AUDIO_SECTIONS[index];
      if (
        blobCacheRef.current.has(section.id) ||
        inFlightCacheRef.current.has(section.id)
      ) {
        return;
      }
      fetchSectionAudioUrl(index).catch(() => {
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
    async (index: number, shouldScroll = true) => {
      if (index < 0 || index >= AUDIO_SECTIONS.length) return;

      const version = ++requestVersionRef.current;
      const section = AUDIO_SECTIONS[index];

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
        const audioUrl = await fetchSectionAudioUrl(index);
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

        // Prefetch upcoming chapter
        prefetchSection(index + 1);
      } catch (err) {
        if (requestVersionRef.current !== version) return;
        setIsLoadingAudio(false);
        setIsPlaying(false);
        setAudioError(
          err instanceof Error
            ? err.message
            : 'Impossible de lire cette section audio.'
        );
      }
    },
    [fetchSectionAudioUrl, prefetchSection, scrollToSection]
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
      const idx = AUDIO_SECTIONS.findIndex((s) => s.id === sectionId);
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
    if (activeIndexRef.current < AUDIO_SECTIONS.length - 1) {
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
    // Pause TTS player so audio streams never overlap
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
      if (next < AUDIO_SECTIONS.length) {
        void playSectionByIndex(next, true);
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
    ? AUDIO_SECTIONS[activeIndex]?.id ?? null
    : null;

  return (
    <div className={`min-h-screen bg-[#FAF9F6] text-[#141413] ${playerOpen ? 'pb-24' : ''}`}>
      {/* Top Bar Contract: strictly 3 zones separated by gap-8 */}
      <header className="sticky top-0 z-30 border-b border-[#E4E2DC] bg-[#FAF9F6]/92 backdrop-blur-md">
        <div className="mx-auto flex max-w-[1200px] items-center justify-between gap-8 px-6 py-4">
          {/* Zone 1: Single text element wordmark */}
          <a
            href="#presentation"
            className="font-serif text-xl font-semibold tracking-tight text-[#141413] whitespace-nowrap shrink-0"
          >
            Joseph <span className="italic">Achard</span>
            <span className="text-[#2342B8]">.</span>
          </a>

          {/* Zone 2: 5 concise single-line navigation links */}
          <nav
            aria-label="Navigation principale"
            className="hidden md:flex items-center gap-7 text-sm font-medium text-[#5C5B57]"
          >
            {AUDIO_SECTIONS.map((sec) => {
              const isReadingThis = activeSectionId === sec.id;
              return (
                <a
                  key={sec.id}
                  href={`#${sec.id}`}
                  className={`relative py-1 transition-colors hover:text-[#141413] whitespace-nowrap shrink-0 ${
                    isReadingThis ? 'text-[#2342B8]' : ''
                  }`}
                >
                  {sec.label}
                  {isReadingThis && (
                    <span
                      aria-hidden="true"
                      className="absolute inset-x-0 -bottom-0.5 h-[1.5px] bg-[#2342B8]"
                    />
                  )}
                </a>
              );
            })}
          </nav>

          {/* Zone 3: 1 primary CTA button */}
          <button
            type="button"
            onClick={handleTogglePlay}
            className="inline-flex h-10 items-center gap-2 bg-[#2342B8] px-4 text-xs font-medium text-white transition-colors hover:bg-[#1A318C] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2342B8] whitespace-nowrap shrink-0 cursor-pointer"
          >
            {isLoadingAudio ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : isPlaying ? (
              <Pause className="h-3.5 w-3.5 fill-current" />
            ) : (
              <Play className="h-3.5 w-3.5 fill-current" />
            )}
            <span>{isPlaying ? 'Mettre en pause' : 'Écouter mon CV'}</span>
          </button>
        </div>
      </header>

      <main className="mx-auto max-w-[1200px] px-6">
        {/* Editorial Masthead Bar (echoing Joseph's print CV) */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b-[1.5px] border-[#141413] pt-8 pb-3 text-xs font-medium tracking-[0.14em] text-[#5C5B57]">
          <span className="text-[#141413]">Curriculum Vitae</span>
          <span className="font-mono text-[#2342B8]">{CV_PROFILE.edition}</span>
          <span>{CV_PROFILE.domain}</span>
        </div>

        {/* SECTION 01: PRÉSENTATION (HERO SPLIT) */}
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
                <div className="flex items-center gap-2.5 text-xs text-[#5C5B57]">
                  <span className="font-mono text-[#2342B8]">01</span>
                  <span aria-hidden="true">·</span>
                  <span>Présentation</span>
                  <span aria-hidden="true">·</span>
                  <span>Master 1 EFAP Paris</span>
                </div>

                <h1 className="mt-4 font-serif text-[clamp(3.25rem,6vw,5.25rem)] leading-[0.96] tracking-tight text-[#141413]">
                  <span className="block font-normal">{CV_PROFILE.firstName}</span>
                  <span className="block italic font-semibold">
                    {CV_PROFILE.lastName}
                    <span className="not-italic text-[#2342B8]">.</span>
                  </span>
                </h1>

                <p className="mt-7 max-w-[36ch] font-serif text-xl leading-[1.55] text-[#2A2927] sm:text-2xl">
                  {CV_PROFILE.headlineLead}
                </p>

                <p className="mt-5 max-w-[54ch] text-sm leading-relaxed text-[#5C5B57] sm:text-base">
                  {CV_PROFILE.objective}
                </p>
              </div>

              {/* Vocal CTAs */}
              <div className="mt-9 flex flex-wrap items-center gap-3.5">
                <button
                  type="button"
                  onClick={handleTogglePlay}
                  className="inline-flex h-12 items-center gap-2.5 bg-[#2342B8] px-6 text-sm font-medium text-white transition-colors hover:bg-[#1A318C] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2342B8] whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {isLoadingAudio ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : isPlaying ? (
                    <Pause className="h-4 w-4 fill-current" />
                  ) : (
                    <Play className="h-4 w-4 fill-current" />
                  )}
                  <span>
                    {isPlaying
                      ? 'Mettre la lecture en pause'
                      : 'Écouter mon CV'}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={handleOpenLiveModal}
                  className="inline-flex h-12 items-center gap-2.5 border border-[#141413] bg-white px-5 text-sm font-medium text-[#141413] transition-colors hover:bg-[#141413] hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2342B8] whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Mic className="h-4 w-4" />
                  <span>Entretien vocal en direct</span>
                </button>
              </div>
            </div>

            {/* Right Column: Editorial Audio Chapter Studio Console */}
            <div className="lg:col-span-5">
              <div className="flex h-full flex-col justify-between border border-[#E4E2DC] bg-white p-6 sm:p-7">
                <div>
                  <div className="flex items-baseline justify-between border-b border-[#E4E2DC] pb-4">
                    <div>
                      <h2 className="font-serif text-lg font-semibold text-[#141413]">
                        Sommaire vocal
                      </h2>
                      <p className="mt-0.5 text-xs text-[#5C5B57]">
                        Lecture française par section · Voix naturelle
                      </p>
                    </div>
                    <span className="font-mono text-xs tabular-nums text-[#5C5B57]">
                      5 chapitres
                    </span>
                  </div>

                  {/* Interactive 5-section tracklist */}
                  <ol className="mt-2 divide-y divide-[#ECEAE3]">
                    {AUDIO_SECTIONS.map((sec, idx) => {
                      const isCurrent = playerOpen && activeIndex === idx;
                      const isCurrentPlaying = isCurrent && isPlaying;
                      const isCurrentLoading = isCurrent && isLoadingAudio;

                      return (
                        <li key={sec.id}>
                          <button
                            type="button"
                            onClick={() => handleSectionListenClick(sec.id)}
                            className={`group flex w-full items-center justify-between gap-4 py-3.5 text-left transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2342B8] cursor-pointer ${
                              isCurrent ? 'text-[#2342B8]' : 'text-[#141413] hover:text-[#2342B8]'
                            }`}
                          >
                            <div className="flex min-w-0 items-center gap-3.5">
                              <span
                                className={`font-mono text-xs tabular-nums ${
                                  isCurrent ? 'text-[#2342B8] font-medium' : 'text-[#5C5B57]'
                                }`}
                              >
                                {sec.index}
                              </span>
                              <span className="truncate text-sm font-medium">
                                {sec.shortTitle}
                              </span>
                            </div>

                            <div className="flex shrink-0 items-center gap-3">
                              <span className="font-mono text-xs tabular-nums text-[#5C5B57]">
                                {sec.durationHint}
                              </span>
                              <span
                                className={`flex h-7 w-7 items-center justify-center border transition-colors ${
                                  isCurrent
                                    ? 'border-[#2342B8] bg-[#2342B8] text-white'
                                    : 'border-[#E4E2DC] bg-[#FAF9F6] text-[#141413] group-hover:border-[#2342B8] group-hover:text-[#2342B8]'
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
                <div className="mt-6 flex items-center justify-between gap-4 border-t border-[#E4E2DC] pt-4 text-xs">
                  <span className="text-[#5C5B57]">Version imprimable</span>
                  <a
                    href={CV_PROFILE.pdfUrl}
                    download="CV_Joseph_Achard.pdf"
                    className="inline-flex items-center gap-1.5 font-medium text-[#141413] transition-colors hover:text-[#2342B8] whitespace-nowrap shrink-0"
                  >
                    <Download className="h-3.5 w-3.5" />
                    Télécharger le CV (PDF)
                  </a>
                </div>
              </div>
            </div>
          </div>

          {/* Full-width Editorial Coordinates Strip (below the Hero split) */}
          <div className="mt-12 grid grid-cols-1 gap-4 border-y-[1.5px] border-[#141413] py-4 text-sm sm:grid-cols-2 lg:grid-cols-4">
            <button
              type="button"
              onClick={() => handleCopy(CV_PROFILE.email, 'email')}
              className="flex items-center gap-2 text-left text-[#141413] transition-colors hover:text-[#2342B8] cursor-pointer"
              title="Copier l'adresse e-mail"
            >
              <Mail className="h-4 w-4 shrink-0 text-[#5C5B57]" />
              <span className="truncate">{CV_PROFILE.email}</span>
              {copiedField === 'email' && (
                <span className="font-mono text-xs text-[#2342B8] shrink-0">
                  Copié
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => handleCopy(CV_PROFILE.phone, 'phone')}
              className="flex items-center gap-2 text-left font-mono text-[13px] tabular-nums text-[#141413] transition-colors hover:text-[#2342B8] cursor-pointer"
              title="Copier le numéro de téléphone"
            >
              <Phone className="h-4 w-4 shrink-0 text-[#5C5B57]" />
              <span>{CV_PROFILE.phone}</span>
              {copiedField === 'phone' && (
                <span className="font-sans text-xs text-[#2342B8]">Copié</span>
              )}
            </button>

            <div className="flex items-center gap-2 text-[#5C5B57]">
              <span className="font-medium text-[#141413]">
                {CV_PROFILE.location}
              </span>
              <span aria-hidden="true">·</span>
              <span>France</span>
            </div>

            <div className="flex items-center lg:justify-end">
              <a
                href={CV_PROFILE.pdfUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 font-medium text-[#2342B8] transition-colors hover:text-[#1A318C] whitespace-nowrap shrink-0"
              >
                <span>Ouvrir le PDF original</span>
                <ArrowUpRight className="h-4 w-4" />
              </a>
            </div>
          </div>
        </section>

        {/* SECTION 02: EXPÉRIENCES */}
        <section
          id="experiences"
          className="border-b border-[#E4E2DC] py-16 lg:py-20"
        >
          <div className="flex flex-wrap items-end justify-between gap-4 pb-10">
            <div>
              <p className="font-mono text-xs text-[#2342B8]">02</p>
              <h2 className="mt-1.5 font-serif text-3xl font-semibold tracking-tight text-[#141413] sm:text-4xl">
                Expériences
              </h2>
            </div>

            <SectionAudioButton
              sectionId="experiences"
              activeSectionId={activeSectionId}
              isPlaying={isPlaying}
              isLoading={isLoadingAudio}
              onClick={handleSectionListenClick}
            />
          </div>

          <div
            className={`divide-y divide-[#E4E2DC] border-t border-[#E4E2DC] transition-colors ${
              activeSectionId === 'experiences'
                ? 'bg-white px-6 -mx-6 border border-[#2342B8]/30'
                : ''
            }`}
          >
            {EXPERIENCES.map((exp) => (
              <article
                key={`${exp.period}-${exp.organization}`}
                className="grid grid-cols-1 gap-4 py-8 md:grid-cols-12 md:gap-8"
              >
                <div className="md:col-span-3">
                  <p className="font-mono text-sm font-medium tabular-nums text-[#2342B8]">
                    {exp.period}
                  </p>
                  {exp.location && (
                    <p className="mt-1 text-xs text-[#5C5B57]">{exp.location}</p>
                  )}
                </div>

                <div className="md:col-span-9">
                  <h3 className="text-lg font-semibold text-[#141413] sm:text-xl">
                    {exp.organization}
                    <span className="mx-2 font-normal text-[#8A8882]">—</span>
                    <span className="font-medium text-[#2A2927]">
                      {exp.role}
                    </span>
                  </h3>
                  <p className="mt-2.5 max-w-[65ch] text-base leading-relaxed text-[#2A2927]">
                    {exp.summary}
                  </p>
                  <ul className="mt-3.5 space-y-1.5 text-sm text-[#5C5B57]">
                    {exp.highlights.map((item) => (
                      <li key={item} className="flex items-baseline gap-2.5">
                        <span
                          aria-hidden="true"
                          className="text-[#2342B8] select-none"
                        >
                          –
                        </span>
                        <span>{item}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              </article>
            ))}
          </div>
        </section>

        {/* SECTION 03: FORMATION + SAVOIR-FAIRE & LANGUES (Editorial 2-column spread) */}
        <section
          id="formation"
          className="border-b border-[#E4E2DC] py-16 lg:py-20"
        >
          <div className="flex flex-wrap items-end justify-between gap-4 pb-10">
            <div>
              <p className="font-mono text-xs text-[#2342B8]">03</p>
              <h2 className="mt-1.5 font-serif text-3xl font-semibold tracking-tight text-[#141413] sm:text-4xl">
                Formation & savoir-faire
              </h2>
            </div>

            <SectionAudioButton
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
                ? 'bg-white p-6 -mx-6 border border-[#2342B8]/30'
                : ''
            }`}
          >
            {/* Left 7 columns: Formation */}
            <div className="lg:col-span-7">
              <div className="divide-y divide-[#E4E2DC] border-t border-[#E4E2DC]">
                {EDUCATION.map((edu) => (
                  <article
                    key={`${edu.period}-${edu.school}`}
                    className="grid grid-cols-1 gap-3 py-7 sm:grid-cols-12 sm:gap-6"
                  >
                    <div className="sm:col-span-3">
                      <p className="font-mono text-sm font-medium tabular-nums text-[#2342B8]">
                        {edu.period}
                      </p>
                    </div>
                    <div className="sm:col-span-9">
                      <h3 className="text-lg font-semibold text-[#141413]">
                        {edu.degree}
                      </h3>
                      <p className="mt-1 text-sm text-[#5C5B57]">
                        <span className="font-medium text-[#141413]">
                          {edu.school}
                        </span>
                        <span aria-hidden="true" className="mx-1.5">
                          ·
                        </span>
                        <span>{edu.location}</span>
                      </p>
                      <p className="mt-2.5 text-sm leading-relaxed text-[#5C5B57]">
                        {edu.detail}
                      </p>
                    </div>
                  </article>
                ))}
              </div>
            </div>

            {/* Right 5 columns: Savoir-faire & Langues separated by vertical editorial hairline */}
            <div className="space-y-10 border-t border-[#E4E2DC] pt-8 lg:col-span-5 lg:border-t-0 lg:border-l lg:pl-10 lg:pt-0">
              <div>
                <h3 className="font-serif text-xl font-semibold text-[#141413]">
                  Savoir-faire
                </h3>
                <ul className="mt-4 divide-y divide-[#ECEAE3] border-y border-[#ECEAE3]">
                  {SKILLS_LIST.map((skill) => (
                    <li
                      key={skill}
                      className="py-3 text-sm font-medium text-[#2A2927]"
                    >
                      {skill}
                    </li>
                  ))}
                </ul>
              </div>

              <div>
                <h3 className="font-serif text-xl font-semibold text-[#141413]">
                  Langues
                </h3>
                <dl className="mt-4 space-y-3">
                  {LANGUAGES_LIST.map((lang) => (
                    <div
                      key={lang.name}
                      className="flex items-baseline justify-between gap-4 border-b border-[#ECEAE3] pb-2.5 text-sm"
                    >
                      <dt className="font-medium text-[#141413]">
                        {lang.name}
                      </dt>
                      <dd className="text-right text-[#5C5B57]">
                        {lang.level}
                      </dd>
                    </div>
                  ))}
                </dl>
              </div>
            </div>
          </div>
        </section>

        {/* SECTION 04: LOGICIELS (Adobe Creative Cloud) */}
        <section
          id="logiciels"
          className="border-b border-[#E4E2DC] py-16 lg:py-20"
        >
          <div className="flex flex-wrap items-end justify-between gap-4 pb-10">
            <div>
              <p className="font-mono text-xs text-[#2342B8]">04</p>
              <h2 className="mt-1.5 font-serif text-3xl font-semibold tracking-tight text-[#141413] sm:text-4xl">
                Logiciels
              </h2>
              <p className="mt-2 text-sm text-[#5C5B57]">
                Suite Adobe Creative Cloud · Identité visuelle, édition print,
                montage vidéo et motion design.
              </p>
            </div>

            <SectionAudioButton
              sectionId="logiciels"
              activeSectionId={activeSectionId}
              isPlaying={isPlaying}
              isLoading={isLoadingAudio}
              onClick={handleSectionListenClick}
            />
          </div>

          <div
            className={`grid grid-cols-1 border-t border-l border-[#E4E2DC] sm:grid-cols-2 lg:grid-cols-5 ${
              activeSectionId === 'logiciels' ? 'ring-1 ring-[#2342B8]/40' : ''
            }`}
          >
            {SOFTWARE_TOOLS.map((tool) => (
              <article
                key={tool.name}
                className="flex flex-col justify-between border-r border-b border-[#E4E2DC] bg-white p-6 transition-colors hover:bg-[#F7F6F2]"
              >
                <div>
                  <div className="flex items-center justify-between gap-3">
                    <span
                      aria-hidden="true"
                      className="inline-flex h-11 w-11 items-center justify-center border border-[#141413] bg-[#FAF9F6] font-serif text-lg font-semibold tracking-tight text-[#141413]"
                    >
                      {tool.code}
                    </span>
                    <span className="font-mono text-[11px] text-[#2342B8]">
                      Adobe
                    </span>
                  </div>

                  <h3 className="mt-5 text-base font-semibold text-[#141413]">
                    {tool.name}
                  </h3>
                  <p className="mt-0.5 text-xs text-[#5C5B57]">
                    {tool.category}
                  </p>

                  <p className="mt-4 text-sm leading-relaxed text-[#2A2927]">
                    {tool.description}
                  </p>
                </div>

                <p className="mt-6 border-t border-[#ECEAE3] pt-3 text-xs text-[#5C5B57]">
                  {tool.application}
                </p>
              </article>
            ))}
          </div>
        </section>

        {/* SECTION 05: CONTACT */}
        <section id="contact" className="py-16 lg:py-20">
          <div className="flex flex-wrap items-end justify-between gap-4 pb-10">
            <div>
              <p className="font-mono text-xs text-[#2342B8]">05</p>
              <h2 className="mt-1.5 font-serif text-3xl font-semibold tracking-tight text-[#141413] sm:text-4xl">
                Contact
              </h2>
            </div>

            <SectionAudioButton
              sectionId="contact"
              activeSectionId={activeSectionId}
              isPlaying={isPlaying}
              isLoading={isLoadingAudio}
              onClick={handleSectionListenClick}
            />
          </div>

          <div
            className={`grid grid-cols-1 gap-10 border bg-white p-8 sm:p-10 lg:grid-cols-12 lg:items-center ${
              activeSectionId === 'contact'
                ? 'border-[#2342B8]/50'
                : 'border-[#E4E2DC]'
            }`}
          >
            <div className="lg:col-span-7">
              <p className="font-serif text-2xl italic text-[#2342B8] sm:text-3xl">
                {CV_PROFILE.motto}
              </p>
              <p className="mt-4 max-w-[54ch] text-base leading-relaxed text-[#2A2927]">
                Disponible pour échanger autour d’une alternance ou d’un stage
                en communication et marketing à Paris. N’hésitez pas à m’écrire,
                m’appeler ou poser directement vos questions lors d’un entretien
                vocal en direct.
              </p>

              <div className="mt-7 flex flex-wrap items-center gap-3">
                <a
                  href={`mailto:${CV_PROFILE.email}`}
                  className="inline-flex h-11 items-center gap-2 bg-[#2342B8] px-5 text-sm font-medium text-white transition-colors hover:bg-[#1A318C] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2342B8] whitespace-nowrap shrink-0"
                >
                  <Mail className="h-4 w-4" />
                  <span>Envoyer un e-mail</span>
                </a>

                <button
                  type="button"
                  onClick={handleOpenLiveModal}
                  className="inline-flex h-11 items-center gap-2 border border-[#141413] bg-white px-5 text-sm font-medium text-[#141413] transition-colors hover:bg-[#141413] hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2342B8] whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Mic className="h-4 w-4" />
                  <span>Poser une question à l’oral</span>
                </button>
              </div>
            </div>

            <div className="space-y-4 border-t border-[#E4E2DC] pt-6 lg:col-span-5 lg:border-t-0 lg:border-l lg:pt-0 lg:pl-10">
              <div className="flex items-center justify-between gap-3 border-b border-[#ECEAE3] pb-4">
                <div className="min-w-0">
                  <p className="text-xs text-[#5C5B57]">E-mail</p>
                  <a
                    href={`mailto:${CV_PROFILE.email}`}
                    className="mt-0.5 block truncate text-sm font-medium text-[#141413] hover:text-[#2342B8]"
                  >
                    {CV_PROFILE.email}
                  </a>
                </div>
                <button
                  type="button"
                  onClick={() => handleCopy(CV_PROFILE.email, 'email')}
                  aria-label="Copier l'e-mail"
                  className="inline-flex h-10 w-10 shrink-0 items-center justify-center border border-[#E4E2DC] text-[#5C5B57] transition-colors hover:border-[#141413] hover:text-[#141413] cursor-pointer"
                >
                  {copiedField === 'email' ? (
                    <Check className="h-4 w-4 text-[#2342B8]" />
                  ) : (
                    <Copy className="h-4 w-4" />
                  )}
                </button>
              </div>

              <div className="flex items-center justify-between gap-3 border-b border-[#ECEAE3] pb-4">
                <div>
                  <p className="text-xs text-[#5C5B57]">Téléphone</p>
                  <a
                    href={`tel:${CV_PROFILE.phoneHref}`}
                    className="mt-0.5 block font-mono text-sm font-medium tabular-nums text-[#141413] hover:text-[#2342B8]"
                  >
                    {CV_PROFILE.phone}
                  </a>
                </div>
                <button
                  type="button"
                  onClick={() => handleCopy(CV_PROFILE.phone, 'phone')}
                  aria-label="Copier le numéro de téléphone"
                  className="inline-flex h-10 w-10 shrink-0 items-center justify-center border border-[#E4E2DC] text-[#5C5B57] transition-colors hover:border-[#141413] hover:text-[#141413] cursor-pointer"
                >
                  {copiedField === 'phone' ? (
                    <Check className="h-4 w-4 text-[#2342B8]" />
                  ) : (
                    <Copy className="h-4 w-4" />
                  )}
                </button>
              </div>

              <div className="flex items-center justify-between gap-3 pt-1">
                <div>
                  <p className="text-xs text-[#5C5B57]">Localisation</p>
                  <p className="mt-0.5 text-sm font-medium text-[#141413]">
                    {CV_PROFILE.location} · Mobilité Île-de-France
                  </p>
                </div>
                <a
                  href={CV_PROFILE.pdfUrl}
                  download="CV_Joseph_Achard.pdf"
                  className="inline-flex h-10 items-center gap-1.5 border border-[#E4E2DC] px-3 text-xs font-medium text-[#141413] transition-colors hover:border-[#141413] whitespace-nowrap shrink-0"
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
      <footer className="border-t border-[#E4E2DC] bg-[#FAF9F6]">
        <div className="mx-auto flex max-w-[1200px] flex-wrap items-center justify-between gap-4 px-6 py-8 text-xs text-[#5C5B57]">
          <p>
            © 2026 Joseph Achard · Master 1 Communication, EFAP Paris
          </p>
          <a
            href="#presentation"
            className="font-medium text-[#141413] transition-colors hover:text-[#2342B8]"
          >
            Haut de page
          </a>
        </div>
      </footer>

      {/* Docked Audio Player Bar (gemini-3.8-flash-tts) */}
      <AudioPlayerBar
        isOpen={playerOpen}
        sections={AUDIO_SECTIONS}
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
        isOpen={liveModalOpen}
        onClose={() => setLiveModalOpen(false)}
      />
    </div>
  );
}

interface SectionAudioButtonProps {
  sectionId: SectionId;
  activeSectionId: SectionId | null;
  isPlaying: boolean;
  isLoading: boolean;
  onClick: (id: SectionId) => void;
}

function SectionAudioButton({
  sectionId,
  activeSectionId,
  isPlaying,
  isLoading,
  onClick,
}: SectionAudioButtonProps) {
  const isCurrent = activeSectionId === sectionId;
  const isCurrentPlaying = isCurrent && isPlaying;
  const isCurrentLoading = isCurrent && isLoading;

  return (
    <button
      type="button"
      onClick={() => onClick(sectionId)}
      className={`inline-flex h-10 items-center gap-2 border px-4 text-xs font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2342B8] whitespace-nowrap shrink-0 cursor-pointer ${
        isCurrent
          ? 'border-[#2342B8] bg-[#2342B8] text-white hover:bg-[#1A318C]'
          : 'border-[#DCDAD2] bg-white text-[#141413] hover:border-[#2342B8] hover:text-[#2342B8]'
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
          ? 'Chargement...'
          : isCurrentPlaying
            ? 'Mettre en pause'
            : 'Écouter cette section'}
      </span>
    </button>
  );
}

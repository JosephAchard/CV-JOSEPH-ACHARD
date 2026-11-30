import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  Loader2,
  Mic,
  MicOff,
  PhoneOff,
  Radio,
  Volume2,
  X,
} from 'lucide-react';
import type { LiveServerMessage, Session } from '@google/genai';
import { VOICE_API_BASE } from '../config';
import {
  LIVE_QUICK_QUESTIONS_BY_LOCALE,
  UI_COPY,
  type Locale,
} from '../data/cvData';

interface LiveInterviewModalProps {
  locale: Locale;
  isOpen: boolean;
  onClose: () => void;
}

type SessionStatus = 'idle' | 'connecting' | 'connected' | 'error';

interface TranscriptEntry {
  id: string;
  speaker: 'user' | 'assistant';
  text: string;
}

function downsampleTo16k(
  float32Data: Float32Array,
  sourceSampleRate: number
): Int16Array {
  if (sourceSampleRate === 16000) {
    const out = new Int16Array(float32Data.length);
    for (let i = 0; i < float32Data.length; i++) {
      const s = Math.max(-1, Math.min(1, float32Data[i]));
      out[i] = s < 0 ? s * 0x8000 : s * 0x7fff;
    }
    return out;
  }
  const ratio = sourceSampleRate / 16000;
  const newLength = Math.round(float32Data.length / ratio);
  const result = new Int16Array(newLength);
  let offsetResult = 0;
  let offsetBuffer = 0;
  while (offsetResult < result.length) {
    const nextOffsetBuffer = Math.round((offsetResult + 1) * ratio);
    let accum = 0;
    let count = 0;
    for (
      let i = offsetBuffer;
      i < nextOffsetBuffer && i < float32Data.length;
      i++
    ) {
      accum += float32Data[i];
      count++;
    }
    const sample = count > 0 ? accum / count : 0;
    const clamped = Math.max(-1, Math.min(1, sample));
    result[offsetResult] = clamped < 0 ? clamped * 0x8000 : clamped * 0x7fff;
    offsetResult++;
    offsetBuffer = nextOffsetBuffer;
  }
  return result;
}

function int16ToBase64(int16: Int16Array): string {
  const bytes = new Uint8Array(int16.buffer);
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

function base64PcmToFloat32(base64: string): Float32Array {
  const binary = atob(base64);
  const len = binary.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  const int16 = new Int16Array(
    bytes.buffer,
    bytes.byteOffset,
    Math.floor(bytes.byteLength / 2)
  );
  const float32 = new Float32Array(int16.length);
  for (let i = 0; i < int16.length; i++) {
    float32[i] = int16[i] / 32768;
  }
  return float32;
}

export function LiveInterviewModal({
  locale,
  isOpen,
  onClose,
}: LiveInterviewModalProps) {
  const [interviewLang, setInterviewLang] = useState<Locale>(locale);
  const [status, setStatus] = useState<SessionStatus>('idle');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isMuted, setIsMuted] = useState(false);
  const [isModelSpeaking, setIsModelSpeaking] = useState(false);
  const [micLevel, setMicLevel] = useState(0);
  const [transcripts, setTranscripts] = useState<TranscriptEntry[]>([]);

  const sessionRef = useRef<Session | null>(null);
  const sessionOpenRef = useRef<boolean>(false);
  // Incremented on every start/cleanup so late async results from an old attempt are ignored
  const attemptRef = useRef<number>(0);
  const inputCtxRef = useRef<AudioContext | null>(null);
  const outputCtxRef = useRef<AudioContext | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const processorRef = useRef<ScriptProcessorNode | null>(null);
  const sourceNodeRef = useRef<MediaStreamAudioSourceNode | null>(null);
  const nextStartTimeRef = useRef<number>(0);
  const activeSourcesRef = useRef<Set<AudioBufferSourceNode>>(new Set());
  const isMutedRef = useRef<boolean>(false);
  const transcriptEndRef = useRef<HTMLDivElement | null>(null);

  const copy = UI_COPY[interviewLang].live;
  const quickQuestions = LIVE_QUICK_QUESTIONS_BY_LOCALE[interviewLang];

  // Sync interview language with site language when opening
  useEffect(() => {
    if (isOpen) {
      setInterviewLang(locale);
    }
  }, [isOpen, locale]);

  useEffect(() => {
    isMutedRef.current = isMuted;
  }, [isMuted]);

  useEffect(() => {
    transcriptEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [transcripts]);

  const stopQueuedPlayback = useCallback(() => {
    for (const src of activeSourcesRef.current) {
      try {
        src.stop();
      } catch {
        // Already stopped
      }
    }
    activeSourcesRef.current.clear();
    if (outputCtxRef.current) {
      nextStartTimeRef.current = outputCtxRef.current.currentTime;
    } else {
      nextStartTimeRef.current = 0;
    }
    setIsModelSpeaking(false);
  }, []);

  const cleanupSession = useCallback(() => {
    stopQueuedPlayback();

    if (processorRef.current) {
      processorRef.current.onaudioprocess = null;
      try {
        processorRef.current.disconnect();
      } catch {
        // Ignore
      }
      processorRef.current = null;
    }
    if (sourceNodeRef.current) {
      try {
        sourceNodeRef.current.disconnect();
      } catch {
        // Ignore
      }
      sourceNodeRef.current = null;
    }
    if (streamRef.current) {
      for (const track of streamRef.current.getTracks()) {
        track.stop();
      }
      streamRef.current = null;
    }
    if (inputCtxRef.current) {
      inputCtxRef.current.close().catch(() => {});
      inputCtxRef.current = null;
    }
    if (outputCtxRef.current) {
      outputCtxRef.current.close().catch(() => {});
      outputCtxRef.current = null;
    }
    attemptRef.current += 1;
    sessionOpenRef.current = false;
    if (sessionRef.current) {
      const session = sessionRef.current;
      sessionRef.current = null;
      try {
        session.close();
      } catch {
        // Ignore close errors
      }
    }
    setMicLevel(0);
    setIsModelSpeaking(false);
  }, [stopQueuedPlayback]);

  const appendTranscript = useCallback(
    (speaker: 'user' | 'assistant', chunk: string) => {
      if (!chunk) return;
      setTranscripts((prev) => {
        const last = prev[prev.length - 1];
        if (last && last.speaker === speaker) {
          const updated = [...prev];
          updated[updated.length - 1] = {
            ...last,
            text: last.text + chunk,
          };
          return updated;
        }
        return [
          ...prev,
          {
            id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
            speaker,
            text: chunk.trimStart(),
          },
        ];
      });
    },
    []
  );

  const playPcmChunk = useCallback((base64Audio: string) => {
    const outCtx = outputCtxRef.current;
    if (!outCtx) return;

    if (outCtx.state === 'suspended') {
      outCtx.resume().catch(() => {});
    }

    const float32 = base64PcmToFloat32(base64Audio);
    if (float32.length === 0) return;

    const audioBuffer = outCtx.createBuffer(1, float32.length, 24000);
    audioBuffer.copyToChannel(new Float32Array(float32), 0);

    const source = outCtx.createBufferSource();
    source.buffer = audioBuffer;
    source.connect(outCtx.destination);

    const now = outCtx.currentTime;
    const startTime = Math.max(now + 0.02, nextStartTimeRef.current);
    source.start(startTime);
    nextStartTimeRef.current = startTime + audioBuffer.duration;

    activeSourcesRef.current.add(source);
    setIsModelSpeaking(true);

    source.onended = () => {
      activeSourcesRef.current.delete(source);
      if (activeSourcesRef.current.size === 0) {
        setIsModelSpeaking(false);
      }
    };
  }, []);

  const startConversation = useCallback(
    async (targetLang: Locale) => {
      const langCopy = UI_COPY[targetLang].live;
      cleanupSession();
      const attempt = attemptRef.current;
      const isCurrent = () => attemptRef.current === attempt;
      setErrorMessage(null);
      setStatus('connecting');
      setIsMuted(false);
      isMutedRef.current = false;

      try {
        const outputCtx = new AudioContext({ sampleRate: 24000 });
        outputCtxRef.current = outputCtx;
        nextStartTimeRef.current = outputCtx.currentTime;

        let micStream: MediaStream | null = null;
        try {
          micStream = await navigator.mediaDevices.getUserMedia({
            audio: {
              channelCount: 1,
              echoCancellation: true,
              noiseSuppression: true,
              autoGainControl: true,
            },
          });
          if (isCurrent()) streamRef.current = micStream;
        } catch {
          setIsMuted(true);
          isMutedRef.current = true;
          setErrorMessage(langCopy.micUnavailableWarning);
        }

        if (micStream && !isCurrent()) {
          for (const track of micStream.getTracks()) track.stop();
          return;
        }

        // 1. Ask the voice backend (Cloudflare Worker or local server) for a
        //    short-lived, single-use token. The real Gemini key never reaches the browser.
        let token: string;
        try {
          const res = await fetch(`${VOICE_API_BASE}/live-token`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ lang: targetLang }),
          });
          const payload = await res.json().catch(() => ({}));
          if (!res.ok || typeof payload?.token !== 'string') {
            throw new Error(payload?.error || langCopy.wsError);
          }
          token = payload.token;
        } catch (err) {
          throw new Error(
            err instanceof TypeError ? langCopy.wsError : (err as Error).message
          );
        }
        if (!isCurrent()) return;

        const startMicStreaming = () => {
          if (!micStream) return;
          const inputCtx = new AudioContext({ sampleRate: 16000 });
          inputCtxRef.current = inputCtx;
          const source = inputCtx.createMediaStreamSource(micStream);
          sourceNodeRef.current = source;
          const processor = inputCtx.createScriptProcessor(4096, 1, 1);
          processorRef.current = processor;

          processor.onaudioprocess = (e) => {
            const session = sessionRef.current;
            if (isMutedRef.current || !session || !sessionOpenRef.current) {
              setMicLevel(0);
              return;
            }
            const channelData = e.inputBuffer.getChannelData(0);
            let sum = 0;
            for (let i = 0; i < channelData.length; i++) {
              sum += channelData[i] * channelData[i];
            }
            const rms = Math.sqrt(sum / channelData.length);
            setMicLevel(Math.min(1, rms * 6));

            const pcm16 = downsampleTo16k(channelData, inputCtx.sampleRate);
            try {
              session.sendRealtimeInput({
                audio: {
                  data: int16ToBase64(pcm16),
                  mimeType: 'audio/pcm;rate=16000',
                },
              });
            } catch {
              // Session closing; ignore
            }
          };

          source.connect(processor);
          processor.connect(inputCtx.destination);
        };

        // 2. Connect directly to the Gemini Live API with the ephemeral token.
        //    Model, voice and CV instructions are locked inside the token.
        // Loaded on demand so the Gemini SDK doesn't slow down the first page load
        const { GoogleGenAI, Modality } = await import('@google/genai');
        if (!isCurrent()) return;
        const ai = new GoogleGenAI({
          apiKey: token,
          httpOptions: { apiVersion: 'v1alpha' },
        });

        const session = await ai.live.connect({
          model: 'gemini-3.8-live',
          config: {
            responseModalities: [Modality.AUDIO],
            inputAudioTranscription: {},
            outputAudioTranscription: {},
          },
          callbacks: {
            onmessage: (message: LiveServerMessage) => {
              if (!isCurrent()) return;
              const content = message.serverContent;
              if (!content) return;
              if (content.interrupted) {
                stopQueuedPlayback();
              }
              if (content.inputTranscription?.text) {
                appendTranscript('user', content.inputTranscription.text);
              }
              if (content.outputTranscription?.text) {
                appendTranscript('assistant', content.outputTranscription.text);
              }
              for (const part of content.modelTurn?.parts ?? []) {
                if (part.inlineData?.data) {
                  playPcmChunk(part.inlineData.data);
                }
              }
            },
            onerror: (event: ErrorEvent) => {
              if (!isCurrent()) return;
              console.error('[Live API Session Error]', event);
              setStatus('error');
              setErrorMessage(event?.message || langCopy.sessionError);
            },
            onclose: (event: CloseEvent) => {
              if (!isCurrent()) return;
              sessionOpenRef.current = false;
              if (event?.code && event.code !== 1000 && event.reason) {
                setStatus('error');
                setErrorMessage(event.reason);
              } else {
                setStatus((prev) => (prev === 'error' ? 'error' : 'idle'));
              }
            },
          },
        });

        if (!isCurrent()) {
          session.close();
          return;
        }

        sessionRef.current = session;
        sessionOpenRef.current = true;
        setStatus('connected');
        startMicStreaming();
      } catch (err) {
        if (!isCurrent()) return;
        cleanupSession();
        setStatus('error');
        setErrorMessage(
          err instanceof Error ? err.message : langCopy.startError
        );
      }
    },
    [appendTranscript, cleanupSession, playPcmChunk, stopQueuedPlayback]
  );

  const stopConversation = useCallback(() => {
    cleanupSession();
    setStatus('idle');
  }, [cleanupSession]);

  const handleInterviewLangChange = useCallback(
    (nextLang: Locale) => {
      if (nextLang === interviewLang) return;
      setInterviewLang(nextLang);
      // If a live session is active, seamlessly reconnect with the newly selected language instruction
      if (status === 'connected' || status === 'connecting') {
        void startConversation(nextLang);
      }
    },
    [interviewLang, startConversation, status]
  );

  const sendQuickQuestion = useCallback(
    (question: string) => {
      const session = sessionRef.current;
      if (session && sessionOpenRef.current) {
        stopQueuedPlayback();
        appendTranscript('user', question);
        session.sendRealtimeInput({ text: question });
      }
    },
    [appendTranscript, stopQueuedPlayback]
  );

  useEffect(() => {
    if (!isOpen) {
      cleanupSession();
      setStatus('idle');
      setErrorMessage(null);
      return;
    }
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen, onClose, cleanupSession]);

  useEffect(() => {
    return () => {
      cleanupSession();
    };
  }, [cleanupSession]);

  if (!isOpen) return null;

  const statusText =
    status === 'connecting'
      ? copy.statusConnecting
      : status === 'connected'
        ? isModelSpeaking
          ? copy.statusSpeaking
          : isMuted
            ? copy.statusMuted
            : copy.statusListening
        : status === 'error'
          ? copy.statusError
          : copy.statusReady;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="live-interview-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#141413]/55 p-4 backdrop-blur-xs"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="flex max-h-[88vh] w-full max-w-2xl flex-col border border-[#DCDAD2] bg-[#FAF9F6] shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between gap-4 border-b border-[#E4E2DC] px-6 py-4">
          <div>
            <p className="font-mono text-xs text-[#2342B8]">{copy.kicker}</p>
            <h2
              id="live-interview-title"
              className="font-serif text-xl font-semibold text-[#141413]"
            >
              {copy.title}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={copy.closeAria}
            className="inline-flex h-10 w-10 shrink-0 items-center justify-center text-[#5C5B57] transition-colors hover:bg-[#ECEAE3] hover:text-[#141413] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2342B8] cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Live Acoustic Stage */}
        <div className="border-b border-[#E4E2DC] bg-white px-6 py-6">
          <div className="flex flex-col items-center justify-between gap-5 sm:flex-row">
            <div className="flex items-center gap-4">
              <div
                className={`flex h-14 w-14 shrink-0 items-center justify-center border transition-colors ${
                  status === 'connected'
                    ? 'border-[#2342B8] bg-[#2342B8] text-white'
                    : 'border-[#DCDAD2] bg-[#FAF9F6] text-[#141413]'
                }`}
              >
                {status === 'connecting' ? (
                  <Loader2 className="h-6 w-6 animate-spin" />
                ) : isModelSpeaking ? (
                  <Volume2 className="h-6 w-6" />
                ) : status === 'connected' ? (
                  <Radio className="h-6 w-6" />
                ) : (
                  <Mic className="h-6 w-6" />
                )}
              </div>
              <div>
                <p className="text-sm font-semibold text-[#141413]">
                  {statusText}
                </p>
                <p className="mt-0.5 text-xs text-[#5C5B57]">{copy.subtitle}</p>
              </div>
            </div>

            {/* Live frequency bars */}
            <div className="flex h-10 items-center gap-1.5" aria-hidden="true">
              {[0.35, 0.7, 1, 0.65, 0.9, 0.45, 0.75].map((weight, idx) => {
                const activeHeight =
                  status !== 'connected'
                    ? 14
                    : isModelSpeaking
                      ? 25 + ((idx * 19) % 70)
                      : Math.max(
                          14,
                          Math.min(100, micLevel * 100 * weight + 14)
                        );
                return (
                  <span
                    key={idx}
                    className={`w-1 transition-transform duration-150 ${
                      status === 'connected' ? 'bg-[#2342B8]' : 'bg-[#DCDAD2]'
                    } ${
                      isModelSpeaking
                        ? idx % 2 === 0
                          ? 'audio-bar-1'
                          : 'audio-bar-2'
                        : ''
                    }`}
                    style={{
                      height: `${activeHeight}%`,
                    }}
                  />
                );
              })}
            </div>
          </div>

          {/* Session Action Controls + Bilingual Interview Language Selector */}
          <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-3">
              {status !== 'connected' && status !== 'connecting' ? (
                <button
                  type="button"
                  onClick={() => void startConversation(interviewLang)}
                  className="inline-flex h-11 items-center gap-2 bg-[#2342B8] px-5 text-sm font-medium text-white transition-colors hover:bg-[#1A318C] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2342B8] whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Mic className="h-4 w-4" />
                  {copy.startBtn}
                </button>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={() => setIsMuted((m) => !m)}
                    disabled={status === 'connecting' || !streamRef.current}
                    className="inline-flex h-11 items-center gap-2 border border-[#141413] bg-white px-4 text-sm font-medium text-[#141413] transition-colors hover:bg-[#F3F2EC] disabled:opacity-40 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2342B8] whitespace-nowrap shrink-0 cursor-pointer disabled:cursor-not-allowed"
                  >
                    {isMuted ? (
                      <>
                        <MicOff className="h-4 w-4" />
                        {copy.unmuteBtn}
                      </>
                    ) : (
                      <>
                        <Mic className="h-4 w-4" />
                        {copy.muteBtn}
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={stopConversation}
                    className="inline-flex h-11 items-center gap-2 border border-red-700 bg-red-700 px-4 text-sm font-medium text-white transition-colors hover:bg-red-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-700 whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <PhoneOff className="h-4 w-4" />
                    {copy.endBtn}
                  </button>
                </>
              )}
            </div>

            {/* Segmented FR / EN voice language selector */}
            <div
              role="group"
              aria-label={copy.languageLabel}
              className="inline-flex items-center border border-[#DCDAD2] bg-[#FAF9F6] p-0.5"
            >
              <button
                type="button"
                onClick={() => handleInterviewLangChange('fr')}
                aria-pressed={interviewLang === 'fr'}
                className={`h-9 px-3 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  interviewLang === 'fr'
                    ? 'bg-[#141413] text-white'
                    : 'text-[#5C5B57] hover:text-[#141413]'
                }`}
              >
                Français
              </button>
              <button
                type="button"
                onClick={() => handleInterviewLangChange('en')}
                aria-pressed={interviewLang === 'en'}
                className={`h-9 px-3 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  interviewLang === 'en'
                    ? 'bg-[#141413] text-white'
                    : 'text-[#5C5B57] hover:text-[#141413]'
                }`}
              >
                English
              </button>
            </div>
          </div>

          {errorMessage && (
            <div className="mt-4 flex items-start gap-2.5 border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-900">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-700" />
              <span>{errorMessage}</span>
            </div>
          )}
        </div>

        {/* Quick prompt triggers when connected */}
        <div className="border-b border-[#E4E2DC] px-6 py-4">
          <p className="text-xs font-medium text-[#5C5B57]">
            {copy.quickQuestionsLabel}{' '}
            {status !== 'connected'
              ? copy.quickQuestionsHintIdle
              : copy.quickQuestionsHintLive}
          </p>
          <div className="mt-2.5 flex flex-wrap gap-2">
            {quickQuestions.map((q) => (
              <button
                key={q}
                type="button"
                disabled={status !== 'connected'}
                onClick={() => sendQuickQuestion(q)}
                className="border border-[#DCDAD2] bg-white px-3 py-1.5 text-left text-xs text-[#141413] transition-colors hover:border-[#2342B8] hover:text-[#2342B8] disabled:opacity-45 disabled:hover:border-[#DCDAD2] disabled:hover:text-[#141413] cursor-pointer disabled:cursor-not-allowed"
              >
                {q}
              </button>
            ))}
          </div>
        </div>

        {/* Live Transcript Feed */}
        <div className="flex-1 overflow-y-auto px-6 py-5">
          {transcripts.length === 0 ? (
            <div className="py-6 text-center text-sm text-[#5C5B57]">
              {copy.transcriptEmpty}
            </div>
          ) : (
            <div className="space-y-4">
              {transcripts.map((entry) => (
                <div
                  key={entry.id}
                  className="border-b border-[#EAE8E1] pb-3 last:border-b-0"
                >
                  <p
                    className={`text-xs font-medium ${
                      entry.speaker === 'assistant'
                        ? 'text-[#2342B8]'
                        : 'text-[#5C5B57]'
                    }`}
                  >
                    {entry.speaker === 'assistant'
                      ? copy.speakerAssistant
                      : copy.speakerUser}
                  </p>
                  <p className="mt-1 text-sm leading-relaxed text-[#141413]">
                    {entry.text}
                  </p>
                </div>
              ))}
              <div ref={transcriptEndRef} />
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

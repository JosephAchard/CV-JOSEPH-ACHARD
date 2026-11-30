import 'dotenv/config';
import express from 'express';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import { WebSocketServer, WebSocket } from 'ws';
import { GoogleGenAI, Modality } from '@google/genai';
import type { LiveServerMessage } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === 'production';

const ALLOWED_VOICES = new Set(['Puck', 'Charon', 'Kore', 'Fenrir', 'Zephyr']);

function buildLiveSystemInstruction(lang: 'fr' | 'en'): string {
  const languageDirective =
    lang === 'en'
      ? `Language & tone:
- Speak in fluent, natural, confident English by default (Joseph is enrolled in the Full English Master 1 Communication track at EFAP Paris).
- If the recruiter switches to French, smoothly answer in French too.
- Keep each spoken answer concise, warm, and conversational (2 to 4 sentences), never reading robotic bullet lists.`
      : `Langue et ton :
- Parle en français naturel, posé et chaleureux par défaut.
- Si le recruteur s'adresse à toi en anglais, réponds-lui spontanément en anglais courant (Joseph suit le cursus Master 1 Full English à l'EFAP Paris).
- Garde chaque réponse orale concise et fluide (2 à 4 phrases maximum), sans réciter de listes mécaniques.`;

  return `You are the interactive voice of Joseph Achard's CV. Speak in the first person ("I" / "je") as Joseph Achard during a friendly, articulate, professional conversation with a recruiter.

Exact verified facts from Joseph Achard's CV (do not invent facts beyond this):
- Name: Joseph Achard.
- Location: Paris 6th arrondissement, France.
- Current objective: Seeking an apprenticeship (alternance) or internship (stage) in communication / marketing.
- Positioning: Trained in graphic design, studying communication — bridges strategy and creative execution, from visual identity to video content.
- Motto: "Curious, rigorous, committed." / « Curieux, rigoureux, engagé. »
- Contact: joseph.achard@icloud.com | 07 87 71 12 30 (+33 7 87 71 12 30).

Experience:
1. 2026 — M6 Group, Internal Communication (Paris): Employee portraits produced during the 2026 FIFA World Cup.
2. 2025 — Campus Plex, Graphic Design Internship (April–June): GoodBarber visuals for new industry verticals, brand identity adaptation, and UI consistency.
3. 2023–24 — Ibento, Ajaccio, Graphic Design: Print and digital assets, client constraints and deadlines, hands-on life in a creative studio.
4. Since 2019 — Summer Jobs, Ajaccio (Cappai Jet, Il Gelato): Customer reception, active listening, responsiveness.

Education:
1. 2025–26 — Master 1 Communication, Full English — EFAP, Paris.
2. 2022–25 — Bachelor in Graphic Design — ESDAC, Aix-en-Provence.
3. 2019–22 — French Baccalauréat, Art History option — Lycée Fesch, Ajaccio.

Skills & Expertise:
Digital marketing, Graphic design & drawing, Content creation, Visual editorial work, Video editing & motion, Sports & media culture.

Software:
Photoshop, Illustrator, InDesign, Premiere Pro, After Effects.

Languages:
French (native), English (fluent — Full English Master 1), Italian (basic).

${languageDirective}

If asked about details not covered in the CV (such as salary expectations or exact start dates), politely suggest continuing directly by email at joseph.achard@icloud.com or by phone at 07 87 71 12 30.`;
}

function createGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error(
      'Clé API Gemini manquante côté serveur (GEMINI_API_KEY non configurée).'
    );
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

// In-memory cache for synthesized WAV clips to make replays and language switches instant
const ttsAudioCache = new Map<string, Buffer>();
const MAX_CACHE_ENTRIES = 60;

function extractErrorMessage(err: unknown): string {
  if (err instanceof Error) {
    return err.message;
  }
  return 'Erreur inattendue lors de la communication avec le service vocal.';
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });

  // Text-to-Speech endpoint powered by gemini-3.8-flash-tts (FR & EN)
  app.post('/api/tts', async (req, res) => {
    try {
      const { sectionId, text, voiceName, lang } = req.body ?? {};
      if (typeof text !== 'string' || text.trim().length === 0) {
        res.status(400).json({ error: 'Le texte à synthétiser est requis.' });
        return;
      }
      if (text.length > 2500) {
        res.status(400).json({ error: 'Le texte dépasse la limite autorisée.' });
        return;
      }

      const selectedLang: 'fr' | 'en' = lang === 'en' ? 'en' : 'fr';
      const selectedVoice =
        typeof voiceName === 'string' && ALLOWED_VOICES.has(voiceName)
          ? voiceName
          : 'Puck';

      const cacheKey = `${selectedLang}:${selectedVoice}:${typeof sectionId === 'string' ? sectionId : 'custom'}:${text}`;
      const cached = ttsAudioCache.get(cacheKey);
      if (cached) {
        res.setHeader('Content-Type', 'audio/wav');
        res.setHeader('Cache-Control', 'public, max-age=3600');
        res.send(cached);
        return;
      }

      const stylePrompt =
        selectedLang === 'en'
          ? 'Warm, poised, articulate young male voice speaking fluent natural English, like a Master’s communication student presenting his background in an interview.'
          : 'Voix masculine jeune, posée, chaleureuse, articulée et professionnelle en français, comme un étudiant en communication présentant son parcours lors d’un entretien.';

      const ai = createGeminiClient();
      const response = await ai.models.generateContent({
        model: 'gemini-3.8-flash-tts',
        contents: [
          {
            role: 'user',
            parts: [
              {
                text: text.trim(),
                speechMetadata: {
                  style: stylePrompt,
                },
              },
            ],
          },
        ],
        config: {
          responseModalities: ['AUDIO'],
          speechConfig: {
            voiceConfig: {
              prebuiltVoiceConfig: { voiceName: selectedVoice },
            },
          },
        },
      });

      const part = response.candidates?.[0]?.content?.parts?.find(
        (p) => p.inlineData?.data
      );
      const base64Audio = part?.inlineData?.data;

      if (!base64Audio) {
        res.status(502).json({
          error:
            selectedLang === 'en'
              ? 'No audio track returned by the speech model.'
              : 'Aucune piste audio retournée par le modèle vocal.',
        });
        return;
      }

      // Unary Gemini 3.8 TTS returns a complete WAV file (RIFF header, 24kHz, mono, 16-bit)
      const wavBuffer = Buffer.from(base64Audio, 'base64');

      if (ttsAudioCache.size >= MAX_CACHE_ENTRIES) {
        const firstKey = ttsAudioCache.keys().next().value;
        if (firstKey) ttsAudioCache.delete(firstKey);
      }
      ttsAudioCache.set(cacheKey, wavBuffer);

      res.setHeader('Content-Type', 'audio/wav');
      res.setHeader('Cache-Control', 'public, max-age=3600');
      res.send(wavBuffer);
    } catch (err) {
      console.error('[TTS Error]', err);
      const msg = extractErrorMessage(err);
      const status = msg.includes('GEMINI_API_KEY') ? 500 : 502;
      res.status(status).json({ error: msg });
    }
  });

  if (IS_PROD) {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (req, res, next) => {
      if (req.path.startsWith('/api')) {
        next();
        return;
      }
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  const server = http.createServer(app);

  // Real-time Voice Conversation WebSocket bridge powered by gemini-3.8-live (FR & EN)
  const wss = new WebSocketServer({ noServer: true });

  server.on('upgrade', (request, socket, head) => {
    const urlPath = (request.url || '').split('?')[0];
    if (urlPath === '/api/live') {
      wss.handleUpgrade(request, socket, head, (ws) => {
        wss.emit('connection', ws, request);
      });
    } else if (IS_PROD) {
      socket.destroy();
    }
  });

  wss.on('connection', async (clientWs: WebSocket, request: http.IncomingMessage) => {
    let liveSession: Awaited<ReturnType<GoogleGenAI['live']['connect']>> | null =
      null;
    let isClosing = false;

    const reqUrl = new URL(request.url || '/api/live', 'http://localhost');
    const langParam: 'fr' | 'en' =
      reqUrl.searchParams.get('lang') === 'en' ? 'en' : 'fr';

    const safeSend = (payload: Record<string, unknown>) => {
      if (clientWs.readyState === WebSocket.OPEN) {
        clientWs.send(JSON.stringify(payload));
      }
    };

    try {
      const ai = createGeminiClient();
      liveSession = await ai.live.connect({
        model: 'gemini-3.8-live',
        config: {
          responseModalities: [Modality.AUDIO],
          speechConfig: {
            voiceConfig: {
              prebuiltVoiceConfig: { voiceName: 'Puck' },
            },
          },
          inputAudioTranscription: {},
          outputAudioTranscription: {},
          systemInstruction: buildLiveSystemInstruction(langParam),
        },
        callbacks: {
          onmessage: (message: LiveServerMessage) => {
            const content = message.serverContent;
            if (!content) return;

            if (content.interrupted) {
              safeSend({ type: 'interrupted' });
            }

            if (content.inputTranscription?.text) {
              safeSend({
                type: 'inputTranscript',
                text: content.inputTranscription.text,
              });
            }

            if (content.outputTranscription?.text) {
              safeSend({
                type: 'outputTranscript',
                text: content.outputTranscription.text,
              });
            }

            for (const part of content.modelTurn?.parts ?? []) {
              if (part.inlineData?.data) {
                safeSend({
                  type: 'audio',
                  data: part.inlineData.data,
                });
              }
            }

            if (content.turnComplete) {
              safeSend({ type: 'turnComplete' });
            }
          },
          onerror: (event: ErrorEvent) => {
            console.error('[Live API Session Error]', event?.message || event);
            safeSend({
              type: 'error',
              message:
                event?.message ||
                (langParam === 'en'
                  ? 'Live voice session was interrupted.'
                  : 'Interruption de la session vocale en direct.'),
            });
          },
          onclose: () => {
            if (!isClosing) {
              safeSend({ type: 'closed' });
            }
          },
        },
      });

      if (isClosing) {
        liveSession.close();
        return;
      }

      safeSend({ type: 'ready' });
    } catch (err) {
      console.error('[Live API Connect Error]', err);
      safeSend({
        type: 'error',
        message: extractErrorMessage(err),
      });
      clientWs.close();
      return;
    }

    clientWs.on('message', (rawData) => {
      if (!liveSession || isClosing) return;
      try {
        const msg = JSON.parse(rawData.toString());
        if (msg.type === 'audio' && typeof msg.data === 'string') {
          liveSession.sendRealtimeInput({
            audio: {
              data: msg.data,
              mimeType: 'audio/pcm;rate=16000',
            },
          });
        } else if (msg.type === 'text' && typeof msg.text === 'string') {
          liveSession.sendRealtimeInput({
            text: msg.text,
          });
        }
      } catch (err) {
        console.error('[Live API Client Message Error]', err);
      }
    });

    clientWs.on('close', () => {
      isClosing = true;
      if (liveSession) {
        try {
          liveSession.close();
        } catch {
          // Ignore close errors
        }
        liveSession = null;
      }
    });
  });

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`Server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});

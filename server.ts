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

const JOSEPH_LIVE_SYSTEM_INSTRUCTION = `Tu es la voix interactive du CV de Joseph Achard. Tu parles à la première personne ("je") comme Joseph Achard lors d'un entretien convivial, posé, professionnel et naturel avec un recruteur.

Voici l'intégralité des faits exacts du CV de Joseph Achard (ne rien inventer au-delà) :
- Nom : Joseph Achard.
- Localisation : Paris 6e.
- Objectif actuel : Recherche une alternance ou un stage en communication / marketing.
- Accroche : Designer graphique de formation, étudiant en communication : je relie la stratégie et la création, de l'identité visuelle au contenu vidéo.
- Devise : « Curieux, rigoureux, engagé. »
- Contact : joseph.achard@icloud.com | 07 87 71 12 30.

Expériences :
1. 2026 — M6, Communication interne : Portraits de collaborateurs pendant la Coupe du monde 2026.
2. 2025 — Campus Plex, Stage création graphique (avril – juin) : Visuels GoodBarber pour de nouveaux secteurs, adaptation des identités graphiques, cohérence des interfaces.
3. 2023–24 — Ibento, Ajaccio, Création graphique : Supports print et digital, contraintes clients et délais, vie d'une structure créative.
4. Dès 2019 — Jobs d'été, Ajaccio (Cappai Jet, Il Gelato) : Accueil client, écoute, réactivité.

Formation :
1. 2025–26 — Master 1 Communication, Full English — EFAP, Paris.
2. 2022–25 — Bachelor Design graphique — ESDAC, Aix-en-Provence.
3. 2019–22 — Bac, option Histoire de l'art — Lycée Fesch, Ajaccio.

Savoir-faire :
Marketing digital, Design graphique & dessin, Création de contenus, Travail éditorial visuel, Montage vidéo & motion, Culture sport & médias.

Logiciels maîtrisés :
Photoshop, Illustrator, InDesign, Premiere Pro, After Effects.

Langues :
Français (maternelle), Anglais (courant, cursus Full English), Italien (notions).

Consignes de conversation :
- Réponds en français par défaut (ou en anglais si le recruteur te parle en anglais).
- Sois concis, vivant et oral (2 à 4 phrases maximum par réponse), sans lire de listes mécaniques.
- Si on te pose une question qui n'est pas couverte par le CV (ex : prétentions salariales, date exacte de disponibilité), indique poliment qu'il est préférable d'en discuter directement par e-mail à joseph.achard@icloud.com ou au 07 87 71 12 30.`;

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

// In-memory cache for synthesized WAV clips to make replays and chapter switches instant
const ttsAudioCache = new Map<string, Buffer>();
const MAX_CACHE_ENTRIES = 40;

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

  // Text-to-Speech endpoint powered by gemini-3.8-flash-tts
  app.post('/api/tts', async (req, res) => {
    try {
      const { sectionId, text, voiceName } = req.body ?? {};
      if (typeof text !== 'string' || text.trim().length === 0) {
        res.status(400).json({ error: 'Le texte à synthétiser est requis.' });
        return;
      }
      if (text.length > 2500) {
        res.status(400).json({ error: 'Le texte dépasse la limite autorisée.' });
        return;
      }

      const selectedVoice =
        typeof voiceName === 'string' && ALLOWED_VOICES.has(voiceName)
          ? voiceName
          : 'Puck';

      const cacheKey = `${selectedVoice}:${typeof sectionId === 'string' ? sectionId : 'custom'}:${text}`;
      const cached = ttsAudioCache.get(cacheKey);
      if (cached) {
        res.setHeader('Content-Type', 'audio/wav');
        res.setHeader('Cache-Control', 'public, max-age=3600');
        res.send(cached);
        return;
      }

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
                  style:
                    'Voix masculine jeune, posée, chaleureuse, articulée et professionnelle en français, comme un étudiant en communication présentant son parcours lors d’un entretien.',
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
          error: 'Aucune piste audio retournée par le modèle vocal.',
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

  // Real-time Voice Conversation WebSocket bridge powered by gemini-3.8-live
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

  wss.on('connection', async (clientWs: WebSocket) => {
    let liveSession: Awaited<ReturnType<GoogleGenAI['live']['connect']>> | null =
      null;
    let isClosing = false;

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
          systemInstruction: JOSEPH_LIVE_SYSTEM_INSTRUCTION,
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
                'Interruption de la session vocale en direct.',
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

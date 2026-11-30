// Local / Node hosting server. On GitHub Pages the same endpoints are served by
// the Cloudflare Worker in worker/ (both use the shared logic in shared/voice.ts).
import 'dotenv/config';
import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import {
  VoiceError,
  createLiveToken,
  parseLang,
  parseTtsRequest,
  synthesizeSpeech,
} from './shared/voice';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === 'production';
const apiKey = () => process.env.GEMINI_API_KEY || '';

// In-memory cache for synthesized WAV clips to make replays and language switches instant
const ttsAudioCache = new Map<string, Buffer>();
const MAX_CACHE_ENTRIES = 60;

function sendError(res: express.Response, err: unknown) {
  console.error('[Voice API Error]', err);
  const status = err instanceof VoiceError ? err.status : 500;
  const message =
    err instanceof Error ? err.message : 'Erreur inattendue du service vocal.';
  res.status(status).json({ error: message });
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });

  // Ephemeral token for the Gemini Live API (the browser connects to Gemini directly)
  app.post('/api/live-token', async (req, res) => {
    try {
      const token = await createLiveToken(apiKey(), parseLang(req.body?.lang));
      res.setHeader('Cache-Control', 'no-store');
      res.json({ token });
    } catch (err) {
      sendError(res, err);
    }
  });

  // Text-to-Speech per CV section (FR & EN)
  app.post('/api/tts', async (req, res) => {
    try {
      const tts = parseTtsRequest(req.body);
      const cacheKey = `${tts.lang}:${tts.voice}:${tts.text}`;
      let wav = ttsAudioCache.get(cacheKey);
      if (!wav) {
        wav = Buffer.from(await synthesizeSpeech(apiKey(), tts));
        if (ttsAudioCache.size >= MAX_CACHE_ENTRIES) {
          const firstKey = ttsAudioCache.keys().next().value;
          if (firstKey) ttsAudioCache.delete(firstKey);
        }
        ttsAudioCache.set(cacheKey, wav);
      }
      res.setHeader('Content-Type', 'audio/wav');
      res.setHeader('Cache-Control', 'public, max-age=3600');
      res.send(wav);
    } catch (err) {
      sendError(res, err);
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

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});

// Cloudflare Worker: secure voice backend for the GitHub Pages version of the CV.
//   POST /live-token  { lang }                      -> { token }   (Gemini Live ephemeral token)
//   POST /tts         { text, lang, voiceName, ... } -> audio/wav
// The Gemini API key is stored as a Worker secret (GEMINI_API_KEY) and never sent to the browser.

import {
  VoiceError,
  createLiveToken,
  parseLang,
  parseTtsRequest,
  synthesizeSpeech,
} from '../../shared/voice';

interface Env {
  GEMINI_API_KEY: string;
  /** Comma-separated list of origins allowed to call the Worker. */
  ALLOWED_ORIGINS: string;
}

function corsHeaders(origin: string | null, env: Env): Record<string, string> {
  const allowed = (env.ALLOWED_ORIGINS || '')
    .split(',')
    .map((o) => o.trim())
    .filter(Boolean);
  const headers: Record<string, string> = {
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
    'Access-Control-Max-Age': '86400',
    Vary: 'Origin',
  };
  if (origin && allowed.includes(origin)) {
    headers['Access-Control-Allow-Origin'] = origin;
  }
  return headers;
}

function json(body: unknown, status: number, cors: Record<string, string>): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...cors, 'Content-Type': 'application/json' },
  });
}

async function sha256(input: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(input));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

export default {
  async fetch(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    const url = new URL(request.url);
    const origin = request.headers.get('Origin');
    const cors = corsHeaders(origin, env);

    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: cors });
    }

    if (request.method === 'GET' && url.pathname === '/health') {
      return json({ ok: true }, 200, cors);
    }

    if (request.method !== 'POST') {
      return json({ error: 'Not found' }, 404, cors);
    }

    // Only the CV site itself may use the Worker (limits use of your Gemini quota by others).
    if (!cors['Access-Control-Allow-Origin']) {
      return json({ error: 'Origine non autorisée.' }, 403, cors);
    }

    try {
      const body: any = await request.json().catch(() => ({}));

      if (url.pathname === '/live-token') {
        const token = await createLiveToken(env.GEMINI_API_KEY, parseLang(body?.lang));
        return json({ token }, 200, { ...cors, 'Cache-Control': 'no-store' });
      }

      if (url.pathname === '/tts') {
        const tts = parseTtsRequest(body);

        // Cache synthesized clips at the edge so replays are instant and free.
        const key = await sha256(`v2:${tts.lang}:${tts.voice}:${tts.text}`);
        const cacheKey = new Request(`https://tts-cache.internal/${key}`);
        const cache = caches.default;
        const cached = await cache.match(cacheKey);
        const audio = cached
          ? new Uint8Array(await cached.arrayBuffer())
          : await synthesizeSpeech(env.GEMINI_API_KEY, tts);

        if (!cached) {
          ctx.waitUntil(
            cache.put(
              cacheKey,
              new Response(audio, {
                headers: {
                  'Content-Type': 'audio/wav',
                  'Cache-Control': 'public, max-age=604800',
                },
              })
            )
          );
        }

        return new Response(audio, {
          headers: {
            ...cors,
            'Content-Type': 'audio/wav',
            'Cache-Control': 'public, max-age=3600',
          },
        });
      }

      return json({ error: 'Not found' }, 404, cors);
    } catch (err) {
      console.error('[Voice Worker Error]', err);
      const status = err instanceof VoiceError ? err.status : 500;
      const message = err instanceof Error ? err.message : 'Erreur inattendue du service vocal.';
      return json({ error: message }, status, cors);
    }
  },
};

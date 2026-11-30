// Address of the voice backend.
// - In production (Vercel / GitHub Pages): the Cloudflare Worker URL (see worker/README.md),
//   e.g. "https://cv-joseph-voice.ton-pseudo.workers.dev".
// - Locally with `npm run dev`: leave empty to use the built-in Node server (/api).
// Can also be set at build time with the VITE_VOICE_API_URL environment variable.
const WORKER_URL = 'https://cv-joseph-voice.cv-joseph-voice-worker.workers.dev';

export const VOICE_API_BASE: string = (
  (import.meta.env.VITE_VOICE_API_URL as string | undefined) ||
  WORKER_URL ||
  '/api'
).replace(/\/+$/, '');

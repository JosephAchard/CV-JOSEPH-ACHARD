// Address of the voice backend. Default "/api" works everywhere:
// - On Vercel, vercel.json forwards /api/* to the Cloudflare Worker (worker/), so the
//   browser only ever talks to the site's own domain (no network filter can block it).
// - Locally with `npm run dev`, server.ts serves /api itself.
// Can be overridden at build time with the VITE_VOICE_API_URL environment variable.
export const VOICE_API_BASE: string = (
  (import.meta.env.VITE_VOICE_API_URL as string | undefined) || '/api'
).replace(/\/+$/, '');

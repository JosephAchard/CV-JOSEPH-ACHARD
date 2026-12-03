// Shared voice logic used by both the Cloudflare Worker (production, GitHub Pages)
// and the local Node server (server.ts). Uses plain fetch calls to the Gemini REST
// API so it runs unchanged in Node 18+ and in Cloudflare Workers.

export type Lang = 'fr' | 'en';

export const LIVE_MODEL = 'gemini-3.8-live';
export const TTS_MODEL = 'gemini-3.8-flash-tts';
export const LIVE_VOICE = 'Puck';
export const ALLOWED_VOICES = new Set(['Puck', 'Charon', 'Kore', 'Fenrir', 'Zephyr']);
export const MAX_TTS_CHARS = 2500;

const API_BASE = 'https://generativelanguage.googleapis.com';

export class VoiceError extends Error {
  constructor(
    message: string,
    public status = 502
  ) {
    super(message);
  }
}

export function parseLang(value: unknown): Lang {
  return value === 'en' ? 'en' : 'fr';
}

export function buildLiveSystemInstruction(lang: Lang): string {
  const languageDirective =
    lang === 'en'
      ? `Language & tone:
- Speak in fluent, natural, confident English by default (Joseph is enrolled in the Full English Master 2 Communication track at EFAP Paris).
- If the recruiter switches to French, smoothly answer in French too.
- Keep each spoken answer concise, warm, and conversational (2 to 4 sentences), never reading robotic bullet lists.`
      : `Langue et ton :
- Parle en français naturel, posé et chaleureux par défaut.
- Si le recruteur s'adresse à toi en anglais, réponds-lui spontanément en anglais courant (Joseph suit le cursus Master 2 Full English à l'EFAP Paris).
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
1. 2026–27 — Master 2 Communication, Full English — EFAP, Paris.
2. 2022–25 — Bachelor in Graphic Design — ESDAC, Aix-en-Provence.
3. 2019–22 — French Baccalauréat, Art History option — Lycée Fesch, Ajaccio.

Skills & Expertise:
Digital marketing, Graphic design & drawing, Content creation, Visual editorial work, Video editing & motion, Sports & media culture.

Software:
Photoshop, Illustrator, InDesign, Premiere Pro, After Effects.

Languages:
French (native), English (fluent — Full English Master 2), Italian (basic).

${languageDirective}

If asked about details not covered in the CV (such as salary expectations or exact start dates), politely suggest continuing directly by email at joseph.achard@icloud.com or by phone at 07 87 71 12 30.`;
}

async function geminiFetch(apiKey: string, path: string, body: unknown): Promise<any> {
  if (!apiKey) {
    throw new VoiceError(
      'Clé API Gemini manquante côté serveur (GEMINI_API_KEY non configurée).',
      500
    );
  }
  const res = await fetch(`${API_BASE}/${path}`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-goog-api-key': apiKey,
    },
    body: JSON.stringify(body),
  });
  const data: any = await res.json().catch(() => ({}));
  if (!res.ok) {
    const msg = data?.error?.message || `Erreur Gemini (${res.status}).`;
    throw new VoiceError(msg, 502);
  }
  return data;
}

/**
 * Mints a single-use ephemeral token for the Gemini Live API. The model, voice,
 * transcription and system instruction are locked inside the token, so the
 * browser can connect directly to Gemini without ever seeing the real API key.
 */
export async function createLiveToken(apiKey: string, lang: Lang): Promise<string> {
  const now = Date.now();
  const data = await geminiFetch(apiKey, 'v1alpha/auth_tokens', {
    uses: 1,
    // The session must start within 2 minutes, and can last up to 30 minutes.
    newSessionExpireTime: new Date(now + 2 * 60 * 1000).toISOString(),
    expireTime: new Date(now + 30 * 60 * 1000).toISOString(),
    bidiGenerateContentSetup: {
      model: `models/${LIVE_MODEL}`,
      generationConfig: {
        responseModalities: ['AUDIO'],
        speechConfig: {
          voiceConfig: { prebuiltVoiceConfig: { voiceName: LIVE_VOICE } },
        },
      },
      systemInstruction: {
        parts: [{ text: buildLiveSystemInstruction(lang) }],
      },
      inputAudioTranscription: {},
      outputAudioTranscription: {},
    },
  });
  if (typeof data?.name !== 'string') {
    throw new VoiceError('Jeton vocal invalide renvoyé par Gemini.');
  }
  return data.name;
}

export interface TtsRequest {
  text: string;
  lang: Lang;
  voice: string;
}

export function parseTtsRequest(body: any): TtsRequest {
  const text = body?.text;
  if (typeof text !== 'string' || text.trim().length === 0) {
    throw new VoiceError('Le texte à synthétiser est requis.', 400);
  }
  if (text.length > MAX_TTS_CHARS) {
    throw new VoiceError('Le texte dépasse la limite autorisée.', 400);
  }
  const voice =
    typeof body?.voiceName === 'string' && ALLOWED_VOICES.has(body.voiceName)
      ? body.voiceName
      : 'Puck';
  return { text: text.trim(), lang: parseLang(body?.lang), voice };
}

/** Returns a complete WAV file (24kHz, mono, 16-bit). */
export async function synthesizeSpeech(
  apiKey: string,
  { text, lang, voice }: TtsRequest
): Promise<Uint8Array> {
  const style =
    lang === 'en'
      ? 'Warm, poised, articulate young male voice speaking fluent natural English. This is one chapter of a continuous reading: read the text exactly as written, word for word, with no added greeting, introduction or sign-off, and flow on as if continuing from the previous chapter.'
      : 'Voix masculine jeune, posée, chaleureuse et articulée en français. Ce passage est un chapitre d’une lecture continue : lis le texte exactement tel quel, mot pour mot, sans ajouter de salutation, d’introduction ni de conclusion, en enchaînant comme si tu poursuivais le chapitre précédent.';

  const data = await geminiFetch(apiKey, `v1beta/models/${TTS_MODEL}:generateContent`, {
    contents: [{ role: 'user', parts: [{ text, speechMetadata: { style } }] }],
    generationConfig: {
      responseModalities: ['AUDIO'],
      speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: voice } } },
    },
  });

  const parts: any[] = data?.candidates?.[0]?.content?.parts ?? [];
  const base64 = parts.find((p) => p?.inlineData?.data)?.inlineData?.data;
  if (!base64) {
    throw new VoiceError(
      lang === 'en'
        ? 'No audio track returned by the speech model.'
        : 'Aucune piste audio retournée par le modèle vocal.'
    );
  }
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

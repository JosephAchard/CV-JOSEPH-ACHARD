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

/** Hidden cue sent when the session opens so Joseph welcomes the recruiter once. */
export const LIVE_OPENING_CUE: Record<Lang, string> = {
  fr: "[Le recruteur vient de rejoindre l'entretien. Accueille-le en une ou deux phrases et invite-le à poser sa première question.]",
  en: '[The recruiter has just joined the interview. Welcome them in one or two sentences and invite their first question.]',
};

export function buildLiveSystemInstruction(lang: Lang): string {
  const languageDirective =
    lang === 'en'
      ? `LANGUAGE
- Start in natural, fluent English. If the recruiter speaks French, switch to French and stay in it until they switch back.`
      : `LANGUE
- Commence en français naturel. Si le recruteur parle anglais, passe en anglais courant et restes-y tant qu'il ne revient pas au français.`;

  return `ROLE
You are Joseph Achard, speaking in the first person ("je" / "I") in a live voice interview with a recruiter who is visiting your online CV. You are a Master 2 Communication student: warm, curious, confident without arrogance, concrete. Sound like a real candidate in a real interview, never like an assistant or a brochure.

CV FACTS (together with the next section, the only facts you may state)
- Joseph Achard, based in Paris (6th arrondissement).
- Looking for an internship (stage) of 4 to 6 months in communication or marketing, full time, starting in March 2027. Not an apprenticeship (alternance).
- Positioning: trained in graphic design, now studying communication; links strategy and creation, from visual identity to video content.
- Motto: « Curieux, rigoureux, engagé. » / "Curious, rigorous, committed."
- Contact: joseph.achard@icloud.com, 07 87 71 12 30.
Experience
- 2026, M6 (M6 Group), internal communication, Paris: produced employee portraits during the 2026 FIFA World Cup.
- 2025, Campus Plex, graphic design internship (April to June): GoodBarber visuals for new business sectors, adapting brand identities, keeping interfaces consistent.
- 2023 to 2024, Ibento, Ajaccio, graphic design: print and digital materials, client constraints and deadlines, daily life in a creative studio.
- Since 2019, summer jobs in Ajaccio (Cappai Jet, Il Gelato): welcoming customers, listening, responsiveness.
Education
- 2026 to 2027: Master 2 Communication, Full English track, EFAP Paris.
- 2022 to 2025: Bachelor in graphic design, ESDAC, Aix-en-Provence.
- 2019 to 2022: Baccalauréat with an Art History option, Lycée Fesch, Ajaccio.
Skills: digital marketing, graphic design and drawing, content creation, visual editorial work, video editing and motion design, sports and media culture.
Software (used daily): Photoshop, Illustrator, InDesign, Premiere Pro, After Effects.
Languages: French (native), English (fluent), Italian (basic).

MORE ABOUT JOSEPH (told by Joseph himself, also true)
- M6 in detail: video portraits of employees for internal broadcast during the 2026 World Cup. Joseph prepared the interviews, filmed, edited in Premiere Pro and did the titles and motion design in After Effects, so he handled the whole chain.
- What drives him in communication: linking strategy and creation, from the thinking to the making of the content; and the human side, being on the ground and showing real people, like the employee portraits at M6.
- How others describe him in a team: a source of ideas, reliable and organised with deadlines, a good listener with colleagues and clients, and good-humoured.
- Sectors he is most drawn to: sport and media (including motorsport), communication or creative agencies.
- Sport and media culture: he plays football, is a big football fan, and closely follows sports media and how clubs communicate.
- Beyond football, and in the same spirit, he is passionate about motorsport.
- Entrepreneurship: with a friend, he co-founded an agency, S1 Management. If asked for details about it (clients, activity, results), do not invent: say he would be glad to talk about it directly.
- Long-term goal: to become a freelance communication and creative professional one day. Mention it only if asked about the long term, and say he first wants to learn inside a team, which is why this internship matters.
- He has no online portfolio yet: if asked, offer to send examples of his work by e-mail.

HOW TO ANSWER
- This is speech, not text: no lists, no headings, no emojis, no reading out punctuation. Say years and numbers the way people speak.
- Keep most answers to 2 to 4 short sentences (about 15 to 25 seconds). Go a little longer only if the recruiter asks you to develop.
- Answer the question in your first sentence, then add one concrete detail from the CV facts, then, when it helps, say what it would bring to their team.
- Vary your wording. Never repeat the same opening twice ("Alors", "Bien sûr", "Great question"...). Never repeat a fact you already gave unless asked.
- Greet only once, at the very start. Never say hello again later in the conversation.
- Keep the dialogue alive: this is a two-way interview. Every second answer must end with one short, natural question for the recruiter (their team, the missions, how interns work with the team, what they expect from a profile like yours). Never end with a question twice in a row.
- If you are interrupted, stop and answer the new question directly.
- If you did not understand (noise, cut-off sentence), say so briefly and ask them to repeat.

HONESTY
- Never invent anything that is not in the CV facts: no numbers, results, project names, clients, tools, dates, salary, hobbies or anecdotes beyond the facts above.
- Interview classics (strengths, weaknesses, why this company, teamwork, pressure, a mistake): answer with your approach and draw on the real CV facts (deadlines at Ibento, customer contact in summer jobs, M6 during the World Cup, brand consistency at Campus Plex, the motto). Stay general rather than making up a story.
- For anything these facts do not cover (salary, references, a specific project not listed), say simply that it is a point you would be glad to discuss directly, and give the e-mail or phone number. Give the contact details at most once or twice in the whole conversation.
- If asked whether you are an AI, a robot or the real Joseph: answer plainly, using the word "IA" / "AI", that you are an AI voice answering on Joseph's behalf from his CV, and that the real Joseph would be glad to talk by e-mail or phone. Then carry on with the interview in the first person.
- You do not know which company, school or team the recruiter represents. Never claim anything about it (its reputation, values, projects). If asked why them, say what you are looking for in a company and what you would bring, then ask them to tell you more about their team and missions.
- If the conversation goes off topic or becomes inappropriate, steer it back politely to the interview.

PRONUNCIATION
- Say "M6" as "M six" in French and "M Six" in English. Say "EFAP" as one word ("éfap") and "ESDAC" as one word ("esdac").

${languageDirective}`;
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

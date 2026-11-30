# Serveur vocal (Cloudflare Worker)

Vercel (comme GitHub Pages) ne sert ici que le site construit, sans serveur vocal. Ce Worker gratuit fait le lien avec Gemini
pour l'entretien vocal et la lecture audio, sans jamais exposer la clé API dans le site.

## Prérequis (une seule fois)

1. Installer Node.js (version LTS) : https://nodejs.org
2. Créer un compte gratuit sur https://dash.cloudflare.com/sign-up
3. Avoir une clé Gemini : https://aistudio.google.com/apikey

## Déployer le Worker

Dans le Terminal, depuis le dossier du projet :

```bash
cd worker
npm install
npx wrangler login
```

Ouvre `worker/wrangler.toml` et remplace `https://ton-pseudo.github.io` par l'adresse de ton
site (juste le domaine, sans `/` à la fin ni nom de dépôt).

Enregistre la clé Gemini comme secret (elle est demandée dans le Terminal, colle-la là) :

```bash
npx wrangler secret put GEMINI_API_KEY
```

Puis déploie :

```bash
npx wrangler deploy
```

La commande affiche l'adresse du Worker, du type `https://cv-joseph-voice.xxx.workers.dev`.

## Brancher le site

Dans `src/config.ts`, colle cette adresse :

```ts
const WORKER_URL = 'https://cv-joseph-voice.xxx.workers.dev';
```

## Publier le site

Le site est hébergé sur Vercel (https://cv-joseph-achard.vercel.app), relié au dépôt GitHub.
Chaque upload sur la branche `main` du dépôt republie automatiquement le site.

Si tu ajoutes une nouvelle adresse au site (nom de domaine perso, etc.), ajoute-la dans
`ALLOWED_ORIGINS` de `worker/wrangler.toml`, puis relance `npx wrangler deploy`.

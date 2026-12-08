# Déploiement TENDER AI sur Vercel (frontend + API + base de données)

Ce document décrit la configuration **testée** pour faire tourner l'application
entière depuis Vercel, sans serveur à gérer.

## Architecture

| Bloc | Où | Détail |
|------|----|--------|
| Frontend React/Vite | Projet Vercel n°1 (`frontend/`) | Statique, `npm run build` → `dist/` |
| API FastAPI | Projet Vercel n°2 (`backend/`) | Fonction Python détectée automatiquement (`app/main.py` → `app`) |
| PostgreSQL | Neon (intégration Vercel) | `DATABASE_URL` avec `?sslmode=require` |
| Collecte + échéances | Vercel Cron | 2 crons quotidiens → `/api/v1/cron/*` |

> **Pourquoi l'API sur un projet séparé ?** Vercel déploie une app FastAPI comme
> **une seule fonction** : elle ne peut donc pas cohabiter avec le preset Vite du
> frontend. Deux projets, deux presets, et le front appelle l'API par son URL.

## Réparer « Backend API non connecté » (déjà déployé)

Si `https://tender-ai-nu.vercel.app` affiche ce bandeau, c'est que le bundle
contient encore `http://localhost:8000/api/v1`. Trois actions suffisent :

1. **Déployer l'API** : nouveau projet Vercel avec **Root Directory = `backend`**
   (étapes 1 et 2 ci-dessous) → notez son URL, ex. `https://tender-ai-api.vercel.app`.
2. **Côté projet frontend** : *Settings → Environment Variables* →
   `VITE_API_BASE_URL = https://tender-ai-api.vercel.app/api/v1`
   (le domaine seul fonctionne aussi : le préfixe `/api/v1` est ajouté tout seul),
   puis **Deployments → ⋯ → Redeploy** (variable lue au build).
3. **Côté projet API** : `BACKEND_CORS_ORIGINS = https://tender-ai-nu.vercel.app`
   puis vérifier `https://tender-ai-api.vercel.app/api/v1/health`
   (`"status": "ok"`, `"database_connected": true`).

### Ce qui change en serverless

- Pas de processus long → le planificateur interne (`asyncio`) est **coupé
  automatiquement** (variable `VERCEL=1`) et remplacé par les crons.
- Les migrations Alembic sont appliquées **au premier démarrage** de la fonction
  (`AUTO_MIGRATE` forcé à `true` sur Vercel).
- Playwright/Chromium et Tesseract **ne sont pas installés** : la collecte HTML
  utilise le **repli HTTP (httpx + BeautifulSoup)**, suffisant pour le DGMP ; le
  PDF/OCR reste disponible uniquement en Docker.
- Le disque est éphémère : les documents uploadés dans `UPLOAD_DIR` disparaissent
  entre deux instances (prévoir S3/Supabase Storage pour de la production).

---

## Étape 1 — Base de données PostgreSQL

1. Dans Vercel : **Storage → Create Database → Postgres** (Neon).
2. Copiez la chaîne de connexion. Elle ressemble à :
   `postgresql://user:pass@ep-xxx.aws.neon.tech/neondb?sslmode=require`
3. Le backend convertit automatiquement `postgresql://` (ou `postgres://`) vers le
   driver `psycopg` v3. Ajoutez `?sslmode=require` si Neon ne l'inclut pas.
4. **URL directe recommandée** : utilisez l'hôte **sans** `-pooler`
   (`ep-xxx.aws.neon.tech`) pour `DATABASE_URL`. Le pooler Neon fonctionne aussi
   (la préparation automatique de psycopg est désactivée), mais l'URL directe
   évite les soucis de verrous consultatifs pendant les migrations.

Le schéma est créé par Alembic au premier appel de l'API (extension `unaccent`
incluse, nécessaire pour la recherche sans accents).

---

## Étape 2 — Projet Vercel « API »

1. **Add New… → Project** → sélectionnez le dépôt GitHub.
2. **Root Directory** : `backend`
3. **Framework Preset** : laissez Vercel détecter (FastAPI).
4. Variables d'environnement :

| Variable | Valeur |
|----------|--------|
| `DATABASE_URL` | `postgresql://…neon.tech/neondb?sslmode=require` |
| `APP_ENV` | `production` |
| `BACKEND_CORS_ORIGINS` | `https://tender-ai-nu.vercel.app` (votre domaine front) |
| `BACKEND_CORS_ORIGIN_REGEX` | `https://.*\.vercel\.app` (previews) |
| `LLM_API_KEY` | votre clé (Groq/Featherless/OpenAI-compatible) |
| `LLM_BASE_URL` | ex. `https://api.groq.com/openai/v1` |
| `LLM_MODEL` | ex. `qwen/qwen3.8-27b` |
| `CRON_SECRET` | chaîne aléatoire longue (protège les crons) |
| `UPLOAD_DIR` | `/tmp/documents` |

5. **Deploy**. Récupérez l'URL, par ex. `https://tender-ai-api.vercel.app`.
6. Vérifiez : `https://tender-ai-api.vercel.app/api/v1/health` doit renvoyer
   `"status": "ok"` et `"database_connected": true`.
   - si `database_connected` est `false` : l'URL Postgres est fausse ou la base
     n'autorise pas les connexions externes ;
   - si la page renvoie 404 : le **Root Directory** n'est pas `backend`.

`backend/vercel.json` contient déjà `maxDuration: 60` et les deux crons.

---

## Étape 3 — Projet Vercel « Frontend »

1. Ouvrez le projet frontend existant → **Settings → Environment Variables**.
2. Ajoutez, pour **Production** (et Preview si besoin) :

```
VITE_API_BASE_URL = https://tender-ai-api.vercel.app/api/v1
```

   ⚠️ **Variable de build** : elle est lue par Vite au moment du build. Il faut
   **redéployer** après l'avoir ajoutée (Deployments → ⋯ → Redeploy).

3. Vérifiez que le bundle ne contient plus `localhost:8000` :

```bash
# depuis la machine locale
curl -s https://tender-ai-nu.vercel.app | grep -o '/assets/[^"]*\.js' | head -1
```

Puis dans le fichier JS : recherchez `VITE`/`localhost`. L'URL de l'API doit être
celle de l'étape 2.

> **Sans `VITE_API_BASE_URL`**, le front appelle `/api/v1` sur sa propre origine
> (utile uniquement si l'API est servie par le même domaine).

### Autre option : proxy same-origin

Si vous préférez éviter le CORS et masquer l'URL de l'API, remplacez le contenu de
`frontend/vercel.json` par :

```json
{
  "framework": "vite",
  "buildCommand": "npm run build",
  "outputDirectory": "dist",
  "rewrites": [
    {
      "source": "/api/(.*)",
      "destination": "https://tender-ai-api.vercel.app/api/$1"
    },
    { "source": "/(.*)", "destination": "/index.html" }
  ]
}
```

Le front peut alors garder `VITE_API_BASE_URL` vide : `/api/v1/...` est relayé
côté Vercel.

---

## Étape 4 — Premier remplissage des données

La base est vide au premier déploiement : **aucune donnée fictive n'est insérée**.

1. Connectez-vous à l'application.
2. Onglet **Recherche** → ajoutez une source (ou vérifiez la source DGMP déjà
   fournie) → **Lancer la collecte**.
3. La collecte passe par le repli HTTP si Playwright est absent, et remplit les
   appels d'offres IT actifs du DGMP.

Les crons quotidiens (`05:00` collecte, `05:30` échéances, UTC) prennent ensuite
le relais. Sur le plan Hobby : 2 crons maximum, une exécution par jour.

Test manuel d'un cron (si `CRON_SECRET` est défini) :

```bash
curl -X POST https://tender-ai-api.vercel.app/api/v1/cron/collect \
  -H "Authorization: Bearer $CRON_SECRET"
```

---

## Dépannage

| Symptôme | Cause probable | Correctif |
|----------|----------------|-----------|
| « Backend hors ligne » + `localhost:8000` dans les messages | `VITE_API_BASE_URL` absente au build | ajouter la variable puis **redéployer** |
| 404 JSON `{"detail":"Not Found"}` | Root Directory / préfixe d'API incorrect | Root Directory = `backend`, URL en `/api/v1` |
| Erreur CORS dans la console | origine absente de `BACKEND_CORS_ORIGINS` | ajouter le domaine exact, sans slash final |
| `database_connected: false` | `DATABASE_URL` invalide, base endormie | vérifier l'URL, `?sslmode=require`, relancer |
| `ECONNRESET` / `Server disconnected` | connexion poolée coupée (Neon, proxy) ou cible qui ferme le socket | déjà mitigé (`pool_pre_ping`, `pool_recycle`) ; sinon réduire la concurrence |
| Collecte DGMP vide | sélecteurs modifiés sur le portail | vérifier `item_selector` = `#example tbody tr` |
| 504 sur collecte | > 60 s (limite Hobby) | collecter une source à la fois |

---

## Limites connues de Vercel pour ce projet

- **Pas de Playwright/Chromium** : les portails 100 % JavaScript ne sont pas
  collectables (le DGMP est statique, donc OK).
- **Pas d'OCR** pour les PDF scannés.
- **Uploads non persistants** (`/tmp`).
- **Cron Hobby** : 1 fois/jour, 2 jobs max.
- **Cold start** ~1–3 s après inactivité ; première requête plus lente (migrations).

Pour toutes les fonctionnalités (OCR, Playwright, uploads persistants, collecte
toutes les 3 h), utilisez plutôt le **blueprint Render Docker** (`render.yaml`) et
pointez `VITE_API_BASE_URL` vers Render : le front reste sur Vercel.

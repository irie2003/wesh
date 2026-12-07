# Déploiement de TENDER AI sur Vercel (Frontend) + Docker (Backend)

## Architecture de déploiement recommandée

Le projet **TENDER AI** est composé de deux services distincts :

1. **Frontend React / Vite (`frontend/`) → Vercel**
   - Hébergé directement sur Vercel grâce à [frontend/vercel.json](../frontend/vercel.json).
   - Build statique ultra-rapide (`npm run build` → `dist/`).

2. **Backend FastAPI (`backend/`) + PostgreSQL → Hébergeur Docker (Render, Railway, Fly.io ou VPS)**
   - **Pourquoi ne pas mettre le backend dans une fonction Serverless Vercel ?**
     Le backend embarque **Playwright + Chromium**, **Tesseract OCR** (`tesseract-ocr`, `tesseract-ocr-fra`), **PyMuPDF**, un stockage de documents (`UPLOAD_DIR`) et des tâches périodiques `asyncio` (collecte & scan d'échéances). Ces dépendances dépassent les limites de taille/durée et l'environnement stateless des fonctions Serverless Vercel.
   - Le [Dockerfile backend](../backend/Dockerfile) est déjà configuré pour s'exécuter directement sur n'importe quel hébergeur Docker : il exécute `alembic upgrade head` puis démarre `uvicorn` sur `${PORT:-8000}`.

---

## Étape 1 — Déployer la base PostgreSQL et le Backend Docker

### Option recommandée : Blueprint Render en 1 clic (`render.yaml`)

Le fichier [render.yaml](../render.yaml) à la racine provisionne automatiquement la base PostgreSQL (`tender-ai-db`) et le service Docker FastAPI (`tender-ai-api`) avec CORS préconfiguré pour `https://tender-ai-nu.vercel.app` :

1. Connectez-vous sur [dashboard.render.com](https://dashboard.render.com).
2. Cliquez sur **New + → Blueprint**.
3. Sélectionnez le dépôt GitHub **`irie2003/wesh`**.
4. Renseignez la variable secrète demandée `LLM_API_KEY` puis validez (**Apply**).
5. Une fois le déploiement prêt, récupérez l'URL publique du service (ex. `https://tender-ai-api.onrender.com`).

### Option manuelle (Railway, Fly.io ou VPS)

1. Créez une base **PostgreSQL** managée (ex. Render Postgres, Railway Postgres, Neon ou Supabase) et récupérez son URL (`postgres://...`, `postgresql://...` ou `postgresql+psycopg://...` — le backend convertit automatiquement vers `psycopg` v3).

2. Déployez le service Docker depuis le dossier **`backend`** (Root Directory : `backend`, Dockerfile : `backend/Dockerfile`) sur **Render**, **Railway**, **Fly.io** ou votre **VPS**.

3. Configurez les variables d'environnement du backend :
   - `APP_ENV=production`
   - `DATABASE_URL=postgresql+psycopg://...`
   - `LLM_API_KEY=...` *(votre clé API compatible OpenAI, ex. Featherless / Groq / OpenRouter)*
   - `LLM_BASE_URL=https://api.featherless.ai/v1`
   - `LLM_MODEL=Qwen/Qwen3-8B`
   - `BACKEND_CORS_ORIGINS=https://votre-projet.vercel.app`
   - `BACKEND_CORS_ORIGIN_REGEX=https://.*\.vercel\.app` *(optionnel, utile pour les URLs de preview Vercel)*
   - `UPLOAD_DIR=/app/storage/documents` *(montez un volume persistant sur `/app/storage` si disponible)*

4. Vérifiez que le backend répond sur `https://votre-backend.example.com/api/v1/health`.

---

## Étape 2 — Déployer le Frontend sur Vercel

### Option A : Via l'interface web Vercel (recommandée)

1. Poussez votre dépôt sur **GitHub**, **GitLab** ou **Bitbucket**.
2. Sur [vercel.com](https://vercel.com), cliquez sur **Add New… → Project** et importez le dépôt.
3. Dans **Project Settings / Configure Project** :
   - **Root Directory** : `frontend`
   - **Framework Preset** : `Vite`
   - **Build Command** : `npm run build`
   - **Output Directory** : `dist`
4. Ajoutez la variable d'environnement :
   - `VITE_API_BASE_URL` = `https://votre-backend.example.com/api/v1` *(sans slash final)*
5. Cliquez sur **Deploy**.

### Option B : Via Vercel CLI

```bash
npm i -g vercel
cd frontend
vercel
```

Lors de la première exécution, ajoutez `VITE_API_BASE_URL` dans les variables d'environnement du projet Vercel (`vercel env add VITE_API_BASE_URL production`), puis lancez :

```bash
vercel --prod
```

---

## Étape 3 — Vérification post-déploiement

1. Ouvrez votre URL Vercel (`https://votre-projet.vercel.app`).
2. Rendez-vous dans l'onglet **Paramètres** :
   - **Backend FastAPI** doit afficher l'URL HTTPS de votre API et le statut **Opérationnel**.
   - **PostgreSQL** et le **Moteur LLM** doivent être au vert.
3. Si une erreur CORS apparaît dans la console du navigateur, vérifiez que l'URL exacte du site Vercel figure bien dans `BACKEND_CORS_ORIGINS` (sans slash final) côté backend.

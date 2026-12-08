# TENDER AI

Plateforme SaaS intelligente de recherche, d'analyse documentaire par IA et de gestion des appels d'offres privés dans le secteur informatique et des solutions IT en Côte d'Ivoire.

> **État actuel du projet (Phase 5 — Veille périodique & matching profil entreprise)** :
> - **Phase 1** : architecture modulaire Frontend / Backend / Docker et interface SaaS complète.
> - **Phase 2** : migrations Alembic et CRUD Appels d'offres, Candidatures et Coffre-fort documentaire.
> - **Phase 3** : pipeline PDF/OCR (PyMuPDF + Tesseract) et analyse structurée via un moteur LLM compatible OpenAI.
> - **Phase 4** : collecteur automatisé (Playwright pour le HTML, flux RSS/Atom sans navigateur), gestion des sources en base, dédoublonnage des opportunités et notifications d'échéances idempotentes (scan manuel + tâche de fond).
> - **Phase 5** : collecte périodique en arrière-plan, profil entreprise persisté, scoring d'adéquation déterministe (mots-clés / secteurs / villes) et recommandations dashboard.
> - Aucune donnée fictive ni fausse exécution IA/scraping côté client : les modules affichent l'état réel de connexion avec le backend.

---

## Stack Technique

- **Frontend** : React, TypeScript, Vite, Tailwind CSS, Lucide React, Recharts
- **Backend** : Python, FastAPI, SQLAlchemy, Pydantic, PostgreSQL, Alembic
- **IA** : API compatible OpenAI (par défaut Featherless AI, configurable : Groq, vLLM, OpenRouter, Ollama…)
- **Automatisation** : Playwright / Chromium (sources HTML) et `httpx` (sources RSS)
- **Traitement documentaire** : PyMuPDF, Tesseract OCR
- **Infrastructure** : Docker & Docker Compose

---

## Structure du Projet

```text
TENDER-AI/
├── backend/              # API REST FastAPI, ORM SQLAlchemy, services IA/OCR/Collecte
├── frontend/             # Application web React + TypeScript + Tailwind CSS
├── docs/                 # Documentation d'architecture
├── docker-compose.yml    # Stack complète (PostgreSQL, Backend, Frontend)
├── .env.example          # Exemple de variables d'environnement
└── README.md
```

---

## Installation & Démarrage

### Option 1 : Démarrage Frontend uniquement (Développement UI)

Prérequis : **Node.js 20+** et **npm**.

```bash
cd frontend
npm install
npm run dev
```

L'application sera accessible sur `http://localhost:5173`.

Pour vérifier la compilation TypeScript et le build de production :

```bash
cd frontend
npm run typecheck
npm run build
```

---

### Option 2 : Démarrage Backend local (Python / FastAPI)

Prérequis : **Python 3.11+**, **PostgreSQL 15+**.

1. Copier le fichier d'environnement à la racine :
   ```bash
   cp .env.example .env
   ```
2. Renseigner `DATABASE_URL` et `LLM_API_KEY` dans `.env` (voir la section « Configuration du moteur IA » ci-dessous).
3. Créer un environnement virtuel et installer les dépendances :
   ```bash
   cd backend
   python -m venv .venv
   # Windows PowerShell : .venv\Scripts\Activate.ps1
   # Linux/macOS : source .venv/bin/activate
   pip install -r requirements.txt
   ```
4. Installer le navigateur Chromium utilisé par le collecteur Playwright :
   ```bash
   playwright install --with-deps chromium
   ```
5. Appliquer les migrations de base de données (Alembic) :
   ```bash
   alembic upgrade head
   ```
6. Lancer le serveur FastAPI :
   ```bash
   uvicorn app.main:app --reload --host 0.0.0.0 --port 8000
   ```
   Documentation interactive Swagger : `http://localhost:8000/docs`.

---

### Option 3 : Exécution avec Docker Compose

Prérequis : **Docker** et **Docker Compose**.

1. Créer le fichier `.env` à partir de `.env.example` :
   ```bash
   cp .env.example .env
   ```
2. Lancer les conteneurs :
   ```bash
   docker compose up --build
   ```

Services exposés par défaut :
- **Frontend** : `http://localhost:5173`
- **Backend FastAPI** : `http://localhost:8000` (`http://localhost:8000/docs`)
- **PostgreSQL** : `localhost:5432`

> L'image backend installe automatiquement Chromium (`playwright install --with-deps chromium`) : la collecte HTML fonctionne dès le démarrage, sans étape supplémentaire.

---

### Option 4 : Déploiement en production (Vercel)

Le guide dédié [DEPLOYMENT_VERCEL.md](docs/DEPLOYMENT_VERCEL.md) décrit la configuration complète :
frontend sur Vercel (`Root Directory: frontend`), **API FastAPI sur un second projet Vercel**
(`Root Directory: backend`, détection FastAPI automatique), PostgreSQL managé (Neon) et
collecte planifiée par **Vercel Cron**.

> Sans `VITE_API_BASE_URL` au moment du build, le front appelle `/api/v1` sur sa propre origine :
> l'API doit alors être déployée sur le même domaine. Pensez à **redéployer** après avoir ajouté la variable.

Pour les fonctionnalités complètes (OCR, Playwright, uploads persistants), le **blueprint Docker
Render** (`render.yaml`) reste l'option recommandée : seul `VITE_API_BASE_URL` change côté front.

---

## Configuration du moteur IA

Le backend n'utilise pas de SDK propriétaire. Il appelle n'importe quelle API **compatible OpenAI** (`POST /chat/completions`) configurée par variables d'environnement.

1. Créer une clé API chez le fournisseur choisi (Featherless AI, Groq, OpenRouter, vLLM auto-hébergé, Ollama…).
2. Renseigner les variables dans `.env` :
   ```env
   LLM_API_KEY=votre_cle
   LLM_BASE_URL=https://api.featherless.ai/v1
   LLM_MODEL=Qwen/Qwen3-8B
   ```
3. Redémarrer le backend (`uvicorn` ou `docker compose up -d backend`). L'état est visible sur `GET /api/v1/health` et dans la page « Paramètres ».

Options disponibles :

| Variable | Défaut | Rôle |
| --- | --- | --- |
| `LLM_API_KEY` | *(vide)* | Clé du fournisseur (obligatoire) |
| `LLM_BASE_URL` | `https://api.featherless.ai/v1` | URL de base de l'API compatible OpenAI |
| `LLM_MODEL` | `Qwen/Qwen3-8B` | Identifiant du modèle |
| `LLM_TIMEOUT_SECONDS` | `180` | Délai maximal par requête |
| `LLM_MAX_TOKENS` | `2048` | Nombre maximal de tokens générés |
| `LLM_TEMPERATURE` | `0.2` | Température d'échantillonnage |
| `LLM_ENABLE_THINKING` | `false` | Active la trace de raisonnement Qwen3 |
| `LLM_SEND_CHAT_TEMPLATE_KWARGS` | `true` | Envoie `chat_template_kwargs` (vLLM/Featherless) ; passer à `false` si le fournisseur refuse ce champ (Groq, OpenRouter) |

> **Exemple Groq** : `LLM_BASE_URL=https://api.groq.com/openai/v1`, `LLM_MODEL=qwen/qwen3.8-27b`, `LLM_SEND_CHAT_TEMPLATE_KWARGS=false`.

---

## Collecte automatisée & notifications d'échéances (Phase 4)

### Fonctionnement

- **Sources configurables** : chaque source est persistée en base (`collector_sources`) et décrit une URL, un type (`html` ou `rss`) et, pour le HTML, les sélecteurs CSS d'extraction.
- **Collecte HTML** : Playwright ouvre la page publique dans Chromium headless, attend le sélecteur d'opportunités puis extrait titre, lien, organisme, dates de publication et date limite.
- **Collecte RSS/Atom** : le flux est lu directement avec `httpx` et le parseur XML standard (aucun navigateur requis).
- **Dédoublonnage** : une opportunité est ignorée si son `source_url` existe déjà ou si le couple `(nom de source, titre)` est déjà présent. Chaque nouvelle détection crée une notification.
- **Notifications d'échéances** : un scan idempotent (`dedup_key = deadline:{tender_id}:{date}`) alerte sur les dates limites proches. Il est déclenché manuellement ou automatiquement en arrière-plan (lifespan FastAPI, sans dépendance à un scheduler externe).

### Ajouter une source (interface)

1. Ouvrir la page **Recherche & Collecte**.
2. Cliquer sur **Ajouter une source**.
3. Renseigner le nom, l'URL, le type (`HTML` ou `RSS`) et, pour le HTML, le sélecteur CSS de chaque opportunité (ex. `article.tender-card`) ainsi que les sélecteurs optionnels (titre, lien, organisme, dates).
4. Enregistrer, puis lancer **Collecter** sur la source ou **Lancer la collecte** pour toutes les sources actives.

### Ajouter une source (API)

```bash
curl -X POST http://localhost:8000/api/v1/search/sources \
  -H "Content-Type: application/json" \
  -d '{
    "name": "Portail marchés IT",
    "url": "https://exemple.ci/appels-offres",
    "source_type": "html",
    "item_selector": "article.tender-card",
    "title_selector": "h3 a",
    "link_selector": "h3 a",
    "organization_selector": ".organization",
    "published_selector": ".published",
    "deadline_selector": ".deadline",
    "default_city": "Abidjan"
  }'
```

Endpoints principaux :

| Méthode | Route | Rôle |
| --- | --- | --- |
| `GET` | `/api/v1/search/sources` | Lister les sources + état Playwright/Chromium |
| `POST` | `/api/v1/search/sources` | Créer une source |
| `PATCH` | `/api/v1/search/sources/{id}` | Modifier / activer / désactiver une source |
| `DELETE` | `/api/v1/search/sources/{id}` | Supprimer une source |
| `POST` | `/api/v1/search/run` | Lancer la collecte (`{"source_ids": [1,2]}` optionnel) |
| `GET` | `/api/v1/search/status` | État du collecteur et nombre de sources actives |
| `POST` | `/api/v1/notifications/scan-deadlines?horizon_days=7` | Scanner les échéances proches |

### Variables d'environnement Phase 4

| Variable | Défaut | Rôle |
| --- | --- | --- |
| `COLLECTOR_ENABLED` | `true` | Active/désactive la collecte |
| `COLLECTOR_USER_AGENT` | `TENDER-AI-Collector/1.0` | User-Agent envoyé aux portails |
| `COLLECTOR_TIMEOUT_SECONDS` | `45` | Délai maximal par page/flux |
| `COLLECTOR_MAX_ITEMS_PER_SOURCE` | `50` | Nombre maximal d'opportunités par source et par passage |
| `COLLECTOR_INTERVAL_MINUTES` | `180` | Intervalle de la collecte automatique en arrière-plan |
| `NOTIFICATION_SCAN_ENABLED` | `true` | Active le scan automatique en arrière-plan |
| `NOTIFICATION_SCAN_INTERVAL_MINUTES` | `360` | Intervalle entre deux scans automatiques |
| `NOTIFICATION_DEADLINE_DAYS` | `7` | Fenêtre par défaut du scan d'échéances |

> **Portails dynamiques** : pour les sites qui chargent leurs offres en JavaScript, utiliser `source_type: "html"` avec Playwright et vérifier les sélecteurs CSS dans l'inspecteur du navigateur. Pour les sites exposant un flux, préférer `rss` (plus léger et plus stable).

---

## Veille périodique & matching profil (Phase 5)

- **Collecte en arrière-plan** : dès le démarrage FastAPI, une tâche `asyncio` relance `POST /api/v1/search/run` à intervalle régulier (`COLLECTOR_INTERVAL_MINUTES`, 180 min par défaut), en plus du bouton manuel **Lancer la collecte**.
- **Profil entreprise** : un enregistrement unique est édité depuis **Paramètres** (`GET/PUT /api/v1/settings/profile`) : mots-clés, secteurs, villes, exclusions et seuil d'alerte.
- **Scoring déterministe** : chaque nouvel appel d'offres reçoit un `match_score` (0–100) et des `match_reasons`. Si le score dépasse le seuil, une notification `matched_tender` est créée (anti-doublon).
- **Recalcul** : `POST /api/v1/settings/profile/rematch` rescore tout le répertoire après une modification de profil.

Le matching ne nécessite pas de clé LLM. L'analyse IA (Phase 3) reste disponible pour un scoring documentaire plus riche.

---

## Feuille de Route Progressive

1. **Phase 1 — Terminée** : architecture globale, socle FastAPI/PostgreSQL, configuration Docker, interface SaaS React/TypeScript complète connectée au point de santé API.
2. **Phase 2 — Terminée** : migrations Alembic, CRUD complet Appels d'offres, Candidatures et Coffre-fort documentaire.
3. **Phase 3 — Terminée** : pipeline d'extraction PDF/OCR (PyMuPDF + Tesseract) et analyse structurée via le moteur LLM.
4. **Phase 4 — Terminée** : collecteur automatisé Playwright/RSS ciblant les sources configurées et système de notifications d'échéances (scan périodique + anti-doublon).
5. **Phase 5 — En cours** : veille périodique automatique (`COLLECTOR_INTERVAL_MINUTES`) et matching du profil entreprise (Paramètres → Recalculer les scores).

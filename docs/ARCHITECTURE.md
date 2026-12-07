# TENDER AI — Architecture Logicielle

## 1. Vision & Objectif
**TENDER AI** est une plateforme SaaS modulaire dédiée à la veille, l'analyse documentaire par IA (API LLM compatible OpenAI, modèle configurable via `LLM_MODEL`) et la gestion des soumissions d'appels d'offres privés dans le secteur informatique et des solutions IT en Côte d'Ivoire.

L'architecture repose sur une séparation stricte **Frontend / Backend**, une organisation par **modules métiers indépendants**, des **contrats d'API typés** et une conteneurisation **Docker** prête pour l'évolution.

---

## 2. Architecture Globale

```text
TENDER-AI/
├── docker-compose.yml              # Orchestration PostgreSQL, Backend FastAPI, Frontend
├── .env.example                    # Variables d'environnement de référence
├── README.md                       # Guide d'installation et démarrage
├── docs/
│   └── ARCHITECTURE.md             # Spécification d'architecture et feuille de route
├── backend/                        # API Python / FastAPI (architecture modulaire)
│   ├── Dockerfile
│   ├── requirements.txt
│   └── app/
│       ├── main.py                 # Point d'entrée FastAPI, CORS, enregistrement des routeurs
│       ├── core/
│       │   ├── config.py           # Configuration centralisée (Pydantic Settings)
│       │   └── database.py         # Engine SQLAlchemy, SessionLocal, Base déclarative
│       ├── models/                 # Modèles ORM SQLAlchemy (PostgreSQL)
│       │   ├── tender.py           # Appels d'offres & pièces jointes
│       │   ├── analysis.py         # Résultats d'analyse IA & scoring
│       │   ├── application.py      # Candidatures & suivi des soumissions
│       │   ├── document.py         # Coffre-fort documentaire entreprise
│       │   ├── collector.py        # Sources de collecte (HTML/RSS) configurables
│       │   ├── company_profile.py  # Profil unique pour le matching (Phase 5)
│       │   └── notification.py     # Alertes, rappels d'échéances & dédoublonnage
│       ├── schemas/                # Schémas Pydantic (validation requêtes/réponses)
│       │   ├── common.py           # Schémas de santé, pagination, statuts de modules
│       │   ├── collector.py        # Contrats CRUD sources & résultats de collecte
│       │   └── notification.py     # Notifications & résultat de scan d'échéances
│       ├── api/
│       │   └── v1/
│       │       ├── router.py       # Agrégateur des routeurs v1
│       │       └── endpoints/      # Routeurs REST indépendants par domaine
│       │           ├── health.py
│       │           ├── dashboard.py
│       │           ├── tenders.py
│       │           ├── search.py
│       │           ├── analysis.py
│       │           ├── applications.py
│       │           ├── documents.py
│       │           ├── assistant.py
│       │           ├── notifications.py
│       │           └── settings.py
│       └── services/               # Couche métier
│           ├── scraper/            # Collecte Playwright (HTML) & RSS, dédoublonnage, boucle périodique
│           ├── matching/           # Scoring profil entreprise / appels d'offres (Phase 5)
│           ├── notifications/      # Scan d'échéances idempotent (manuel + tâche de fond)
│           ├── ocr/                # Extraction texte & OCR (PyMuPDF + Tesseract)
│           └── ai/                 # Intégration LLM (API compatible OpenAI)
└── frontend/                       # SPA React + TypeScript + Vite + Tailwind CSS
    ├── Dockerfile
    ├── package.json
    ├── tsconfig.json
    ├── vite.config.ts
    └── src/
        ├── types/                  # Contrats TypeScript alignés sur l'API FastAPI
        ├── services/               # Client HTTP centralisé & hooks API
        ├── components/             # Layout SaaS, composants UI réutilisables, graphiques
        ├── pages/                  # 8 vues principales de l'application
        └── App.tsx                 # Routage et état de navigation
```

---

## 3. Découpage Modulaire & Flux de Données

| Module | Responsabilité Backend | Page Frontend associée | Statut |
|---|---|---|---|
| **Core / Health** | Vérification API, état PostgreSQL, configuration du moteur LLM, état du collecteur | Indicateur global + `/settings` | Prêt (`/api/v1/health`) |
| **Dashboard** | Agrégation KPIs, statistiques mensuelles, échéances | `Dashboard` | Prêt (données PostgreSQL) |
| **Tenders** | CRUD appels d'offres, statuts, sources | `Appels d'offres` | Prêt |
| **Search & Collector** | CRUD des sources, collecte Playwright (HTML) / RSS, dédoublonnage, boucle périodique | `Recherche & Collecte` | Prêt (Phases 4–5) |
| **AI Analysis** | Extraction PyMuPDF/Tesseract + analyse & scoring IA | `Analyse IA` | Prêt (Phase 3) |
| **Applications** | Pipeline de candidature, checklist de soumission | `Candidatures` | Prêt |
| **Documents** | Coffre-fort administratif (RCCM, DFE, attestations, CV) | `Documents` | Prêt |
| **AI Assistant** | Chat contextuel IA sur les dossiers & TdR | `Assistant IA` | Prêt |
| **Notifications** | Alertes échéances, nouvelles détections et matching profil | Drawer / Cloche header | Prêt (Phases 4–5) |
| **Company profile** | Profil unique, scoring déterministe, rematch | `Paramètres` | Prêt (Phase 5) |

---

## 4. Principes d'Évolutivité et d'Intégrité
1. **Zéro donnée inventée** : aucune donnée réelle fictive n'est injectée comme véritable appel d'offres. Tant que la base PostgreSQL et les collecteurs ne sont pas alimentés, l'interface affiche des états vides explicites.
2. **Transparence fonctionnelle** : chaque module expose son état d'intégration réel (Playwright/Chromium détecté ou non, base joignable, clé LLM configurée). Aucun succès n'est simulé côté client.
3. **Conteneurisation native** : chaque couche (`db`, `backend`, `frontend`) dispose de son environnement isolé configurable par `.env`.
4. **Idempotence** : la collecte et le scan d'échéances peuvent être relancés sans créer de doublons (clés `dedup_key` uniques en base).

---

## 5. Collecte automatisée & notifications (Phase 4)

### Modèle de données

- `collector_sources` : nom, URL, type (`html`/`rss`), sélecteurs CSS, valeurs par défaut (domaine, pays, ville), état d'activation et dernier résultat d'exécution.
- `notifications` enrichie : `tender_id` (FK vers `tenders`), `kind` (`new_tender`, `deadline`, `info`…) et `dedup_key` (index unique) pour garantir l'absence de doublon.

### Flux de collecte

```text
Source (html|rss)
   │
   ├─ html → Playwright/Chromium (headless) → sélecteurs CSS → items
   └─ rss  → httpx → parseur XML stdlib → items
   │
   ▼
Dédoublonnage (source_url ou (source_name, title))
   │
   ├─ existant → ignoré (skipped)
   └─ nouveau  → INSERT tender + notification "new_tender"
```

### Flux de notification d'échéance

```text
Tenders avec deadline_at dans [now, now + horizon]
   │
   ▼
dedup_key = deadline:{tender_id}:{YYYY-MM-DD}
   │
   ├─ clé déjà présente → ignoré
   └─ nouvelle          → INSERT notification (niveau info/warning/critical)
```

Le scan est déclenché :
- manuellement via `POST /api/v1/notifications/scan-deadlines?horizon_days=N` ;
- automatiquement par une tâche `asyncio` démarrée dans le `lifespan` FastAPI (`NOTIFICATION_SCAN_ENABLED`, `NOTIFICATION_SCAN_INTERVAL_MINUTES`).

### Robustesse

- Chaque source est traitée indépendamment : une erreur (réseau, sélecteur invalide, Chromium indisponible) n'interrompt pas les autres.
- Le dernier statut de chaque source (`success` / `partial` / `error`) et son message sont persistés et affichés dans l'interface.
- La collecte HTML attend le sélecteur d'opportunités avant extraction, avec un délai configurable (`COLLECTOR_TIMEOUT_SECONDS`).
- La collecte est aussi déclenchée automatiquement (`COLLECTOR_INTERVAL_MINUTES`) par le `lifespan` FastAPI.

---

## 6. Matching profil entreprise (Phase 5)

### Modèle

- `company_profiles` : enregistrement unique (id=1) — nom, activités, mots-clés, secteurs, villes, exclusions, seuil.
- `tenders.match_score` / `tenders.match_reasons` : score 0–100 et justifications lisibles.

### Flux

```text
Tender (création manuelle ou collecte)
   │
   ▼
fold accents + mots-clés / secteurs / villes / exclusions
   │
   ▼
match_score + match_reasons
   │
   ├─ score < seuil → silencieux
   └─ score ≥ seuil → notification kind=matched_tender (dedup_key unique)
```

Le dashboard privilégie les opportunités scorées par le profil ; à défaut, il retombe sur le scoring IA (Phase 3).

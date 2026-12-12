# Neural Lab — Phase 1 & Phase 2

A mobile-first, offline-first Deep Learning, Machine Learning, and Computer Vision learning companion built with React, TypeScript, Vite, Tailwind CSS, Dexie (IndexedDB v2), CodeMirror 6, KaTeX, and Pyodide WebAssembly.

## Architecture

- **Frontend (`src/`)**: React 19 + TypeScript + Tailwind CSS v4 + Vite PWA (`vite-plugin-pwa` + Workbox).
  - **Navigation (`AppShell`)**: Mobile-first 5-tab bottom bar (`Home`, `Learn`, `Practice`, `Python Lab`, `Profile`) + AI Tutor drawer.
  - **Persistence (`src/db/`)**: IndexedDB v2 via Dexie.js (`lessonProgress`, `challengeAttempts`, `snippets`, `activityLog`, `userPrefs`, `reviewItems`, `generatedChallenges`, `studyMaterials`, `executionHistory`, `papers`).
  - **Adaptive Engine & Spaced Repetition (`src/services/adaptiveEngine.ts`, `src/services/spacedRepetition.ts`)**: Rule-based mastery scoring across 10 topic categories, repeated-mistake pattern insights, SM-2 spaced repetition review scheduling, and adaptive daily challenge difficulty (`Auto`, `Beginner`, `Intermediate`, `Advanced`).
  - **Curriculum, Knowledge Graph & Visual Labs (`src/data/`, `src/components/learn/`)**: 6 curriculum modules (36 topics), 6 flagship lessons with KaTeX math & SVG diagrams, interactive 15-node Knowledge Graph, 4 interactive Deep Learning visual labs (`Neural Nets`, `Vision`, `Transformers`, `Optimization`), and Research Paper Companion (PDF extraction + offline notes).
  - **Daily Challenge Engine & Collections (`src/data/challenges.ts`, `src/data/collections.ts`)**: 17 offline challenges across 5 categories (`Coding`, `Concept`, `Mathematics`, `Debug`, `Research`), 5 curated collections, and Pyodide-validated AI challenge generation.
  - **Python Execution (`src/services/python/`)**: Modular `PythonRuntime` interface backed by a dedicated Pyodide Web Worker (`pyodide.worker.ts`) with CodeMirror 6 autocomplete, 8 categorized templates, and local execution history.
- **Backend (`server/index.mjs`, `server/research.mjs`)**: Express API server (`GET /api/health`, `POST /api/ai/tutor` with Socratic/Direct/Code Review modes, `POST /api/research/retrieve` for arXiv/Semantic Scholar/public URLs, `POST /api/ai/create-module`, `POST /api/ai/regenerate-lesson`, `POST /api/ai/generate-challenge`, `POST /api/ai/generate-materials`, `POST /api/paper/extract` using `unpdf`, `POST /api/ai/paper`) keeping all AI secrets strictly server-side.
- **Dynamic AI Curriculum & Personal Learning Library**: Create Quick Learn or Deep Dive modules on emerging topics (e.g., MAE, DINOv2, Token Merging) with verified source retrieval, JSON schema validation, Pyodide coding-test verification, offline persistence (`NeuralLabDB` v3 `dynamicModules`), Knowledge Graph linking, and module/lesson notes & regeneration.

## Setup Instructions

```bash
npm install
cp .env.example .env   # Optional: add GEMINI_API_KEY or OPENAI_API_KEY
```

### Development

```bash
npm run dev
```

Starts Vite (`http://localhost:5173`) with `/api` proxied to Express (`http://localhost:8787`).

### Production Build & Run

```bash
npm run build
npm start
```

Serves the built PWA (`dist/`) and `/api/*` endpoints on `http://localhost:8787`.

### Tests

```bash
npm test
```

## Environment Variables

Create `.env` from `.env.example` (never prefix secret keys with `VITE_`):

| Variable | Description | Default |
| :--- | :--- | :--- |
| `PORT` | Backend HTTP port | `8787` |
| `GEMINI_API_KEY` | Google Gemini API key for AI Tutor | _(unset)_ |
| `GEMINI_MODEL` | Gemini model ID | `gemini-2.5-flash` |
| `OPENAI_API_KEY` | Alternative OpenAI-compatible API key | _(unset)_ |
| `OPENAI_MODEL` | OpenAI-compatible model ID | `gpt-4o-mini` |
| `OPENAI_BASE_URL` | OpenAI-compatible API base URL | `https://api.openai.com/v1` |

When no AI key is configured, the app clearly indicates that AI Tutor configuration is needed while all offline features remain fully functional.

## Android APK & GitHub Releases

Neural Lab is wrapped with Capacitor (`capacitor.config.ts`, `android/`) so the full offline-first learning companion, Pyodide Python lab, interactive visualizations, and IndexedDB storage run natively as an Android APK.

### Automated GitHub Release APK

Pushing any `v*` tag triggers [`.github/workflows/release-apk.yml`](.github/workflows/release-apk.yml), which installs dependencies, runs `tsc` and `vitest`, builds the Vite bundle, syncs Capacitor Android, compiles `NeuralLab-<version>.apk` with JDK 21 + Gradle, and publishes a GitHub Release with the APK attached:

```bash
git push -u origin main --tags
```

### Local APK Build (requires JDK 21 & Android SDK)

```bash
npm run android:apk
```

Outputs `android/app/build/outputs/apk/debug/app-debug.apk`. Optionally set `VITE_API_BASE_URL=https://your-backend.example.com` at build time if connecting the APK to a remote AI Tutor backend.


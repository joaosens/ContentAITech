# ContentAITech — Autonomous Video Orchestration Engine

## Overview

**ContentAITech** is an enterprise-grade autonomous content brain and orchestration pipeline designed to source, script, direct, and orchestrate high-retention short-form developer media ("Dark Tech" / Vibecoding aesthetics). 

Engineered around strict decoupling, the repository acts exclusively as the ingestive and director core: it curates open-source trends, executes multi-tier LLM inference for punchy narration and kinetic 2.5D scene definitions, synchronizes word-level speech timestamps, integrates a human-in-the-loop Obsidian review lifecycle, and dispatches verified storyboard payloads into a headless external Remotion rendering engine.

---

## System Architecture

```text
[ Sourcing: GitHub / HN Algolia ]
              │
              ▼
  [ SQLite: content_pool.db ]
              │
              ▼
   [ Groq Dual-Stage LLM ]
   ├── Stage 1: Scriptwriter (temp=0.7) -> Humanized Speech Lines
   └── Stage 2: Art Director (temp=0.1) -> 2.5D Storyboard & Camera Transforms
              │
              ▼
   [ TTS & Audio Sync ]
   ├── ElevenLabs API / Local edge-tts fallback
   └── Word-boundary timestamp alignment (timings.json)
              │
              ▼
[ Human-in-the-Loop Obsidian Vault ]
   ├── State: #pending_review
   └── Transition: #approved (Obsidian REST API / Poller)
              │
              ▼
[ Engine Bridge & Dispatcher ]
   ├── Strict JSON schema sanitization & Z-gap validation
   └── Remote dispatch to cinematic-engine-lab-2.5d (Remotion CLI)
```

---

## Key Architectural Patterns

- **Decoupled Render Architecture:** Pure separation between orchestration/business logic and UI rendering. The orchestrator never renders video locally; it compiles deterministic configuration bundles (env configs, assets, storyboard JSON) and dispatches execution to an external 2.5D cinematic engine.
- **Dual-Stage LLM Compilation:**
  - *Stage 1 (Narrative Engine):* Generates bite-sized, colloquial speech lines optimized for TTS natural prosody (eliminating markdown artifacts and unpronounceable characters).
  - *Stage 2 (Spatial Art Direction):* Transforms narration lines into discrete 3D spatial scenes, assigning dynamic camera coordinates (`cameraX`, `cameraY`, `cameraZ`, `tiltX`, `tiltY`, `zoom`) and background Z-depths.
- **Fail-Fast HTTP Layer:** Specialized Axios handling with proactive SQLite connection release and backoff detection for rate limits (401, 403, 429).
- **Resilient TTS Fallback:** Primary synthesis via ElevenLabs with exact character-to-speech alignment, complemented by a local Python `edge-tts` synthesis engine for zero-dependency offline runs.
- **Human-in-the-Loop Approval:** Bi-directional synchronization with Obsidian Markdown vaults via local REST API, parsing metadata frontmatter and automated state triggers (`#pending_review` to `#approved`).

---

## Tech Stack

- **Core Runtime:** Node.js v24, TypeScript (ES2022, Bundler resolution)
- **Database:** SQLite3 with WAL mode and URL deduplication
- **LLM Engine:** Groq SDK (Llama-3.3-70b-versatile / Mixtral)
- **Voice Synthesis:** ElevenLabs REST API + Python 3 fallback (`edge-tts`, `mutagen`)
- **Scheduler & Automation:** `node-cron`, Axios
- **Downstream Rendering:** Remotion 2.5D Kinetic Engine (`cinematic-engine-lab-2.5d`)

---

## Repository Structure

```text
├── src/
│   ├── config/              # Typed environment validation and FailFast HTTP wrappers
│   ├── engine_bridge/       # Schema validators, Z-gap fixers, and engine dispatchers
│   ├── ingestion/           # GitHub REST & HackerNews Algolia crawlers with SQLite storage
│   ├── orchestration/       # Obsidian bridge, cron pollers, and ElevenLabs TTS sync
│   ├── types/               # TypeScript domain models and storyboard interfaces
│   └── verify.ts            # End-to-end integration test suite
├── prompts/                 # Specialized system prompts for Scriptwriter & Art Director
├── scripts/                 # Python Edge-TTS fallback synthesis utilities
└── package.json
```

---

## Getting Started

### Prerequisites

- Node.js >= 20.x (v24 recommended)
- Python >= 3.10 (optional, for local TTS fallback)
- External render engine installed: `cinematic-engine-lab-2.5d`

### Installation

```bash
# Clone the repository
git clone https://github.com/SensLabs/ContentAITech.git
cd ContentAITech

# Install dependencies
npm install
```

### Environment Configuration

Create a `.env` file in the root directory:

```env
ENV=development
DEBUG=false

# LLM Engine
GROQ_API_KEY=gsk_your_groq_api_key
GROQ_MODEL=llama-3.3-70b-versatile

# Voice Generation
ELEVENLABS_API_KEY=your_elevenlabs_key
ELEVENLABS_VOICE_ID=your_voice_id

# External Engine Path
CINEMATIC_ENGINE_PATH=C:/Sens/Design/engines/cinematic-engine-lab-2.5d

# Human Approval Bridge (Optional)
OBSIDIAN_VAULT_PATH=/path/to/vault
OBSIDIAN_REST_API_KEY=your_obsidian_key
```

### Execution

```bash
# Run content curation pipeline (GitHub + HackerNews)
npm run ingest

# Run content orchestration & generation
npm run orchestrate

# Run Obsidian approval watcher
npm run approval:watch

# Execute end-to-end integration verification
npm run verify:e2e
```
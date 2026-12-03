# ContentAITech — Máquina de Automação Dark Tech (Sens Labs)

Esteira 100% automatizada em **Node.js + TypeScript + Remotion + Python** para gerar vídeos verticais (`1080x1920`, `30fps`) com a **Cinematic Engine 2.5D** e curadoria editorial voltada para **vibecoders, devs e empreendedores**.

---

## Fluxo de Dados (End-to-End)

```text
GitHub (open source/alternativas pagas) + HackerNews (alto impacto Tech/IA)
        │
        ▼  [src/ingestion/ + filters.ts]
SQLite (data/content_pool.db)  ── status: pending
        │
        ▼  [src/orchestration/llm.ts -> Groq + GROQ_SYSTEM_PROMPT (.env)]
Storyboard 2.5D JSON (hook_audio, body_audio, storyboard[])
        │
        ▼  [src/orchestration/obsidian.ts]
Obsidian (SensLabs/Vault/YYYY-MM-DD-<slug>.md)
        │  tag: #pending_review  ──(revisão humana)──►  #approved
        ▼  [src/orchestration/cron_approval.ts + tts_dispatcher.ts]
ENV=development ──► Python scripts/local_tts.py (edge-tts gratuito / fallback ffmpeg)
ENV=production  ──► ElevenLabs TTS (/with-timestamps)
        │           + Playwright dark screenshot (se houver browser_screenshot)
        ▼           ──► assets/audio.mp3 + assets/timings.json + data/current_render.json
[src/orchestration/render.ts + src/remotion/engine/]
npx remotion render MainComposition out/video_final.mp4
        │
        ▼
Obsidian tag: #approved -> #published  |  SQLite: published  |  Limpeza de assets/
```

---

## Cinematic Engine 2.5D (`src/remotion/engine/`)

Todas as composições seguem estritamente a skill [.agents/skills/cinematic_engine_2.5d.md](file:///C:/Sens/Projects/ContentAITech/.agents/skills/cinematic_engine_2.5d.md):

1. **Palco 3D (`perspective: 1000px` + `preserve-3d`):**
   * O palco central em `MainComposition.tsx` roda dentro de `<CameraProvider>` (`<DynamicCamera>`) com `perspective: 1000px`, `perspectiveOrigin: '50% 45%'` e `transformStyle: 'preserve-3d'`.
   * HUD superior e barra inferior permanecem em *screen space*, enquanto o vídeo abre no frame 0 *in media res* (zoom-out rápido, zero tela preta).
2. **Câmera Dinâmica (`CameraProvider.tsx`):**
   * **Zero Frames Estáticos:** drifting contínuo (`1.0 -> 1.05` a cada 10s + pan suave + sway em `rotateY`).
   * **Reatividade por Cena e Palavra (`camera_events`):** snaps via `spring()` para `zoom_in`, `zoom_out`, `pan_left`, `pan_right`, `dolly_in`, `shake` e `static`, com foco por `camera_target` (`center`, `character`, `monitor`).
   * **Tremor Automático (`shake`):** dispara quando o locutor pronuncia palavras de impacto negativo (`erro`, `lixo`, `gargalo`, `caro`, etc.).
3. **Camadas Parallax (`Z: -500px`, `0px`, `+200..+320px`) & Componentes 2.5D:**
   * **Background (`-500px`):** `<BackgroundScenery />` com 3 cenários (`cyber_office`, `server_room`, `pixel_sky`) alternados via *Flash Cuts*.
   * **Midground (`0px`):** `<WorkspaceMidground />` (mesa, luminária com glow e monitor 3D) exibindo `TerminalWindow`, `CodeBlock` ou `BrowserPreview`.
   * **Foreground (`+200px` a `+320px`):** `<PixelCharacter />` (avatar pixel art com boca sincronizada ao áudio e poses `idle`/`talking`/`pointing`), `<FloatingUI />` (`floating_ui_chat`, `ui_notification`, `floating_icon`), `<VFX />` (`GlitchOverlay`, `PixelWipe`, `GlowParticles`) e `<KineticText3D />`.
4. **Legendas Dinâmicas (`KineticCaption.tsx` — Word-by-Word Bouncing):**
   * Clusters de até 4 palavras com *overshoot bounce* de `150%` via `spring()`, posicionamento orgânico (`-2deg` a `+2deg`, variação Y) e color-coding semântico (vermelho/laranja para dores, verde/cyan para soluções, branco para conexão).

---

## Curadoria de Conteúdo (`src/ingestion/`)

Os coletores priorizam conteúdo de alto impacto e amplo interesse (substituindo filtros B2B/vendas secos), usando correspondência exata por fronteira de palavra (`src/ingestion/filters.ts`):

* **GitHub (`github.ts`):** busca repositórios recentes com `stars >= GITHUB_MIN_STARS` nos tópicos `GITHUB_TOPICS` (ex.: `self-hosted`, `open-source-alternative`, `vibe-coding`, `ai-agents`, `local-llm`, `mcp`). Descarta projetos com `GITHUB_EXCLUDE_KEYWORDS` (`crm`, `sales`, `b2b`, `erp`, `boilerplate`, etc.) e dobra o peso de ranqueamento (`2x`) quando encontra `GITHUB_BOOST_KEYWORDS` (`alternative`, `self-hosted`, `free`, `replace`, `local`, `offline`).
* **HackerNews (`hackernews.ts`):** consulta até `50` stories nas últimas `HN_LOOKBACK_HOURS` com `points > HN_MIN_POINTS`, mantendo apenas títulos compatíveis com `HN_INCLUDE_KEYWORDS` (IA, lançamentos, open source, big techs, infraestrutura) e sem `HN_EXCLUDE_KEYWORDS`.
* **Auditoria na Origem (`db.ts`):** descarta automaticamente itens cujo `raw_text` tenha menos que `MIN_RAW_TEXT_LENGTH` caracteres.

---

## LLM como Diretor de Storyboard (`GROQ_SYSTEM_PROMPT`)

* **Prompt e Catálogo Completo da Engine:** o `GROQ_SYSTEM_PROMPT` vem do `.env` (persona viral TikTok/Reels), e `src/orchestration/llm.ts` anexa automaticamente `ENGINE_COMPONENT_CATALOG` (`src/orchestration/engine_catalog.ts`) com todos os componentes 2.5D (`BackgroundScenery`, `WorkspaceMidground`, `PixelCharacter`, `FloatingUI`, `VFX`, `CameraProvider`, `KineticCaption`) para o LLM dirigir a cena completa.
* **Schema JSON do Storyboard 2.5D:**
  ```json
  {
    "title": "Stack Open Source Grátis Para Vibecoders",
    "hook_audio": "Frase de impacto nos primeiros 3 segundos",
    "body_audio": "Narração direta de 60 a 120 palavras",
    "storyboard": [
      {
        "camera_action": "zoom_in | zoom_out | pan_left | pan_right | dolly_in | static",
        "3d_text_overlay": "Texto curto (máx 5 palavras)",
        "parallax_asset": "neon_grid | terminal_window | code_snippet | browser_screenshot | floating_icons",
        "asset_content": "Comando, código curto ou URL https real",
        "highlight_keywords": ["palavras", "chave"]
      }
    ]
  }
  ```
* **Resiliência e Compatibilidade:**
  * `validateVideoScript` valida e normaliza ações/assets do `storyboard` e também converte automaticamente notas antigas que ainda usavam `visual_commands`.
  * Em erro de geração ou validação JSON (`failed_generation`), o item é marcado como `status = 'failed'` no SQLite e a fila segue para o próximo `pending`.
  * Em HTTP `401`, `403` ou `429`, `FailFastError` (`src/config/http.ts`) fecha o SQLite no `finally` e encerra imediatamente com `process.exit(1)` sem loops de espera.

---

## Bypass de TTS em Desenvolvimento (Cost-Saving)

O dispatcher `src/orchestration/tts_dispatcher.ts` decide o motor de áudio conforme `ENV`:

* **`ENV=development` (padrão local):** **não chama a ElevenLabs**. Executa `scripts/local_tts.py` via `child_process.spawn` usando `edge-tts` gratuito (`LOCAL_TTS_VOICE=pt-BR-AntonioNeural`, com `boundary="WordBoundary"`) para gerar `assets/audio.mp3` e `assets/timings.json` reais palavra por palavra. Se o ambiente estiver offline, gera um fallback MP3 silencioso via `ffmpeg` com timings proporcionais (`2.8` palavras/s) para nunca bloquear testes visuais do Remotion.
* **`ENV=production`:** aciona normalmente `generateAudioWithTimings` (`src/orchestration/elevenlabs.ts`) na API oficial da ElevenLabs (`/with-timestamps`).

---

## O que é armazenado no Obsidian

Cada roteiro aprovado pelo LLM é gravado via filesystem local (`OBSIDIAN_VAULT_PATH`, se configurado) ou via *Obsidian Local REST API* em `SensLabs/Vault/YYYY-MM-DD-<slug>.md`:

1. **Frontmatter YAML:** `content_id`, `source`, `source_url`, `status` (`pending_review` → `published`), `created_at`.
2. **Tag de ciclo de vida no topo:** `#pending_review` → você revisa e altera para `#approved` → após exportar o `.mp4`, o pipeline altera para `#published`.
3. **Seções legíveis:** `## Hook (0s - 3s)`, `## Body` e `## Storyboard 2.5D` (cenas com `camera_action`, `parallax_asset`, `Texto 3D`, `Asset` e `Keywords`).
4. **Bloco JSON embutido (`<!-- RENDER_SCRIPT_JSON -->`):** payload `VideoScript` exato lido por `cron_approval.ts`.

*Binários (`audio.mp3`, `screenshot.png`, `timings.json`, `video_final.mp4`) ficam somente localmente.*

---

## Política Fail-Fast (HTTP 401 / 403 / 429)

Todas as integrações externas (`GitHub`, `HackerNews`, `Groq`, `Obsidian`, `ElevenLabs`) usam `failFastOnRateLimit` (`src/config/http.ts`). Em respostas `401`, `403` ou `429`, o pipeline imprime `[FAIL-FAST] ...`, fecha o SQLite no `finally` (evitando crash de handle na libuv/Windows) e finaliza imediatamente com `process.exit(1)`.

---

## Estrutura de Diretórios

```text
ContentAITech/
├── .agents/skills/cinematic_engine_2.5d.md  # Regras da Cinematic Engine 2.5D
├── .env.example                             # Template completo de variáveis
├── remotion.config.ts                       # Configuração Remotion (publicDir: ./assets)
├── scripts/
│   ├── local_tts.py                         # Gerador TTS gratuito (edge-tts + fallback ffmpeg)
│   └── requirements.txt                     # Dependências Python (edge-tts, mutagen)
├── src/
│   ├── config/
│   │   ├── env.ts                           # Leitura tipada do .env e requireEnv()
│   │   └── http.ts                          # FailFastError para HTTP 401/403/429
│   ├── types/index.ts                       # Contratos Storyboard 2.5D e payloads
│   ├── ingestion/
│   │   ├── db.ts                            # SQLite content_pool + isValidRawText()
│   │   ├── filters.ts                       # Matcher por palavra exata (include/exclude/boost)
│   │   ├── github.ts                        # Coleta GitHub (open source, vibecoding, alternativas)
│   │   ├── hackernews.ts                    # Coleta Algolia HN filtrada por alto impacto
│   │   └── index.ts                         # Runner runIngestion()
│   ├── orchestration/
│   │   ├── llm.ts                           # Storyboard via Groq + GROQ_SYSTEM_PROMPT (.env) + catálogo 2.5D
│   │   ├── engine_catalog.ts                # Catálogo dos componentes 2.5D enviado ao LLM
│   │   ├── obsidian.ts                      # Leitura/escrita local ou Obsidian REST API
│   │   ├── tts_dispatcher.ts                # ENV=development -> local_tts.py | prod -> ElevenLabs
│   │   ├── elevenlabs.ts                    # TTS oficial com character_level_timestamps
│   │   ├── screenshot.ts                    # Playwright dark-mode + fallback visual offline
│   │   ├── cron_approval.ts                 # Polling */10 * * * * para notas #approved
│   │   ├── render.ts                        # Render CLI, publicação e limpeza de assets/
│   │   └── index.ts                         # Runner runOrchestrationOnce()
│   ├── remotion/
│   │   ├── components/                      # TerminalWindow, CodeBlock, BrowserPreview, KineticCaption
│   │   ├── engine/                          # CameraProvider, BackgroundScenery, WorkspaceMidground, PixelCharacter, FloatingUI, VFX, ParallaxContainer, KineticText3D, ParallaxLayers
│   │   ├── MainComposition.tsx              # Composição 2.5D (1080x1920, 30fps)
│   │   ├── Root.tsx                         # Registro MainComposition + calculateMetadata
│   │   ├── styles.css                       # Fira Code + paleta Zinc/Dracula
│   │   └── index.ts                         # registerRoot(RemotionRoot)
│   └── verify.ts                            # Suíte de verificação E2E
├── assets/                                  # Assets temporários de render
├── data/                                    # SQLite content_pool.db e current_render.json
└── out/                                     # Vídeo final exportado (video_final.mp4)
```

---

## Variáveis de Ambiente (`.env`)

Copie `.env.example` para `.env` e ajuste suas chaves:

| Variável | Descrição |
| :--- | :--- |
| `ENV`, `DEBUG` | `development` ativa o bypass Python `local_tts.py`; `production` usa ElevenLabs |
| `GROQ_API_KEY`, `GROQ_MODEL`, `GROQ_TEMPERATURE`, `GROQ_MAX_COMPLETION_TOKENS`, `GROQ_TOP_P`, `GROQ_TIMEOUT_MS`, `GROQ_REASONING_EFFORT` | Chave Groq, modelo e parâmetros de geração/timeout |
| `GROQ_SYSTEM_PROMPT` | Prompt do Diretor de Storyboard 2.5D (suporta múltiplas linhas entre crases `` `...` ``) |
| `ELEVENLABS_API_KEY`, `ELEVENLABS_VOICE_ID`, `ELEVENLABS_MODEL_ID` | Credenciais da ElevenLabs usadas quando `ENV=production` |
| `PYTHON_BIN`, `LOCAL_TTS_VOICE` | Binário Python e voz neural do `edge-tts` em `ENV=development` (ex.: `pt-BR-AntonioNeural`) |
| `OBSIDIAN_VAULT_PATH`, `OBSIDIAN_VAULT_FOLDER`, `OBSIDIAN_API_URL`, `OBSIDIAN_REST_API_KEY`, `OBSIDIAN_ALLOW_SELF_SIGNED` | Caminho local do cofre (prioritário) ou conexão HTTP com Obsidian Local REST API |
| `GITHUB_TOKEN`, `GITHUB_LOOKBACK_DAYS`, `GITHUB_TOPICS`, `GITHUB_MIN_STARS`, `GITHUB_EXCLUDE_KEYWORDS`, `GITHUB_BOOST_KEYWORDS` | Curadoria de repositórios open source e alternativas a ferramentas pagas |
| `HN_MIN_POINTS`, `HN_LOOKBACK_HOURS`, `HN_INCLUDE_KEYWORDS`, `HN_EXCLUDE_KEYWORDS` | Curadoria de notícias de alto impacto no HackerNews |
| `MIN_RAW_TEXT_LENGTH` | Tamanho mínimo de `raw_text` para aceitar itens no SQLite (padrão `50`) |
| `CRON_APPROVAL_SCHEDULE`, `SQLITE_DB_PATH`, `VIDEO_FPS` | Cron de aprovação (`*/10 * * * *`), caminho do banco e FPS (`30`) |

---

## Comandos Principais

```powershell
# 1. Instalar dependências Node, Python (dev TTS) e Chromium Playwright
npm install
pip install -r scripts/requirements.txt
npx playwright install chromium

# 2. Ingestão curada (GitHub + HackerNews -> SQLite)
npm run ingest

# 3. Gerar Storyboard 2.5D via Groq e enviar nota #pending_review para o Obsidian
npm run orchestrate

# 4. Processar notas #approved (ciclo único ou cron contínuo)
npm run approval:once
npm run approval:watch

# 5. Renderizar vídeo manualmente ou abrir o preview 2.5D no Remotion Studio
npm run render:video
npm run studio

# 6. Verificação de tipos e suíte E2E
npm run typecheck
npm run verify:e2e
```

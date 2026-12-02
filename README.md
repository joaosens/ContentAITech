# ContentAITech — Máquina de Automação Dark Tech (Sens Labs)

Esteira 100% automatizada em **Node.js + TypeScript + Remotion** para gerar vídeos verticais (`1080x1920`, `30fps`) com estética **Developer Brutalism** (tema Zinc/Dracula `#18181B` / `#282A36`, fonte `Fira Code`, terminais, blocos de código e screenshots dark-mode).

---

## Fluxo de Dados (End-to-End)

```text
GitHub REST API + HackerNews (Algolia)
        │
        ▼  [src/ingestion/]
SQLite (data/content_pool.db)  ── status: pending
        │
        ▼  [src/orchestration/llm.ts -> Groq]
Roteiro JSON Estrito (hook_audio, body_audio, visual_commands)
        │
        ▼  [src/orchestration/obsidian.ts]
Obsidian Local REST API (SensLabs/Vault/YYYY-MM-DD-<slug>.md)
        │  tag: #pending_review  ──(revisão humana)──►  #approved
        ▼  [src/orchestration/cron_approval.ts]
ElevenLabs TTS (/with-timestamps) ──► assets/audio.mp3 + assets/timings.json
Playwright (dark-mode headless)   ──► assets/screenshot.png
Payload consolidado               ──► data/current_render.json
        │
        ▼  [src/orchestration/render.ts + src/remotion/]
npx remotion render MainComposition out/video_final.mp4
        │
        ▼
Obsidian tag: #approved -> #published  |  SQLite: published  |  Limpeza de assets/
```

---

## O que é armazenado no Obsidian

Cada roteiro gerado pela Groq é gravado via **Obsidian Local REST API** dentro da pasta configurada em `OBSIDIAN_VAULT_FOLDER` (padrão: `SensLabs/Vault/`), com o nome de arquivo:

`SensLabs/Vault/YYYY-MM-DD-<slug-do-titulo>.md`

O arquivo `.md` contém:

1. **Frontmatter YAML:**
   * `content_id`: ID da linha na tabela `content_pool` do SQLite.
   * `source`: `github` ou `hackernews`.
   * `source_url`: URL original do repositório ou thread.
   * `status`: `pending_review` (atualizado para `published` após o render).
   * `created_at`: timestamp ISO da criação.
2. **Tag de Ciclo de Vida no topo:**
   * Criada com `#pending_review`.
   * Você revisa o texto e troca manualmente para `#approved` quando quiser gerar o vídeo.
   * Após a exportação do `.mp4` com sucesso, o pipeline troca automaticamente `#approved` para `#published`.
3. **Seções legíveis para revisão humana:**
   * Título (`# <script.title>`) e link da fonte original.
   * `## Hook (0s - 3s)`: texto falado na abertura.
   * `## Body`: texto falado do corpo do vídeo.
   * `## Visual Commands`: lista dos blocos `terminal`, `code_block` e `browser_screenshot` com suas `highlight_keywords`.
4. **Bloco JSON embutido (`<!-- RENDER_SCRIPT_JSON -->`):**
   * Bloco ` ```json ` com o objeto `VideoScript` exato usado pelo `cron_approval.ts` para enviar o áudio à ElevenLabs, capturar screenshot no Playwright e alimentar o Remotion sem perda de estrutura.

> **Importante:** O Obsidian **não** armazena os arquivos `.mp3`, `.png` ou `.mp4`. Esses binários ficam apenas localmente durante a renderização (`assets/` e `out/video_final.mp4`).

---

## Política Fail-Fast (HTTP 403 / 429)

Todas as integrações externas (`GitHub`, `HackerNews`, `Groq`, `Obsidian`, `ElevenLabs`) passam por `failFastOnRateLimit` em `src/config/http.ts`:

* **Zero loops de espera ou retries** para driblar rate limit.
* Se qualquer API retornar **HTTP `403` ou `429`**, o erro completo é impresso no `console.error` (`[FAIL-FAST] ...`) e o processo é encerrado imediatamente com `process.exit(1)`.

---

## Estrutura de Diretórios

```text
ContentAITech/
├── .env.example                 # Template de variáveis de ambiente
├── remotion.config.ts           # Configuração Remotion (publicDir: ./assets)
├── src/
│   ├── config/
│   │   ├── env.ts               # Carregamento tipado do .env e requireEnv()
│   │   └── http.ts              # Detector Fail-Fast para HTTP 403/429
│   ├── types/index.ts           # Tipos TS compartilhados
│   ├── ingestion/
│   │   ├── db.ts                # SQLite (content_pool)
│   │   ├── github.ts            # Coleta de repositórios por tópico + README
│   │   ├── hackernews.ts        # Coleta Algolia HN (últimas 24h, >100 pts)
│   │   └── index.ts             # Runner runIngestion()
│   ├── orchestration/
│   │   ├── llm.ts               # Roteirista JSON estrito via Groq SDK
│   │   ├── obsidian.ts          # Leitura/escrita via Obsidian Local REST API
│   │   ├── elevenlabs.ts        # TTS with-timestamps -> audio.mp3 + timings.json
│   │   ├── screenshot.ts        # Playwright headless (color-scheme: dark)
│   │   ├── cron_approval.ts     # Polling */10 * * * * por notas #approved
│   │   ├── render.ts            # Render CLI, atualização Obsidian e limpeza
│   │   └── index.ts             # Runner runOrchestrationOnce()
│   ├── remotion/
│   │   ├── components/          # TerminalWindow, CodeBlock, BrowserPreview, KineticCaption
│   │   ├── MainComposition.tsx  # Composição principal 1080x1920
│   │   ├── Root.tsx             # Registro da MainComposition + calculateMetadata
│   │   ├── styles.css           # Fira Code + paleta Zinc/Dracula
│   │   └── index.ts             # registerRoot(RemotionRoot)
│   └── verify.ts                # Suíte E2E (5 checks sem gasto de API paga)
├── assets/                      # Assets temporários de render (audio.mp3, timings.json, screenshot.png)
├── data/                        # SQLite content_pool.db e current_render.json
└── out/                         # Vídeo final exportado (video_final.mp4)
```

---

## Variáveis de Ambiente (`.env`)

Copie `.env.example` para `.env` e preencha suas chaves:

| Variável | Descrição |
| :--- | :--- |
| `ENV`, `DEBUG` | Modo de execução (`development`/`production`) e debug |
| `GROQ_API_KEY`, `GROQ_MODEL`, `GROQ_TEMPERATURE`, `GROQ_MAX_COMPLETION_TOKENS`, `GROQ_TOP_P`, `GROQ_TIMEOUT_MS`, `GROQ_REASONING_EFFORT` | Chave Groq, modelo LLM (ex.: `openai/gpt-oss-120b` ou `llama-3.3-70b-versatile`) e parâmetros de geração/timeout |
| `ELEVENLABS_API_KEY`, `ELEVENLABS_VOICE_ID`, `ELEVENLABS_MODEL_ID` | Chave ElevenLabs, ID da voz e modelo TTS |
| `OBSIDIAN_REST_API_KEY`, `OBSIDIAN_API_URL`, `OBSIDIAN_ALLOW_SELF_SIGNED`, `OBSIDIAN_VAULT_FOLDER` | Conexão com o plugin Obsidian Local REST API e pasta de notas |
| `GITHUB_TOKEN`, `GITHUB_LOOKBACK_DAYS`, `GITHUB_TOPICS` | Token GitHub e filtros de busca por tópico |
| `HN_MIN_POINTS`, `HN_LOOKBACK_HOURS` | Filtros de pontuação e janela do HackerNews |
| `CRON_APPROVAL_SCHEDULE` | Expressão cron do polling (padrão `*/10 * * * *`) |
| `SQLITE_DB_PATH`, `VIDEO_FPS` | Caminho do SQLite (`data/content_pool.db`) e FPS (`30`) |

---

## Comandos Principais

```powershell
# 1. Instalar dependências e navegador Playwright (setup inicial)
npm install
npx playwright install chromium

# 2. Ingestão GitHub + HackerNews -> SQLite
npm run ingest

# 3. Gerar roteiro via Groq e enviar nota #pending_review para o Obsidian
npm run orchestrate

# 4. Processar notas #approved (1 ciclo único ou cron contínuo)
npm run approval:once
npm run approval:watch

# 5. Renderizar vídeo manualmente ou abrir o preview visual no Remotion Studio
npm run render:video
npm run studio

# 6. Verificação de tipos e suíte E2E
npm run typecheck
npm run verify:e2e
```

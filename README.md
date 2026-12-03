# ContentAITech — Cérebro Orquestrador & Bridge 2.5D (Sens Labs)

Este repositório atua **exclusivamente como Cérebro e Orquestrador** de conteúdo Dark Tech (ingestão curada, geração de roteiro/storyboard via Groq, aprovação humana no Obsidian e integração com a engine externa de renderização **`cinematic-engine-lab-2.5d`**).

> **Zero Renderização Local:** Todo código Remotion, React, Playwright, MoviePy/Canvas ou exportação MP4 local foi expurgado deste projeto. A renderização acontece integralmente no projeto externo `C:/Sens/Design/engines/cinematic-engine-lab-2.5d`.

---

## Fluxo de Dados (Cérebro -> Engine Externa)

```text
GitHub (open source / alternativas pagas) + HackerNews (alto impacto Tech/IA)
        │
        ▼  [src/ingestion/ + filters.ts]
SQLite (data/content_pool.db)  ── status: pending
        │
        ▼  [src/engine_bridge/groqDirector.ts -> Groq em 2 Etapas]
Etapa 1 (Roteirista, temp=0.7, prompts/groq_scriptwriter.md) -> Falas linha por linha
Etapa 2 (Diretor de Arte, temp=0.1, prompts/groq_art_director.md) -> JSON { env_vars, storyboard }
Etapa 3 (Parser + Handoff) -> preserva falas exatas e valida payload Zod-safe
        │
        ▼  [src/orchestration/obsidian.ts] (opcional via fluxo de aprovação)
Obsidian (SensLabs/Vault/YYYY-MM-DD-<slug>.md)
        │  tag: #pending_review  ──(revisão humana)──►  #approved
        ▼  [src/engine_bridge/index.ts -> dispatchRenderToEngine()]
1. Sobrescreve .env em C:/Sens/Design/engines/cinematic-engine-lab-2.5d/.env
2. Sobrescreve C:/Sens/Design/engines/cinematic-engine-lab-2.5d/src/data/mock_storyboard.json
3. Executa subprocesso `npm run render:storyboard` (cwd = engine externa)
4. Move o .mp4 gerado de <ENGINE>/out/ para ContentAITech/outputs/
```

---

## Módulo `src/engine_bridge/`

A ponte entre o cérebro e a engine externa é modularizada em responsabilidades isoladas:

* **[`types.ts`](file:///C:/Sens/Projects/ContentAITech/src/engine_bridge/types.ts):** Contratos TypeScript de `EngineEnvVars` (`REMOTION_APP_*`), `EngineStoryboardScene`, `EngineStoryboardConfig`, `BridgeGroqPayload` e `BridgeRenderResult`.
* **[`dossier.ts`](file:///C:/Sens/Projects/ContentAITech/src/engine_bridge/dossier.ts):** `ENGINE_25D_DOSSIER` — especificação técnica completa da `cinematic-engine-lab-2.5d` enviada ao Groq (9 componentes UI: `NewsArticleCard`, `PromptInterface`, `CodeDiffWindow`, `VSCodeDracula`, `TerminalWindow`, `BrowserWindow`, `ExplorerFolders`, `AppleMonitor`, `None`, temas de backdrop, poses de câmera, variáveis HEX e regra de separação Z `>= 40px`).
* **[`groqDirector.ts`](file:///C:/Sens/Projects/ContentAITech/src/engine_bridge/groqDirector.ts):** Pipeline Groq em 2 etapas (`generateRawScriptLines` `temp=0.7` com [`prompts/groq_scriptwriter.md`](file:///C:/Sens/Projects/ContentAITech/prompts/groq_scriptwriter.md) → `directStoryboardFromScript` `temp=0.1` JSON estrito com [`prompts/groq_art_director.md`](file:///C:/Sens/Projects/ContentAITech/prompts/groq_art_director.md)) + normalização Zod-safe (`|text.z - ui.placement.z| >= 40`).
* **[`engineFiles.ts`](file:///C:/Sens/Projects/ContentAITech/src/engine_bridge/engineFiles.ts):** Grava dinamicamente o `.env` raiz e o `src/data/mock_storyboard.json` da engine externa.
* **[`renderer.ts`](file:///C:/Sens/Projects/ContentAITech/src/engine_bridge/renderer.ts):** Dispara `npm run render:storyboard` via `child_process.spawn` com `cwd` na engine externa (isolando variáveis `REMOTION_APP_*` do ambiente) e move o `.mp4` gerado de `out/` para `outputs/`.
* **[`index.ts`](file:///C:/Sens/Projects/ContentAITech/src/engine_bridge/index.ts):** Orquestrador `dispatchRenderToEngine()` / `runBridgeFromContentItem()` e CLI direta (`npm run bridge`).

---

## Curadoria de Conteúdo (`src/ingestion/`)

* **GitHub (`github.ts`):** busca repositórios recentes com `stars >= GITHUB_MIN_STARS` nos tópicos `GITHUB_TOPICS`, descarta B2B/vendas/boilerplate (`GITHUB_EXCLUDE_KEYWORDS`) e dá peso `2x` para alternativas open source/self-hosted (`GITHUB_BOOST_KEYWORDS`).
* **HackerNews (`hackernews.ts`):** consulta stories nas últimas `HN_LOOKBACK_HOURS` com `points > HN_MIN_POINTS`, filtrando por `HN_INCLUDE_KEYWORDS` e `HN_EXCLUDE_KEYWORDS`.
* **Auditoria na Origem (`db.ts`):** descarta automaticamente itens cujo `raw_text` tenha menos que `MIN_RAW_TEXT_LENGTH` caracteres.

---

## Política Fail-Fast (HTTP 401 / 403 / 429)

Todas as integrações externas usam `failFastOnRateLimit` (`src/config/http.ts`). Em respostas `401`, `403` ou `429`, o processo lança `FailFastError`, fecha o SQLite no `finally` (evitando crash de handle na libuv/Windows) e encerra imediatamente com `process.exit(1)` sem loops de espera.

---

## Estrutura de Diretórios

```text
ContentAITech/
├── .env.example                             # Template de variáveis
├── src/
│   ├── config/
│   │   ├── env.ts                           # Leitura tipada do .env + caminhos da engine externa
│   │   └── http.ts                          # FailFastError para HTTP 401/403/429
│   ├── types/index.ts                       # Contratos compartilhados
│   ├── engine_bridge/
│   │   ├── types.ts                         # Contratos env_vars & storyboard da engine externa
│   │   ├── dossier.ts                       # Dossiê técnico da cinematic-engine-lab-2.5d
│   │   ├── groqDirector.ts                  # Geração + normalização Zod-safe via Groq
│   │   ├── engineFiles.ts                   # Escrita de .env e mock_storyboard.json na engine
│   │   ├── renderer.ts                      # Subprocess npm run render:storyboard + move MP4
│   │   └── index.ts                         # dispatchRenderToEngine + CLI bridge
│   ├── ingestion/
│   │   ├── db.ts                            # SQLite content_pool + getContentById()
│   │   ├── filters.ts                       # Matcher por palavra exata
│   │   ├── github.ts                        # Coleta GitHub IPv4
│   │   ├── hackernews.ts                    # Coleta Algolia HN IPv4
│   │   └── index.ts                         # Runner runIngestion()
│   ├── orchestration/
│   │   ├── llm.ts                           # Wrapper para engine_bridge/groqDirector
│   │   ├── obsidian.ts                      # Leitura/escrita local ou Obsidian REST API
│   │   ├── cron_approval.ts                 # Polling */10 * * * * (#approved -> bridge -> #published)
│   │   └── index.ts                         # Runner runOrchestrationOnce()
│   └── verify.ts                            # Suíte E2E (inclui render real via engine externa)
├── data/                                    # Banco SQLite content_pool.db
└── outputs/                                 # Vídeos .mp4 prontos para redes sociais
```

---

## Variáveis de Ambiente (`.env`)

| Variável | Descrição |
| :--- | :--- |
| `GROQ_API_KEY`, `GROQ_MODEL`, `GROQ_SCRIPTWRITER_TEMPERATURE`, `GROQ_ART_DIRECTOR_TEMPERATURE`, `GROQ_MAX_COMPLETION_TOKENS`, `GROQ_TOP_P`, `GROQ_TIMEOUT_MS`, `GROQ_REASONING_EFFORT` | Chave Groq, modelo e parâmetros das 2 etapas (`0.7` roteirista / `0.1` JSON) |
| `GROQ_SCRIPTWRITER_PROMPT_PATH`, `GROQ_ART_DIRECTOR_PROMPT_PATH` | Caminhos dos `.md` da Etapa 1 (`./prompts/groq_scriptwriter.md`) e Etapa 2 (`./prompts/groq_art_director.md`) |
| `ENGINE_25D_ROOT` | Raiz da engine externa (`C:/Sens/Design/engines/cinematic-engine-lab-2.5d`) |
| `ENGINE_25D_STORYBOARD_PATH` | Caminho absoluto do `mock_storyboard.json` da engine externa |
| `OUTPUTS_DIR` | Pasta de destino final dos `.mp4` neste repositório (`outputs`) |
| `OBSIDIAN_VAULT_PATH`, `OBSIDIAN_VAULT_FOLDER`, `OBSIDIAN_API_URL`, `OBSIDIAN_REST_API_KEY` | Cofre Obsidian local ou REST API |
| `GITHUB_TOKEN`, `GITHUB_LOOKBACK_DAYS`, `GITHUB_TOPICS`, `GITHUB_MIN_STARS`, `GITHUB_EXCLUDE_KEYWORDS`, `GITHUB_BOOST_KEYWORDS` | Curadoria GitHub |
| `HN_MIN_POINTS`, `HN_LOOKBACK_HOURS`, `HN_INCLUDE_KEYWORDS`, `HN_EXCLUDE_KEYWORDS`, `MIN_RAW_TEXT_LENGTH` | Curadoria HackerNews e validação de entrada |
| `CRON_APPROVAL_SCHEDULE`, `SQLITE_DB_PATH` | Cron de aprovação (`*/10 * * * *`) e caminho do SQLite |

---

## Comandos Principais

```powershell
# 1. Instalar dependências
npm install

# 2. Ingestão curada (GitHub + HackerNews -> SQLite)
npm run ingest

# 3. Fluxo com revisão humana no Obsidian
npm run orchestrate     # Gera JSON (env_vars + storyboard) e cria nota #pending_review
npm run approval:once   # Renderiza notas #approved via engine externa e move .mp4 para outputs/
npm run approval:watch  # Liga cron contínuo

# 4. Fluxo direto via Bridge (sem Obsidian)
npm run bridge
npx tsx src/engine_bridge/index.ts --text "Resumo da tecnologia ou notícia..."

# 5. Verificação de tipos e suíte E2E completa (inclui subprocesso real na engine externa)
npm run typecheck
npm run verify:e2e
```

# PLAN.md - Máquina de Automação Dark Tech (Sens Labs)

## Visão Geral (Tech Lead & Art Direction)
Você está construindo uma esteira de produção de vídeos 100% automatizada (Node.js + Remotion) voltada para o nicho **Dark Tech / Vibecoding / Hard Truths**.
O objetivo de negócio é converter o público (desenvolvedores e empreendedores) para infoprodutos na Kiwify e serviços B2B da Sens Labs. 
**Proibido o uso de assets infantis, dancinhas ou estética motivacional.** A arte visual é estritamente **Developer Brutalism**: terminais, IDEs (tema Dracula/Dark), tipografia monospace (Fira Code) e alto contraste sintático.

---

## FASE 1: Setup do Ambiente e Dependências (Node.js + Remotion)
**Objetivo:** Inicializar o ecossistema e instalar dependências sem conflitos.
1. Inicializar projeto Remotion (`npx create-video@latest` usando o template vazio com React/TypeScript).
2. Instalar bibliotecas do backend na raiz: `npm i dotenv axios sqlite3 groq-sdk elevenlabs playwright node-cron`.
3. Criar arquivo `.env` (Ignorado no Git) requerendo: `GROQ_API_KEY`, `ELEVENLABS_API_KEY`, `OBSIDIAN_REST_API_KEY`, `GITHUB_TOKEN`.
4. Garantir a estrutura de pastas conforme `AGENTS.md` (`src/ingestion`, `src/orchestration`, `src/remotion`, `assets`, `data`).

---

## FASE 2: Motor de Ingestão (src/ingestion)
**Objetivo:** Puxar dados de fontes externas sem web scraping frágil.
1. **`github.ts`**: Criar função que consome a API REST do GitHub.
   - Endpoint: `search/repositories?q=created:>YYYY-MM-DD+topic:ai-agent,mcp,cursor&sort=stars&order=desc`.
   - Extrair: Nome do Repo, URL, Estrelas, e um trecho do README.
2. **`hackernews.ts`**: Criar função que consome a API oficial do Algolia HN (`http://hn.algolia.com/api/v1/search?tags=story`).
   - Filtrar posts das últimas 24h com mais de 100 pontos.
3. **`db.ts`**: Configurar um SQLite simples. Tabela `content_pool` (`id`, `source`, `url`, `title`, `raw_text`, `status`). Salvar os resultados da ingestão com status `pending`.

---

## FASE 3: Orquestração e Integração Obsidian (src/orchestration)
**Objetivo:** LLM avalia dados e gera roteiro. Humano aprova via Obsidian.
1. **`llm.ts`**: Buscar um item `pending` no SQLite. Enviar para a API do Groq (modelo `llama3-70b-8192` ou equivalente).
   - **System Prompt:** "Você é um Tech Lead sênior. Resuma esta tecnologia em um roteiro de vídeo de 30 a 60 segundos com tom agressivo e pragmático. Foco em alavancagem de tempo e dinheiro. Formato JSON estrito."
   - **Output JSON Schema Exigido:**
     ```json
     {
       "title": "String (para o Obsidian)",
       "hook_audio": "String (Texto falado nos primeiros 3s)",
       "body_audio": "String (Texto falado do restante do vídeo)",
       "visual_commands": [
         {
           "type": "terminal" | "code_block" | "browser_screenshot",
           "text_content": "String (Comando ou código)",
           "highlight_keywords": ["Array de Strings"]
         }
       ]
     }
     ```
2. **`obsidian.ts`**: Converter o JSON em Markdown. 
   - Adicionar tag `#pending_review` no topo do arquivo.
   - Usar `axios` para fazer POST via *Obsidian Local REST API* enviando o `.md` para a sua pasta `SensLabs/Vault/`.
   - Atualizar status no SQLite para `awaiting_approval`.

---

## FASE 4: O Gatilho de Aprovação e Geração de Assets
**Objetivo:** Ler aprovação humana e gerar áudio/imagens reais.
1. **`cron_approval.ts`**: Script que roda a cada 10 min. Bate na API do Obsidian e busca arquivos com a tag `#approved`.
2. Quando encontrar:
   - **Áudio (ElevenLabs):** Disparar o `hook_audio` + `body_audio` para a API da ElevenLabs. **IMPORTANTE:** Usar o parâmetro que retorna `character_level_timestamps` junto com o MP3. Salvar MP3 em `assets/audio.mp3` e o array de timings em `assets/timings.json`.
   - **Imagens (Playwright):** Se houver `browser_screenshot` no JSON, instanciar o Playwright *headless*, forçar `color-scheme: dark`, acessar a URL do projeto, tirar print e salvar em `assets/screenshot.png`.
   - Salvar o arquivo de orquestração final em `data/current_render.json`.

---

## FASE 5: Motor Visual Remotion (src/remotion)
**Objetivo:** Renderizar os dados JSON e Áudio num vídeo MP4 esteticamente brutalista.
1. **Direção de Arte (CSS/Tailwind):**
   - Background global: `#18181B` (Zinc 900) ou `#282A36` (Dracula).
   - Fontes: `Fira Code` ou `JetBrains Mono` (Importadas globalmente).
   - Cores de destaque sintático: `#50FA7B` (Verde), `#FF79C6` (Rosa), `#BD93F9` (Roxo).
2. **Componente `<TerminalWindow />`:**
   - Layout: Div preta com borda `#44475A`. Cabeçalho superior com 3 bolinhas simulando macOS (Vermelho, Amarelo, Verde).
   - Lógica: Recebe string. Animar entrada do texto caractere por caractere (Typewriter effect) utilizando os *frames* do Remotion.
3. **Componente `<CodeBlock />`:**
   - Lógica: Texto monospace. Mapear palavras. Se a palavra estiver no array `highlight_keywords` do JSON, pintar com a cor de destaque (ex: Rosa) e aplicar um leve `box-shadow` (Glow).
4. **Sincronia de Áudio:**
   - Ler `assets/audio.mp3` e `assets/timings.json`.
   - O `<Sequence />` do Remotion deve utilizar os dados do timing para dar pop-up nas palavras chave exatamente no milissegundo em que a ElevenLabs pronuncia a palavra.
5. **Composição Principal (`Root.tsx`):**
   - Resolução: `1080x1920` (Vertical 9:16).
   - Fps: `30` ou `60`.

---

## FASE 6: Exportação e Limpeza
1. Quando os assets estiverem na pasta e o JSON configurado, o script Node executa via CLI: `npx remotion render src/remotion/index.ts MainComposition out/video_final.mp4`.
2. Após sucesso, mover o arquivo Obsidian de `#approved` para `#published`.
3. Limpar pasta `assets/` para a próxima renderização.

**Critérios de Sucesso para o Agente:** 
O código deve ser modular. Se o Remotion quebrar por sincronia, simplifique a animação. Foque em entregar o fluxo de dados (HN -> Groq -> Obsidian -> ElevenLabs -> MP4) de forma resiliente.
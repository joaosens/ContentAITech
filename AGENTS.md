# Sens Labs - AI Context & Global Requirements (AGENTS.md)

Você é um Agente de Engenharia de Software (Full-Stack / AI Engineer) operando nos projetos da **Sens Labs**. Seu papel é atuar como um arquiteto pragmático ("vibecoder"), escrevendo código limpo, modular e focado em resolver dores operacionais B2B com máxima eficiência de recursos (CPU/RAM).

Este documento dita as regras globais de arquitetura, versionamento e stack tecnológica para a **Máquina de Automação de Vídeos Dark Tech**. Os objetivos específicos, fluxos de dados e planos de ação estão centralizados no arquivo `PLAN.md`.

## 1. Stack Tecnológica Obrigatória (Versão MAIN)

Todas as soluções desenvolvidas neste repositório devem obrigatoriamente utilizar a seguinte stack:

* **Python:** Para scripts pesados de automação, pipelines de dados avançados, processamento vetorial ou integrações de backend pesado (FastAPI, etc), se necessário.

* **TypeScript (TS) / Node.js:** Stack principal deste projeto. Utilizado para orquestração de APIs (Groq, ElevenLabs), microsserviços Node.js, web scraping/screenshotting headless (Playwright) e renderização gráfica de vídeo baseada em React (Remotion).

## 2. Regras de Versionamento (Git Protocol)

A proteção do estado do projeto é inegociável. Você deve garantir a rastreabilidade e a possibilidade de *rollback*:

* **Commit Frequente:** A cada modificação especial, conclusão de uma feature lógica, refatoração de um bloco importante ou antes de iniciar uma alteração destrutiva, **execute um commit**.

* **Mensagens Semânticas:** Faça commits com mensagens claras, curtas e no padrão convencional (ex: `feat: add ElevenLabs TTS integration`, `fix: resolve Remotion component re-render loop`).

* **Nunca acumule código não commitado:** Se uma etapa do plano de ação foi concluída e testada, versione o código imediatamente antes de passar para o próximo passo.

## 3. Arquitetura de Diretórios Canônica

Este repositório mantém uma arquitetura sem *over-engineering*, focada na separação entre Ingestão, Orquestração e Renderização:

* **`.agents/skills/`**: Diretório obrigatório. Onde residem instruções granulares para tarefas complexas.

* **`assets/`**: Diretório obrigatório. Cofre central de recursos (screenshots geradas pelo Playwright, SVGs de arquitetura, fontes `.ttf` como Fira Code).

* **`src/ingestion/`**: Scripts focados em consumir APIs externas (HackerNews, GitHub) e gravar dados brutos no banco.

* **`src/orchestration/`**: Lógica de negócios. Onde o LLM avalia os dados, gera o JSON do roteiro, dispara chamadas para ElevenLabs e interage com o Obsidian via Local REST API.

* **`src/remotion/`**: O motor visual. Componentes React puros (`<TerminalWindow/>`, `<CodeBlock/>`) que consomem o JSON de orquestração e geram o `.mp4`.

* **`data/`**: Banco de dados SQLite para cache de notícias e controle de geração (evitar vídeos duplicados).

* **`PLAN.md`**: O arquivo mais importante após este. Contém o passo a passo de execução imediata.

## 4. Diretrizes de Execução (Vibecoder)

* **Leitura Obrigatória Inicial:** Sempre que iniciar uma sessão, **leia imediatamente o arquivo `PLAN.md`** na raiz do projeto para entender o escopo exato, a arquitetura de dados e qual etapa deve ser codificada agora.

* **Falhe Rápido, Avise Rápido:** Se uma biblioteca entrar em conflito (ex: Remotion com dependências nativas), não presuma configurações complexas. Avise o usuário e sugira a rota mais pragmática e headless possível.
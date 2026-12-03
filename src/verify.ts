import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { env } from './config/env';
import {
  buildEngineStoryboardConfig,
  dispatchRenderToEngine,
  loadArtDirectorPrompt,
  loadScriptwriterPrompt,
  normalizeStoryboardScenes,
  sanitizeSpeechLine,
  syncStoryboardWithAudio,
  validateBridgePayload,
} from './engine_bridge';
import { runIngestion } from './ingestion';
import { closeDb, initDb, insertContentItem, listContent } from './ingestion/db';
import { formatScriptToMarkdown, parseApprovedMarkdown } from './orchestration/obsidian';
import type { BridgeGroqPayload, ContentItem } from './types';

function testBridgeValidationAndZGapFix(): void {
  const rawPayload = {
    title: 'Bridge Z-Gap & Env Sanitization',
    hook_audio: 'Teste rápido do contrato da engine externa.',
    body_audio: 'Garante separação mínima de profundidade e cores HEX válidas.',
    env_vars: {
      REMOTION_APP_ACCENT_COLOR: 'cor-invalida',
      REMOTION_APP_ALERT_COLOR: '#F5A524',
      REMOTION_APP_SPRING_SPEED: 1.25,
      REMOTION_APP_OUTPUT_FILENAME: 'meu episodio teste',
    },
    storyboard: [
      {
        id: 'scene-01',
        name: '01 · Hook',
        durationInSeconds: 2,
        backdrop: { theme: 'dark-tech', zDepth: -780 },
        camera: {
          from: { cameraX: -20, cameraY: 10, cameraZ: -10, tiltX: 2, tiltY: -3, zoom: 0.94 },
          to: { cameraX: 0, cameraY: 0, cameraZ: 30, tiltX: 0, tiltY: 1, zoom: 1.05 },
        },
        text: { headline: 'Colisão proposital', z: 85, variant: 'pop', font: 'display', position: 'top' },
        ui: {
          type: 'TerminalWindow',
          placement: { x: 0, y: 540, z: 80, rotateX: 1, rotateY: -3, rotateZ: 0, scale: 1.04 },
          states: { title: 'zsh', activeCommand: 'npm run bridge', isFocused: true },
        },
        transitionOut: 'cut',
      },
    ],
  };

  const validated = validateBridgePayload(rawPayload);
  assert.equal(validated.env_vars.REMOTION_APP_ACCENT_COLOR, '#32E6E2');
  assert.equal(validated.env_vars.REMOTION_APP_OUTPUT_FILENAME, 'meu-episodio-teste.mp4');
  assert.ok(
    Math.abs(validated.storyboard[0].text.z - validated.storyboard[0].ui.placement.z) >= 40,
    'normalizeStoryboardScenes deve corrigir colisão Z automaticamente',
  );

  const wrappedScenes = normalizeStoryboardScenes({ scenes: rawPayload.storyboard }, 'Fallback');
  assert.equal(wrappedScenes.length, 1);

  const scriptwriterPrompt = loadScriptwriterPrompt();
  assert.ok(scriptwriterPrompt.includes('Hook impactante'), 'groq_scriptwriter.md deve definir Hook impactante');
  assert.ok(scriptwriterPrompt.includes('1.5s'), 'groq_scriptwriter.md deve definir ritmo 1.5s');
  assert.ok(
    scriptwriterPrompt.includes('REGRA CRÍTICA PARA TTS'),
    'groq_scriptwriter.md deve conter REGRA CRÍTICA PARA TTS',
  );
  assert.strictEqual(
    sanitizeSpeechLine('**#1** `Teste` *limpo*!'),
    '1 Teste limpo!',
    'sanitizeSpeechLine deve remover markdown sem alterar texto falado',
  );

  const artDirectorPrompt = loadArtDirectorPrompt();
  assert.ok(artDirectorPrompt.includes('NewsArticleCard'), 'groq_art_director.md deve documentar NewsArticleCard');
  assert.ok(artDirectorPrompt.includes('CodeDiffWindow'), 'groq_art_director.md deve documentar CodeDiffWindow');
  assert.ok(artDirectorPrompt.includes('Motion Graphics'), 'groq_art_director.md deve conter diretrizes de Motion Graphics');
  assert.ok(artDirectorPrompt.includes('env_vars'), 'groq_art_director.md deve documentar env_vars');
  assert.ok(artDirectorPrompt.includes('storyboard'), 'groq_art_director.md deve documentar storyboard');
  assert.ok(
    artDirectorPrompt.includes('REMOTION_APP_OUTPUT_FILENAME'),
    'groq_art_director.md deve documentar REMOTION_APP_OUTPUT_FILENAME',
  );

  const directorStylePayload = validateBridgePayload(
    {
      env_vars: { REMOTION_APP_OUTPUT_FILENAME: 'teste-array-highlights.mp4' },
      storyboard: {
        scenes: [
          {
            id: 's1',
            name: 'Hook',
            durationInSeconds: 2.5,
            backdrop: { theme: 'dark-tech', zDepth: -780 },
            camera: { from: { zoom: 0.94 }, to: { zoom: 1.06 } },
            text: { headline: 'IA Sem Código', variant: 'slam', position: { z: 150 }, highlights: ['IA', 'Código'] },
            ui: { type: 'PromptInterface', position: { z: 80 }, states: { promptText: 'Oi' } },
            transitionOut: 'cut',
          },
        ],
      },
    },
    'Fallback Title',
  );
  assert.equal(directorStylePayload.title, 'IA Sem Código');
  assert.equal(directorStylePayload.storyboard[0].text.highlights?.IA?.color, '#32E6E2');

  const baseConfig = buildEngineStoryboardConfig(validated);
  const syncedConfig = syncStoryboardWithAudio(baseConfig, 6.5, 'audio/voice.mp3');
  const syncedTotal = syncedConfig.scenes.reduce((sum, s) => sum + s.durationInSeconds, 0);
  assert.ok(syncedTotal >= 6.49, `Duração sincronizada (${syncedTotal}s) deve cobrir o áudio (6.5s)`);
  assert.equal(syncedConfig.audio?.src, 'audio/voice.mp3');
  assert.equal(syncedConfig.audio?.durationInSeconds, 6.5);

  console.log('[verify] 1/4 Bridge schema + GROQ_SYSTEM_PROMPT_PATH (.md) + syncStoryboardWithAudio OK');
}

function testObsidianRoundtrip(): void {
  const sampleItem: ContentItem = {
    id: 42,
    source: 'hackernews',
    url: 'https://news.ycombinator.com',
    title: 'Teste Bridge Obsidian',
    raw_text: 'Payload de teste para validar roundtrip Markdown do bridge externo.',
    status: 'pending',
  };

  const samplePayload = validateBridgePayload({
    title: 'Episódio Bridge 2.5D',
    hook_audio: 'Hook de teste.',
    body_audio: 'Corpo do episódio de teste.',
    env_vars: {
      REMOTION_APP_ACCENT_COLOR: '#32E6E2',
      REMOTION_APP_OUTPUT_FILENAME: 'episodio-bridge.mp4',
    },
    storyboard: [
      {
        id: 'scene-01-news',
        name: '01 · Wire',
        durationInSeconds: 2.5,
        backdrop: { theme: 'dark-tech', showDarkGradient: true, showSciFiGrid: true, showAsciiPattern: true, zDepth: -780 },
        camera: {
          from: { cameraX: -20, cameraY: 12, cameraZ: -10, tiltX: 2, tiltY: -4, zoom: 0.95 },
          to: { cameraX: 8, cameraY: -6, cameraZ: 30, tiltX: -1, tiltY: 2, zoom: 1.05 },
        },
        text: { badge: 'WIRE', headline: 'Bridge ativo', startFrame: 4, variant: 'pop', font: 'display', position: 'top', z: 150 },
        ui: {
          type: 'NewsArticleCard',
          placement: { x: 0, y: 540, z: 80, rotateX: 1.5, rotateY: -3, rotateZ: -0.5, scale: 1.05 },
          states: { source: 'HN', title: 'Teste Bridge', summary: 'Resumo curto', isFocused: true },
        },
        transitionOut: 'cut',
      },
    ],
  });

  const pendingMd = formatScriptToMarkdown(sampleItem, samplePayload);
  assert.equal(parseApprovedMarkdown('SensLabs/Vault/test.md', pendingMd), null);

  const approvedMd = pendingMd.replace('#pending_review', '#approved');
  const parsed = parseApprovedMarkdown('SensLabs/Vault/test.md', approvedMd);
  assert.ok(parsed !== null);
  assert.equal(parsed.contentId, 42);
  assert.ok(parsed.script !== undefined);
  assert.equal(parsed.script.env_vars.REMOTION_APP_OUTPUT_FILENAME, 'episodio-bridge.mp4');
  assert.equal(parsed.script.storyboard[0].ui.type, 'NewsArticleCard');

  const rawEditorialMd = [
    '---',
    'source_url: "https://github.com/senslabs/example"',
    '---',
    '#approved',
    '',
    '# Novo Runtime Local 2.5D',
    '',
    'Ferramenta open source para rodar agentes locais sem custo de nuvem.',
  ].join('\n');
  const parsedRaw = parseApprovedMarkdown('SensLabs/Vault/raw-editorial.md', rawEditorialMd);
  assert.ok(parsedRaw !== null);
  assert.equal(parsedRaw.script, undefined);
  assert.equal(parsedRaw.title, 'Novo Runtime Local 2.5D');
  assert.ok(parsedRaw.rawBody.includes('agentes locais'));

  console.log('[verify] 2/4 Obsidian Markdown roundtrip (JSON + editorial bruto) OK');
}

async function testLiveIngestion(): Promise<void> {
  const first = await runIngestion();
  assert.ok(first.fetchedGithub + first.fetchedHackerNews > 0, 'Ingestão deve retornar itens reais');

  await initDb();
  try {
    const existing = await listContent(1);
    assert.ok(existing.length > 0, 'SQLite deve conter itens após ingestão');
    const reinserted = await insertContentItem({
      source: existing[0].source,
      url: existing[0].url,
      title: existing[0].title,
      raw_text: existing[0].raw_text,
      status: 'pending',
    });
    assert.equal(reinserted, false, 'Reinserção de URL existente deve ser ignorada pelo SQLite');
  } finally {
    await closeDb();
  }

  console.log(
    `[verify] 3/4 Ingestão live + deduplicação OK (GitHub=${first.fetchedGithub}, HN=${first.fetchedHackerNews})`,
  );
}

async function testExternalEngineBridgeSubprocess(): Promise<void> {
  const engineEnvPath = path.resolve(env.ENGINE_25D_ROOT, '.env');
  const storyboardPath = path.resolve(env.ENGINE_25D_STORYBOARD_PATH);
  const engineAudioPath = path.resolve(env.ENGINE_25D_AUDIO_PATH);

  const hadEngineEnv = fs.existsSync(engineEnvPath);
  const originalEngineEnv = hadEngineEnv ? fs.readFileSync(engineEnvPath, 'utf-8') : null;
  const originalStoryboard = fs.readFileSync(storyboardPath, 'utf-8');
  const hadEngineAudio = fs.existsSync(engineAudioPath);
  const originalEngineAudio = hadEngineAudio ? fs.readFileSync(engineAudioPath) : null;

  let renderedFilePath: string | null = null;
  let handoffDirToClean: string | null = null;

  try {
    const testPayload: BridgeGroqPayload = validateBridgePayload({
      title: 'E2E External Engine Bridge',
      hook_audio: 'Bridge ativo.',
      body_audio: 'Teste de renderização externa na cinematic-engine-lab-2.5d.',
      env_vars: {
        ENV: 'production',
        DEBUG: 'false',
        REMOTION_APP_ACCENT_COLOR: '#32E6E2',
        REMOTION_APP_ALERT_COLOR: '#F5A524',
        REMOTION_APP_WINDOW_BG: '#0b0e14',
        REMOTION_APP_DIFF_ADD_COLOR: '#10b981',
        REMOTION_APP_DIFF_REMOVE_COLOR: '#ef4444',
        REMOTION_APP_HANDLE: '@senslabs',
        REMOTION_APP_DIRECTOR_NAME: 'MIZAK',
        REMOTION_APP_BRAND_NAME: 'SENS LABS',
        REMOTION_APP_CTA_KEYWORD: 'BRIDGE',
        REMOTION_APP_SPRING_SPEED: '1.1',
        REMOTION_APP_ENABLE_HEAVY_PARTICLES: 'true',
        REMOTION_APP_OUTPUT_FILENAME: 'verify-bridge-test.mp4',
      },
      storyboard: [
        {
          id: 'scene-01-bridge',
          name: '01 · Bridge Wire',
          durationInSeconds: 2,
          backdrop: {
            theme: 'dark-tech',
            showDarkGradient: true,
            showSciFiGrid: true,
            showAsciiPattern: true,
            zDepth: -780,
          },
          camera: {
            from: { cameraX: -24, cameraY: 14, cameraZ: -20, tiltX: 2, tiltY: -4, zoom: 0.94 },
            to: { cameraX: 8, cameraY: -6, cameraZ: 35, tiltX: -1, tiltY: 2, zoom: 1.06 },
          },
          text: {
            badge: 'BRIDGE // LIVE',
            headline: 'Engine Externa 2.5D',
            startFrame: 4,
            variant: 'pop',
            font: 'display',
            position: 'top',
            z: 155,
            highlights: {
              Externa: { color: '#32E6E2', scaleBoost: 1.15, glow: true, glowColor: 'rgba(50,230,226,0.7)' },
              '2.5D': { color: '#F5A524', scaleBoost: 1.15, glow: true, glowColor: 'rgba(245,165,36,0.7)' },
            },
          },
          ui: {
            type: 'TerminalWindow',
            placement: { x: 0, y: 600, z: 85, rotateX: 2, rotateY: -3, rotateZ: -0.5, scale: 1.06 },
            states: {
              title: 'zsh — engine-bridge',
              activeCommand: 'npm run render:storyboard',
              isFocused: true,
              clickStartFrame: 25,
              clickDuration: 12,
              clickTarget: 'run',
              loadingStartFrame: 28,
              cursorState: 'pointer',
              cursorStart: { x: 320, y: 210 },
              cursorEnd: { x: 700, y: 22 },
            },
          },
          transitionOut: 'cut',
        },
        {
          id: 'scene-02-diff',
          name: '02 · Clean Diff',
          durationInSeconds: 2,
          backdrop: {
            theme: 'dracula',
            showDarkGradient: true,
            showSciFiGrid: true,
            showAsciiPattern: false,
            zDepth: -780,
          },
          camera: {
            from: { cameraX: 20, cameraY: -10, cameraZ: 0, tiltX: -1.5, tiltY: 3, zoom: 0.96 },
            to: { cameraX: 0, cameraY: 0, cameraZ: 40, tiltX: 0, tiltY: -2, zoom: 1.05 },
          },
          text: {
            badge: 'ZERO_LOCAL_RENDER',
            headline: 'Output em outputs/',
            startFrame: 4,
            variant: 'slam',
            font: 'display',
            position: 'top',
            z: 160,
            highlights: {
              'outputs/': { color: '#32E6E2', font: 'mono', scaleBoost: 1.16, glow: true },
            },
          },
          ui: {
            type: 'CodeDiffWindow',
            placement: { x: 0, y: 560, z: 85, rotateX: 1.5, rotateY: 3, rotateZ: 0.6, scale: 1.05 },
            states: {
              filePath: 'src/engine_bridge/index.ts',
              contextLines: ['export async function dispatchRenderToEngine(payload) {'],
              removedLines: ['  await localRemotionRender();'],
              addedLines: ['  await triggerEngineRender(payload.env_vars);'],
              isFocused: true,
            },
          },
          transitionOut: 'none',
        },
      ],
    });

    const result = await dispatchRenderToEngine(testPayload, { useWhisper: false });
    renderedFilePath = result.outputFilePath;
    handoffDirToClean = result.handoffDir;

    assert.ok(result.engineAudioPath, 'engineAudioPath deve estar preenchido após o handoff');
    assert.ok(
      fs.existsSync(result.engineAudioPath),
      `voice.mp3 não encontrado na engine externa: ${result.engineAudioPath}`,
    );
    assert.ok(
      fs.existsSync(path.join(result.handoffDir, '.env')),
      'assets/handoff/.env deve existir',
    );
    assert.ok(
      fs.existsSync(path.join(result.handoffDir, 'mock_storyboard.json')),
      'assets/handoff/mock_storyboard.json deve existir',
    );
    assert.ok(
      fs.existsSync(path.join(result.handoffDir, 'voice.mp3')),
      'assets/handoff/voice.mp3 deve existir',
    );

    assert.ok(fs.existsSync(result.outputFilePath), `Arquivo não encontrado em outputs/: ${result.outputFilePath}`);
    const stats = fs.statSync(result.outputFilePath);
    assert.ok(stats.size > 100_000, `MP4 muito pequeno: ${stats.size} bytes`);
    assert.ok(
      result.outputFilePath.toLowerCase().includes(`${path.sep}outputs${path.sep}`),
      'MP4 deve estar dentro de ContentAITech/outputs/',
    );
    console.log(
      `[verify] 4/4 External Engine Bridge (3-file handoff + voice.mp3 + MP4) OK (${stats.size} bytes -> ${result.filename})`,
    );
  } finally {
    if (renderedFilePath && fs.existsSync(renderedFilePath)) {
      fs.unlinkSync(renderedFilePath);
    }
    if (handoffDirToClean && fs.existsSync(handoffDirToClean)) {
      fs.rmSync(handoffDirToClean, { recursive: true, force: true });
    }
    if (hadEngineEnv && originalEngineEnv !== null) {
      fs.writeFileSync(engineEnvPath, originalEngineEnv, 'utf-8');
    } else if (!hadEngineEnv && fs.existsSync(engineEnvPath)) {
      fs.unlinkSync(engineEnvPath);
    }
    if (hadEngineAudio && originalEngineAudio !== null) {
      fs.writeFileSync(engineAudioPath, originalEngineAudio);
    } else if (!hadEngineAudio && fs.existsSync(engineAudioPath)) {
      fs.unlinkSync(engineAudioPath);
    }
    fs.writeFileSync(storyboardPath, originalStoryboard, 'utf-8');
  }
}

async function main(): Promise<void> {
  testBridgeValidationAndZGapFix();
  testObsidianRoundtrip();
  await testLiveIngestion();
  await testExternalEngineBridgeSubprocess();
  console.log('[verify] Todos os 4 checks E2E passaram com sucesso.');
}

main().catch((err) => {
  console.error('[verify] Falha na verificação E2E:', err);
  process.exit(1);
});

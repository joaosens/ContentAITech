import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { env } from './config/env';
import { runIngestion } from './ingestion';
import { convertAlignmentToWords } from './orchestration/elevenlabs';
import { validateVideoScript } from './orchestration/llm';
import { formatScriptToMarkdown, parseApprovedMarkdown } from './orchestration/obsidian';
import { cleanRuntimeAssets, renderVideo } from './orchestration/render';
import { captureDarkScreenshot } from './orchestration/screenshot';
import { generateNarration } from './orchestration/tts_dispatcher';
import type { ContentItem, RenderPayload, TimingsPayload, VideoScript } from './types';

function testAlignmentConversion(): void {
  const words = convertAlignmentToWords({
    characters: ['A', 'g', 'e', 'n', 't', ' ', 'M', 'C', 'P'],
    character_start_times_seconds: [0.0, 0.05, 0.1, 0.15, 0.2, 0.25, 0.3, 0.38, 0.44],
    character_end_times_seconds: [0.05, 0.1, 0.15, 0.2, 0.25, 0.3, 0.38, 0.44, 0.52],
  });

  assert.equal(words.length, 2);
  assert.deepEqual(words[0], { word: 'Agent', startSec: 0.0, endSec: 0.25 });
  assert.deepEqual(words[1], { word: 'MCP', startSec: 0.3, endSec: 0.52 });
  console.log('[verify] 1/6 convertAlignmentToWords OK');
}

function testObsidianRoundtripAndLegacyMapper(): void {
  const sampleItem: ContentItem = {
    id: 42,
    source: 'hackernews',
    url: 'https://news.ycombinator.com',
    title: 'Teste Storyboard 2.5D',
    raw_text: 'Payload de teste para validação do novo formato de storyboard.',
    status: 'pending',
  };

  const sampleScript: VideoScript = {
    title: 'Automação 2.5D Sem Desculpas',
    hook_audio: 'Pare de perder tempo com setup manual.',
    body_audio: 'Automatize ingestão, roteiro storyboard e render 2.5D em uma única esteira.',
    storyboard: [
      {
        camera_action: 'zoom_in',
        '3d_text_overlay': 'Pipeline 2.5D ativo',
        parallax_asset: 'terminal_window',
        asset_content: '$ npm run verify:e2e',
        highlight_keywords: ['Pipeline', '2.5D'],
      },
    ],
  };

  const pendingMd = formatScriptToMarkdown(sampleItem, sampleScript);
  assert.equal(parseApprovedMarkdown('SensLabs/Vault/test.md', pendingMd), null);

  const approvedMd = pendingMd.replace('#pending_review', '#approved');
  const parsed = parseApprovedMarkdown('SensLabs/Vault/test.md', approvedMd);
  assert.ok(parsed !== null);
  assert.equal(parsed.contentId, 42);
  assert.equal(parsed.sourceUrl, 'https://news.ycombinator.com');
  assert.deepEqual(parsed.script, sampleScript);

  const legacyParsed = validateVideoScript({
    title: 'Legado Compatível',
    hook_audio: 'Hook legado.',
    body_audio: 'Corpo legado com fallback.',
    visual_commands: [
      {
        type: 'terminal',
        text_content: '$ echo ok',
        highlight_keywords: ['ok'],
      },
    ],
  });
  assert.equal(legacyParsed.storyboard[0].parallax_asset, 'terminal_window');
  assert.equal(legacyParsed.storyboard[0].asset_content, '$ echo ok');

  console.log('[verify] 2/6 Obsidian Storyboard roundtrip + mapper legado OK');
}

async function testLiveIngestion(): Promise<void> {
  const first = await runIngestion();
  assert.ok(first.fetchedGithub + first.fetchedHackerNews > 0, 'Ingestão deve retornar itens reais');
  const second = await runIngestion();
  assert.equal(second.insertedCount, 0, 'Segunda execução deve deduplicar itens no SQLite');
  console.log(
    `[verify] 3/6 Ingestão live + deduplicação OK (GitHub=${first.fetchedGithub}, HN=${first.fetchedHackerNews})`,
  );
}

async function testPlaywrightScreenshot(): Promise<string> {
  const screenshotPath = await captureDarkScreenshot(
    'https://news.ycombinator.com',
    'assets/screenshot.png',
  );
  const stats = fs.statSync(screenshotPath);
  assert.ok(stats.size > 10_000, `Screenshot muito pequeno (${stats.size} bytes)`);
  console.log(`[verify] 4/6 Playwright dark screenshot OK (${stats.size} bytes)`);
  return screenshotPath;
}

async function testLocalDevTts(): Promise<TimingsPayload> {
  const mutableEnv = env as { ENV: string };
  const prevEnv = mutableEnv.ENV;
  mutableEnv.ENV = 'development';

  try {
    const sampleScript: VideoScript = {
      title: 'Teste Local TTS',
      hook_audio: 'Pare de pagar caro em ferramentas de nuvem.',
      body_audio: 'Teste rápido da Cinematic Engine dois ponto cinco D com narração local gratuita.',
      storyboard: [
        {
          camera_action: 'zoom_in',
          '3d_text_overlay': 'TTS Local Grátis',
          parallax_asset: 'neon_grid',
          asset_content: '',
          highlight_keywords: ['Grátis'],
        },
      ],
    };

    const timings = await generateNarration(sampleScript);
    const audioPath = path.resolve(process.cwd(), 'assets/audio.mp3');
    assert.ok(fs.existsSync(audioPath), 'assets/audio.mp3 deve existir');
    const audioStats = fs.statSync(audioPath);
    assert.ok(audioStats.size > 1000, `assets/audio.mp3 muito pequeno (${audioStats.size} bytes)`);
    assert.ok(timings.words.length > 0, 'timings.words deve conter palavras');
    console.log(
      `[verify] 5/6 Local TTS (ENV=development) OK (${audioStats.size} bytes, ${timings.words.length} words)`,
    );
    return timings;
  } finally {
    mutableEnv.ENV = prevEnv;
  }
}

async function testRemotionRenderAndCleanup(timings: TimingsPayload): Promise<void> {
  const renderFile = path.resolve(process.cwd(), 'data/current_render.json');
  const originalJson = fs.readFileSync(renderFile, 'utf-8');
  const payload = JSON.parse(originalJson) as RenderPayload;

  try {
    const withAssets: RenderPayload = {
      ...payload,
      hasScreenshot: true,
      screenshotFile: 'screenshot.png',
      hasAudio: true,
      audioFile: 'audio.mp3',
      timingsFile: 'timings.json',
      durationSec: timings.durationSec,
      words: timings.words,
    };
    fs.writeFileSync(renderFile, JSON.stringify(withAssets, null, 2), 'utf-8');

    const videoPath = await renderVideo('out/video_final.mp4');
    const videoStats = fs.statSync(videoPath);
    assert.ok(videoStats.size > 100_000, `Vídeo muito pequeno (${videoStats.size} bytes)`);

    const removed = await cleanRuntimeAssets();
    assert.ok(removed.includes('screenshot.png'), 'assets/screenshot.png deve ser limpo');
    assert.ok(removed.includes('audio.mp3'), 'assets/audio.mp3 deve ser limpo');
    assert.ok(removed.includes('timings.json'), 'assets/timings.json deve ser limpo');
    assert.equal(fs.existsSync(path.resolve(process.cwd(), 'assets/screenshot.png')), false);
    assert.equal(fs.existsSync(path.resolve(process.cwd(), 'assets/audio.mp3')), false);
    assert.equal(
      fs.existsSync(path.resolve(process.cwd(), 'assets/fonts/.gitkeep')),
      true,
      'assets/fonts/.gitkeep deve ser preservado',
    );
    console.log(`[verify] 6/6 Remotion 2.5D render (${videoStats.size} bytes) + limpeza OK`);
  } finally {
    fs.writeFileSync(renderFile, originalJson, 'utf-8');
  }
}

async function main(): Promise<void> {
  testAlignmentConversion();
  testObsidianRoundtripAndLegacyMapper();
  await testLiveIngestion();
  await testPlaywrightScreenshot();
  const timings = await testLocalDevTts();
  await testRemotionRenderAndCleanup(timings);
  console.log('[verify] Todos os 6 checks E2E passaram com sucesso.');
}

main().catch((err) => {
  console.error('[verify] Falha na verificação E2E:', err);
  process.exit(1);
});

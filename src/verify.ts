import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { runIngestion } from './ingestion';
import { convertAlignmentToWords } from './orchestration/elevenlabs';
import { formatScriptToMarkdown, parseApprovedMarkdown } from './orchestration/obsidian';
import { cleanRuntimeAssets, renderVideo } from './orchestration/render';
import { captureDarkScreenshot } from './orchestration/screenshot';
import type { ContentItem, RenderPayload, VideoScript } from './types';

function testAlignmentConversion(): void {
  const words = convertAlignmentToWords({
    characters: ['A', 'g', 'e', 'n', 't', ' ', 'M', 'C', 'P'],
    character_start_times_seconds: [0.0, 0.05, 0.1, 0.15, 0.2, 0.25, 0.3, 0.38, 0.44],
    character_end_times_seconds: [0.05, 0.1, 0.15, 0.2, 0.25, 0.3, 0.38, 0.44, 0.52],
  });

  assert.equal(words.length, 2);
  assert.deepEqual(words[0], { word: 'Agent', startSec: 0.0, endSec: 0.25 });
  assert.deepEqual(words[1], { word: 'MCP', startSec: 0.3, endSec: 0.52 });
  console.log('[verify] 1/5 convertAlignmentToWords OK');
}

function testObsidianRoundtrip(): void {
  const sampleItem: ContentItem = {
    id: 42,
    source: 'hackernews',
    url: 'https://news.ycombinator.com',
    title: 'Teste Dark Tech',
    raw_text: 'Payload de teste',
    status: 'pending',
  };

  const sampleScript: VideoScript = {
    title: 'Automação Sem Desculpas',
    hook_audio: 'Pare de perder tempo com setup manual.',
    body_audio: 'Automatize ingestão, roteiro e render em uma única esteira.',
    visual_commands: [
      {
        type: 'terminal',
        text_content: '$ npm run verify:e2e',
        highlight_keywords: ['verify:e2e'],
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
  console.log('[verify] 2/5 Obsidian Markdown roundtrip OK');
}

async function testLiveIngestion(): Promise<void> {
  const first = await runIngestion();
  assert.ok(first.fetchedGithub + first.fetchedHackerNews > 0, 'Ingestão deve retornar itens reais');
  const second = await runIngestion();
  assert.equal(second.insertedCount, 0, 'Segunda execução deve deduplicar itens no SQLite');
  console.log(
    `[verify] 3/5 Ingestão live + deduplicação OK (GitHub=${first.fetchedGithub}, HN=${first.fetchedHackerNews})`,
  );
}

async function testPlaywrightScreenshot(): Promise<string> {
  const screenshotPath = await captureDarkScreenshot(
    'https://news.ycombinator.com',
    'assets/screenshot.png',
  );
  const stats = fs.statSync(screenshotPath);
  assert.ok(stats.size > 10_000, `Screenshot muito pequeno (${stats.size} bytes)`);
  console.log(`[verify] 4/5 Playwright dark screenshot OK (${stats.size} bytes)`);
  return screenshotPath;
}

async function testRemotionRenderAndCleanup(): Promise<void> {
  const renderFile = path.resolve(process.cwd(), 'data/current_render.json');
  const originalJson = fs.readFileSync(renderFile, 'utf-8');
  const payload = JSON.parse(originalJson) as RenderPayload;

  try {
    const withScreenshot: RenderPayload = {
      ...payload,
      hasScreenshot: true,
      screenshotFile: 'screenshot.png',
    };
    fs.writeFileSync(renderFile, JSON.stringify(withScreenshot, null, 2), 'utf-8');

    const videoPath = await renderVideo('out/video_final.mp4');
    const videoStats = fs.statSync(videoPath);
    assert.ok(videoStats.size > 100_000, `Vídeo muito pequeno (${videoStats.size} bytes)`);

    const removed = await cleanRuntimeAssets();
    assert.ok(removed.includes('screenshot.png'), 'assets/screenshot.png deve ser limpo');
    assert.equal(fs.existsSync(path.resolve(process.cwd(), 'assets/screenshot.png')), false);
    assert.equal(
      fs.existsSync(path.resolve(process.cwd(), 'assets/fonts/.gitkeep')),
      true,
      'assets/fonts/.gitkeep deve ser preservado',
    );
    console.log(`[verify] 5/5 Remotion render (${videoStats.size} bytes) + limpeza OK`);
  } finally {
    fs.writeFileSync(renderFile, originalJson, 'utf-8');
  }
}

async function main(): Promise<void> {
  testAlignmentConversion();
  testObsidianRoundtrip();
  await testLiveIngestion();
  await testPlaywrightScreenshot();
  await testRemotionRenderAndCleanup();
  console.log('[verify] Todos os 5 checks E2E passaram com sucesso.');
}

main().catch((err) => {
  console.error('[verify] Falha na verificação E2E:', err);
  process.exit(1);
});

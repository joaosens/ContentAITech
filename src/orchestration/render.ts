import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { getContentById, updateContentStatus } from '../ingestion/db';
import type { RenderPayload, TimingsPayload } from '../types';
import { markNoteAsPublished } from './obsidian';

const RUNTIME_ASSET_FILES = ['audio.mp3', 'timings.json', 'screenshot.png', '.tts_input.txt'] as const;

export async function validateRenderPairing(payload: RenderPayload): Promise<void> {
  const assetsDir = path.resolve(process.cwd(), 'assets');
  const expectedText = `${payload.script.hook_audio}\n\n${payload.script.body_audio}`.trim();

  const failAndDrop = async (reason: string): Promise<never> => {
    await cleanRuntimeAssets();
    throw new Error(`[pairing] Renderização abortada por inconsistência de estado: ${reason}`);
  };

  if (!payload.script.hook_audio.trim() || !payload.script.body_audio.trim()) {
    await failAndDrop('hook_audio ou body_audio vazio no script.');
  }

  if (payload.hasAudio) {
    const audioPath = path.join(assetsDir, payload.audioFile || 'audio.mp3');
    const timingsPath = path.join(assetsDir, payload.timingsFile || 'timings.json');
    if (!fs.existsSync(audioPath) || !fs.existsSync(timingsPath)) {
      await failAndDrop('assets/audio.mp3 ou assets/timings.json ausente.');
    }
    const timings = JSON.parse(fs.readFileSync(timingsPath, 'utf-8')) as TimingsPayload;
    if ((timings.fullText ?? '').trim() !== expectedText) {
      await failAndDrop(
        'timings.json fullText não corresponde ao hook_audio + body_audio do script atual.',
      );
    }
  }

  if (payload.hasScreenshot) {
    const shotPath = path.join(assetsDir, payload.screenshotFile || 'screenshot.png');
    if (!fs.existsSync(shotPath)) {
      await failAndDrop('hasScreenshot=true mas assets/screenshot.png não existe.');
    }
  }

  if (payload.contentId !== undefined) {
    const dbRow = await getContentById(payload.contentId);
    if (!dbRow) {
      await failAndDrop(`contentId #${payload.contentId} não encontrado no SQLite.`);
    }
    if (payload.sourceUrl && dbRow && dbRow.url !== payload.sourceUrl) {
      await failAndDrop(
        `sourceUrl divergente para contentId #${payload.contentId} (DB="${dbRow.url}" vs Payload="${payload.sourceUrl}").`,
      );
    }
  }
}

export async function renderVideo(
  outputPath = 'out/video_final.mp4',
  propsPath = 'data/current_render.json',
): Promise<string> {
  const resolvedOut = path.resolve(process.cwd(), outputPath);
  fs.mkdirSync(path.dirname(resolvedOut), { recursive: true });

  await new Promise<void>((resolve, reject) => {
    const child = spawn(
      `npx remotion render src/remotion/index.ts MainComposition "${outputPath}" --props="${propsPath}" --bundle-cache=false`,
      {
        cwd: process.cwd(),
        shell: true,
        stdio: 'inherit',
      },
    );

    child.on('error', (err) => reject(err));
    child.on('close', (code) => {
      if (code === 0) {
        resolve();
      } else {
        reject(new Error(`Remotion render falhou com código de saída ${code}.`));
      }
    });
  });

  if (!fs.existsSync(resolvedOut)) {
    throw new Error(`Arquivo de vídeo esperado não encontrado: ${resolvedOut}`);
  }

  return resolvedOut;
}

export async function cleanRuntimeAssets(): Promise<string[]> {
  const assetsDir = path.resolve(process.cwd(), 'assets');
  const removed: string[] = [];

  for (const file of RUNTIME_ASSET_FILES) {
    const target = path.join(assetsDir, file);
    if (fs.existsSync(target)) {
      fs.unlinkSync(target);
      removed.push(file);
    }
  }

  return removed;
}

export async function renderAndFinalize(
  payload: RenderPayload,
  outputPath = 'out/video_final.mp4',
): Promise<string> {
  await validateRenderPairing(payload);
  const videoPath = await renderVideo(outputPath, 'data/current_render.json');

  if (payload.obsidianPath) {
    await markNoteAsPublished(payload.obsidianPath);
  }

  if (payload.contentId !== undefined) {
    await updateContentStatus(payload.contentId, 'published', payload.obsidianPath);
  }

  const removed = await cleanRuntimeAssets();
  console.log(
    `[render] Vídeo exportado em "${videoPath}". Assets limpos: ${removed.join(', ') || 'nenhum'}.`,
  );

  return videoPath;
}

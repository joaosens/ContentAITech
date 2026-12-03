import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { updateContentStatus } from '../ingestion/db';
import type { RenderPayload } from '../types';
import { markNoteAsPublished } from './obsidian';

const RUNTIME_ASSET_FILES = ['audio.mp3', 'timings.json', 'screenshot.png', '.tts_input.txt'] as const;

export async function renderVideo(outputPath = 'out/video_final.mp4'): Promise<string> {
  const resolvedOut = path.resolve(process.cwd(), outputPath);
  fs.mkdirSync(path.dirname(resolvedOut), { recursive: true });

  await new Promise<void>((resolve, reject) => {
    const child = spawn(
      `npx remotion render src/remotion/index.ts MainComposition "${outputPath}"`,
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
  const videoPath = await renderVideo(outputPath);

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

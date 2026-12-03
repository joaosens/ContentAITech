import fs from 'node:fs';
import path from 'node:path';
import cron from 'node-cron';
import { env } from '../config/env';
import { FailFastError } from '../config/http';
import { closeDb, getContentById, initDb, updateContentStatus } from '../ingestion/db';
import type { RenderPayload } from '../types';
import { findApprovedNotes } from './obsidian';
import { cleanRuntimeAssets, renderAndFinalize } from './render';
import { captureDarkScreenshot } from './screenshot';
import { generateNarration } from './tts_dispatcher';

let inProgress = false;

function resolveScreenshotUrl(fallbackUrl: string, commandText: string): string {
  const match = commandText.match(/https?:\/\/[^\s"'`]+/i);
  if (match) return match[0];
  return fallbackUrl;
}

export async function processApprovedNotes(): Promise<number> {
  if (inProgress) {
    console.log('[cron_approval] Execução anterior ainda em andamento, pulando ciclo.');
    return 0;
  }

  inProgress = true;
  let processedCount = 0;

  try {
    await initDb();
    const notes = await findApprovedNotes();
    if (notes.length === 0) {
      console.log('[cron_approval] Nenhuma nota #approved encontrada no Obsidian.');
      return 0;
    }

    for (const note of notes) {
      console.log(`[cron_approval] Nota aprovada detectada: ${note.path}`);

      // Limpa quaisquer assets residuais antes de gerar os do item atual
      await cleanRuntimeAssets();

      // Garante pareamento estrito entre nota Obsidian e linha no SQLite
      if (note.contentId !== undefined) {
        const dbRow = await getContentById(note.contentId);
        if (!dbRow) {
          console.error(
            `[cron_approval] Dropando "${note.path}": contentId #${note.contentId} não encontrado no SQLite.`,
          );
          continue;
        }
        if (note.sourceUrl && dbRow.url !== note.sourceUrl) {
          console.error(
            `[cron_approval] Dropando "${note.path}": URL divergente (DB="${dbRow.url}" vs Nota="${note.sourceUrl}").`,
          );
          continue;
        }
      }

      const timings = await generateNarration(note.script);
      const expectedText = `${note.script.hook_audio}\n\n${note.script.body_audio}`.trim();
      if ((timings.fullText ?? '').trim() !== expectedText) {
        console.error(
          `[cron_approval] Dropando "${note.path}": timings.json não corresponde ao áudio do roteiro.`,
        );
        await cleanRuntimeAssets();
        continue;
      }

      const screenshotScene = note.script.storyboard.find(
        (scene) => scene.parallax_asset === 'browser_screenshot',
      );
      let hasScreenshot = false;
      if (screenshotScene) {
        const targetUrl = resolveScreenshotUrl(note.sourceUrl, screenshotScene.asset_content);
        if (targetUrl) {
          await captureDarkScreenshot(targetUrl, 'assets/screenshot.png');
          hasScreenshot = true;
        }
      }

      const payload: RenderPayload = {
        contentId: note.contentId,
        sourceUrl: note.sourceUrl,
        obsidianPath: note.path,
        script: note.script,
        audioFile: 'audio.mp3',
        timingsFile: 'timings.json',
        screenshotFile: hasScreenshot ? 'screenshot.png' : undefined,
        hasAudio: true,
        hasScreenshot,
        durationSec: timings.durationSec,
        words: timings.words,
      };

      const dataDir = path.resolve(process.cwd(), 'data');
      fs.mkdirSync(dataDir, { recursive: true });
      fs.writeFileSync(
        path.join(dataDir, 'current_render.json'),
        JSON.stringify(payload, null, 2),
        'utf-8',
      );

      if (note.contentId !== undefined) {
        await updateContentStatus(note.contentId, 'approved', note.path);
      }

      await renderAndFinalize(payload);

      processedCount += 1;
      console.log(`[cron_approval] Pipeline concluído para "${note.script.title}".`);
    }

    return processedCount;
  } finally {
    await closeDb();
    inProgress = false;
  }
}

if (require.main === module) {
  const runOnce = process.argv.includes('--once');
  if (runOnce) {
    processApprovedNotes()
      .then((count) => {
        console.log(`[cron_approval] Ciclo único finalizado. Notas processadas: ${count}`);
      })
      .catch((err) => {
        if (!(err instanceof FailFastError)) {
          console.error('[cron_approval] Erro no ciclo único:', err);
        }
        process.exit(1);
      });
  } else {
    console.log(`[cron_approval] Agendamento ativo (${env.CRON_APPROVAL_SCHEDULE}).`);
    processApprovedNotes().catch((err) => {
      if (err instanceof FailFastError) {
        process.exit(1);
      }
      console.error('[cron_approval] Erro na execução inicial:', err);
    });
    cron.schedule(env.CRON_APPROVAL_SCHEDULE, () => {
      processApprovedNotes().catch((err) => {
        if (err instanceof FailFastError) {
          process.exit(1);
        }
        console.error('[cron_approval] Erro no ciclo cron:', err);
      });
    });
  }
}

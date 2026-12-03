import cron from 'node-cron';
import { env } from '../config/env';
import { FailFastError } from '../config/http';
import { dispatchRenderToEngine, generateBridgePayload } from '../engine_bridge';
import { closeDb, getContentById, initDb, updateContentStatus } from '../ingestion/db';
import { findApprovedNotes, markNoteAsPublished } from './obsidian';

let inProgress = false;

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

      if (note.contentId !== undefined) {
        await updateContentStatus(note.contentId, 'approved', note.path);
      }

      const payload =
        note.script ??
        (await generateBridgePayload({
          id: note.contentId,
          source: 'obsidian',
          title: note.title,
          url: note.sourceUrl,
          raw_text: note.rawBody,
        }));

      const renderResult = await dispatchRenderToEngine(payload);

      await markNoteAsPublished(note.path);
      if (note.contentId !== undefined) {
        await updateContentStatus(note.contentId, 'published', note.path);
      }

      processedCount += 1;
      console.log(
        `[cron_approval] Pipeline concluído para "${payload.title}" -> "${renderResult.outputFilePath}".`,
      );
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

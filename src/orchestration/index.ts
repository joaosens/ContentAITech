import { requireEnv } from '../config/env';
import { FailFastError } from '../config/http';
import { loadArtDirectorPrompt, loadScriptwriterPrompt } from '../engine_bridge';
import { closeDb, getNextPendingItem, initDb, updateContentStatus } from '../ingestion/db';
import type { VideoScript } from '../types';
import { generateVideoScript } from './llm';
import { sendScriptToObsidian } from './obsidian';

export async function runOrchestrationOnce(): Promise<void> {
  requireEnv('GROQ_API_KEY');
  loadScriptwriterPrompt();
  loadArtDirectorPrompt();
  await initDb();
  try {
    while (true) {
      const item = await getNextPendingItem();
      if (!item) {
        console.log('[orchestration] Nenhum item com status "pending" disponível no SQLite.');
        return;
      }

      if (item.id === undefined) {
        throw new Error(`Item sem ID válido retornado pelo SQLite ("${item.title}").`);
      }

      console.log(`[orchestration] Processando item #${item.id}: ${item.title}`);

      let script: VideoScript;
      try {
        script = await generateVideoScript(item);
      } catch (err) {
        if (err instanceof FailFastError) {
          throw err;
        }
        const message = err instanceof Error ? err.message : String(err);
        console.error(
          `[orchestration] Falha no Groq para item #${item.id} ("${item.title}"). Marcando status como "failed" e seguindo para o próximo item. Motivo: ${message}`,
        );
        await updateContentStatus(item.id, 'failed');
        continue;
      }

      const vaultPath = await sendScriptToObsidian(item, script);
      console.log(
        `[orchestration] Item #${item.id} ("${item.title}") -> Roteiro "${script.title}" enviado ao Obsidian em "${vaultPath}" (status: awaiting_approval).`,
      );
      return;
    }
  } finally {
    await closeDb();
  }
}

if (require.main === module) {
  runOrchestrationOnce().catch((err) => {
    if (!(err instanceof FailFastError)) {
      console.error('[orchestration] Falha fatal:', err);
    }
    process.exit(1);
  });
}

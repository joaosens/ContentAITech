import { closeDb, getNextPendingItem, initDb } from '../ingestion/db';
import { generateVideoScript } from './llm';
import { sendScriptToObsidian } from './obsidian';

export async function runOrchestrationOnce(): Promise<void> {
  await initDb();
  try {
    const item = await getNextPendingItem();
    if (!item) {
      console.log('[orchestration] Nenhum item com status "pending" encontrado no SQLite.');
      return;
    }

    console.log(`[orchestration] Processando item #${item.id}: ${item.title}`);
    const script = await generateVideoScript(item);
    const vaultPath = await sendScriptToObsidian(item, script);
    console.log(`[orchestration] Roteiro enviado ao Obsidian em "${vaultPath}" (status: awaiting_approval).`);
  } finally {
    await closeDb();
  }
}

if (require.main === module) {
  runOrchestrationOnce().catch((err) => {
    console.error('[orchestration] Falha fatal:', err);
    process.exit(1);
  });
}

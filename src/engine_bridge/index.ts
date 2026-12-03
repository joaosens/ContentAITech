import path from 'node:path';
import { env } from '../config/env';
import { FailFastError } from '../config/http';
import { closeDb, getNextPendingItem, initDb, updateContentStatus } from '../ingestion/db';
import type { ContentItem } from '../types';
import { writeEngineEnvFile, writeEngineStoryboardFile } from './engineFiles';
import { buildEngineStoryboardConfig, generateBridgePayload } from './groqDirector';
import { moveRenderedVideoToOutputs, triggerEngineRender } from './renderer';
import type { BridgeGroqPayload, BridgeRenderResult } from './types';

export * from './types';
export { ENGINE_25D_DOSSIER } from './dossier';
export {
  buildEngineStoryboardConfig,
  extractFailedGeneration,
  generateBridgePayload,
  normalizeStoryboardScenes,
  sanitizeEnvVars,
  validateBridgePayload,
} from './groqDirector';
export { formatEngineEnvContent, writeEngineEnvFile, writeEngineStoryboardFile } from './engineFiles';
export { moveRenderedVideoToOutputs, triggerEngineRender } from './renderer';

export async function dispatchRenderToEngine(
  payload: BridgeGroqPayload,
): Promise<BridgeRenderResult> {
  console.log(`[engine_bridge] Despachando renderização para "${payload.title}"...`);

  const engineEnvPath = writeEngineEnvFile(payload.env_vars, env.ENGINE_25D_ROOT);
  const storyboardConfig = buildEngineStoryboardConfig(payload);
  const engineStoryboardPath = writeEngineStoryboardFile(
    storyboardConfig,
    env.ENGINE_25D_STORYBOARD_PATH,
  );

  await triggerEngineRender(payload.env_vars, env.ENGINE_25D_ROOT);

  const outputFilePath = moveRenderedVideoToOutputs(
    payload.env_vars.REMOTION_APP_OUTPUT_FILENAME,
    env.ENGINE_25D_ROOT,
    env.OUTPUTS_DIR,
  );

  const totalDurationSec = storyboardConfig.scenes.reduce(
    (sum, s) => sum + s.durationInSeconds,
    0,
  );

  return {
    outputFilePath,
    filename: path.basename(outputFilePath),
    engineEnvPath,
    engineStoryboardPath,
    sceneCount: storyboardConfig.scenes.length,
    totalDurationSec: Number(totalDurationSec.toFixed(2)),
  };
}

export async function runBridgeFromContentItem(
  item: Pick<ContentItem, 'id' | 'source' | 'title' | 'url' | 'raw_text'>,
): Promise<{ payload: BridgeGroqPayload; render: BridgeRenderResult }> {
  const payload = await generateBridgePayload(item);
  const render = await dispatchRenderToEngine(payload);
  return { payload, render };
}

function parseTextArg(): string | undefined {
  const idx = process.argv.indexOf('--text');
  if (idx >= 0 && process.argv[idx + 1]) {
    return process.argv[idx + 1];
  }
  return undefined;
}

if (require.main === module) {
  const inlineText = parseTextArg();

  if (inlineText) {
    runBridgeFromContentItem({
      source: 'hackernews',
      title: inlineText.slice(0, 60),
      url: 'https://news.ycombinator.com',
      raw_text: inlineText,
    })
      .then(({ render }) => {
        console.log(`[engine_bridge] Concluído: ${render.outputFilePath}`);
      })
      .catch((err) => {
        if (!(err instanceof FailFastError)) {
          console.error('[engine_bridge] Falha fatal:', err);
        }
        process.exit(1);
      });
  } else {
    (async () => {
      await initDb();
      try {
        const item = await getNextPendingItem();
        if (!item) {
          console.log('[engine_bridge] Nenhum item com status "pending" no SQLite.');
          return;
        }
        const { render } = await runBridgeFromContentItem(item);
        if (item.id !== undefined) {
          await updateContentStatus(item.id, 'published');
        }
        console.log(`[engine_bridge] Item #${item.id} renderizado em "${render.outputFilePath}".`);
      } finally {
        await closeDb();
      }
    })().catch((err) => {
      if (!(err instanceof FailFastError)) {
        console.error('[engine_bridge] Falha fatal:', err);
      }
      process.exit(1);
    });
  }
}

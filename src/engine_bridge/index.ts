import fs from 'node:fs';
import path from 'node:path';
import { env } from '../config/env';
import { FailFastError } from '../config/http';
import { closeDb, getNextPendingItem, initDb, updateContentStatus } from '../ingestion/db';
import { generateVoiceAndTimings } from '../orchestration/tts_dispatcher';
import type { ContentItem } from '../types';
import {
  copyVoiceAudioToEngine,
  writeEngineEnvFile,
  writeEngineStoryboardFile,
  writeLocalHandoffBundle,
} from './engineFiles';
import {
  buildEngineStoryboardConfig,
  generateBridgePayload,
  syncStoryboardWithAudio,
} from './groqDirector';
import { moveRenderedVideoToOutputs, triggerEngineRender } from './renderer';
import type { BridgeGroqPayload, BridgeRenderResult } from './types';

export * from './types';
export { ENGINE_25D_DOSSIER } from './dossier';
export {
  buildEngineStoryboardConfig,
  directStoryboardFromScript,
  extractFailedGeneration,
  generateBridgePayload,
  generateRawScriptLines,
  loadArtDirectorPrompt,
  loadGroqSystemPrompt,
  loadScriptwriterPrompt,
  normalizeStoryboardScenes,
  sanitizeEnvVars,
  sanitizeSpeechLine,
  syncStoryboardWithAudio,
  validateBridgePayload,
} from './groqDirector';
export {
  copyVoiceAudioToEngine,
  formatEngineEnvContent,
  writeEngineEnvFile,
  writeEngineStoryboardFile,
  writeLocalHandoffBundle,
} from './engineFiles';
export { moveRenderedVideoToOutputs, triggerEngineRender } from './renderer';

export interface DispatchRenderOptions {
  voiceAudioPath?: string;
  audioDurationSec?: number;
  skipAudioGeneration?: boolean;
  useWhisper?: boolean;
}

export async function dispatchRenderToEngine(
  payload: BridgeGroqPayload,
  options?: DispatchRenderOptions,
): Promise<BridgeRenderResult> {
  console.log(`[engine_bridge] Despachando renderização para "${payload.title}"...`);

  const envVars = {
    ...payload.env_vars,
    REMOTION_APP_SHOW_TELEMETRY: payload.env_vars.REMOTION_APP_SHOW_TELEMETRY ?? 'false',
  };

  let voiceAudioPath = options?.voiceAudioPath ? path.resolve(options.voiceAudioPath) : undefined;
  let audioDurationSec = options?.audioDurationSec;
  let whisperUsed = false;

  if (!voiceAudioPath && !options?.skipAudioGeneration) {
    const voiceResult = await generateVoiceAndTimings(payload, {
      useWhisper: options?.useWhisper,
    });
    voiceAudioPath = voiceResult.audioPath;
    audioDurationSec = voiceResult.timings.durationSec;
    whisperUsed = voiceResult.whisperUsed;
  }

  let storyboardConfig = buildEngineStoryboardConfig(payload);
  if (voiceAudioPath && fs.existsSync(voiceAudioPath)) {
    const effectiveDuration =
      audioDurationSec ??
      storyboardConfig.scenes.reduce((sum, s) => sum + s.durationInSeconds, 0);
    storyboardConfig = syncStoryboardWithAudio(
      storyboardConfig,
      effectiveDuration,
      'audio/voice.mp3',
    );
    envVars.REMOTION_APP_AUDIO_SRC = 'audio/voice.mp3';
    envVars.REMOTION_APP_AUDIO_VOLUME = envVars.REMOTION_APP_AUDIO_VOLUME ?? '1.0';
  }

  const handoff = writeLocalHandoffBundle({
    envVars,
    storyboardConfig,
    voiceAudioPath,
  });

  const engineEnvPath = writeEngineEnvFile(envVars, env.ENGINE_25D_ROOT);
  const engineStoryboardPath = writeEngineStoryboardFile(
    storyboardConfig,
    env.ENGINE_25D_STORYBOARD_PATH,
  );
  const engineAudioPath =
    voiceAudioPath && fs.existsSync(voiceAudioPath)
      ? copyVoiceAudioToEngine(voiceAudioPath, env.ENGINE_25D_AUDIO_PATH)
      : undefined;

  await triggerEngineRender(envVars, env.ENGINE_25D_ROOT);

  const outputFilePath = moveRenderedVideoToOutputs(
    envVars.REMOTION_APP_OUTPUT_FILENAME,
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
    ...(engineAudioPath ? { engineAudioPath } : {}),
    handoffDir: handoff.handoffDir,
    sceneCount: storyboardConfig.scenes.length,
    totalDurationSec: Number(totalDurationSec.toFixed(2)),
    ...(audioDurationSec !== undefined
      ? { audioDurationSec: Number(audioDurationSec.toFixed(2)) }
      : {}),
    whisperUsed,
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

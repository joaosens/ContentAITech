import fs from 'node:fs';
import path from 'node:path';
import { env } from '../config/env';
import type { EngineEnvVars, EngineStoryboardConfig } from './types';

export function formatEngineEnvContent(envVars: EngineEnvVars): string {
  const orderedEntries: Array<[string, string | undefined]> = [
    ['ENV', envVars.ENV ?? 'production'],
    ['DEBUG', envVars.DEBUG ?? 'false'],
    ['REMOTION_APP_ACCENT_COLOR', envVars.REMOTION_APP_ACCENT_COLOR],
    ['REMOTION_APP_ALERT_COLOR', envVars.REMOTION_APP_ALERT_COLOR],
    ['REMOTION_APP_WINDOW_BG', envVars.REMOTION_APP_WINDOW_BG],
    ['REMOTION_APP_DIFF_ADD_COLOR', envVars.REMOTION_APP_DIFF_ADD_COLOR],
    ['REMOTION_APP_DIFF_REMOVE_COLOR', envVars.REMOTION_APP_DIFF_REMOVE_COLOR],
    ['REMOTION_APP_HANDLE', envVars.REMOTION_APP_HANDLE],
    ['REMOTION_APP_DIRECTOR_NAME', envVars.REMOTION_APP_DIRECTOR_NAME],
    ['REMOTION_APP_BRAND_NAME', envVars.REMOTION_APP_BRAND_NAME],
    ['REMOTION_APP_CTA_KEYWORD', envVars.REMOTION_APP_CTA_KEYWORD],
    ['REMOTION_APP_SPRING_SPEED', envVars.REMOTION_APP_SPRING_SPEED],
    ['REMOTION_APP_ENABLE_HEAVY_PARTICLES', envVars.REMOTION_APP_ENABLE_HEAVY_PARTICLES],
    ['REMOTION_APP_SHOW_TELEMETRY', envVars.REMOTION_APP_SHOW_TELEMETRY ?? 'false'],
    ['REMOTION_APP_AUDIO_SRC', envVars.REMOTION_APP_AUDIO_SRC],
    ['REMOTION_APP_AUDIO_VOLUME', envVars.REMOTION_APP_AUDIO_VOLUME],
    ['REMOTION_APP_OUTPUT_FILENAME', envVars.REMOTION_APP_OUTPUT_FILENAME],
  ];

  const lines = [
    '# Gerado automaticamente por ContentAITech (engine_bridge)',
    ...orderedEntries
      .filter(([, value]) => value !== undefined && value !== '')
      .map(([key, value]) => `${key}=${value}`),
    '',
  ];
  return lines.join('\n');
}

export function writeEngineEnvFile(
  envVars: EngineEnvVars,
  engineRoot = env.ENGINE_25D_ROOT,
): string {
  const resolvedRoot = path.resolve(engineRoot);
  if (!fs.existsSync(resolvedRoot)) {
    throw new Error(`Diretório da engine externa não encontrado: "${resolvedRoot}"`);
  }

  const targetEnvPath = path.join(resolvedRoot, '.env');
  const content = formatEngineEnvContent(envVars);
  fs.writeFileSync(targetEnvPath, content, 'utf-8');
  console.log(
    `[engine_bridge] .env da engine atualizado em "${targetEnvPath}" (arquivo de saída: ${envVars.REMOTION_APP_OUTPUT_FILENAME}).`,
  );
  return targetEnvPath;
}

export function writeEngineStoryboardFile(
  config: EngineStoryboardConfig,
  storyboardPath = env.ENGINE_25D_STORYBOARD_PATH,
): string {
  const resolvedPath = path.resolve(storyboardPath);
  fs.mkdirSync(path.dirname(resolvedPath), { recursive: true });
  fs.writeFileSync(resolvedPath, JSON.stringify(config, null, 2) + '\n', 'utf-8');
  console.log(
    `[engine_bridge] Storyboard salvo em "${resolvedPath}" (${config.scenes.length} cenas).`,
  );
  return resolvedPath;
}

/**
 * Copia `voice.mp3` gerado no ContentAITech para `public/audio/voice.mp3`
 * dentro da engine `cinematic-engine-lab-2.5d`.
 */
export function copyVoiceAudioToEngine(
  sourceVoicePath: string,
  targetAudioPath = env.ENGINE_25D_AUDIO_PATH,
): string {
  const resolvedSource = path.resolve(sourceVoicePath);
  if (!fs.existsSync(resolvedSource)) {
    throw new Error(`Arquivo de áudio não encontrado para handoff: "${resolvedSource}"`);
  }

  const resolvedTarget = path.resolve(targetAudioPath);
  fs.mkdirSync(path.dirname(resolvedTarget), { recursive: true });
  fs.copyFileSync(resolvedSource, resolvedTarget);
  const bytes = fs.statSync(resolvedTarget).size;
  console.log(
    `[engine_bridge] Áudio voice.mp3 injetado em "${resolvedTarget}" (${bytes} bytes).`,
  );
  return resolvedTarget;
}

/**
 * Grava uma cópia consolidada dos 3 artefatos de handoff (`.env`,
 * `mock_storyboard.json` e `voice.mp3`) em `ContentAITech/assets/handoff/`
 * antes da exportação para a engine externa.
 */
export function writeLocalHandoffBundle(params: {
  envVars: EngineEnvVars;
  storyboardConfig: EngineStoryboardConfig;
  voiceAudioPath?: string;
  handoffDir?: string;
}): { handoffDir: string; envPath: string; storyboardPath: string; audioPath?: string } {
  const resolvedDir = path.resolve(process.cwd(), params.handoffDir ?? env.HANDOFF_DIR);
  fs.mkdirSync(resolvedDir, { recursive: true });

  const envPath = path.join(resolvedDir, '.env');
  const storyboardPath = path.join(resolvedDir, 'mock_storyboard.json');
  fs.writeFileSync(envPath, formatEngineEnvContent(params.envVars), 'utf-8');
  fs.writeFileSync(
    storyboardPath,
    JSON.stringify(params.storyboardConfig, null, 2) + '\n',
    'utf-8',
  );

  let audioPath: string | undefined;
  if (params.voiceAudioPath && fs.existsSync(path.resolve(params.voiceAudioPath))) {
    audioPath = path.join(resolvedDir, 'voice.mp3');
    fs.copyFileSync(path.resolve(params.voiceAudioPath), audioPath);
  }

  console.log(`[engine_bridge] Handoff local preparado em "${resolvedDir}".`);
  return { handoffDir: resolvedDir, envPath, storyboardPath, audioPath };
}

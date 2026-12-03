import fs from 'node:fs';
import path from 'node:path';
import Groq from 'groq-sdk';
import { env, requireEnv } from '../config/env';
import { failFastOnRateLimit } from '../config/http';
import type {
  BridgeGroqPayload,
  EngineBackdropTheme,
  EngineCameraPose,
  EngineCursorState,
  EngineEnvVars,
  EngineHighlightStyle,
  EngineStoryboardConfig,
  EngineStoryboardScene,
  EngineTextFont,
  EngineTextPosition,
  EngineTextVariant,
  EngineTransitionOut,
  EngineUiStates,
  EngineUiType,
} from './types';

const VALID_BACKDROP_THEMES: ReadonlySet<EngineBackdropTheme> = new Set([
  'dracula',
  'cyber',
  'obsidian',
  'dark-tech',
]);
const VALID_TEXT_VARIANTS: ReadonlySet<EngineTextVariant> = new Set([
  'pop',
  'slam',
  'slideUp',
  'orbitPop',
]);
const VALID_TEXT_FONTS: ReadonlySet<EngineTextFont> = new Set(['display', 'impact', 'mono']);
const VALID_TEXT_POSITIONS: ReadonlySet<EngineTextPosition> = new Set(['top', 'center', 'bottom']);
const VALID_TRANSITIONS: ReadonlySet<EngineTransitionOut> = new Set([
  'none',
  'grid-orange',
  'flash-white',
  'cut',
]);
const VALID_UI_TYPES: ReadonlySet<EngineUiType> = new Set([
  'ExplorerFolders',
  'VSCodeDracula',
  'TerminalWindow',
  'BrowserWindow',
  'AppleMonitor',
  'NewsArticleCard',
  'PromptInterface',
  'CodeDiffWindow',
  'None',
]);
const VALID_CURSOR_STATES: ReadonlySet<EngineCursorState> = new Set([
  'default',
  'pointer',
  'loading',
  'clicking',
  'text',
]);

const HEX_COLOR_RE = /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/;
const MIN_Z_GAP = 40;

function slugify(input: string): string {
  return (
    input
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 48) || 'episodio-dark-tech'
  );
}

function coerceHex(raw: unknown, fallback: string): string {
  if (typeof raw !== 'string') return fallback;
  const trimmed = raw.trim();
  return HEX_COLOR_RE.test(trimmed) ? trimmed : fallback;
}

function coerceNumber(raw: unknown, fallback: number): number {
  const num = Number(raw);
  return Number.isFinite(num) ? num : fallback;
}

function coercePositive(raw: unknown, fallback: number): number {
  const num = Number(raw);
  return Number.isFinite(num) && num > 0 ? num : fallback;
}

function coerceEnum<T extends string>(raw: unknown, allowed: ReadonlySet<T>, fallback: T): T {
  if (typeof raw !== 'string') return fallback;
  const trimmed = raw.trim() as T;
  return allowed.has(trimmed) ? trimmed : fallback;
}

function sanitizeOutputFilename(raw: unknown, fallbackSlug: string): string {
  const fallback = `${fallbackSlug}.mp4`;
  if (typeof raw !== 'string' || !raw.trim()) return fallback;
  const base = raw.trim().split(/[\\/]/).pop()?.replace(/[^a-zA-Z0-9._-]/g, '-');
  if (!base) return fallback;
  return base.toLowerCase().endsWith('.mp4') ? base : `${base}.mp4`;
}

export function sanitizeEnvVars(raw: unknown, titleSlug: string): EngineEnvVars {
  const obj = (typeof raw === 'object' && raw !== null ? raw : {}) as Record<string, unknown>;
  const speedNum = Math.min(4.0, Math.max(0.2, coercePositive(obj.REMOTION_APP_SPRING_SPEED, 1.0)));
  const heavyRaw = String(obj.REMOTION_APP_ENABLE_HEAVY_PARTICLES ?? 'true').trim().toLowerCase();
  const telemetryRaw = String(obj.REMOTION_APP_SHOW_TELEMETRY ?? 'false').trim().toLowerCase();
  const audioSrcRaw =
    typeof obj.REMOTION_APP_AUDIO_SRC === 'string'
      ? obj.REMOTION_APP_AUDIO_SRC.trim().replace(/\\/g, '/').replace(/^\/+/, '')
      : '';
  const audioVolNum = Math.min(
    2.0,
    Math.max(0, Number.isFinite(Number(obj.REMOTION_APP_AUDIO_VOLUME)) ? Number(obj.REMOTION_APP_AUDIO_VOLUME) : 1.0),
  );

  return {
    ENV: 'production',
    DEBUG: 'false',
    REMOTION_APP_ACCENT_COLOR: coerceHex(obj.REMOTION_APP_ACCENT_COLOR, '#32E6E2'),
    REMOTION_APP_ALERT_COLOR: coerceHex(obj.REMOTION_APP_ALERT_COLOR, '#F5A524'),
    REMOTION_APP_WINDOW_BG: coerceHex(obj.REMOTION_APP_WINDOW_BG, '#0b0e14'),
    REMOTION_APP_DIFF_ADD_COLOR: coerceHex(obj.REMOTION_APP_DIFF_ADD_COLOR, '#10b981'),
    REMOTION_APP_DIFF_REMOVE_COLOR: coerceHex(obj.REMOTION_APP_DIFF_REMOVE_COLOR, '#ef4444'),
    REMOTION_APP_HANDLE:
      typeof obj.REMOTION_APP_HANDLE === 'string' && obj.REMOTION_APP_HANDLE.trim()
        ? obj.REMOTION_APP_HANDLE.trim()
        : '@meowmultiversoia',
    REMOTION_APP_DIRECTOR_NAME:
      typeof obj.REMOTION_APP_DIRECTOR_NAME === 'string' && obj.REMOTION_APP_DIRECTOR_NAME.trim()
        ? obj.REMOTION_APP_DIRECTOR_NAME.trim()
        : 'MIZAK',
    REMOTION_APP_BRAND_NAME:
      typeof obj.REMOTION_APP_BRAND_NAME === 'string' && obj.REMOTION_APP_BRAND_NAME.trim()
        ? obj.REMOTION_APP_BRAND_NAME.trim()
        : 'SENS LABS',
    REMOTION_APP_CTA_KEYWORD:
      typeof obj.REMOTION_APP_CTA_KEYWORD === 'string' && obj.REMOTION_APP_CTA_KEYWORD.trim()
        ? obj.REMOTION_APP_CTA_KEYWORD.trim()
        : 'SKILL',
    REMOTION_APP_SPRING_SPEED: speedNum.toFixed(2).replace(/\.00$/, '.0'),
    REMOTION_APP_ENABLE_HEAVY_PARTICLES: heavyRaw === 'false' || heavyRaw === '0' ? 'false' : 'true',
    REMOTION_APP_SHOW_TELEMETRY: telemetryRaw === 'true' || telemetryRaw === '1' ? 'true' : 'false',
    ...(audioSrcRaw ? { REMOTION_APP_AUDIO_SRC: audioSrcRaw } : {}),
    ...(obj.REMOTION_APP_AUDIO_VOLUME !== undefined
      ? { REMOTION_APP_AUDIO_VOLUME: audioVolNum.toFixed(2).replace(/\.00$/, '.0') }
      : {}),
    REMOTION_APP_OUTPUT_FILENAME: sanitizeOutputFilename(obj.REMOTION_APP_OUTPUT_FILENAME, titleSlug),
  };
}

function normalizeCameraPose(raw: unknown, fallbackZoom: number): EngineCameraPose {
  const obj = (typeof raw === 'object' && raw !== null ? raw : {}) as Record<string, unknown>;
  return {
    cameraX: coerceNumber(obj.cameraX, 0),
    cameraY: coerceNumber(obj.cameraY, 0),
    cameraZ: coerceNumber(obj.cameraZ, 0),
    tiltX: coerceNumber(obj.tiltX, 0),
    tiltY: coerceNumber(obj.tiltY, 0),
    zoom: coercePositive(obj.zoom, fallbackZoom),
  };
}

function normalizeHighlights(
  raw: unknown,
  accentColor = '#32E6E2',
  alertColor = '#F5A524',
): Record<string, EngineHighlightStyle> | undefined {
  if (Array.isArray(raw)) {
    const out: Record<string, EngineHighlightStyle> = {};
    raw.forEach((entry, idx) => {
      if (typeof entry !== 'string' || !entry.trim()) return;
      const word = entry.trim();
      const color = idx % 2 === 0 ? accentColor : alertColor;
      out[word] = {
        color,
        scaleBoost: 1.15,
        glow: true,
      };
    });
    return Object.keys(out).length > 0 ? out : undefined;
  }

  if (typeof raw !== 'object' || raw === null) return undefined;
  const allowedFonts = new Set(['display', 'impact', 'mono', 'code', 'pixel', 'ui']);
  const out: Record<string, EngineHighlightStyle> = {};

  for (const [word, styleRaw] of Object.entries(raw as Record<string, unknown>)) {
    if (!word.trim() || typeof styleRaw !== 'object' || styleRaw === null) continue;
    const s = styleRaw as Record<string, unknown>;
    const fontStr = typeof s.font === 'string' && allowedFonts.has(s.font) ? s.font : undefined;
    out[word] = {
      ...(typeof s.color === 'string' && s.color.trim() ? { color: s.color.trim() } : {}),
      ...(Number.isFinite(Number(s.scaleBoost)) && Number(s.scaleBoost) > 0
        ? { scaleBoost: Number(s.scaleBoost) }
        : {}),
      ...(fontStr ? { font: fontStr as EngineHighlightStyle['font'] } : {}),
      ...(typeof s.glow === 'boolean' ? { glow: s.glow } : {}),
      ...(typeof s.glowColor === 'string' && s.glowColor.trim()
        ? { glowColor: s.glowColor.trim() }
        : {}),
    };
  }

  return Object.keys(out).length > 0 ? out : undefined;
}

function normalizeUiStates(raw: unknown): EngineUiStates | undefined {
  if (typeof raw !== 'object' || raw === null) return undefined;
  const s = raw as Record<string, unknown>;
  const states: EngineUiStates = { ...s };

  if (s.cursorState !== undefined) {
    states.cursorState = coerceEnum(s.cursorState, VALID_CURSOR_STATES, 'pointer');
  }
  if (s.loadingStartFrame !== undefined) {
    states.loadingStartFrame = Math.max(0, Math.round(coerceNumber(s.loadingStartFrame, 60)));
  }
  if (s.clickStartFrame !== undefined) {
    states.clickStartFrame = Math.max(0, Math.round(coerceNumber(s.clickStartFrame, 55)));
  }
  if (s.clickDuration !== undefined) {
    states.clickDuration = Math.max(1, Math.round(coercePositive(s.clickDuration, 14)));
  }
  return states;
}

export function normalizeStoryboardScenes(
  rawStoryboard: unknown,
  fallbackTitle: string,
  envVars?: EngineEnvVars,
): EngineStoryboardScene[] {
  const sceneArray = Array.isArray(rawStoryboard)
    ? rawStoryboard
    : typeof rawStoryboard === 'object' &&
        rawStoryboard !== null &&
        Array.isArray((rawStoryboard as { scenes?: unknown }).scenes)
      ? (rawStoryboard as { scenes: unknown[] }).scenes
      : null;

  if (!sceneArray || sceneArray.length === 0) {
    throw new Error('Storyboard inválido: array de cenas não vazio é obrigatório.');
  }

  return sceneArray.slice(0, 24).map((rawScene, idx) => {
    const sc = (typeof rawScene === 'object' && rawScene !== null ? rawScene : {}) as Record<
      string,
      unknown
    >;

    const backdropRaw = (
      typeof sc.backdrop === 'object' && sc.backdrop !== null ? sc.backdrop : {}
    ) as Record<string, unknown>;
    const zDepth = coerceNumber(backdropRaw.zDepth, -780);

    const cameraRaw = (
      typeof sc.camera === 'object' && sc.camera !== null ? sc.camera : {}
    ) as Record<string, unknown>;

    const textRaw = (
      typeof sc.text === 'object' && sc.text !== null ? sc.text : {}
    ) as Record<string, unknown>;
    const headline =
      typeof textRaw.headline === 'string' && textRaw.headline.trim()
        ? textRaw.headline.trim()
        : fallbackTitle;

    const uiRaw = (typeof sc.ui === 'object' && sc.ui !== null ? sc.ui : {}) as Record<
      string,
      unknown
    >;
    const uiType = coerceEnum(uiRaw.type ?? uiRaw.component, VALID_UI_TYPES, 'NewsArticleCard');

    const placementRaw = (
      typeof uiRaw.placement === 'object' && uiRaw.placement !== null
        ? uiRaw.placement
        : typeof uiRaw.position === 'object' && uiRaw.position !== null
          ? uiRaw.position
          : {}
    ) as Record<string, unknown>;

    let uiZ = coerceNumber(placementRaw.z, 80);
    // Garante ui.placement.z - backdrop.zDepth >= 40 (regra Zod superRefine)
    if (uiType !== 'None' && uiZ - zDepth < MIN_Z_GAP) {
      uiZ = zDepth + MIN_Z_GAP + 40;
    }

    const textPosObj =
      typeof textRaw.position === 'object' && textRaw.position !== null
        ? (textRaw.position as Record<string, unknown>)
        : undefined;
    let textZ = coerceNumber(textRaw.z ?? textPosObj?.z, uiZ + 70);
    // Garante |text.z - ui.placement.z| >= 40 (regra Zod superRefine)
    if (uiType !== 'None' && headline.length > 0 && Math.abs(textZ - uiZ) < MIN_Z_GAP) {
      textZ = uiZ + 60;
    }

    return {
      id:
        typeof sc.id === 'string' && sc.id.trim()
          ? sc.id.trim()
          : `scene-${String(idx + 1).padStart(2, '0')}`,
      name:
        typeof sc.name === 'string' && sc.name.trim()
          ? sc.name.trim()
          : `Cena ${idx + 1}`,
      durationInSeconds: Math.min(8, Math.max(1.0, coercePositive(sc.durationInSeconds, 1.5))),
      backdrop: {
        theme: coerceEnum(backdropRaw.theme, VALID_BACKDROP_THEMES, 'dark-tech'),
        showDarkGradient:
          typeof backdropRaw.showDarkGradient === 'boolean' ? backdropRaw.showDarkGradient : true,
        showSciFiGrid:
          typeof backdropRaw.showSciFiGrid === 'boolean' ? backdropRaw.showSciFiGrid : true,
        showAsciiPattern:
          typeof backdropRaw.showAsciiPattern === 'boolean' ? backdropRaw.showAsciiPattern : true,
        zDepth,
      },
      camera: {
        from: normalizeCameraPose(cameraRaw.from, 0.94),
        to: normalizeCameraPose(cameraRaw.to, 1.07),
      },
      text: {
        ...(typeof textRaw.badge === 'string' && textRaw.badge.trim()
          ? { badge: textRaw.badge.trim() }
          : {}),
        headline,
        startFrame: Math.max(0, Math.round(coerceNumber(textRaw.startFrame, 5))),
        variant: coerceEnum(textRaw.variant, VALID_TEXT_VARIANTS, 'pop'),
        font: coerceEnum(textRaw.font, VALID_TEXT_FONTS, 'display'),
        position: coerceEnum(textRaw.position, VALID_TEXT_POSITIONS, 'top'),
        z: textZ,
        highlights: normalizeHighlights(
          textRaw.highlights,
          envVars?.REMOTION_APP_ACCENT_COLOR,
          envVars?.REMOTION_APP_ALERT_COLOR,
        ),
      },
      ui: {
        type: uiType,
        placement: {
          x: coerceNumber(placementRaw.x, 0),
          y: coerceNumber(placementRaw.y, 550),
          z: uiZ,
          rotateX: coerceNumber(placementRaw.rotateX, 1.5),
          rotateY: coerceNumber(placementRaw.rotateY, -4),
          rotateZ: coerceNumber(placementRaw.rotateZ, -0.6),
          scale: coercePositive(placementRaw.scale, 1.05),
        },
        states: normalizeUiStates(uiRaw.states),
      },
      transitionOut: coerceEnum(sc.transitionOut, VALID_TRANSITIONS, 'cut'),
    };
  });
}

export function validateBridgePayload(
  raw: unknown,
  fallbackTitle = 'Episódio Dark Tech',
): BridgeGroqPayload {
  if (typeof raw !== 'object' || raw === null) {
    throw new Error('Payload JSON inválido: objeto esperado.');
  }
  const obj = raw as Record<string, unknown>;
  const storyboardObj =
    typeof obj.storyboard === 'object' && obj.storyboard !== null && !Array.isArray(obj.storyboard)
      ? (obj.storyboard as Record<string, unknown>)
      : undefined;
  const firstSceneRaw = Array.isArray(obj.storyboard)
    ? obj.storyboard[0]
    : Array.isArray(storyboardObj?.scenes)
      ? storyboardObj.scenes[0]
      : undefined;
  const firstHeadline =
    typeof firstSceneRaw === 'object' &&
    firstSceneRaw !== null &&
    typeof (firstSceneRaw as { text?: { headline?: unknown } }).text?.headline === 'string'
      ? (firstSceneRaw as { text: { headline: string } }).text.headline.trim()
      : '';

  const title =
    (typeof obj.title === 'string' && obj.title.trim()) ||
    (typeof storyboardObj?.title === 'string' && storyboardObj.title.trim()) ||
    firstHeadline ||
    fallbackTitle.trim() ||
    'Episódio Dark Tech';

  const hookAudio = typeof obj.hook_audio === 'string' ? obj.hook_audio.trim() : undefined;
  const bodyAudio = typeof obj.body_audio === 'string' ? obj.body_audio.trim() : undefined;
  const titleSlug = slugify(title);
  const envVars = sanitizeEnvVars(obj.env_vars, titleSlug);
  const storyboard = normalizeStoryboardScenes(obj.storyboard, title, envVars);

  return {
    title,
    ...(hookAudio ? { hook_audio: hookAudio } : {}),
    ...(bodyAudio ? { body_audio: bodyAudio } : {}),
    env_vars: envVars,
    storyboard,
  };
}

export function buildEngineStoryboardConfig(payload: BridgeGroqPayload): EngineStoryboardConfig {
  return {
    title: payload.title,
    fps: 30,
    width: 1080,
    height: 1920,
    perspective: 1000,
    scenes: payload.storyboard,
  };
}

/**
 * Re-escala proporcionalmente as durações das cenas para cobrir a duração real
 * da narração (`voice.mp3`) e anexa o bloco `audio` esperado pela engine.
 */
export function syncStoryboardWithAudio(
  config: EngineStoryboardConfig,
  audioDurationSec: number,
  audioSrc = 'audio/voice.mp3',
): EngineStoryboardConfig {
  const normalizedAudioSrc = audioSrc.trim().replace(/\\/g, '/').replace(/^\/+/, '');
  const targetTotalSec = Number(Math.max(2.0, audioDurationSec).toFixed(2));
  const currentTotalSec = config.scenes.reduce((sum, s) => sum + s.durationInSeconds, 0);

  let syncedScenes = config.scenes.map((scene) => ({ ...scene }));

  if (syncedScenes.length > 0 && currentTotalSec > 0 && targetTotalSec > currentTotalSec) {
    const ratio = targetTotalSec / currentTotalSec;
    let accumulated = 0;

    syncedScenes = syncedScenes.map((scene, idx) => {
      if (idx === syncedScenes.length - 1) {
        const remaining = Math.max(1.5, Number((targetTotalSec - accumulated).toFixed(2)));
        return { ...scene, durationInSeconds: remaining };
      }
      const scaled = Math.max(1.5, Number((scene.durationInSeconds * ratio).toFixed(2)));
      accumulated += scaled;
      return { ...scene, durationInSeconds: scaled };
    });
  }

  return {
    ...config,
    audio: {
      src: normalizedAudioSrc,
      volume: 1.0,
      startFromFrame: 0,
      durationInSeconds: targetTotalSec,
    },
    scenes: syncedScenes,
  };
}

export interface RawScriptResult {
  lines: string[];
  hookAudio: string;
  bodyAudio: string;
  fullScript: string;
}

function loadPromptFile(configuredPath: string, envKey: string): string {
  const candidatePaths = [
    path.resolve(process.cwd(), configuredPath),
    path.resolve(__dirname, '../..', configuredPath),
  ];

  const foundPath = candidatePaths.find((candidate) => fs.existsSync(candidate));
  if (!foundPath) {
    throw new Error(
      `Arquivo de prompt não encontrado em ${envKey}="${configuredPath}" (caminhos testados: ${candidatePaths.join(', ')}).`,
    );
  }

  const filePrompt = fs.readFileSync(foundPath, 'utf-8').trim();
  if (!filePrompt) {
    throw new Error(`Arquivo de prompt vazio em "${foundPath}" (${envKey}).`);
  }

  return filePrompt;
}

/**
 * Carrega o System Prompt da Etapa 1 (O Roteirista) via `GROQ_SCRIPTWRITER_PROMPT_PATH`.
 */
export function loadScriptwriterPrompt(): string {
  return loadPromptFile(
    requireEnv('GROQ_SCRIPTWRITER_PROMPT_PATH'),
    'GROQ_SCRIPTWRITER_PROMPT_PATH',
  );
}

/**
 * Carrega o System Prompt da Etapa 2 (O Diretor de Arte) via `GROQ_ART_DIRECTOR_PROMPT_PATH`.
 */
export function loadArtDirectorPrompt(): string {
  return loadPromptFile(
    requireEnv('GROQ_ART_DIRECTOR_PROMPT_PATH'),
    'GROQ_ART_DIRECTOR_PROMPT_PATH',
  );
}

/**
 * Alias retrocompatível para o dossiê do Diretor de Arte.
 */
export function loadGroqSystemPrompt(): string {
  return loadArtDirectorPrompt();
}

export function extractFailedGeneration(err: unknown): string | undefined {
  if (typeof err !== 'object' || err === null) return undefined;
  const errObj = err as {
    error?: {
      failed_generation?: unknown;
      error?: { failed_generation?: unknown };
    };
  };
  const direct = errObj.error?.failed_generation;
  if (typeof direct === 'string' && direct.trim().length > 0) return direct;
  const nested = errObj.error?.error?.failed_generation;
  if (typeof nested === 'string' && nested.trim().length > 0) return nested;
  return undefined;
}

function createGroqClient(): Groq {
  return new Groq({
    apiKey: requireEnv('GROQ_API_KEY'),
    timeout: env.GROQ_TIMEOUT_MS,
    maxRetries: 0,
  });
}

export function sanitizeSpeechLine(line: string): string {
  return line
    .replace(/^\s*(?:[-*•]+|\d+[.)])\s+/, '')
    .replace(/[*#`~_]+/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function parseScriptLines(rawText: string): RawScriptResult {
  const lines = rawText
    .replace(/^```[\s\S]*?\r?\n|```$/gm, '')
    .split(/\r?\n/)
    .map((line) => sanitizeSpeechLine(line))
    .filter((line) => line.length > 0);

  if (lines.length < 2) {
    throw new Error(
      `[Etapa 1 - Roteirista] Roteiro insuficiente (${lines.length} linha(s)). Mínimo exigido: 2 linhas.`,
    );
  }

  return {
    lines,
    hookAudio: lines[0],
    bodyAudio: lines.slice(1).join(' '),
    fullScript: lines.join('\n'),
  };
}

/**
 * Etapa 1: O Roteirista (Criatividade Pura, temperature=0.7, texto linha por linha).
 */
export async function generateRawScriptLines(input: {
  id?: number;
  source?: string;
  title: string;
  url?: string;
  raw_text: string;
}): Promise<RawScriptResult> {
  const systemPrompt = loadScriptwriterPrompt();
  const groq = createGroqClient();

  const userPrompt = [
    `Notícia / Trend (${input.source ?? 'manual'}): ${input.title}`,
    `URL: ${input.url ?? 'N/A'}`,
    `Contexto:\n${input.raw_text}`,
  ].join('\n\n');

  try {
    console.log(
      `[engine_bridge][Etapa 1 - Roteirista] Gerando roteiro (${env.GROQ_MODEL}, temp=${env.GROQ_SCRIPTWRITER_TEMPERATURE}) para "${input.title}"...`,
    );
    const completion = await groq.chat.completions.create({
      model: env.GROQ_MODEL,
      temperature: env.GROQ_SCRIPTWRITER_TEMPERATURE,
      max_completion_tokens: env.GROQ_MAX_COMPLETION_TOKENS,
      top_p: env.GROQ_TOP_P,
      ...(env.GROQ_REASONING_EFFORT ? { reasoning_effort: env.GROQ_REASONING_EFFORT } : {}),
      messages: [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: userPrompt },
      ],
    });

    const content = completion.choices[0]?.message?.content;
    if (!content) {
      throw new Error('Resposta vazia da API do Groq na Etapa 1 (Roteirista).');
    }

    const parsed = parseScriptLines(content);
    console.log(
      `[engine_bridge][Etapa 1 - Roteirista] Roteiro aprovado com ${parsed.lines.length} linhas.`,
    );
    return parsed;
  } catch (err) {
    failFastOnRateLimit('Groq API (Etapa 1: Roteirista)', err);
    throw err;
  }
}

/**
 * Etapa 2: O Diretor de Arte (Estrutura JSON estrita, temperature=0.1).
 */
export async function directStoryboardFromScript(
  input: { title: string; url?: string },
  rawScript: RawScriptResult,
): Promise<unknown> {
  const systemPrompt = loadArtDirectorPrompt();
  const groq = createGroqClient();

  const userPrompt = [
    'Aqui está o roteiro aprovado (Etapa 1):',
    rawScript.fullScript,
    '',
    `Referência da notícia (${input.title} | ${input.url ?? 'N/A'}):`,
    'DIREÇÃO DE MOTION GRAPHICS PESADO (OBRIGATÓRIO):',
    '- Enquadre CADA linha desse roteiro em uma cena própria (1 Linha = 1 Cena), preservando as falas exatas e Z-GAP >= 40.',
    '- Mantenha movimento contínuo de câmera 2.5D em TODAS as cenas (zoom entre 0.9 e 1.2, tiltX/tiltY dramáticos e cameraZ de 0 até 400).',
    '- Use pelo menos 3 componentes `ui.type` distintos do catálogo (ex: TerminalWindow, PromptInterface, BrowserWindow, CodeDiffWindow, NewsArticleCard, VSCodeDracula).',
    '- Anime interações táteis reais (loadingStartFrame, cursorStart, cursorEnd, clickTarget, clickStartFrame) quando aplicável.',
    '- Aplique `text.variant: "slam"` no hook e palavras de impacto, e alterne `transitionOut` entre `"grid-orange"`, `"flash-white"` e `"cut"` (use `"none"` apenas na última cena).',
    'Retorne EXCLUSIVAMENTE o objeto JSON com `env_vars` e `storyboard`.',
  ].join('\n');

  try {
    console.log(
      `[engine_bridge][Etapa 2 - Diretor de Arte] Enquadrando ${rawScript.lines.length} linhas em JSON (${env.GROQ_MODEL}, temp=${env.GROQ_ART_DIRECTOR_TEMPERATURE})...`,
    );
    const completion = await groq.chat.completions.create({
      model: env.GROQ_MODEL,
      temperature: env.GROQ_ART_DIRECTOR_TEMPERATURE,
      max_completion_tokens: env.GROQ_MAX_COMPLETION_TOKENS,
      top_p: env.GROQ_TOP_P,
      ...(env.GROQ_REASONING_EFFORT ? { reasoning_effort: env.GROQ_REASONING_EFFORT } : {}),
      response_format: { type: 'json_object' },
      messages: [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: userPrompt },
      ],
    });

    const content = completion.choices[0]?.message?.content;
    if (!content) {
      throw new Error('Resposta vazia da API do Groq na Etapa 2 (Diretor de Arte).');
    }

    return JSON.parse(content) as unknown;
  } catch (err) {
    failFastOnRateLimit('Groq API (Etapa 2: Diretor de Arte)', err);
    const failedGeneration = extractFailedGeneration(err);
    if (failedGeneration) {
      console.error(
        '[engine_bridge][Etapa 2 - Diretor de Arte] Recusa/falha JSON do Groq (failed_generation):',
        failedGeneration,
      );
    }
    throw err;
  }
}

/**
 * Orquestra Etapa 1 (Roteirista) -> Etapa 2 (Diretor de Arte) -> Etapa 3 (Parse & Validação).
 */
export async function generateBridgePayload(input: {
  id?: number;
  source?: string;
  title: string;
  url?: string;
  raw_text: string;
}): Promise<BridgeGroqPayload> {
  const rawScript = await generateRawScriptLines(input);
  const rawJson = await directStoryboardFromScript(input, rawScript);
  const validated = validateBridgePayload(rawJson, input.title);

  // Etapa 3: garante que o vídeo e o TTS usem as falas exatas geradas na Etapa 1
  return {
    ...validated,
    hook_audio: rawScript.hookAudio,
    body_audio: rawScript.bodyAudio,
  };
}

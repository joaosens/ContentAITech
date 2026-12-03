import Groq from 'groq-sdk';
import { env, requireEnv } from '../config/env';
import { failFastOnRateLimit } from '../config/http';
import type {
  BackgroundScene,
  CameraAction,
  CameraEvent,
  CameraTarget,
  CharacterPose,
  ContentItem,
  HighlightWord,
  LegacyVisualCommand,
  ParallaxAsset,
  SfxCue,
  StoryboardScene,
  VfxType,
  VideoScript,
  VisualEvent,
} from '../types';
import { ENGINE_COMPONENT_CATALOG } from './engine_catalog';

const VALID_CAMERA_ACTIONS: ReadonlySet<CameraAction> = new Set([
  'zoom_in',
  'zoom_out',
  'pan_left',
  'pan_right',
  'dolly_in',
  'shake',
  'static',
]);

const VALID_CAMERA_TARGETS: ReadonlySet<CameraTarget> = new Set([
  'center',
  'character',
  'monitor',
]);

const VALID_BACKGROUNDS: ReadonlySet<BackgroundScene> = new Set([
  'cyber_office',
  'server_room',
  'pixel_sky',
]);

const VALID_POSES: ReadonlySet<CharacterPose> = new Set(['idle', 'talking', 'pointing']);

const VALID_VFX: ReadonlySet<VfxType> = new Set([
  'none',
  'glitch',
  'pixel_wipe',
  'glow_particles',
]);

const VALID_PARALLAX_ASSETS: ReadonlySet<ParallaxAsset> = new Set([
  'cyber_office',
  'server_room',
  'pixel_sky',
  'neon_grid',
  'terminal_window',
  'code_snippet',
  'browser_screenshot',
  'floating_ui_chat',
  'ui_notification',
  'floating_icon',
  'floating_icons',
]);

const LEGACY_CAMERA_CYCLE: readonly CameraAction[] = [
  'zoom_out',
  'pan_right',
  'zoom_in',
  'pan_left',
];

function coerceEnum<T extends string>(
  value: unknown,
  allowed: ReadonlySet<T>,
  fallback: T,
): T {
  const normalized = typeof value === 'string' ? value.trim().toLowerCase() : '';
  return allowed.has(normalized as T) ? (normalized as T) : fallback;
}

function splitAudioScript(audioScript: string): { hook: string; body: string } {
  const clean = audioScript.trim();
  const sentenceMatch = clean.match(/^([^.!?]+[.!?])\s+([\s\S]+)$/);
  if (sentenceMatch) {
    return { hook: sentenceMatch[1].trim(), body: sentenceMatch[2].trim() };
  }
  const words = clean.split(/\s+/).filter(Boolean);
  const splitIdx = Math.min(12, Math.max(4, Math.floor(words.length / 4)));
  return {
    hook: words.slice(0, splitIdx).join(' '),
    body: words.slice(splitIdx).join(' ') || clean,
  };
}

function mapLegacyVisualCommands(
  legacyCommands: unknown[],
  fallbackTitle: string,
): StoryboardScene[] {
  return legacyCommands.slice(0, 6).map((rawCmd, idx) => {
    const cmd = (rawCmd ?? {}) as Partial<LegacyVisualCommand>;
    const legacyType = cmd.type;
    let parallaxAsset: ParallaxAsset = 'neon_grid';
    if (legacyType === 'terminal') parallaxAsset = 'terminal_window';
    else if (legacyType === 'code_block') parallaxAsset = 'code_snippet';
    else if (legacyType === 'browser_screenshot') parallaxAsset = 'browser_screenshot';

    const highlightKeywords = Array.isArray(cmd.highlight_keywords)
      ? cmd.highlight_keywords.filter((kw): kw is string => typeof kw === 'string' && kw.trim().length > 0)
      : [];

    return {
      camera_action: LEGACY_CAMERA_CYCLE[idx % LEGACY_CAMERA_CYCLE.length],
      camera_target: 'monitor',
      '3d_text_overlay': highlightKeywords[0] ?? fallbackTitle,
      parallax_asset: parallaxAsset,
      asset_content: typeof cmd.text_content === 'string' ? cmd.text_content.trim() : '',
      background_scene: idx % 2 === 0 ? 'cyber_office' : 'server_room',
      character_pose: 'talking',
      vfx: idx > 0 ? 'glitch' : 'glow_particles',
      highlight_keywords: highlightKeywords,
    };
  });
}

function parseOptionalHighlightWords(raw: unknown): HighlightWord[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  const list = raw
    .filter((item): item is Record<string, unknown> => typeof item === 'object' && item !== null)
    .map((item) => ({
      word: typeof item.word === 'string' ? item.word.trim() : '',
      color: typeof item.color === 'string' ? item.color.trim() : '#50FA7B',
    }))
    .filter((item) => item.word.length > 0);
  return list.length > 0 ? list : undefined;
}

function parseOptionalCameraEvents(raw: unknown): CameraEvent[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  const list = raw
    .filter((item): item is Record<string, unknown> => typeof item === 'object' && item !== null)
    .map((item) => ({
      trigger_word_index: Number(item.trigger_word_index),
      action: coerceEnum(item.action, VALID_CAMERA_ACTIONS, 'zoom_in'),
      target: item.target
        ? coerceEnum(item.target, VALID_CAMERA_TARGETS, 'center')
        : undefined,
    }))
    .filter((item) => Number.isInteger(item.trigger_word_index) && item.trigger_word_index >= 0);
  return list.length > 0 ? list : undefined;
}

function parseOptionalVisualEvents(raw: unknown): VisualEvent[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  const allowedComponents = new Set(['floating_icon', 'ui_notification', 'floating_ui_chat']);
  const list = raw
    .filter((item): item is Record<string, unknown> => typeof item === 'object' && item !== null)
    .map((item): VisualEvent | null => {
      const idx = Number(item.trigger_word_index);
      const comp = typeof item.component === 'string' ? item.component.trim() : '';
      if (!Number.isInteger(idx) || idx < 0 || !allowedComponents.has(comp)) {
        return null;
      }
      return {
        trigger_word_index: idx,
        component: comp as VisualEvent['component'],
        asset: typeof item.asset === 'string' ? item.asset.trim() : undefined,
        text: typeof item.text === 'string' ? item.text.trim() : undefined,
      };
    })
    .filter((item): item is VisualEvent => item !== null);
  return list.length > 0 ? list : undefined;
}

function parseOptionalSfxCues(raw: unknown): SfxCue[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  const allowedSfx = new Set(['whoosh', 'pop', 'keyboard']);
  const list = raw
    .filter((item): item is Record<string, unknown> => typeof item === 'object' && item !== null)
    .map((item): SfxCue | null => {
      const idx = Number(item.trigger_word_index);
      const sfx = typeof item.sfx === 'string' ? item.sfx.trim() : '';
      if (!Number.isInteger(idx) || idx < 0 || !allowedSfx.has(sfx)) {
        return null;
      }
      return {
        trigger_word_index: idx,
        sfx: sfx as SfxCue['sfx'],
      };
    })
    .filter((item): item is SfxCue => item !== null);
  return list.length > 0 ? list : undefined;
}

export function validateVideoScript(raw: unknown): VideoScript {
  if (typeof raw !== 'object' || raw === null) {
    throw new Error('Roteiro JSON inválido: objeto esperado.');
  }
  const obj = raw as Record<string, unknown>;

  const title = typeof obj.title === 'string' ? obj.title.trim() : '';
  let hookAudio = typeof obj.hook_audio === 'string' ? obj.hook_audio.trim() : '';
  let bodyAudio = typeof obj.body_audio === 'string' ? obj.body_audio.trim() : '';

  if ((!hookAudio || !bodyAudio) && typeof obj.audio_script === 'string' && obj.audio_script.trim()) {
    const split = splitAudioScript(obj.audio_script);
    hookAudio = hookAudio || split.hook;
    bodyAudio = bodyAudio || split.body;
  }

  if (!title || !hookAudio || !bodyAudio) {
    throw new Error('Roteiro JSON inválido: title, hook_audio e body_audio são obrigatórios.');
  }

  let storyboard: StoryboardScene[];

  if (Array.isArray(obj.storyboard) && obj.storyboard.length > 0) {
    storyboard = obj.storyboard.slice(0, 6).map((rawScene, idx) => {
      if (typeof rawScene !== 'object' || rawScene === null) {
        throw new Error(`storyboard[${idx}] inválido.`);
      }
      const s = rawScene as Record<string, unknown>;
      const overlayRaw =
        typeof s['3d_text_overlay'] === 'string'
          ? s['3d_text_overlay']
          : typeof s.text_overlay_3d === 'string'
            ? s.text_overlay_3d
            : typeof s.text_3d === 'string'
              ? s.text_3d
              : '';
      const overlay = overlayRaw.trim();
      if (!overlay) {
        throw new Error(`storyboard[${idx}].3d_text_overlay vazio.`);
      }

      const highlightKeywords = Array.isArray(s.highlight_keywords)
        ? s.highlight_keywords.filter((kw): kw is string => typeof kw === 'string' && kw.trim().length > 0)
        : [];

      const scene: StoryboardScene = {
        camera_action: coerceEnum(s.camera_action, VALID_CAMERA_ACTIONS, idx === 0 ? 'zoom_out' : 'zoom_in'),
        camera_target: s.camera_target
          ? coerceEnum(s.camera_target, VALID_CAMERA_TARGETS, 'center')
          : 'center',
        '3d_text_overlay': overlay,
        parallax_asset: coerceEnum(s.parallax_asset, VALID_PARALLAX_ASSETS, 'terminal_window'),
        asset_content: typeof s.asset_content === 'string' ? s.asset_content.trim() : '',
        background_scene: s.background_scene
          ? coerceEnum(s.background_scene, VALID_BACKGROUNDS, 'cyber_office')
          : undefined,
        character_pose: s.character_pose
          ? coerceEnum(s.character_pose, VALID_POSES, 'talking')
          : undefined,
        vfx: s.vfx ? coerceEnum(s.vfx, VALID_VFX, 'none') : undefined,
        highlight_keywords: highlightKeywords,
      };
      return scene;
    });
  } else if (Array.isArray(obj.visual_commands) && obj.visual_commands.length > 0) {
    storyboard = mapLegacyVisualCommands(obj.visual_commands, title);
  } else {
    throw new Error('Roteiro JSON inválido: storyboard deve ser um array não vazio.');
  }

  return {
    title,
    hook_audio: hookAudio,
    body_audio: bodyAudio,
    storyboard,
    highlight_words: parseOptionalHighlightWords(obj.highlight_words),
    camera_events: parseOptionalCameraEvents(obj.camera_events),
    visual_events: parseOptionalVisualEvents(obj.visual_events),
    sfx_cues: parseOptionalSfxCues(obj.sfx_cues),
  };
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
  if (typeof direct === 'string' && direct.trim().length > 0) {
    return direct;
  }
  const nested = errObj.error?.error?.failed_generation;
  if (typeof nested === 'string' && nested.trim().length > 0) {
    return nested;
  }
  return undefined;
}

export async function generateVideoScript(item: ContentItem): Promise<VideoScript> {
  const apiKey = requireEnv('GROQ_API_KEY');
  const envPrompt = requireEnv('GROQ_SYSTEM_PROMPT');
  const systemPrompt = `${envPrompt}\n\n${ENGINE_COMPONENT_CATALOG}`;

  const groq = new Groq({
    apiKey,
    timeout: env.GROQ_TIMEOUT_MS,
    maxRetries: 0,
  });

  const userPrompt = [
    `Item ID: ${item.id ?? 'N/A'}`,
    `Fonte: ${item.source}`,
    `Título: ${item.title}`,
    `URL: ${item.url}`,
    `Dados brutos:\n${item.raw_text}`,
    'Construa o JSON de Storyboard 2.5D tratando EXCLUSIVAMENTE deste Item ID e dos dados brutos acima, seguindo exatamente o schema do sistema.',
  ].join('\n\n');

  try {
    const completion = await groq.chat.completions.create({
      model: env.GROQ_MODEL,
      temperature: env.GROQ_TEMPERATURE,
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
      throw new Error('Resposta vazia da API do Groq.');
    }

    const parsed: unknown = JSON.parse(content);
    return validateVideoScript(parsed);
  } catch (err) {
    failFastOnRateLimit('Groq API', err);
    const failedGeneration = extractFailedGeneration(err);
    if (failedGeneration) {
      console.error(
        '[llm] Recusa/falha de validação JSON do Groq (failed_generation):',
        failedGeneration,
      );
    }
    throw err;
  }
}

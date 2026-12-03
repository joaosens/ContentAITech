import Groq from 'groq-sdk';
import { env, requireEnv } from '../config/env';
import { failFastOnRateLimit } from '../config/http';
import type {
  CameraAction,
  ContentItem,
  LegacyVisualCommand,
  ParallaxAsset,
  StoryboardScene,
  VideoScript,
} from '../types';

const VALID_CAMERA_ACTIONS: ReadonlySet<CameraAction> = new Set([
  'zoom_in',
  'zoom_out',
  'pan_left',
  'pan_right',
  'dolly_in',
  'static',
]);

const VALID_PARALLAX_ASSETS: ReadonlySet<ParallaxAsset> = new Set([
  'neon_grid',
  'terminal_window',
  'code_snippet',
  'browser_screenshot',
  'floating_icons',
]);

const LEGACY_CAMERA_CYCLE: readonly CameraAction[] = [
  'zoom_in',
  'pan_right',
  'zoom_out',
  'pan_left',
];

function coerceCameraAction(value: unknown): CameraAction {
  const normalized = typeof value === 'string' ? value.trim().toLowerCase() : '';
  return VALID_CAMERA_ACTIONS.has(normalized as CameraAction)
    ? (normalized as CameraAction)
    : 'zoom_in';
}

function coerceParallaxAsset(value: unknown): ParallaxAsset {
  const normalized = typeof value === 'string' ? value.trim().toLowerCase() : '';
  return VALID_PARALLAX_ASSETS.has(normalized as ParallaxAsset)
    ? (normalized as ParallaxAsset)
    : 'neon_grid';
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
      '3d_text_overlay': highlightKeywords[0] ?? fallbackTitle,
      parallax_asset: parallaxAsset,
      asset_content: typeof cmd.text_content === 'string' ? cmd.text_content.trim() : '',
      highlight_keywords: highlightKeywords,
    };
  });
}

export function validateVideoScript(raw: unknown): VideoScript {
  if (typeof raw !== 'object' || raw === null) {
    throw new Error('Roteiro JSON inválido: objeto esperado.');
  }
  const obj = raw as Record<string, unknown>;

  const title = typeof obj.title === 'string' ? obj.title.trim() : '';
  const hookAudio = typeof obj.hook_audio === 'string' ? obj.hook_audio.trim() : '';
  const bodyAudio = typeof obj.body_audio === 'string' ? obj.body_audio.trim() : '';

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

      return {
        camera_action: coerceCameraAction(s.camera_action),
        '3d_text_overlay': overlay,
        parallax_asset: coerceParallaxAsset(s.parallax_asset),
        asset_content: typeof s.asset_content === 'string' ? s.asset_content.trim() : '',
        highlight_keywords: highlightKeywords,
      };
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
  const systemPrompt = requireEnv('GROQ_SYSTEM_PROMPT');
  const groq = new Groq({
    apiKey,
    timeout: env.GROQ_TIMEOUT_MS,
    maxRetries: 0,
  });

  const userPrompt = [
    `Fonte: ${item.source}`,
    `Título: ${item.title}`,
    `URL: ${item.url}`,
    `Dados brutos:\n${item.raw_text}`,
    'Gere o storyboard 2.5D em JSON seguindo exatamente o schema do sistema.',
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

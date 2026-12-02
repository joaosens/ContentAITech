import dotenv from 'dotenv';

dotenv.config();

const PLACEHOLDER_MARKERS = ['SUA_CHAVE', 'SEU_TOKEN', 'TROQUE_POR'];

export function isPlaceholder(value: string | undefined): boolean {
  if (!value || value.trim() === '') return true;
  return PLACEHOLDER_MARKERS.some((marker) => value.includes(marker));
}

export type GroqReasoningEffort = 'none' | 'default' | 'low' | 'medium' | 'high';

const REASONING_EFFORTS: ReadonlySet<GroqReasoningEffort> = new Set([
  'none',
  'default',
  'low',
  'medium',
  'high',
]);

function parseReasoningEffort(value: string | undefined): GroqReasoningEffort | undefined {
  if (!value) return undefined;
  const normalized = value.trim().toLowerCase() as GroqReasoningEffort;
  return REASONING_EFFORTS.has(normalized) ? normalized : undefined;
}

function parseBool(value: string | undefined, defaultValue: boolean): boolean {
  if (value === undefined) return defaultValue;
  return value.trim().toLowerCase() === 'true';
}

function parseNumber(value: string | undefined, defaultValue: number): number {
  if (value === undefined) return defaultValue;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : defaultValue;
}

export const env = {
  ENV: process.env.ENV ?? 'development',
  DEBUG: parseBool(process.env.DEBUG, false),

  GROQ_API_KEY: process.env.GROQ_API_KEY ?? '',
  ELEVENLABS_API_KEY: process.env.ELEVENLABS_API_KEY ?? '',
  OBSIDIAN_REST_API_KEY: process.env.OBSIDIAN_REST_API_KEY ?? '',
  GITHUB_TOKEN: process.env.GITHUB_TOKEN ?? '',

  GROQ_MODEL: process.env.GROQ_MODEL ?? 'llama-3.3-70b-versatile',
  GROQ_TEMPERATURE: parseNumber(process.env.GROQ_TEMPERATURE, 0.2),
  GROQ_MAX_COMPLETION_TOKENS: parseNumber(process.env.GROQ_MAX_COMPLETION_TOKENS, 2048),
  GROQ_TOP_P: parseNumber(process.env.GROQ_TOP_P, 1),
  GROQ_TIMEOUT_MS: parseNumber(process.env.GROQ_TIMEOUT_MS, 30000),
  GROQ_REASONING_EFFORT: parseReasoningEffort(process.env.GROQ_REASONING_EFFORT),
  ELEVENLABS_VOICE_ID: process.env.ELEVENLABS_VOICE_ID ?? 'pNInz6obpgDQGcFmaJgB',
  ELEVENLABS_MODEL_ID: process.env.ELEVENLABS_MODEL_ID ?? 'eleven_multilingual_v2',

  OBSIDIAN_API_URL: (process.env.OBSIDIAN_API_URL ?? 'https://127.0.0.1:27124').replace(/\/+$/, ''),
  OBSIDIAN_ALLOW_SELF_SIGNED: parseBool(process.env.OBSIDIAN_ALLOW_SELF_SIGNED, true),
  OBSIDIAN_VAULT_FOLDER: (process.env.OBSIDIAN_VAULT_FOLDER ?? 'SensLabs/Vault').replace(/^\/+|\/+$/g, ''),
  OBSIDIAN_VAULT_PATH: (process.env.OBSIDIAN_VAULT_PATH ?? '').trim(),

  HN_MIN_POINTS: parseNumber(process.env.HN_MIN_POINTS, 100),
  HN_LOOKBACK_HOURS: parseNumber(process.env.HN_LOOKBACK_HOURS, 24),
  MIN_RAW_TEXT_LENGTH: parseNumber(process.env.MIN_RAW_TEXT_LENGTH, 50),
  GITHUB_LOOKBACK_DAYS: parseNumber(process.env.GITHUB_LOOKBACK_DAYS, 7),
  GITHUB_TOPICS: (process.env.GITHUB_TOPICS ?? 'ai-agent,mcp,cursor')
    .split(',')
    .map((t) => t.trim())
    .filter(Boolean),

  CRON_APPROVAL_SCHEDULE: process.env.CRON_APPROVAL_SCHEDULE ?? '*/10 * * * *',
  SQLITE_DB_PATH: process.env.SQLITE_DB_PATH ?? 'data/content_pool.db',
  VIDEO_FPS: parseNumber(process.env.VIDEO_FPS, 30),
} as const;

export type EnvKey = keyof typeof env;

export function requireEnv(key: 'GROQ_API_KEY' | 'ELEVENLABS_API_KEY' | 'OBSIDIAN_REST_API_KEY' | 'GITHUB_TOKEN'): string {
  const value = env[key];
  if (isPlaceholder(value)) {
    throw new Error(
      `Variável obrigatória "${key}" não configurada ou ainda com placeholder no arquivo .env.`,
    );
  }
  return value;
}

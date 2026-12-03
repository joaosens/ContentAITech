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

function parseList(value: string | undefined, defaultCsv: string): string[] {
  return (value ?? defaultCsv)
    .split(',')
    .map((item) => item.trim().toLowerCase())
    .filter(Boolean);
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
  GROQ_SCRIPTWRITER_TEMPERATURE: parseNumber(process.env.GROQ_SCRIPTWRITER_TEMPERATURE, 0.7),
  GROQ_ART_DIRECTOR_TEMPERATURE: parseNumber(process.env.GROQ_ART_DIRECTOR_TEMPERATURE, 0.1),
  GROQ_MAX_COMPLETION_TOKENS: parseNumber(process.env.GROQ_MAX_COMPLETION_TOKENS, 6144),
  GROQ_TOP_P: parseNumber(process.env.GROQ_TOP_P, 1),
  GROQ_TIMEOUT_MS: parseNumber(process.env.GROQ_TIMEOUT_MS, 30000),
  GROQ_REASONING_EFFORT: parseReasoningEffort(process.env.GROQ_REASONING_EFFORT),
  GROQ_SCRIPTWRITER_PROMPT_PATH: (
    process.env.GROQ_SCRIPTWRITER_PROMPT_PATH ?? './prompts/groq_scriptwriter.md'
  ).trim(),
  GROQ_ART_DIRECTOR_PROMPT_PATH: (
    process.env.GROQ_ART_DIRECTOR_PROMPT_PATH ??
    process.env.GROQ_SYSTEM_PROMPT_PATH ??
    './prompts/groq_art_director.md'
  ).trim(),
  GROQ_SYSTEM_PROMPT_PATH: (
    process.env.GROQ_SYSTEM_PROMPT_PATH ??
    process.env.GROQ_ART_DIRECTOR_PROMPT_PATH ??
    './prompts/groq_art_director.md'
  ).trim(),
  GROQ_WHISPER_MODEL: (process.env.GROQ_WHISPER_MODEL ?? 'whisper-large-v3-turbo').trim(),
  GROQ_WHISPER_LANGUAGE: (process.env.GROQ_WHISPER_LANGUAGE ?? 'pt').trim(),
  WHISPER_ENABLED: parseBool(process.env.WHISPER_ENABLED, true),

  ENGINE_25D_ROOT:
    (process.env.ENGINE_25D_ROOT ?? 'C:/Sens/Design/engines/cinematic-engine-lab-2.5d').trim(),
  ENGINE_25D_STORYBOARD_PATH: (
    process.env.ENGINE_25D_STORYBOARD_PATH ??
    'C:/Sens/Design/engines/cinematic-engine-lab-2.5d/src/data/mock_storyboard.json'
  ).trim(),
  ENGINE_25D_AUDIO_PATH: (
    process.env.ENGINE_25D_AUDIO_PATH ??
    'C:/Sens/Design/engines/cinematic-engine-lab-2.5d/public/audio/voice.mp3'
  ).trim(),
  HANDOFF_DIR: (process.env.HANDOFF_DIR ?? 'assets/handoff').trim(),
  OUTPUTS_DIR: (process.env.OUTPUTS_DIR ?? 'outputs').trim(),

  ELEVENLABS_VOICE_ID: process.env.ELEVENLABS_VOICE_ID ?? 'pNInz6obpgDQGcFmaJgB',
  ELEVENLABS_MODEL_ID: process.env.ELEVENLABS_MODEL_ID ?? 'eleven_multilingual_v2',

  PYTHON_BIN: process.env.PYTHON_BIN ?? 'python',
  LOCAL_TTS_VOICE: process.env.LOCAL_TTS_VOICE ?? 'pt-BR-AntonioNeural',

  OBSIDIAN_API_URL: (process.env.OBSIDIAN_API_URL ?? 'https://127.0.0.1:27124').replace(/\/+$/, ''),
  OBSIDIAN_ALLOW_SELF_SIGNED: parseBool(process.env.OBSIDIAN_ALLOW_SELF_SIGNED, true),
  OBSIDIAN_VAULT_FOLDER: (process.env.OBSIDIAN_VAULT_FOLDER ?? 'SensLabs/Vault').replace(/^\/+|\/+$/g, ''),
  OBSIDIAN_VAULT_PATH: (process.env.OBSIDIAN_VAULT_PATH ?? '').trim(),

  HN_MIN_POINTS: parseNumber(process.env.HN_MIN_POINTS, 100),
  HN_LOOKBACK_HOURS: parseNumber(process.env.HN_LOOKBACK_HOURS, 24),
  HN_INCLUDE_KEYWORDS: parseList(
    process.env.HN_INCLUDE_KEYWORDS,
    'ai,llm,gpt,openai,anthropic,claude,gemini,agent,agents,open source,open-source,self-hosted,alternative,launch,show hn,release,cursor,copilot,vibe,vibecoding,github,linux,apple,google,microsoft,nvidia,meta,startup,acquires,acquisition,layoffs,funding,breach,security,rust,python,typescript,javascript,database,postgres,supabase,local,model,chip,quantum',
  ),
  HN_EXCLUDE_KEYWORDS: parseList(
    process.env.HN_EXCLUDE_KEYWORDS,
    'died,dies,dead,obituary,politics,election,trump,war,lawsuit,court,murder',
  ),

  MIN_RAW_TEXT_LENGTH: parseNumber(process.env.MIN_RAW_TEXT_LENGTH, 50),
  GITHUB_LOOKBACK_DAYS: parseNumber(process.env.GITHUB_LOOKBACK_DAYS, 7),
  GITHUB_TOPICS: parseList(
    process.env.GITHUB_TOPICS,
    'self-hosted,open-source-alternative,vibe-coding,ai-agents,local-llm,mcp',
  ),
  GITHUB_MIN_STARS: parseNumber(process.env.GITHUB_MIN_STARS, 50),
  GITHUB_EXCLUDE_KEYWORDS: parseList(
    process.env.GITHUB_EXCLUDE_KEYWORDS,
    'crm,sales,lead,leads,b2b,enterprise,erp,invoice,invoicing,marketing,outreach,cold-email,boilerplate,sdk,wrapper,awesome,homework',
  ),
  GITHUB_BOOST_KEYWORDS: parseList(
    process.env.GITHUB_BOOST_KEYWORDS,
    'alternative,self-hosted,selfhosted,open-source,free,replace,local,offline',
  ),

  CRON_APPROVAL_SCHEDULE: process.env.CRON_APPROVAL_SCHEDULE ?? '*/10 * * * *',
  SQLITE_DB_PATH: process.env.SQLITE_DB_PATH ?? 'data/content_pool.db',
} as const;

export type EnvKey = keyof typeof env;

export function requireEnv(
  key:
    | 'GROQ_API_KEY'
    | 'GROQ_SCRIPTWRITER_PROMPT_PATH'
    | 'GROQ_ART_DIRECTOR_PROMPT_PATH'
    | 'GROQ_SYSTEM_PROMPT_PATH'
    | 'ELEVENLABS_API_KEY'
    | 'OBSIDIAN_REST_API_KEY'
    | 'GITHUB_TOKEN',
): string {
  const value = env[key];
  if (isPlaceholder(value)) {
    throw new Error(
      `Variável obrigatória "${key}" não configurada ou ainda com placeholder no arquivo .env.`,
    );
  }
  return value;
}

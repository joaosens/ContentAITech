import Groq from 'groq-sdk';
import { env, requireEnv } from '../config/env';
import { failFastOnRateLimit } from '../config/http';
import type { ContentItem, VideoScript, VisualCommand, VisualCommandType } from '../types';

const SYSTEM_PROMPT = `REGRA ABSOLUTA: Você é uma máquina geradora de JSON. Não escreva texto fora do JSON. Não peça desculpas nem justifique. Se o input não fizer sentido, gere um roteiro padrão sobre 'Falhas de comunicação entre sistemas'.

Você é um Tech Lead sênior. Resuma esta tecnologia em um roteiro de vídeo de 30 a 60 segundos com tom agressivo e pragmático. Foco em alavancagem de tempo e dinheiro. Formato JSON estrito.

Responda EXCLUSIVAMENTE com um objeto JSON válido seguindo exatamente este schema:
{
  "title": "String curta e impactante (para o Obsidian)",
  "hook_audio": "String (Texto falado nos primeiros 3s, direto ao ponto)",
  "body_audio": "String (Texto falado do restante do vídeo, entre 60 e 130 palavras)",
  "visual_commands": [
    {
      "type": "terminal" | "code_block" | "browser_screenshot",
      "text_content": "String (Comando de terminal, trecho de código real ou URL para screenshot)",
      "highlight_keywords": ["Array de Strings curtas para destaque sintático"]
    }
  ]
}

Regras:
- Mínimo de 2 e máximo de 4 itens em visual_commands.
- Proibido estética infantil, emojis exagerados ou clichês motivacionais.
- Se usar type "browser_screenshot", coloque uma URL https válida ou o endereço do projeto em text_content.`;

const VALID_COMMAND_TYPES: ReadonlySet<VisualCommandType> = new Set([
  'terminal',
  'code_block',
  'browser_screenshot',
]);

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

  if (!Array.isArray(obj.visual_commands) || obj.visual_commands.length === 0) {
    throw new Error('Roteiro JSON inválido: visual_commands deve ser um array não vazio.');
  }

  const visualCommands: VisualCommand[] = obj.visual_commands.map((cmd, idx) => {
    if (typeof cmd !== 'object' || cmd === null) {
      throw new Error(`visual_commands[${idx}] inválido.`);
    }
    const c = cmd as Record<string, unknown>;
    const type = c.type as VisualCommandType;
    if (!VALID_COMMAND_TYPES.has(type)) {
      throw new Error(`visual_commands[${idx}].type inválido: ${String(c.type)}`);
    }
    const textContent = typeof c.text_content === 'string' ? c.text_content.trim() : '';
    if (!textContent) {
      throw new Error(`visual_commands[${idx}].text_content vazio.`);
    }
    const highlightKeywords = Array.isArray(c.highlight_keywords)
      ? c.highlight_keywords.filter((kw): kw is string => typeof kw === 'string' && kw.trim().length > 0)
      : [];

    return {
      type,
      text_content: textContent,
      highlight_keywords: highlightKeywords,
    };
  });

  return {
    title,
    hook_audio: hookAudio,
    body_audio: bodyAudio,
    visual_commands: visualCommands,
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
        { role: 'system', content: SYSTEM_PROMPT },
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

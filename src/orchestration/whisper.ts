import fs from 'node:fs';
import Groq from 'groq-sdk';
import { env, isPlaceholder } from '../config/env';
import { failFastOnRateLimit } from '../config/http';
import type { CharacterAlignment, TimingsPayload, WordTiming } from '../types';

export interface WhisperVerboseWord {
  word: string;
  start: number;
  end: number;
}

export interface WhisperVerboseSegment {
  id?: number;
  start: number;
  end: number;
  text: string;
}

export interface WhisperVerboseResponse {
  text?: string;
  language?: string;
  duration?: number;
  words?: WhisperVerboseWord[];
  segments?: WhisperVerboseSegment[];
}

function buildAlignmentFromWords(words: WordTiming[]): CharacterAlignment {
  const characters: string[] = [];
  const character_start_times_seconds: number[] = [];
  const character_end_times_seconds: number[] = [];

  for (let i = 0; i < words.length; i += 1) {
    const item = words[i];
    const token = item.word;
    const len = Math.max(1, token.length);
    const span = Math.max(0.02, item.endSec - item.startSec);
    const step = span / len;

    for (let c = 0; c < token.length; c += 1) {
      characters.push(token[c]);
      character_start_times_seconds.push(Number((item.startSec + c * step).toFixed(3)));
      character_end_times_seconds.push(Number((item.startSec + (c + 1) * step).toFixed(3)));
    }

    if (i < words.length - 1) {
      characters.push(' ');
      character_start_times_seconds.push(Number(item.endSec.toFixed(3)));
      character_end_times_seconds.push(Number(words[i + 1].startSec.toFixed(3)));
    }
  }

  return {
    characters,
    character_start_times_seconds,
    character_end_times_seconds,
  };
}

/**
 * Transcreve `voice.mp3` via Groq Whisper (`verbose_json`) extraindo timestamps
 * por palavra e duração real do áudio. Faz fallback limpo quando desabilitado
 * ou sem áudio falado válido (ex.: áudio silencioso em testes locais).
 */
export async function transcribeAudioWithWhisper(
  audioPath: string,
  options?: {
    language?: string;
    fallbackTimings?: TimingsPayload;
  },
): Promise<{ timings: TimingsPayload; engine: 'groq-whisper' | 'fallback' }> {
  const fallbackTimings = options?.fallbackTimings;

  if (!env.WHISPER_ENABLED || isPlaceholder(env.GROQ_API_KEY) || !fs.existsSync(audioPath)) {
    if (!fallbackTimings) {
      throw new Error(
        `Whisper indisponível e sem fallbackTimings para "${audioPath}".`,
      );
    }
    return { timings: fallbackTimings, engine: 'fallback' };
  }

  const groq = new Groq({
    apiKey: env.GROQ_API_KEY,
    timeout: env.GROQ_TIMEOUT_MS,
    maxRetries: 0,
  });

  try {
    console.log(
      `[whisper] Transcrevendo "${audioPath}" (${env.GROQ_WHISPER_MODEL}) para timestamps por palavra...`,
    );

    const rawResponse = await groq.audio.transcriptions.create({
      file: fs.createReadStream(audioPath),
      model: env.GROQ_WHISPER_MODEL,
      language: options?.language ?? env.GROQ_WHISPER_LANGUAGE,
      response_format: 'verbose_json',
      timestamp_granularities: ['word', 'segment'],
    });

    const response = rawResponse as unknown as WhisperVerboseResponse;
    const rawWords = Array.isArray(response.words) ? response.words : [];
    const words: WordTiming[] = rawWords
      .map((w) => ({
        word: String(w.word ?? '').trim(),
        startSec: Number(Number(w.start ?? 0).toFixed(3)),
        endSec: Number(Number(w.end ?? w.start ?? 0).toFixed(3)),
      }))
      .filter((w) => w.word.length > 0);

    if (words.length === 0) {
      if (fallbackTimings) {
        console.warn(
          '[whisper] Transcrição retornou 0 palavras; mantendo timings de fallback do TTS.',
        );
        return { timings: fallbackTimings, engine: 'fallback' };
      }
      throw new Error('Groq Whisper retornou transcrição sem palavras.');
    }

    const lastWordEnd = words[words.length - 1].endSec;
    const lastSegEnd =
      Array.isArray(response.segments) && response.segments.length > 0
        ? Number(response.segments[response.segments.length - 1].end ?? 0)
        : 0;
    const rawDuration =
      typeof response.duration === 'number' && response.duration > 0
        ? response.duration
        : Math.max(lastWordEnd, lastSegEnd) + 0.35;

    const fullText = (response.text ?? '').trim() || words.map((w) => w.word).join(' ');
    const timings: TimingsPayload = {
      fullText,
      durationSec: Number(rawDuration.toFixed(3)),
      alignment: buildAlignmentFromWords(words),
      words,
      engine: 'groq-whisper',
    };

    console.log(
      `[whisper] Timestamps extraídos: ${words.length} palavras (${timings.durationSec}s).`,
    );
    return { timings, engine: 'groq-whisper' };
  } catch (err) {
    failFastOnRateLimit('Groq Whisper API', err);
    if (fallbackTimings) {
      console.warn(
        `[whisper] Falha não fatal no Whisper (${err instanceof Error ? err.message : String(err)}); usando fallback do TTS.`,
      );
      return { timings: fallbackTimings, engine: 'fallback' };
    }
    throw err;
  }
}

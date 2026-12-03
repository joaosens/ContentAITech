import fs from 'node:fs';
import path from 'node:path';
import axios from 'axios';
import { env, requireEnv } from '../config/env';
import { failFastOnRateLimit } from '../config/http';
import type { CharacterAlignment, TimingsPayload, VideoScript, WordTiming } from '../types';

interface ElevenLabsWithTimestampsResponse {
  audio_base64: string;
  alignment: CharacterAlignment;
  normalized_alignment?: CharacterAlignment;
}

export function convertAlignmentToWords(alignment: CharacterAlignment): WordTiming[] {
  const { characters, character_start_times_seconds: starts, character_end_times_seconds: ends } =
    alignment;

  const words: WordTiming[] = [];
  let currentWord = '';
  let wordStart = 0;
  let wordEnd = 0;

  for (let i = 0; i < characters.length; i += 1) {
    const ch = characters[i] ?? '';
    const startSec = starts[i] ?? wordEnd;
    const endSec = ends[i] ?? startSec;

    if (/\s/.test(ch)) {
      if (currentWord.length > 0) {
        words.push({ word: currentWord, startSec: wordStart, endSec: wordEnd });
        currentWord = '';
      }
      continue;
    }

    if (currentWord.length === 0) {
      wordStart = startSec;
    }
    currentWord += ch;
    wordEnd = endSec;
  }

  if (currentWord.length > 0) {
    words.push({ word: currentWord, startSec: wordStart, endSec: wordEnd });
  }

  return words;
}

export function buildSyntheticTimings(fullText: string, wordsPerSecond = 2.8): TimingsPayload {
  const tokens = fullText.trim().split(/\s+/).filter(Boolean);
  const stepSec = 1 / wordsPerSecond;
  const words: WordTiming[] = tokens.map((word, index) => ({
    word,
    startSec: Number((index * stepSec).toFixed(3)),
    endSec: Number(((index + 0.92) * stepSec).toFixed(3)),
  }));

  const durationSec = words.length > 0 ? Number((words[words.length - 1].endSec + 0.6).toFixed(3)) : 5;

  return {
    fullText,
    durationSec,
    alignment: {
      characters: [],
      character_start_times_seconds: [],
      character_end_times_seconds: [],
    },
    words,
  };
}

export async function generateAudioWithTimings(
  script: Pick<VideoScript, 'title' | 'hook_audio' | 'body_audio'>,
  options?: {
    outAudioPath?: string;
    outTimingsPath?: string;
  },
): Promise<TimingsPayload> {
  const apiKey = requireEnv('ELEVENLABS_API_KEY');
  const fullText = [script.hook_audio, script.body_audio]
    .filter((part): part is string => typeof part === 'string' && part.trim().length > 0)
    .join('\n\n')
    .trim() || script.title;

  try {
    const response = await axios.post<ElevenLabsWithTimestampsResponse>(
      `https://api.elevenlabs.io/v1/text-to-speech/${env.ELEVENLABS_VOICE_ID}/with-timestamps`,
      {
        text: fullText,
        model_id: env.ELEVENLABS_MODEL_ID,
        voice_settings: {
          stability: 0.45,
          similarity_boost: 0.8,
          style: 0.35,
          use_speaker_boost: true,
        },
      },
      {
        headers: {
          'xi-api-key': apiKey,
          'Content-Type': 'application/json',
        },
        timeout: 60000,
      },
    );

    const alignment = response.data.alignment ?? response.data.normalized_alignment;
    if (!response.data.audio_base64 || !alignment) {
      throw new Error('Resposta da ElevenLabs sem audio_base64 ou alignment.');
    }

    const assetsDir = path.resolve(process.cwd(), 'assets');
    const outAudioPath = path.resolve(options?.outAudioPath ?? path.join(assetsDir, 'voice.mp3'));
    const outTimingsPath = path.resolve(
      options?.outTimingsPath ?? path.join(path.dirname(outAudioPath), 'timings.json'),
    );
    fs.mkdirSync(path.dirname(outAudioPath), { recursive: true });
    fs.mkdirSync(path.dirname(outTimingsPath), { recursive: true });

    const audioBuffer = Buffer.from(response.data.audio_base64, 'base64');
    fs.writeFileSync(outAudioPath, audioBuffer);

    const words = convertAlignmentToWords(alignment);
    const lastEnd =
      words.length > 0
        ? words[words.length - 1].endSec
        : alignment.character_end_times_seconds[alignment.character_end_times_seconds.length - 1] ?? 10;

    const payload: TimingsPayload = {
      fullText,
      durationSec: Number((lastEnd + 0.5).toFixed(3)),
      alignment,
      words,
      engine: 'elevenlabs',
    };

    fs.writeFileSync(outTimingsPath, JSON.stringify(payload, null, 2), 'utf-8');
    return payload;
  } catch (err) {
    failFastOnRateLimit('ElevenLabs API', err);
    throw err;
  }
}

import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { env, isPlaceholder } from '../config/env';
import type { BridgeGroqPayload, TimingsPayload, VideoScript } from '../types';
import { generateAudioWithTimings } from './elevenlabs';
import { transcribeAudioWithWhisper } from './whisper';

export async function runLocalTts(
  fullText: string,
  outAudioPath?: string,
  outTimingsPath?: string,
): Promise<TimingsPayload> {
  const assetsDir = path.resolve(process.cwd(), 'assets');
  const resolvedAudio = path.resolve(outAudioPath ?? path.join(assetsDir, 'voice.mp3'));
  const resolvedTimings = path.resolve(
    outTimingsPath ?? path.join(path.dirname(resolvedAudio), 'timings.json'),
  );
  fs.mkdirSync(path.dirname(resolvedAudio), { recursive: true });
  fs.mkdirSync(path.dirname(resolvedTimings), { recursive: true });

  const tempTextFile = path.join(path.dirname(resolvedAudio), '.tts_input.txt');
  const scriptPath = path.resolve(process.cwd(), 'scripts/local_tts.py');

  fs.writeFileSync(tempTextFile, fullText, 'utf-8');

  try {
    await new Promise<void>((resolve, reject) => {
      const child = spawn(
        env.PYTHON_BIN,
        [
          scriptPath,
          '--text-file',
          tempTextFile,
          '--out-audio',
          resolvedAudio,
          '--out-timings',
          resolvedTimings,
          '--voice',
          env.LOCAL_TTS_VOICE,
        ],
        {
          cwd: process.cwd(),
          shell: false,
          env: {
            ...process.env,
            PYTHONIOENCODING: 'utf-8',
          },
        },
      );

      let stdout = '';
      let stderr = '';

      child.stdout.on('data', (chunk: Buffer) => {
        stdout += chunk.toString('utf-8');
      });
      child.stderr.on('data', (chunk: Buffer) => {
        stderr += chunk.toString('utf-8');
      });
      child.on('error', (err) => reject(err));
      child.on('close', (code) => {
        if (stdout.trim()) {
          console.log(stdout.trim());
        }
        if (stderr.trim()) {
          console.warn(stderr.trim());
        }
        if (code === 0) {
          resolve();
        } else {
          const tail = stderr.trim().split(/\r?\n/).slice(-5).join(' | ');
          reject(new Error(`local_tts.py falhou (code ${code}): ${tail || 'sem detalhes'}`));
        }
      });
    });

    if (!fs.existsSync(resolvedAudio) || !fs.existsSync(resolvedTimings)) {
      throw new Error(`local_tts.py não gerou "${resolvedAudio}" ou "${resolvedTimings}".`);
    }

    const parsed = JSON.parse(fs.readFileSync(resolvedTimings, 'utf-8')) as TimingsPayload;
    if (!Array.isArray(parsed.words) || typeof parsed.durationSec !== 'number' || parsed.durationSec <= 0) {
      throw new Error(`"${resolvedTimings}" gerado pelo local_tts.py é inválido.`);
    }

    return parsed;
  } finally {
    if (fs.existsSync(tempTextFile)) {
      fs.unlinkSync(tempTextFile);
    }
  }
}

export interface VoiceGenerationResult {
  audioPath: string;
  timingsPath: string;
  timings: TimingsPayload;
  whisperUsed: boolean;
}

/**
 * Gera `voice.mp3` (ElevenLabs em produção ou `local_tts.py` em dev) e
 * executa transcrição/timestamps via Groq Whisper quando habilitado.
 */
export async function generateVoiceAndTimings(
  script: Pick<BridgeGroqPayload, 'title' | 'hook_audio' | 'body_audio'>,
  options?: {
    outputDir?: string;
    useWhisper?: boolean;
  },
): Promise<VoiceGenerationResult> {
  const baseDir = path.resolve(process.cwd(), options?.outputDir ?? 'assets');
  const audioPath = path.join(baseDir, 'voice.mp3');
  const timingsPath = path.join(baseDir, 'timings.json');

  const fullText = [script.hook_audio, script.body_audio]
    .filter((part): part is string => typeof part === 'string' && part.trim().length > 0)
    .join('\n\n')
    .trim() || script.title;

  let ttsTimings: TimingsPayload;
  if (env.ENV === 'development') {
    console.log(
      '[tts] ENV=development -> TTS local (scripts/local_tts.py), ElevenLabs NÃO será chamada.',
    );
    ttsTimings = await runLocalTts(fullText, audioPath, timingsPath);
  } else {
    ttsTimings = await generateAudioWithTimings(script, {
      outAudioPath: audioPath,
      outTimingsPath: timingsPath,
    });
  }

  let finalTimings = ttsTimings;
  let whisperUsed = false;

  const shouldAttemptWhisper =
    options?.useWhisper !== false &&
    env.WHISPER_ENABLED &&
    !isPlaceholder(env.GROQ_API_KEY) &&
    ttsTimings.engine !== 'ffmpeg-silent-fallback';

  if (shouldAttemptWhisper) {
    const whisperResult = await transcribeAudioWithWhisper(audioPath, {
      fallbackTimings: ttsTimings,
    });
    finalTimings = whisperResult.timings;
    whisperUsed = whisperResult.engine === 'groq-whisper';
  }

  fs.writeFileSync(timingsPath, JSON.stringify(finalTimings, null, 2), 'utf-8');

  return {
    audioPath,
    timingsPath,
    timings: finalTimings,
    whisperUsed,
  };
}

export async function generateNarration(script: VideoScript): Promise<TimingsPayload> {
  const { timings } = await generateVoiceAndTimings(script);
  return timings;
}

import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { env } from '../config/env';
import type { TimingsPayload, VideoScript } from '../types';
import { generateAudioWithTimings } from './elevenlabs';

export async function runLocalTts(fullText: string): Promise<TimingsPayload> {
  const assetsDir = path.resolve(process.cwd(), 'assets');
  fs.mkdirSync(assetsDir, { recursive: true });

  const tempTextFile = path.join(assetsDir, '.tts_input.txt');
  const outAudioFile = path.join(assetsDir, 'audio.mp3');
  const outTimingsFile = path.join(assetsDir, 'timings.json');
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
          outAudioFile,
          '--out-timings',
          outTimingsFile,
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

    if (!fs.existsSync(outAudioFile) || !fs.existsSync(outTimingsFile)) {
      throw new Error('local_tts.py não gerou assets/audio.mp3 ou assets/timings.json.');
    }

    const parsed = JSON.parse(fs.readFileSync(outTimingsFile, 'utf-8')) as TimingsPayload;
    if (!Array.isArray(parsed.words) || typeof parsed.durationSec !== 'number' || parsed.durationSec <= 0) {
      throw new Error('assets/timings.json gerado pelo local_tts.py é inválido.');
    }

    return parsed;
  } finally {
    if (fs.existsSync(tempTextFile)) {
      fs.unlinkSync(tempTextFile);
    }
  }
}

export async function generateNarration(script: VideoScript): Promise<TimingsPayload> {
  if (env.ENV === 'development') {
    console.log(
      '[tts] ENV=development -> TTS local (scripts/local_tts.py), ElevenLabs NÃO será chamada.',
    );
    const fullText = `${script.hook_audio}\n\n${script.body_audio}`.trim();
    return runLocalTts(fullText);
  }

  return generateAudioWithTimings(script);
}

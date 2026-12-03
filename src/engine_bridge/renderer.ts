import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { env } from '../config/env';
import type { EngineEnvVars } from './types';

function buildEngineChildEnv(envVars: EngineEnvVars): NodeJS.ProcessEnv {
  const cleanEnv: NodeJS.ProcessEnv = { ...process.env };
  for (const key of Object.keys(cleanEnv)) {
    if (key.startsWith('REMOTION_APP_')) {
      delete cleanEnv[key];
    }
  }
  cleanEnv.ENV = envVars.ENV ?? 'production';
  cleanEnv.DEBUG = envVars.DEBUG ?? 'false';

  for (const [key, value] of Object.entries(envVars)) {
    if (value !== undefined) {
      cleanEnv[key] = String(value);
    }
  }
  return cleanEnv;
}

export async function triggerEngineRender(
  envVars: EngineEnvVars,
  engineRoot = env.ENGINE_25D_ROOT,
): Promise<void> {
  const resolvedRoot = path.resolve(engineRoot);
  if (!fs.existsSync(resolvedRoot)) {
    throw new Error(`Diretório da engine externa não encontrado: "${resolvedRoot}"`);
  }

  console.log(`[engine_bridge] Iniciando subprocesso "npm run render:storyboard" em "${resolvedRoot}"...`);

  await new Promise<void>((resolve, reject) => {
    const child = spawn('npm run render:storyboard', {
      cwd: resolvedRoot,
      shell: true,
      stdio: 'inherit',
      env: buildEngineChildEnv(envVars),
    });

    child.on('error', (err) => reject(err));
    child.on('close', (code) => {
      if (code === 0) {
        console.log('[engine_bridge] Subprocesso "npm run render:storyboard" finalizado com sucesso (exit 0).');
        resolve();
      } else {
        reject(
          new Error(
            `[engine_bridge] Subprocesso "npm run render:storyboard" falhou com código de saída ${code}.`,
          ),
        );
      }
    });
  });
}

function findRenderedMp4(outDir: string, expectedFilename: string): string {
  const preferredPath = path.join(outDir, expectedFilename);
  if (fs.existsSync(preferredPath)) {
    return preferredPath;
  }

  if (!fs.existsSync(outDir)) {
    throw new Error(`Pasta out/ da engine não encontrada: "${outDir}"`);
  }

  const mp4Candidates = fs
    .readdirSync(outDir)
    .filter((file) => file.toLowerCase().endsWith('.mp4'))
    .map((file) => {
      const full = path.join(outDir, file);
      return { full, mtimeMs: fs.statSync(full).mtimeMs };
    })
    .sort((a, b) => b.mtimeMs - a.mtimeMs);

  if (mp4Candidates.length === 0) {
    throw new Error(`Nenhum arquivo .mp4 encontrado em "${outDir}" após renderização.`);
  }

  return mp4Candidates[0].full;
}

export function moveRenderedVideoToOutputs(
  expectedFilename: string,
  engineRoot = env.ENGINE_25D_ROOT,
  outputsDir = env.OUTPUTS_DIR,
): string {
  const engineOutDir = path.resolve(engineRoot, 'out');
  const sourceFile = findRenderedMp4(engineOutDir, expectedFilename);

  const resolvedOutputsDir = path.resolve(process.cwd(), outputsDir);
  fs.mkdirSync(resolvedOutputsDir, { recursive: true });

  const destFilename = path.basename(sourceFile);
  const destFile = path.join(resolvedOutputsDir, destFilename);

  if (fs.existsSync(destFile)) {
    fs.unlinkSync(destFile);
  }

  try {
    fs.renameSync(sourceFile, destFile);
  } catch {
    fs.copyFileSync(sourceFile, destFile);
    fs.unlinkSync(sourceFile);
  }

  const sizeBytes = fs.statSync(destFile).size;
  console.log(
    `[engine_bridge] Vídeo movido para "${destFile}" (${sizeBytes} bytes). Pronto para publicação.`,
  );
  return destFile;
}

import fs from 'node:fs';
import https from 'node:https';
import path from 'node:path';
import axios, { type AxiosInstance } from 'axios';
import { env, requireEnv } from '../config/env';
import { failFastOnRateLimit } from '../config/http';
import { updateContentStatus } from '../ingestion/db';
import type { ContentItem, ObsidianNote, VideoScript } from '../types';
import { validateVideoScript } from './llm';

const SCRIPT_JSON_MARKER = '<!-- RENDER_SCRIPT_JSON -->';

function encodeVaultPath(vaultPath: string): string {
  return vaultPath
    .split('/')
    .filter(Boolean)
    .map((segment) => encodeURIComponent(segment))
    .join('/');
}

function slugify(input: string): string {
  return (
    input
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 60) || 'roteiro-dark-tech'
  );
}

function resolveLocalVaultFile(vaultPath: string): string {
  const relativeSegments = vaultPath.split('/').filter(Boolean);
  return path.resolve(env.OBSIDIAN_VAULT_PATH, ...relativeSegments);
}

function useLocalVaultFs(): boolean {
  return env.OBSIDIAN_VAULT_PATH.length > 0;
}

function createObsidianClient(): AxiosInstance {
  const apiKey = requireEnv('OBSIDIAN_REST_API_KEY');
  const isHttps = env.OBSIDIAN_API_URL.startsWith('https://');

  return axios.create({
    baseURL: env.OBSIDIAN_API_URL,
    timeout: 15000,
    headers: {
      Authorization: `Bearer ${apiKey}`,
    },
    ...(isHttps
      ? {
          httpsAgent: new https.Agent({
            rejectUnauthorized: !env.OBSIDIAN_ALLOW_SELF_SIGNED,
          }),
        }
      : {}),
  });
}

export function formatScriptToMarkdown(item: ContentItem, script: VideoScript): string {
  const createdAt = new Date().toISOString();
  const frontmatter = [
    '---',
    `content_id: ${item.id ?? 0}`,
    `source: ${item.source}`,
    `source_url: "${item.url}"`,
    'status: pending_review',
    `created_at: ${createdAt}`,
    '---',
  ].join('\n');

  const envVarsLines = Object.entries(script.env_vars)
    .map(([k, v]) => `- \`${k}=${v}\``)
    .join('\n');

  const storyboardSections = script.storyboard
    .map((scene, idx) => {
      const lines = [
        `### Cena ${idx + 1} — ${scene.name} (\`${scene.id}\`)`,
        `- Duração: ${scene.durationInSeconds}s | UI: \`${scene.ui.type}\` | Backdrop: \`${scene.backdrop.theme}\` | Transição: \`${scene.transitionOut}\``,
        `- Headline: **${scene.text.headline}** (variant=\`${scene.text.variant}\`, pos=\`${scene.text.position}\`, z=${scene.text.z})`,
      ];
      if (scene.ui.states?.title) lines.push(`- UI Title: ${scene.ui.states.title}`);
      if (scene.ui.states?.activeCommand) lines.push(`- Comando: \`${scene.ui.states.activeCommand}\``);
      if (scene.ui.states?.promptText) lines.push(`- Prompt UI: ${scene.ui.states.promptText}`);
      return lines.join('\n');
    })
    .join('\n\n');

  const jsonBlock = `${SCRIPT_JSON_MARKER}\n\`\`\`json\n${JSON.stringify(script, null, 2)}\n\`\`\``;

  return [
    frontmatter,
    '',
    '#pending_review',
    '',
    `# ${script.title}`,
    '',
    `> Fonte: [${item.title}](${item.url})`,
    '',
    '## Hook (0s - 3s)',
    script.hook_audio ?? '(Sem hook_audio)',
    '',
    '## Body',
    script.body_audio ?? '(Sem body_audio)',
    '',
    '## Env Vars (`cinematic-engine-lab-2.5d`)',
    envVarsLines,
    '',
    '## Storyboard',
    storyboardSections,
    '',
    '## Payload de Renderização (Não editar manualmente)',
    jsonBlock,
    '',
  ].join('\n');
}

function extractFrontmatterField(markdown: string, key: string): string | undefined {
  const fmMatch = markdown.match(/^---\r?\n([\s\S]*?)\r?\n---/);
  if (!fmMatch) return undefined;
  const lineRegex = new RegExp(`^${key}:\\s*(.+)$`, 'm');
  const match = fmMatch[1].match(lineRegex);
  if (!match) return undefined;
  return match[1].trim().replace(/^["']|["']$/g, '');
}

function extractTitleFromMarkdown(markdown: string, vaultPath: string): string {
  const headingMatch = markdown.match(/^#\s+(.+)$/m);
  if (headingMatch?.[1]) {
    return headingMatch[1].trim();
  }
  const stem = vaultPath.split('/').pop() ?? 'obsidian-note';
  return stem.replace(/\.md$/i, '').replace(/[-_]+/g, ' ').trim();
}

function stripFrontmatterAndTags(markdown: string): string {
  const withoutFrontmatter = markdown.replace(/^---\r?\n[\s\S]*?\r?\n---\r?\n?/, '');
  return withoutFrontmatter
    .replace(/(^|\s)#(?:approved|pending_review|published)\b/g, '$1')
    .trim();
}

export function parseApprovedMarkdown(vaultPath: string, markdown: string): ObsidianNote | null {
  const hasApprovedTag = /(^|\s)#approved(\s|$)/m.test(markdown);
  const hasPublishedTag = /(^|\s)#published(\s|$)/m.test(markdown);
  if (!hasApprovedTag || hasPublishedTag) {
    return null;
  }

  const markerIdx = markdown.indexOf(SCRIPT_JSON_MARKER);
  const searchRegion = markerIdx >= 0 ? markdown.slice(markerIdx) : markdown;
  const jsonMatch = searchRegion.match(/```json\r?\n([\s\S]*?)\r?\n```/);

  let script: VideoScript | undefined;
  if (jsonMatch) {
    const rawJson: unknown = JSON.parse(jsonMatch[1]);
    script = validateVideoScript(rawJson);
  }

  const contentIdRaw = extractFrontmatterField(markdown, 'content_id');
  const contentId = contentIdRaw && Number(contentIdRaw) > 0 ? Number(contentIdRaw) : undefined;
  const sourceUrl = extractFrontmatterField(markdown, 'source_url') ?? '';
  const title = script?.title ?? extractTitleFromMarkdown(markdown, vaultPath);
  const rawBody = stripFrontmatterAndTags(markdown);

  if (!script && rawBody.length === 0) {
    throw new Error(`Nota aprovada "${vaultPath}" não contém conteúdo nem bloco JSON de roteiro.`);
  }

  return {
    path: vaultPath,
    contentId,
    sourceUrl,
    title,
    rawBody,
    script,
    rawMarkdown: markdown,
  };
}

export async function sendScriptToObsidian(
  item: ContentItem,
  script: VideoScript,
): Promise<string> {
  const datePrefix = new Date().toISOString().slice(0, 10);
  const filename = `${datePrefix}-${slugify(script.title)}.md`;
  const vaultPath = `${env.OBSIDIAN_VAULT_FOLDER}/${filename}`;
  const markdown = formatScriptToMarkdown(item, script);

  if (useLocalVaultFs()) {
    const targetFile = resolveLocalVaultFile(vaultPath);
    fs.mkdirSync(path.dirname(targetFile), { recursive: true });
    fs.writeFileSync(targetFile, markdown, 'utf-8');
  } else {
    const client = createObsidianClient();
    try {
      await client.post(`/vault/${encodeVaultPath(vaultPath)}`, markdown, {
        headers: { 'Content-Type': 'text/markdown; charset=utf-8' },
      });
    } catch (err) {
      failFastOnRateLimit('Obsidian REST API (POST vault)', err);
      if (axios.isAxiosError(err) && err.response?.status === 404) {
        throw new Error(
          `Obsidian REST API retornou 404 em ${env.OBSIDIAN_API_URL}/vault/. ` +
            'Verifique se o plugin "Local REST API" está ativo nessa URL (a porta 2768 costuma ser o servidor MCP) ' +
            'ou defina OBSIDIAN_VAULT_PATH no .env para gravar direto no diretório do cofre.',
        );
      }
      throw err;
    }
  }

  if (item.id !== undefined) {
    await updateContentStatus(item.id, 'awaiting_approval', vaultPath);
  }

  return vaultPath;
}

export async function findApprovedNotes(): Promise<ObsidianNote[]> {
  const folder = env.OBSIDIAN_VAULT_FOLDER;

  if (useLocalVaultFs()) {
    const folderDir = resolveLocalVaultFile(folder);
    if (!fs.existsSync(folderDir)) return [];

    const mdFiles = fs.readdirSync(folderDir).filter((f) => f.endsWith('.md'));
    const approvedNotes: ObsidianNote[] = [];

    for (const file of mdFiles) {
      const notePath = `${folder}/${file}`;
      const content = fs.readFileSync(resolveLocalVaultFile(notePath), 'utf-8');
      const parsed = parseApprovedMarkdown(notePath, content);
      if (parsed) approvedNotes.push(parsed);
    }

    return approvedNotes;
  }

  const client = createObsidianClient();
  let files: string[] = [];
  try {
    const listRes = await client.get<{ files?: string[] }>(`/vault/${encodeVaultPath(folder)}/`);
    files = listRes.data.files ?? [];
  } catch (err) {
    failFastOnRateLimit('Obsidian REST API (list folder)', err);
    if (axios.isAxiosError(err) && err.response?.status === 404) {
      return [];
    }
    throw err;
  }

  const mdFiles = files.filter((f) => f.endsWith('.md'));
  const approvedNotes: ObsidianNote[] = [];

  for (const file of mdFiles) {
    const notePath = file.startsWith(folder) ? file : `${folder}/${file}`;
    try {
      const noteRes = await client.get<string>(`/vault/${encodeVaultPath(notePath)}`, {
        headers: { Accept: 'text/markdown' },
        responseType: 'text',
      });
      const parsed = parseApprovedMarkdown(notePath, String(noteRes.data));
      if (parsed) {
        approvedNotes.push(parsed);
      }
    } catch (err) {
      failFastOnRateLimit(`Obsidian REST API (GET ${notePath})`, err);
      console.warn(
        `[obsidian] Falha ao ler nota ${notePath}:`,
        err instanceof Error ? err.message : err,
      );
    }
  }

  return approvedNotes;
}

export async function markNoteAsPublished(vaultPath: string): Promise<void> {
  const applyPublishedTags = (raw: string): string =>
    raw
      .replace(/#approved\b/g, '#published')
      .replace(/^status:\s*(pending_review|approved)\s*$/m, 'status: published');

  if (useLocalVaultFs()) {
    const targetFile = resolveLocalVaultFile(vaultPath);
    const current = fs.readFileSync(targetFile, 'utf-8');
    fs.writeFileSync(targetFile, applyPublishedTags(current), 'utf-8');
    return;
  }

  const client = createObsidianClient();
  try {
    const res = await client.get<string>(`/vault/${encodeVaultPath(vaultPath)}`, {
      headers: { Accept: 'text/markdown' },
      responseType: 'text',
    });

    const updated = applyPublishedTags(String(res.data));

    await client.put(`/vault/${encodeVaultPath(vaultPath)}`, updated, {
      headers: { 'Content-Type': 'text/markdown; charset=utf-8' },
    });
  } catch (err) {
    failFastOnRateLimit('Obsidian REST API (mark published)', err);
    throw err;
  }
}

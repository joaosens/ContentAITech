import https from 'node:https';
import axios from 'axios';
import { env, isPlaceholder } from '../config/env';
import { failFastOnRateLimit } from '../config/http';
import type { ContentItem } from '../types';
import { matchesAnyKeyword } from './filters';

interface GitHubRepoItem {
  full_name: string;
  html_url: string;
  description: string | null;
  stargazers_count: number;
  language: string | null;
  topics?: string[];
}

interface GitHubSearchResponse {
  items: GitHubRepoItem[];
}

interface GitHubReadmeResponse {
  content?: string;
  encoding?: string;
}

function getSinceDateString(lookbackDays: number): string {
  const date = new Date(Date.now() - lookbackDays * 24 * 60 * 60 * 1000);
  return date.toISOString().slice(0, 10);
}

function cleanReadme(raw: string): string {
  return raw
    .replace(/!\[[^\]]*\]\([^)]*\)/g, '')
    .replace(/<[^>]+>/g, ' ')
    .replace(/```[\s\S]*?```/g, (block) => block.slice(0, 350))
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 1500);
}

function buildGitHubHeaders(): Record<string, string> {
  const headers: Record<string, string> = {
    Accept: 'application/vnd.github+json',
    'User-Agent': 'senslabs-content-engine',
  };
  if (!isPlaceholder(env.GITHUB_TOKEN)) {
    headers.Authorization = `Bearer ${env.GITHUB_TOKEN}`;
  }
  return headers;
}

const ipv4HttpsAgent = new https.Agent({ family: 4 });

async function fetchRepoReadme(fullName: string, headers: Record<string, string>): Promise<string> {
  try {
    const response = await axios.get<GitHubReadmeResponse>(
      `https://api.github.com/repos/${fullName}/readme`,
      { headers, timeout: 15000, httpsAgent: ipv4HttpsAgent },
    );
    if (response.data.content && response.data.encoding === 'base64') {
      const decoded = Buffer.from(response.data.content, 'base64').toString('utf-8');
      return cleanReadme(decoded);
    }
    return '';
  } catch (err) {
    failFastOnRateLimit('GitHub API (readme)', err);
    if (axios.isAxiosError(err) && err.response?.status === 404) {
      return '';
    }
    throw err;
  }
}

function buildRepoHaystack(repo: GitHubRepoItem): string {
  return [repo.full_name, repo.description ?? '', ...(repo.topics ?? [])].join(' ');
}

export async function fetchGitHubRepos(): Promise<Omit<ContentItem, 'id' | 'created_at'>[]> {
  const sinceDate = getSinceDateString(env.GITHUB_LOOKBACK_DAYS);
  const headers = buildGitHubHeaders();
  const repoMap = new Map<string, GitHubRepoItem>();

  for (const topic of env.GITHUB_TOPICS) {
    const query = `created:>${sinceDate} topic:${topic} stars:>=${env.GITHUB_MIN_STARS}`;
    try {
      const response = await axios.get<GitHubSearchResponse>(
        'https://api.github.com/search/repositories',
        {
          headers,
          params: {
            q: query,
            sort: 'stars',
            order: 'desc',
            per_page: 10,
          },
          timeout: 15000,
          httpsAgent: ipv4HttpsAgent,
        },
      );
      for (const item of response.data.items ?? []) {
        if (!repoMap.has(item.html_url)) {
          repoMap.set(item.html_url, item);
        }
      }
    } catch (err) {
      failFastOnRateLimit(`GitHub API (search topic:${topic})`, err);
      throw err;
    }
  }

  let excludedCount = 0;
  const curatedRepos: Array<{ repo: GitHubRepoItem; score: number; isPaidAlternative: boolean }> =
    [];

  for (const repo of repoMap.values()) {
    const haystack = buildRepoHaystack(repo);
    if (matchesAnyKeyword(haystack, env.GITHUB_EXCLUDE_KEYWORDS)) {
      excludedCount += 1;
      continue;
    }
    const isPaidAlternative = matchesAnyKeyword(haystack, env.GITHUB_BOOST_KEYWORDS);
    const score = repo.stargazers_count * (isPaidAlternative ? 2 : 1);
    curatedRepos.push({ repo, score, isPaidAlternative });
  }

  if (excludedCount > 0) {
    console.log(
      `[github] ${excludedCount} repositório(s) descartado(s) pelo filtro editorial (B2B/sales/boilerplate).`,
    );
  }

  const topRepos = curatedRepos.sort((a, b) => b.score - a.score).slice(0, 5);

  const results: Omit<ContentItem, 'id' | 'created_at'>[] = [];
  for (const { repo, isPaidAlternative } of topRepos) {
    const readmeExcerpt = await fetchRepoReadme(repo.full_name, headers);
    const topicsStr = (repo.topics ?? []).join(', ');
    const summaryParts = [
      `Repo: ${repo.full_name}`,
      `Stars: ${repo.stargazers_count}`,
      repo.language ? `Language: ${repo.language}` : null,
      topicsStr ? `Topics: ${topicsStr}` : null,
      `Possível substituto de ferramenta paga: ${isPaidAlternative ? 'sim' : 'não'}`,
      repo.description ? `Description: ${repo.description}` : null,
      readmeExcerpt ? `README: ${readmeExcerpt}` : null,
    ].filter(Boolean);

    results.push({
      source: 'github',
      url: repo.html_url,
      title: `${repo.full_name} (${repo.stargazers_count}★)`,
      raw_text: summaryParts.join('\n'),
      status: 'pending',
    });
  }

  return results;
}

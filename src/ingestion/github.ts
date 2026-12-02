import axios from 'axios';
import { env, isPlaceholder } from '../config/env';
import { failFastOnRateLimit } from '../config/http';
import type { ContentItem } from '../types';

interface GitHubRepoItem {
  full_name: string;
  html_url: string;
  description: string | null;
  stargazers_count: number;
  language: string | null;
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

async function fetchRepoReadme(fullName: string, headers: Record<string, string>): Promise<string> {
  try {
    const response = await axios.get<GitHubReadmeResponse>(
      `https://api.github.com/repos/${fullName}/readme`,
      { headers, timeout: 10000 },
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

export async function fetchGitHubRepos(): Promise<Omit<ContentItem, 'id' | 'created_at'>[]> {
  const sinceDate = getSinceDateString(env.GITHUB_LOOKBACK_DAYS);
  const headers = buildGitHubHeaders();
  const repoMap = new Map<string, GitHubRepoItem>();

  for (const topic of env.GITHUB_TOPICS) {
    const query = `created:>${sinceDate} topic:${topic}`;
    try {
      const response = await axios.get<GitHubSearchResponse>(
        'https://api.github.com/search/repositories',
        {
          headers,
          params: {
            q: query,
            sort: 'stars',
            order: 'desc',
            per_page: 5,
          },
          timeout: 15000,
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

  const topRepos = Array.from(repoMap.values())
    .sort((a, b) => b.stargazers_count - a.stargazers_count)
    .slice(0, 5);

  const results: Omit<ContentItem, 'id' | 'created_at'>[] = [];
  for (const repo of topRepos) {
    const readmeExcerpt = await fetchRepoReadme(repo.full_name, headers);
    const summaryParts = [
      `Repo: ${repo.full_name}`,
      `Stars: ${repo.stargazers_count}`,
      repo.language ? `Language: ${repo.language}` : null,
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

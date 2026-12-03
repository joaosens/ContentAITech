import https from 'node:https';
import axios from 'axios';
import { env } from '../config/env';
import { failFastOnRateLimit } from '../config/http';
import type { ContentItem } from '../types';
import { matchesAnyKeyword } from './filters';

interface AlgoliaHit {
  objectID: string;
  title?: string;
  url?: string;
  author?: string;
  points?: number;
  num_comments?: number;
  story_text?: string | null;
  created_at?: string;
}

interface AlgoliaSearchResponse {
  hits: AlgoliaHit[];
}

function stripHtml(input: string): string {
  return input
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

const ipv4HttpsAgent = new https.Agent({ family: 4 });

export async function fetchHackerNewsStories(): Promise<Omit<ContentItem, 'id' | 'created_at'>[]> {
  const cutoffEpoch = Math.floor(Date.now() / 1000) - env.HN_LOOKBACK_HOURS * 3600;

  try {
    const response = await axios.get<AlgoliaSearchResponse>(
      'https://hn.algolia.com/api/v1/search',
      {
        params: {
          tags: 'story',
          numericFilters: `created_at_i>${cutoffEpoch},points>${env.HN_MIN_POINTS}`,
          hitsPerPage: 50,
        },
        timeout: 15000,
        httpsAgent: ipv4HttpsAgent,
      },
    );

    const hits = response.data.hits ?? [];
    let filteredOut = 0;

    const curated = hits.filter((hit) => {
      if (!hit.title) return false;
      const include = matchesAnyKeyword(hit.title, env.HN_INCLUDE_KEYWORDS);
      const exclude = matchesAnyKeyword(hit.title, env.HN_EXCLUDE_KEYWORDS);
      if (!include || exclude) {
        filteredOut += 1;
        return false;
      }
      return true;
    });

    if (filteredOut > 0) {
      console.log(
        `[hackernews] ${filteredOut} story(ies) descartada(s) pelo filtro editorial de alto impacto.`,
      );
    }

    return curated.slice(0, 15).map((hit) => {
      const targetUrl = hit.url || `https://news.ycombinator.com/item?id=${hit.objectID}`;
      const storySnippet = hit.story_text ? stripHtml(hit.story_text).slice(0, 1000) : '';
      const rawParts = [
        `HN Story: ${hit.title}`,
        `Points: ${hit.points ?? 0} | Comments: ${hit.num_comments ?? 0} | Author: ${hit.author ?? 'unknown'}`,
        `HN Thread: https://news.ycombinator.com/item?id=${hit.objectID}`,
        storySnippet ? `Text: ${storySnippet}` : null,
      ].filter(Boolean);

      return {
        source: 'hackernews' as const,
        url: targetUrl,
        title: hit.title as string,
        raw_text: rawParts.join('\n'),
        status: 'pending' as const,
      };
    });
  } catch (err) {
    failFastOnRateLimit('HackerNews Algolia API', err);
    throw err;
  }
}

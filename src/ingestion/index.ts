import { env } from '../config/env';
import { FailFastError } from '../config/http';
import { closeDb, initDb, insertContentItem, isValidRawText } from './db';
import { fetchGitHubRepos } from './github';
import { fetchHackerNewsStories } from './hackernews';
import type { ContentItem } from '../types';

export interface IngestionSummary {
  fetchedGithub: number;
  fetchedHackerNews: number;
  insertedCount: number;
  discardedCount: number;
  errors: string[];
}

export async function runIngestion(): Promise<IngestionSummary> {
  await initDb();

  const summary: IngestionSummary = {
    fetchedGithub: 0,
    fetchedHackerNews: 0,
    insertedCount: 0,
    discardedCount: 0,
    errors: [],
  };

  try {
    const [githubResult, hnResult] = await Promise.allSettled([
      fetchGitHubRepos(),
      fetchHackerNewsStories(),
    ]);

    const items: Omit<ContentItem, 'id' | 'created_at'>[] = [];

    if (githubResult.status === 'fulfilled') {
      summary.fetchedGithub = githubResult.value.length;
      items.push(...githubResult.value);
    } else {
      if (githubResult.reason instanceof FailFastError) {
        throw githubResult.reason;
      }
      summary.errors.push(`GitHub error: ${String(githubResult.reason)}`);
    }

    if (hnResult.status === 'fulfilled') {
      summary.fetchedHackerNews = hnResult.value.length;
      items.push(...hnResult.value);
    } else {
      if (hnResult.reason instanceof FailFastError) {
        throw hnResult.reason;
      }
      summary.errors.push(`HackerNews error: ${String(hnResult.reason)}`);
    }

    for (const item of items) {
      if (!isValidRawText(item.raw_text)) {
        summary.discardedCount += 1;
        console.warn(
          `[ingestion] Descartado na origem (raw_text vazio ou curto < ${env.MIN_RAW_TEXT_LENGTH} chars): ${item.title || item.url}`,
        );
        continue;
      }

      const inserted = await insertContentItem(item);
      if (inserted) {
        summary.insertedCount += 1;
      }
    }

    console.log(
      `[ingestion] GitHub=${summary.fetchedGithub}, HackerNews=${summary.fetchedHackerNews}, Novos inseridos=${summary.insertedCount}, Descartados=${summary.discardedCount}`,
    );
    if (summary.errors.length > 0) {
      console.warn('[ingestion] Avisos:', summary.errors);
    }

    return summary;
  } finally {
    await closeDb();
  }
}

if (require.main === module) {
  runIngestion().catch((err) => {
    if (!(err instanceof FailFastError)) {
      console.error('[ingestion] Falha fatal:', err);
    }
    process.exit(1);
  });
}

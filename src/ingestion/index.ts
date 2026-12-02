import { closeDb, initDb, insertContentItem } from './db';
import { fetchGitHubRepos } from './github';
import { fetchHackerNewsStories } from './hackernews';
import type { ContentItem } from '../types';

export interface IngestionSummary {
  fetchedGithub: number;
  fetchedHackerNews: number;
  insertedCount: number;
  errors: string[];
}

export async function runIngestion(): Promise<IngestionSummary> {
  await initDb();

  const summary: IngestionSummary = {
    fetchedGithub: 0,
    fetchedHackerNews: 0,
    insertedCount: 0,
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
      summary.errors.push(`GitHub error: ${String(githubResult.reason)}`);
    }

    if (hnResult.status === 'fulfilled') {
      summary.fetchedHackerNews = hnResult.value.length;
      items.push(...hnResult.value);
    } else {
      summary.errors.push(`HackerNews error: ${String(hnResult.reason)}`);
    }

    for (const item of items) {
      const inserted = await insertContentItem(item);
      if (inserted) {
        summary.insertedCount += 1;
      }
    }

    console.log(
      `[ingestion] GitHub=${summary.fetchedGithub}, HackerNews=${summary.fetchedHackerNews}, Novos inseridos=${summary.insertedCount}`,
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
    console.error('[ingestion] Falha fatal:', err);
    process.exit(1);
  });
}

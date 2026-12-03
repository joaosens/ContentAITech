import fs from 'node:fs';
import path from 'node:path';
import sqlite3 from 'sqlite3';
import { env } from '../config/env';
import type { ContentItem, ContentStatus } from '../types';

let dbInstance: sqlite3.Database | null = null;

function resolveDbPath(): string {
  return path.resolve(process.cwd(), env.SQLITE_DB_PATH);
}

function getDb(): Promise<sqlite3.Database> {
  if (dbInstance) return Promise.resolve(dbInstance);

  const dbPath = resolveDbPath();
  fs.mkdirSync(path.dirname(dbPath), { recursive: true });

  return new Promise((resolve, reject) => {
    const db = new sqlite3.Database(dbPath, (err) => {
      if (err) {
        reject(err);
        return;
      }
      dbInstance = db;
      resolve(db);
    });
  });
}

function runSql(db: sqlite3.Database, sql: string, params: unknown[] = []): Promise<{ lastID: number; changes: number }> {
  return new Promise((resolve, reject) => {
    db.run(sql, params, function onRun(this: sqlite3.RunResult, err: Error | null) {
      if (err) {
        reject(err);
        return;
      }
      resolve({ lastID: this.lastID, changes: this.changes });
    });
  });
}

function getSql<T>(db: sqlite3.Database, sql: string, params: unknown[] = []): Promise<T | undefined> {
  return new Promise((resolve, reject) => {
    db.get(sql, params, (err, row) => {
      if (err) {
        reject(err);
        return;
      }
      resolve(row as T | undefined);
    });
  });
}

function allSql<T>(db: sqlite3.Database, sql: string, params: unknown[] = []): Promise<T[]> {
  return new Promise((resolve, reject) => {
    db.all(sql, params, (err, rows) => {
      if (err) {
        reject(err);
        return;
      }
      resolve((rows ?? []) as T[]);
    });
  });
}

export async function initDb(): Promise<void> {
  const db = await getDb();
  await runSql(
    db,
    `CREATE TABLE IF NOT EXISTS content_pool (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      source TEXT NOT NULL,
      url TEXT NOT NULL UNIQUE,
      title TEXT NOT NULL,
      raw_text TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'pending',
      obsidian_path TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )`,
  );
}

export function isValidRawText(rawText: unknown): boolean {
  return typeof rawText === 'string' && rawText.trim().length >= env.MIN_RAW_TEXT_LENGTH;
}

export async function insertContentItem(item: Omit<ContentItem, 'id' | 'created_at'>): Promise<boolean> {
  if (!isValidRawText(item.raw_text) || !item.title || item.title.trim().length === 0) {
    return false;
  }

  const db = await getDb();
  const result = await runSql(
    db,
    `INSERT OR IGNORE INTO content_pool (source, url, title, raw_text, status, obsidian_path)
     VALUES (?, ?, ?, ?, ?, ?)`,
    [item.source, item.url, item.title, item.raw_text, item.status ?? 'pending', item.obsidian_path ?? null],
  );
  return result.changes > 0;
}

export async function getNextPendingItem(): Promise<ContentItem | undefined> {
  const db = await getDb();
  return getSql<ContentItem>(
    db,
    `SELECT id, source, url, title, raw_text, status, obsidian_path, created_at
     FROM content_pool
     WHERE status = 'pending'
     ORDER BY id ASC
     LIMIT 1`,
  );
}

export async function getContentById(id: number): Promise<ContentItem | undefined> {
  const db = await getDb();
  return getSql<ContentItem>(
    db,
    `SELECT id, source, url, title, raw_text, status, obsidian_path, created_at
     FROM content_pool
     WHERE id = ?
     LIMIT 1`,
    [id],
  );
}

export async function updateContentStatus(
  id: number,
  status: ContentStatus,
  obsidianPath?: string,
): Promise<void> {
  const db = await getDb();
  if (obsidianPath !== undefined) {
    await runSql(db, `UPDATE content_pool SET status = ?, obsidian_path = ? WHERE id = ?`, [
      status,
      obsidianPath,
      id,
    ]);
    return;
  }
  await runSql(db, `UPDATE content_pool SET status = ? WHERE id = ?`, [status, id]);
}

export async function listContent(limit = 20): Promise<ContentItem[]> {
  const db = await getDb();
  return allSql<ContentItem>(
    db,
    `SELECT id, source, url, title, raw_text, status, obsidian_path, created_at
     FROM content_pool
     ORDER BY id DESC
     LIMIT ?`,
    [limit],
  );
}

export async function closeDb(): Promise<void> {
  if (!dbInstance) return;
  const db = dbInstance;
  dbInstance = null;
  await new Promise<void>((resolve, reject) => {
    db.close((err) => {
      if (err) {
        reject(err);
        return;
      }
      resolve();
    });
  });
}

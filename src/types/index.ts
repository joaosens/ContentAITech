import type { BridgeGroqPayload, EngineEnvVars, EngineStoryboardScene } from '../engine_bridge/types';

export type ContentStatus = 'pending' | 'awaiting_approval' | 'approved' | 'published' | 'failed';

export type ContentSource = 'github' | 'hackernews';

export interface ContentItem {
  id?: number;
  source: ContentSource;
  url: string;
  title: string;
  raw_text: string;
  status: ContentStatus;
  obsidian_path?: string | null;
  created_at?: string;
}

export type VideoScript = BridgeGroqPayload;

export type { BridgeGroqPayload, EngineEnvVars, EngineStoryboardScene };

export interface CharacterAlignment {
  characters: string[];
  character_start_times_seconds: number[];
  character_end_times_seconds: number[];
}

export interface WordTiming {
  word: string;
  startSec: number;
  endSec: number;
}

export interface TimingsPayload {
  fullText: string;
  durationSec: number;
  alignment: CharacterAlignment;
  words: WordTiming[];
  engine?: string;
}

export interface ObsidianNote {
  path: string;
  contentId?: number;
  sourceUrl: string;
  title: string;
  rawBody: string;
  script?: VideoScript;
  rawMarkdown: string;
}

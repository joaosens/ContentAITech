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

export type VisualCommandType = 'terminal' | 'code_block' | 'browser_screenshot';

export interface VisualCommand {
  type: VisualCommandType;
  text_content: string;
  highlight_keywords: string[];
}

export interface VideoScript {
  title: string;
  hook_audio: string;
  body_audio: string;
  visual_commands: VisualCommand[];
}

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
}

export interface RenderPayload {
  contentId?: number;
  sourceUrl: string;
  obsidianPath?: string;
  script: VideoScript;
  audioFile: string;
  timingsFile: string;
  screenshotFile?: string;
  hasAudio: boolean;
  hasScreenshot: boolean;
  durationSec: number;
  words?: WordTiming[];
}

export interface ObsidianNote {
  path: string;
  contentId?: number;
  sourceUrl: string;
  script: VideoScript;
  rawMarkdown: string;
}

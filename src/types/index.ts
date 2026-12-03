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

export type CameraAction =
  | 'zoom_in'
  | 'zoom_out'
  | 'pan_left'
  | 'pan_right'
  | 'dolly_in'
  | 'static';

export type ParallaxAsset =
  | 'neon_grid'
  | 'terminal_window'
  | 'code_snippet'
  | 'browser_screenshot'
  | 'floating_icons';

export interface StoryboardScene {
  camera_action: CameraAction;
  '3d_text_overlay': string;
  parallax_asset: ParallaxAsset;
  asset_content: string;
  highlight_keywords: string[];
}

export interface VideoScript {
  title: string;
  hook_audio: string;
  body_audio: string;
  storyboard: StoryboardScene[];
}

export type LegacyVisualCommandType = 'terminal' | 'code_block' | 'browser_screenshot';

export interface LegacyVisualCommand {
  type: LegacyVisualCommandType;
  text_content: string;
  highlight_keywords: string[];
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
  engine?: string;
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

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
  | 'shake'
  | 'static';

export type CameraTarget = 'center' | 'character' | 'monitor';

export type BackgroundScene = 'cyber_office' | 'server_room' | 'pixel_sky';

export type CharacterPose = 'idle' | 'talking' | 'pointing';

export type VfxType = 'none' | 'glitch' | 'pixel_wipe' | 'glow_particles';

export type ParallaxAsset =
  | 'cyber_office'
  | 'server_room'
  | 'pixel_sky'
  | 'neon_grid'
  | 'terminal_window'
  | 'code_snippet'
  | 'browser_screenshot'
  | 'floating_ui_chat'
  | 'ui_notification'
  | 'floating_icon'
  | 'floating_icons';

export interface HighlightWord {
  word: string;
  color: string;
}

export interface CameraEvent {
  trigger_word_index: number;
  action: CameraAction;
  target?: CameraTarget;
}

export interface VisualEvent {
  trigger_word_index: number;
  component: 'floating_icon' | 'ui_notification' | 'floating_ui_chat';
  asset?: string;
  text?: string;
}

export interface SfxCue {
  trigger_word_index: number;
  sfx: 'whoosh' | 'pop' | 'keyboard';
}

export interface StoryboardScene {
  camera_action: CameraAction;
  camera_target?: CameraTarget;
  '3d_text_overlay': string;
  parallax_asset: ParallaxAsset;
  asset_content: string;
  background_scene?: BackgroundScene;
  character_pose?: CharacterPose;
  vfx?: VfxType;
  highlight_keywords: string[];
}

export interface VideoScript {
  title: string;
  hook_audio: string;
  body_audio: string;
  storyboard: StoryboardScene[];
  highlight_words?: HighlightWord[];
  camera_events?: CameraEvent[];
  visual_events?: VisualEvent[];
  sfx_cues?: SfxCue[];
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

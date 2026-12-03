export type EngineBackdropTheme = 'dracula' | 'cyber' | 'obsidian' | 'dark-tech';

export type EngineTextVariant = 'pop' | 'slam' | 'slideUp' | 'orbitPop';

export type EngineTextFont = 'display' | 'impact' | 'mono';

export type EngineTextPosition = 'top' | 'center' | 'bottom';

export type EngineTransitionOut = 'none' | 'grid-orange' | 'flash-white' | 'cut';

export type EngineUiType =
  | 'ExplorerFolders'
  | 'VSCodeDracula'
  | 'TerminalWindow'
  | 'BrowserWindow'
  | 'AppleMonitor'
  | 'NewsArticleCard'
  | 'PromptInterface'
  | 'CodeDiffWindow'
  | 'None';

export type EngineCursorState = 'default' | 'pointer' | 'loading' | 'clicking' | 'text';

export interface EngineEnvVars {
  ENV?: 'production' | 'development';
  DEBUG?: 'true' | 'false';
  REMOTION_APP_ACCENT_COLOR: string;
  REMOTION_APP_ALERT_COLOR: string;
  REMOTION_APP_WINDOW_BG: string;
  REMOTION_APP_DIFF_ADD_COLOR: string;
  REMOTION_APP_DIFF_REMOVE_COLOR: string;
  REMOTION_APP_HANDLE: string;
  REMOTION_APP_DIRECTOR_NAME: string;
  REMOTION_APP_BRAND_NAME: string;
  REMOTION_APP_CTA_KEYWORD: string;
  REMOTION_APP_SPRING_SPEED: string;
  REMOTION_APP_ENABLE_HEAVY_PARTICLES: 'true' | 'false';
  REMOTION_APP_SHOW_TELEMETRY?: 'true' | 'false';
  REMOTION_APP_AUDIO_SRC?: string;
  REMOTION_APP_AUDIO_VOLUME?: string;
  REMOTION_APP_OUTPUT_FILENAME: string;
}

export interface EngineCameraPose {
  cameraX: number;
  cameraY: number;
  cameraZ: number;
  tiltX: number;
  tiltY: number;
  zoom: number;
}

export interface EngineHighlightStyle {
  color?: string;
  scaleBoost?: number;
  font?: 'display' | 'impact' | 'mono' | 'code' | 'pixel' | 'ui';
  glow?: boolean;
  glowColor?: string;
}

export interface EngineUiStates {
  isFocused?: boolean;
  isLoading?: boolean;
  loadingStartFrame?: number;
  isClicking?: boolean;
  clickStartFrame?: number;
  clickDuration?: number;
  clickTarget?: string;
  cursorState?: EngineCursorState;
  cursorStart?: { x: number; y: number };
  cursorEnd?: { x: number; y: number };
  title?: string;
  url?: string;
  activeFile?: string;
  activeCommand?: string;
  selectedId?: string;
  hoveredId?: string;
  ctaLabel?: string;
  screenText?: string;
  source?: string;
  thumbnailImage?: string;
  isPixelArt?: boolean;
  category?: string;
  publishedAt?: string;
  summary?: string;
  promptText?: string;
  modelLabel?: string;
  assistantReply?: string;
  filePath?: string;
  addedLines?: string[];
  removedLines?: string[];
  contextLines?: string[];
}

export interface EngineStoryboardScene {
  id: string;
  name: string;
  durationInSeconds: number;
  backdrop: {
    theme: EngineBackdropTheme;
    showDarkGradient: boolean;
    showSciFiGrid: boolean;
    showAsciiPattern: boolean;
    zDepth: number;
  };
  camera: {
    from: EngineCameraPose;
    to: EngineCameraPose;
  };
  text: {
    badge?: string;
    headline: string;
    startFrame: number;
    variant: EngineTextVariant;
    font: EngineTextFont;
    position: EngineTextPosition;
    z: number;
    highlights?: Record<string, EngineHighlightStyle>;
  };
  ui: {
    type: EngineUiType;
    placement: {
      x: number;
      y: number;
      z: number;
      rotateX: number;
      rotateY: number;
      rotateZ: number;
      scale: number;
    };
    states?: EngineUiStates;
  };
  transitionOut: EngineTransitionOut;
}

export interface EngineStoryboardAudio {
  src: string;
  volume: number;
  startFromFrame: number;
  durationInSeconds?: number;
}

export interface EngineStoryboardConfig {
  title: string;
  fps: number;
  width: number;
  height: number;
  perspective: number;
  audio?: EngineStoryboardAudio;
  scenes: EngineStoryboardScene[];
}

export interface BridgeGroqPayload {
  title: string;
  hook_audio?: string;
  body_audio?: string;
  env_vars: EngineEnvVars;
  storyboard: EngineStoryboardScene[];
}

export interface BridgeRenderResult {
  outputFilePath: string;
  filename: string;
  engineEnvPath: string;
  engineStoryboardPath: string;
  engineAudioPath?: string;
  handoffDir: string;
  sceneCount: number;
  totalDurationSec: number;
  audioDurationSec?: number;
  whisperUsed: boolean;
}

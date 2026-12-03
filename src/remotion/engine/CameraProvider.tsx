import React, { createContext, useContext } from 'react';
import { interpolate, spring, useCurrentFrame, useVideoConfig } from 'remotion';
import type {
  CameraAction,
  CameraEvent,
  CameraTarget,
  ParallaxAsset,
  WordTiming,
} from '../../types';

export interface CameraScene {
  from: number;
  durationInFrames: number;
  action: CameraAction;
  target?: CameraTarget;
  assetType?: ParallaxAsset;
}

export interface CameraState {
  x: number;
  y: number;
  z: number;
  scale: number;
  rotateX: number;
  rotateY: number;
  progress: number;
  action: CameraAction;
  target: CameraTarget;
  sceneIndex: number;
}

const DEFAULT_CAMERA_STATE: CameraState = {
  x: 0,
  y: 0,
  z: 0,
  scale: 1,
  rotateX: 0,
  rotateY: 0,
  progress: 0,
  action: 'static',
  target: 'center',
  sceneIndex: 0,
};

const CameraContext = createContext<CameraState>(DEFAULT_CAMERA_STATE);

export function useCamera(): CameraState {
  return useContext(CameraContext);
}

const DEFAULT_NEGATIVE_WORDS = [
  'erro',
  'lixo',
  'gargalo',
  'caro',
  'falha',
  'lento',
  'travou',
  'bug',
  'custo',
  'morreu',
  'paga',
  'perde',
];

function normalizeWord(word: string): string {
  return word
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/^[^\w-]+|[^\w-]+$/g, '');
}

interface CameraProviderProps {
  scenes: CameraScene[];
  words?: WordTiming[];
  cameraEvents?: CameraEvent[];
  negativeWords?: string[];
  children: React.ReactNode;
}

export const CameraProvider: React.FC<CameraProviderProps> = ({
  scenes,
  words = [],
  cameraEvents = [],
  negativeWords = [],
  children,
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  let sceneIndex = 0;
  for (let i = 0; i < scenes.length; i += 1) {
    if (scenes[i].from <= frame) {
      sceneIndex = i;
    }
  }

  const activeScene: CameraScene = scenes[sceneIndex] ?? {
    from: 0,
    durationInFrames: 90,
    action: 'static',
    target: 'center',
  };

  // Word-triggered camera events override scene motion when active
  let activeAction: CameraAction = activeScene.action;
  let activeTarget: CameraTarget = activeScene.target ?? 'center';
  let triggerFrame = activeScene.from;
  let isSnapEvent = false;

  for (const ev of cameraEvents) {
    const word = words[ev.trigger_word_index];
    if (!word) continue;
    const evFrame = Math.round(word.startSec * fps);
    if (
      evFrame >= activeScene.from &&
      evFrame < activeScene.from + activeScene.durationInFrames &&
      evFrame <= frame &&
      evFrame >= triggerFrame
    ) {
      triggerFrame = evFrame;
      activeAction = ev.action;
      activeTarget = ev.target ?? activeTarget;
      isSnapEvent = true;
    }
  }

  const localSceneFrame = Math.max(0, frame - activeScene.from);
  const progress = spring({
    frame: Math.max(0, frame - triggerFrame),
    fps,
    config: isSnapEvent
      ? { damping: 14, stiffness: 210, mass: 0.65 }
      : { damping: 20, stiffness: 110, mass: 0.85 },
  });

  // Continuous multi-axis 3D drifting (zero static frames)
  const driftScale = 1.02 + Math.sin(frame / 40) * 0.04;
  const driftX = Math.sin(frame / 32) * 38;
  const driftY = Math.cos(frame / 44) * 20;
  const driftZ = 20 + Math.sin(frame / 36) * 55;
  const driftRotateY = Math.sin(frame / 38) * 4.2;
  const driftRotateX = Math.cos(frame / 52) * 2.0;

  // Frame 0..12 "in media res" opening zoom-out snap
  const openingSnap = spring({
    frame,
    fps,
    config: { damping: 14, stiffness: 200, mass: 0.65 },
  });
  const openingScaleBoost = frame < 18 ? interpolate(openingSnap, [0, 1], [0.22, 0]) : 0;

  // Target focal offset
  let targetX = 0;
  let targetY = 0;
  if (activeTarget === 'character') {
    targetX = 180;
    targetY = -140;
  } else if (activeTarget === 'monitor') {
    targetY = 40;
  }

  let actionX = 0;
  let actionY = 0;
  let actionZ = 0;
  let actionScale = 1;
  let actionRotateX = 0;

  switch (activeAction) {
    case 'zoom_in':
      actionScale = interpolate(progress, [0, 1], [1, 1.22]);
      actionZ = interpolate(progress, [0, 1], [0, 240]);
      actionX = interpolate(progress, [0, 1], [0, targetX]);
      actionY = interpolate(progress, [0, 1], [0, targetY]);
      break;
    case 'zoom_out':
      actionScale = interpolate(progress, [0, 1], [1.24, 1]);
      actionZ = interpolate(progress, [0, 1], [240, 0]);
      actionX = interpolate(progress, [0, 1], [targetX, 0]);
      actionY = interpolate(progress, [0, 1], [targetY, 0]);
      break;
    case 'pan_right':
      actionX = interpolate(progress, [0, 1], [190, -190]);
      break;
    case 'pan_left':
      actionX = interpolate(progress, [0, 1], [-190, 190]);
      break;
    case 'dolly_in':
      actionZ = interpolate(progress, [0, 1], [0, 280]);
      actionRotateX = interpolate(progress, [0, 1], [7, 0]);
      break;
    case 'shake':
    case 'static':
    default:
      break;
  }

  // Reactive entry Zoom-In -> Speaking Zoom-Out for code/browser/terminal assets
  const isFocusAsset =
    activeScene.assetType === 'browser_screenshot' ||
    activeScene.assetType === 'code_snippet' ||
    activeScene.assetType === 'terminal_window';

  let assetFocusZ = 0;
  let assetFocusScale = 0;
  let assetFocusRotateX = 0;
  if (isFocusAsset && !isSnapEvent) {
    const entryZoom = spring({
      frame: localSceneFrame,
      fps,
      config: { damping: 14, stiffness: 165, mass: 0.7 },
    });
    if (localSceneFrame <= 14) {
      assetFocusZ = interpolate(entryZoom, [0, 1], [0, 240]);
      assetFocusScale = interpolate(entryZoom, [0, 1], [0, 0.18]);
      assetFocusRotateX = interpolate(entryZoom, [0, 1], [4, 0]);
    } else {
      assetFocusZ = interpolate(
        localSceneFrame,
        [14, Math.max(24, activeScene.durationInFrames)],
        [240, 55],
        { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' },
      );
      assetFocusScale = interpolate(
        localSceneFrame,
        [14, Math.max(24, activeScene.durationInFrames)],
        [0.18, 0.02],
        { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' },
      );
    }
  }

  // Reactive Shake on explicit 'shake' action OR spoken negative-impact words
  const negativeSet = new Set(
    [...DEFAULT_NEGATIVE_WORDS, ...negativeWords].map(normalizeWord).filter(Boolean),
  );
  const currentSec = frame / fps;
  const activeWord = words.find((w) => currentSec >= w.startSec && currentSec <= w.endSec + 0.08);
  const wordTriggersShake = activeWord ? negativeSet.has(normalizeWord(activeWord.word)) : false;

  let shakeX = 0;
  let shakeY = 0;
  if (activeAction === 'shake' || wordTriggersShake) {
    const shakeWindow = activeAction === 'shake' ? Math.max(0, 1 - (frame - triggerFrame) / 18) : 1;
    const amp = 18 * Math.max(0.4, shakeWindow);
    shakeX = Math.sin(frame * 3.1) * amp;
    shakeY = Math.cos(frame * 4.1) * (amp * 0.8);
  }

  const x = driftX + actionX + shakeX;
  const y = driftY + actionY + shakeY;
  const z = driftZ + actionZ + assetFocusZ;
  const scale = actionScale * driftScale + assetFocusScale + openingScaleBoost;
  const rotateX = driftRotateX + actionRotateX + assetFocusRotateX;
  const rotateY = driftRotateY;

  const cameraState: CameraState = {
    x,
    y,
    z,
    scale,
    rotateX,
    rotateY,
    progress,
    action: activeAction,
    target: activeTarget,
    sceneIndex,
  };

  return (
    <CameraContext.Provider value={cameraState}>
      <div
        style={{
          position: 'relative',
          width: '100%',
          height: '100%',
          perspective: '1000px',
          perspectiveOrigin: '50% 45%',
          overflow: 'hidden',
        }}
      >
        <div
          style={{
            position: 'absolute',
            inset: 0,
            transformStyle: 'preserve-3d',
            transform: `translate3d(${x.toFixed(2)}px, ${y.toFixed(2)}px, ${z.toFixed(2)}px) rotateX(${rotateX.toFixed(2)}deg) rotateY(${rotateY.toFixed(2)}deg) scale(${scale.toFixed(4)})`,
          }}
        >
          {children}
        </div>
      </div>
    </CameraContext.Provider>
  );
};

export const DynamicCamera = CameraProvider;

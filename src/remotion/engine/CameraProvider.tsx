import React, { createContext, useContext } from 'react';
import { interpolate, spring, useCurrentFrame, useVideoConfig } from 'remotion';
import type { CameraAction, CameraEvent, CameraTarget, WordTiming } from '../../types';

export interface CameraScene {
  from: number;
  durationInFrames: number;
  action: CameraAction;
  target?: CameraTarget;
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

  const progress = spring({
    frame: Math.max(0, frame - triggerFrame),
    fps,
    config: isSnapEvent
      ? { damping: 16, stiffness: 220, mass: 0.7 }
      : { damping: 24, stiffness: 90, mass: 0.9 },
  });

  // Continuous drifting (zero static frames: 1.0 -> 1.05 over 10s + subtle pan drift)
  const driftFrames = Math.max(1, fps * 10);
  const driftPhase = (frame % driftFrames) / driftFrames;
  const driftScale = 1 + Math.sin(driftPhase * Math.PI) * 0.05;
  const driftX = Math.sin(frame / 42) * 14;
  const driftY = Math.cos(frame / 54) * 10;

  // Frame 0..12 "in media res" opening zoom-out snap (3-second retention rule)
  const openingSnap = spring({
    frame,
    fps,
    config: { damping: 15, stiffness: 210, mass: 0.65 },
  });
  const openingScaleBoost = frame < 18 ? interpolate(openingSnap, [0, 1], [0.24, 0]) : 0;

  // Target focal offset
  let targetX = 0;
  let targetY = 0;
  if (activeTarget === 'character') {
    targetX = 160;
    targetY = -120;
  } else if (activeTarget === 'monitor') {
    targetY = 30;
  }

  let actionX = 0;
  let actionY = 0;
  let z = 0;
  let actionScale = 1;
  let rotateX = 0;

  switch (activeAction) {
    case 'zoom_in':
      actionScale = interpolate(progress, [0, 1], [1, 1.2]);
      z = interpolate(progress, [0, 1], [0, 140]);
      actionX = interpolate(progress, [0, 1], [0, targetX]);
      actionY = interpolate(progress, [0, 1], [0, targetY]);
      break;
    case 'zoom_out':
      actionScale = interpolate(progress, [0, 1], [1.22, 1]);
      z = interpolate(progress, [0, 1], [140, 0]);
      actionX = interpolate(progress, [0, 1], [targetX, 0]);
      actionY = interpolate(progress, [0, 1], [targetY, 0]);
      break;
    case 'pan_right':
      actionX = interpolate(progress, [0, 1], [140, -140]);
      break;
    case 'pan_left':
      actionX = interpolate(progress, [0, 1], [-140, 140]);
      break;
    case 'dolly_in':
      z = interpolate(progress, [0, 1], [0, 220]);
      rotateX = interpolate(progress, [0, 1], [6, 0]);
      break;
    case 'shake':
    case 'static':
    default:
      break;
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
    const amp = 11 * Math.max(0.35, shakeWindow);
    shakeX = Math.sin(frame * 2.9) * amp;
    shakeY = Math.cos(frame * 3.7) * (amp * 0.75);
  }

  const x = driftX + actionX + shakeX;
  const y = driftY + actionY + shakeY;
  const scale = actionScale * driftScale + openingScaleBoost;
  const rotateY = Math.sin(frame / 45) * 1.5;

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

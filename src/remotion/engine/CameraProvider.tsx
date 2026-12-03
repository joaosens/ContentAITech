import React, { createContext, useContext } from 'react';
import { interpolate, spring, useCurrentFrame, useVideoConfig } from 'remotion';
import type { CameraAction } from '../../types';

export interface CameraScene {
  from: number;
  durationInFrames: number;
  action: CameraAction;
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
  sceneIndex: 0,
};

const CameraContext = createContext<CameraState>(DEFAULT_CAMERA_STATE);

export function useCamera(): CameraState {
  return useContext(CameraContext);
}

interface CameraProviderProps {
  scenes: CameraScene[];
  children: React.ReactNode;
}

export const CameraProvider: React.FC<CameraProviderProps> = ({ scenes, children }) => {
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
  };

  const progress = spring({
    frame: Math.max(0, frame - activeScene.from),
    fps,
    config: { damping: 26, stiffness: 60, mass: 1 },
  });

  let x = 0;
  const y = 0;
  let z = 0;
  let scale = 1;
  let rotateX = 0;

  switch (activeScene.action) {
    case 'zoom_in':
      scale = interpolate(progress, [0, 1], [1, 1.18]);
      z = interpolate(progress, [0, 1], [0, 120]);
      break;
    case 'zoom_out':
      scale = interpolate(progress, [0, 1], [1.18, 1]);
      z = interpolate(progress, [0, 1], [120, 0]);
      break;
    case 'pan_right':
      x = interpolate(progress, [0, 1], [140, -140]);
      break;
    case 'pan_left':
      x = interpolate(progress, [0, 1], [-140, 140]);
      break;
    case 'dolly_in':
      z = interpolate(progress, [0, 1], [0, 220]);
      rotateX = interpolate(progress, [0, 1], [6, 0]);
      break;
    case 'static':
    default:
      break;
  }

  const rotateY = Math.sin(frame / 45) * 1.5;

  const cameraState: CameraState = {
    x,
    y,
    z,
    scale,
    rotateX,
    rotateY,
    progress,
    action: activeScene.action,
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

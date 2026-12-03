import React from 'react';
import { useCamera } from './CameraProvider';

interface ParallaxContainerProps {
  depth: number;
  children: React.ReactNode;
  style?: React.CSSProperties;
}

export const ParallaxContainer: React.FC<ParallaxContainerProps> = ({
  depth,
  children,
  style,
}) => {
  const camera = useCamera();
  const scaleCompensation = (1000 - depth) / 1000;
  const counterPanX = (-camera.x * depth) / 2000;

  return (
    <div
      style={{
        position: 'absolute',
        inset: 0,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        transformStyle: 'preserve-3d',
        pointerEvents: 'none',
        transform: `translateX(${counterPanX.toFixed(2)}px) translateZ(${depth}px) scale(${scaleCompensation.toFixed(4)})`,
        ...style,
      }}
    >
      {children}
    </div>
  );
};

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
  // Background (negative depth) drifts slowly; foreground (positive depth) moves faster
  const parallaxFactor = -depth / 1800;
  const offsetX = camera.x * parallaxFactor;
  const offsetY = camera.y * parallaxFactor;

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
        transform: `translate3d(${offsetX.toFixed(2)}px, ${offsetY.toFixed(2)}px, ${depth}px) scale(${scaleCompensation.toFixed(4)})`,
        ...style,
      }}
    >
      {children}
    </div>
  );
};

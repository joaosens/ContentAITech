import React from 'react';
import { interpolate, random, useCurrentFrame } from 'remotion';

export const GlitchOverlay: React.FC<{ intensity?: number }> = ({ intensity = 1 }) => {
  const frame = useCurrentFrame();
  if (frame > 8) return null;

  const shift = (random(`glitch-${frame}`) - 0.5) * 28 * intensity;
  const opacity = interpolate(frame, [0, 8], [0.85, 0], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });

  return (
    <div
      style={{
        position: 'absolute',
        inset: 0,
        pointerEvents: 'none',
        opacity,
        zIndex: 40,
      }}
    >
      <div
        style={{
          position: 'absolute',
          top: `${20 + random(`gl-t1-${frame}`) * 25}%`,
          left: 0,
          right: 0,
          height: 36,
          backgroundColor: 'rgba(255, 121, 198, 0.35)',
          transform: `translateX(${shift}px)`,
        }}
      />
      <div
        style={{
          position: 'absolute',
          top: `${55 + random(`gl-t2-${frame}`) * 25}%`,
          left: 0,
          right: 0,
          height: 28,
          backgroundColor: 'rgba(34, 211, 238, 0.38)',
          transform: `translateX(${-shift}px)`,
        }}
      />
    </div>
  );
};

export const PixelWipe: React.FC<{ durationFrames?: number }> = ({ durationFrames = 10 }) => {
  const frame = useCurrentFrame();
  if (frame >= durationFrames) return null;

  const progress = frame / durationFrames;
  const cols = 8;
  const rows = 10;

  return (
    <div
      style={{
        position: 'absolute',
        inset: 0,
        display: 'grid',
        gridTemplateColumns: `repeat(${cols}, 1fr)`,
        gridTemplateRows: `repeat(${rows}, 1fr)`,
        pointerEvents: 'none',
        zIndex: 45,
      }}
    >
      {Array.from({ length: cols * rows }).map((_, idx) => {
        const threshold = random(`wipe-${idx}`);
        const visible = threshold > progress;
        return (
          <div
            key={idx}
            style={{
              backgroundColor: idx % 2 === 0 ? '#18181B' : '#282A36',
              opacity: visible ? 0.92 : 0,
            }}
          />
        );
      })}
    </div>
  );
};

const PARTICLE_COLORS = ['#50FA7B', '#22D3EE', '#FF79C6', '#BD93F9'] as const;

export const GlowParticles: React.FC<{ count?: number }> = ({ count = 20 }) => {
  const frame = useCurrentFrame();
  const safeCount = Math.min(24, Math.max(1, count));

  return (
    <div
      style={{
        position: 'relative',
        width: 1080,
        height: 1300,
        pointerEvents: 'none',
      }}
    >
      {Array.from({ length: safeCount }).map((_, i) => {
        const leftPct = 4 + random(`pt-x-${i}`) * 92;
        const baseTop = random(`pt-y-${i}`) * 100;
        const speed = 0.25 + random(`pt-spd-${i}`) * 0.45;
        const topPct = ((baseTop - frame * speed) % 100 + 100) % 100;
        const size = 6 + Math.round(random(`pt-sz-${i}`) * 8);
        const color = PARTICLE_COLORS[i % PARTICLE_COLORS.length];

        return (
          <div
            key={i}
            style={{
              position: 'absolute',
              left: `${leftPct.toFixed(1)}%`,
              top: `${topPct.toFixed(1)}%`,
              width: size,
              height: size,
              borderRadius: '50%',
              backgroundColor: color,
              opacity: 0.45,
              boxShadow: `0 0 14px ${color}`,
            }}
          />
        );
      })}
    </div>
  );
};

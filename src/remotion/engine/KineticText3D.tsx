import React from 'react';
import { interpolate, spring, useCurrentFrame, useVideoConfig } from 'remotion';

interface KineticText3DProps {
  text: string;
  highlightKeywords: string[];
}

function normalizeToken(token: string): string {
  return token
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/^[^\w-]+|[^\w-]+$/g, '');
}

const EXTRUSION_SHADOW = [
  '1px 1px 0 #1E1F29',
  '2px 2px 0 #1E1F29',
  '3px 3px 0 #282A36',
  '4px 4px 0 #282A36',
  '5px 5px 0 #18181B',
  '6px 6px 12px rgba(0, 0, 0, 0.75)',
].join(', ');

export const KineticText3D: React.FC<KineticText3DProps> = ({ text, highlightKeywords }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  const words = text.trim().split(/\s+/).filter(Boolean);
  const normalizedKeywords = highlightKeywords.map((kw) => normalizeToken(kw)).filter(Boolean);

  let highlightCounter = 0;

  return (
    <div
      style={{
        maxWidth: 900,
        display: 'flex',
        flexWrap: 'wrap',
        justifyContent: 'center',
        alignItems: 'center',
        gap: '14px 22px',
        textAlign: 'center',
        transformStyle: 'preserve-3d',
      }}
    >
      {words.map((word, idx) => {
        const delayedFrame = Math.max(0, frame - idx * 3);
        const pop = spring({
          frame: delayedFrame,
          fps,
          config: { damping: 9, stiffness: 180, mass: 0.6 },
        });

        const opacity = interpolate(delayedFrame, [0, 5], [0, 1], {
          extrapolateLeft: 'clamp',
          extrapolateRight: 'clamp',
        });
        const translateZ = interpolate(pop, [0, 1], [-300, 0]);
        const rotateX = interpolate(pop, [0, 1], [35, 0]);
        const scale = interpolate(pop, [0, 1], [0.75, 1]);

        const normalizedWord = normalizeToken(word);
        const isHighlighted = normalizedKeywords.some(
          (kw) =>
            normalizedWord === kw ||
            (kw.length > 3 && normalizedWord.includes(kw)),
        );

        let color = '#F8F8F2';
        let glowShadow = EXTRUSION_SHADOW;

        if (isHighlighted) {
          color = highlightCounter % 2 === 0 ? '#50FA7B' : '#FF79C6';
          highlightCounter += 1;
          glowShadow = `${EXTRUSION_SHADOW}, 0 0 24px ${color}`;
        }

        return (
          <span
            key={`${idx}-${word}`}
            style={{
              display: 'inline-block',
              fontSize: 84,
              lineHeight: 1.08,
              fontWeight: 700,
              letterSpacing: '-0.03em',
              color,
              opacity,
              textShadow: glowShadow,
              transform: `translateZ(${translateZ.toFixed(1)}px) rotateX(${rotateX.toFixed(1)}deg) scale(${scale.toFixed(3)})`,
            }}
          >
            {word}
          </span>
        );
      })}
    </div>
  );
};

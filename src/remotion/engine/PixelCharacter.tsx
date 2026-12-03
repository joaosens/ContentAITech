import React from 'react';
import { useCurrentFrame } from 'remotion';
import type { CharacterPose } from '../../types';

interface PixelCharacterProps {
  isSpeaking: boolean;
  pose?: CharacterPose;
}

export const PixelCharacter: React.FC<PixelCharacterProps> = ({
  isSpeaking,
  pose = 'idle',
}) => {
  const frame = useCurrentFrame();
  const bobY = Math.sin(frame / 14) * 5;
  const isBlinking = frame % 95 >= 90;
  const mouthState = isSpeaking || pose === 'talking' ? Math.floor(frame / 4) % 3 : 0;

  return (
    <div
      style={{
        width: 310,
        height: 360,
        transform: `translateY(${bobY.toFixed(1)}px)`,
        filter: 'drop-shadow(0 18px 28px rgba(0, 0, 0, 0.7))',
      }}
    >
      <svg
        viewBox="0 0 32 36"
        width="100%"
        height="100%"
        shapeRendering="crispEdges"
      >
        {/* Headset Band */}
        <rect x="8" y="3" width="16" height="2" fill="#44475A" />
        <rect x="7" y="5" width="2" height="8" fill="#44475A" />
        <rect x="23" y="5" width="2" height="8" fill="#44475A" />

        {/* Hair / Hood Top */}
        <rect x="9" y="5" width="14" height="3" fill="#282A36" />
        <rect x="10" y="6" width="12" height="2" fill="#BD93F9" />

        {/* Head / Skin */}
        <rect x="9" y="8" width="14" height="11" fill="#F4C7A1" />

        {/* Headset Earcups */}
        <rect x="6" y="10" width="3" height="6" fill="#22D3EE" />
        <rect x="23" y="10" width="3" height="6" fill="#22D3EE" />

        {/* Glowing Cyber Glasses */}
        <rect x="10" y="11" width="5" height="3" fill="#18181B" />
        <rect x="17" y="11" width="5" height="3" fill="#18181B" />
        <rect x="15" y="12" width="2" height="1" fill="#44475A" />
        {!isBlinking ? (
          <>
            <rect x="11" y="12" width="3" height="1" fill="#50FA7B" />
            <rect x="18" y="12" width="3" height="1" fill="#50FA7B" />
          </>
        ) : (
          <>
            <rect x="11" y="12" width="3" height="1" fill="#6272A4" />
            <rect x="18" y="12" width="3" height="1" fill="#6272A4" />
          </>
        )}

        {/* Mouth synced with audio activity */}
        {mouthState === 0 && <rect x="14" y="16" width="4" height="1" fill="#7A4B3A" />}
        {mouthState === 1 && <rect x="14" y="15" width="4" height="2" fill="#18181B" />}
        {mouthState === 2 && (
          <>
            <rect x="13" y="15" width="6" height="3" fill="#18181B" />
            <rect x="14" y="15" width="4" height="1" fill="#F8F8F2" />
          </>
        )}

        {/* Dev Hoodie Body */}
        <rect x="7" y="19" width="18" height="15" fill="#282A36" />
        <rect x="9" y="19" width="14" height="3" fill="#44475A" />
        {/* Hoodie Zipper / Neon Accent */}
        <rect x="15" y="21" width="2" height="13" fill="#50FA7B" />

        {/* Pointing Pose Arm */}
        {pose === 'pointing' ? (
          <>
            <rect x="25" y="18" width="4" height="4" fill="#282A36" />
            <rect x="27" y="14" width="3" height="5" fill="#F4C7A1" />
            <rect x="28" y="12" width="2" height="2" fill="#50FA7B" />
          </>
        ) : (
          <>
            <rect x="5" y="21" width="2" height="10" fill="#1E202B" />
            <rect x="25" y="21" width="2" height="10" fill="#1E202B" />
          </>
        )}
      </svg>
    </div>
  );
};

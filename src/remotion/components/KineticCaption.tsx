import React from 'react';
import { Sequence, spring, useCurrentFrame, useVideoConfig } from 'remotion';
import type { WordTiming } from '../../types';

interface KineticCaptionProps {
  words: WordTiming[];
  highlightKeywords: string[];
}

function normalizeWord(word: string): string {
  return word.replace(/^[^\wÀ-ÿ-]+|[^\wÀ-ÿ-]+$/g, '').toLowerCase();
}

const WordPopup: React.FC<{ word: string; isHighlight: boolean }> = ({ word, isHighlight }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  const scale = spring({
    frame,
    fps,
    config: { damping: 14, stiffness: 260 },
  });

  return (
    <div
      style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        width: '100%',
        height: '100%',
        transform: `scale(${0.86 + scale * 0.14})`,
      }}
    >
      <span
        style={{
          fontSize: isHighlight ? 64 : 52,
          fontWeight: 700,
          letterSpacing: '-0.02em',
          padding: '12px 28px',
          borderRadius: 12,
          backgroundColor: isHighlight ? 'rgba(255, 121, 198, 0.16)' : 'rgba(18, 19, 26, 0.92)',
          border: `2px solid ${isHighlight ? '#FF79C6' : '#44475A'}`,
          color: isHighlight ? '#50FA7B' : '#F8F8F2',
          boxShadow: isHighlight
            ? '0 0 28px rgba(255, 121, 198, 0.5)'
            : '0 10px 30px rgba(0, 0, 0, 0.5)',
          textAlign: 'center',
        }}
      >
        {word}
      </span>
    </div>
  );
};

export const KineticCaption: React.FC<KineticCaptionProps> = ({ words, highlightKeywords }) => {
  const { fps } = useVideoConfig();
  const keywordSet = new Set(highlightKeywords.map((kw) => normalizeWord(kw)).filter(Boolean));

  return (
    <div
      style={{
        position: 'relative',
        width: '100%',
        height: 150,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      {words.map((item, idx) => {
        const startFrame = Math.max(0, Math.round(item.startSec * fps));
        const nextWordStart =
          idx < words.length - 1 ? Math.round(words[idx + 1].startSec * fps) : undefined;
        const rawEndFrame = Math.round(item.endSec * fps);
        const endFrame =
          nextWordStart !== undefined ? Math.max(startFrame + 2, nextWordStart) : Math.max(startFrame + 8, rawEndFrame);
        const durationInFrames = Math.max(2, endFrame - startFrame);

        const normalized = normalizeWord(item.word);
        const isHighlight =
          keywordSet.has(normalized) ||
          Array.from(keywordSet).some((kw) => kw.length > 3 && normalized.includes(kw));

        return (
          <Sequence key={`${idx}-${item.word}`} from={startFrame} durationInFrames={durationInFrames}>
            <WordPopup word={item.word} isHighlight={isHighlight} />
          </Sequence>
        );
      })}
    </div>
  );
};

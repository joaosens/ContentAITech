import React from 'react';
import { interpolate, spring, useCurrentFrame, useVideoConfig } from 'remotion';

interface CodeBlockProps {
  textContent: string;
  highlightKeywords: string[];
}

function normalizeWord(token: string): string {
  return token.replace(/^[^\w.@-]+|[^\w.@-]+$/g, '').toLowerCase();
}

const ACCENT_COLORS = ['#FF79C6', '#50FA7B', '#BD93F9'] as const;

export const CodeBlock: React.FC<CodeBlockProps> = ({ textContent, highlightKeywords }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  const keywordList = highlightKeywords.map((kw) => normalizeWord(kw)).filter(Boolean);
  const lines = textContent.split('\n');

  const containerOpacity = interpolate(frame, [0, 10], [0, 1], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });

  return (
    <div
      style={{
        width: '100%',
        opacity: containerOpacity,
        backgroundColor: '#282A36',
        border: '2px solid #44475A',
        borderRadius: 14,
        boxShadow: '0 24px 60px rgba(0, 0, 0, 0.65), 0 0 24px rgba(189, 147, 249, 0.14)',
        overflow: 'hidden',
      }}
    >
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          padding: '16px 24px',
          backgroundColor: '#1E2029',
          borderBottom: '2px solid #44475A',
        }}
      >
        <span style={{ color: '#BD93F9', fontSize: 20, fontWeight: 700 }}>
          // CODE_EXECUTION.ts
        </span>
        <span style={{ color: '#50FA7B', fontSize: 18, fontWeight: 600 }}>TS STRICT</span>
      </div>

      <div style={{ padding: '32px 28px', fontSize: 27, lineHeight: 1.65 }}>
        {lines.map((line, lineIndex) => {
          const lineSpring = spring({
            frame: Math.max(0, frame - lineIndex * 4),
            fps,
            config: { damping: 18, stiffness: 180 },
          });
          const tokens = line.split(/(\s+)/);

          return (
            <div
              key={lineIndex}
              style={{
                display: 'flex',
                alignItems: 'flex-start',
                opacity: lineSpring,
                transform: `translateY(${(1 - lineSpring) * 14}px)`,
              }}
            >
              <span
                style={{
                  width: 48,
                  flexShrink: 0,
                  color: '#6272A4',
                  userSelect: 'none',
                  fontSize: 22,
                  paddingTop: 3,
                }}
              >
                {String(lineIndex + 1).padStart(2, '0')}
              </span>
              <span style={{ whiteSpace: 'pre-wrap', wordBreak: 'break-word' }}>
                {tokens.map((tok, tokIdx) => {
                  const normalized = normalizeWord(tok);
                  const kwIndex = keywordList.findIndex(
                    (kw) => normalized === kw || (kw.length > 2 && normalized.includes(kw)),
                  );
                  if (kwIndex >= 0) {
                    const color = ACCENT_COLORS[kwIndex % ACCENT_COLORS.length];
                    return (
                      <span
                        key={tokIdx}
                        style={{
                          color,
                          fontWeight: 700,
                          backgroundColor: 'rgba(255, 121, 198, 0.12)',
                          padding: '2px 8px',
                          borderRadius: 6,
                          boxShadow: `0 0 18px ${color}55`,
                        }}
                      >
                        {tok}
                      </span>
                    );
                  }
                  return (
                    <span key={tokIdx} style={{ color: '#F8F8F2' }}>
                      {tok}
                    </span>
                  );
                })}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
};

import React from 'react';
import { interpolate, useCurrentFrame } from 'remotion';

interface TerminalWindowProps {
  textContent: string;
  highlightKeywords: string[];
  durationInFrames: number;
}

function normalizeToken(token: string): string {
  return token.replace(/^[^\w-]+|[^\w-]+$/g, '').toLowerCase();
}

export const TerminalWindow: React.FC<TerminalWindowProps> = ({
  textContent,
  highlightKeywords,
  durationInFrames,
}) => {
  const frame = useCurrentFrame();
  const typingFrames = Math.max(15, Math.floor(durationInFrames * 0.7));
  const charsToShow = Math.floor(
    interpolate(frame, [0, typingFrames], [0, textContent.length], {
      extrapolateLeft: 'clamp',
      extrapolateRight: 'clamp',
    }),
  );

  const visibleText = textContent.slice(0, charsToShow);
  const showCursor = Math.floor(frame / 10) % 2 === 0;
  const keywordSet = new Set(highlightKeywords.map((kw) => normalizeToken(kw)).filter(Boolean));
  const lines = visibleText.split('\n');

  return (
    <div
      style={{
        width: '100%',
        backgroundColor: '#12131A',
        border: '2px solid #44475A',
        borderRadius: 14,
        boxShadow: '0 24px 60px rgba(0, 0, 0, 0.65), 0 0 0 1px rgba(189, 147, 249, 0.12)',
        overflow: 'hidden',
      }}
    >
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          padding: '18px 24px',
          backgroundColor: '#282A36',
          borderBottom: '2px solid #44475A',
        }}
      >
        <div style={{ display: 'flex', gap: 12 }}>
          <span style={{ width: 16, height: 16, borderRadius: '50%', backgroundColor: '#FF5555' }} />
          <span style={{ width: 16, height: 16, borderRadius: '50%', backgroundColor: '#F1FA8C' }} />
          <span style={{ width: 16, height: 16, borderRadius: '50%', backgroundColor: '#50FA7B' }} />
        </div>
        <span style={{ fontSize: 20, color: '#6272A4', fontWeight: 600 }}>
          zsh — sens-labs@prod
        </span>
      </div>

      <div
        style={{
          padding: '36px 32px',
          fontSize: 30,
          lineHeight: 1.55,
          minHeight: 420,
          whiteSpace: 'pre-wrap',
          wordBreak: 'break-word',
        }}
      >
        {lines.map((line, lineIdx) => {
          const tokens = line.split(/(\s+)/);
          const isLastLine = lineIdx === lines.length - 1;
          return (
            <div key={lineIdx} style={{ minHeight: 44 }}>
              {tokens.map((tok, tokIdx) => {
                const isKw = keywordSet.has(normalizeToken(tok));
                const isPrompt = tok === '$' || tok === '[ok]';
                return (
                  <span
                    key={tokIdx}
                    style={{
                      color: isKw ? '#FF79C6' : isPrompt ? '#50FA7B' : '#F8F8F2',
                      fontWeight: isKw || isPrompt ? 700 : 400,
                      textShadow: isKw ? '0 0 14px rgba(255, 121, 198, 0.55)' : undefined,
                    }}
                  >
                    {tok}
                  </span>
                );
              })}
              {isLastLine && (
                <span
                  style={{
                    display: 'inline-block',
                    width: 16,
                    height: 32,
                    marginLeft: 6,
                    verticalAlign: 'middle',
                    backgroundColor: showCursor ? '#50FA7B' : 'transparent',
                  }}
                />
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
};

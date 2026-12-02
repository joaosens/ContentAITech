import React from 'react';
import { Img, interpolate, staticFile, useCurrentFrame } from 'remotion';

interface BrowserPreviewProps {
  urlText: string;
  screenshotFile?: string;
  hasScreenshot: boolean;
  durationInFrames: number;
}

export const BrowserPreview: React.FC<BrowserPreviewProps> = ({
  urlText,
  screenshotFile,
  hasScreenshot,
  durationInFrames,
}) => {
  const frame = useCurrentFrame();
  const translateY = interpolate(frame, [0, durationInFrames], [0, -70], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });

  return (
    <div
      style={{
        width: '100%',
        backgroundColor: '#12131A',
        border: '2px solid #44475A',
        borderRadius: 14,
        boxShadow: '0 24px 60px rgba(0, 0, 0, 0.65)',
        overflow: 'hidden',
      }}
    >
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: 16,
          padding: '16px 22px',
          backgroundColor: '#282A36',
          borderBottom: '2px solid #44475A',
        }}
      >
        <div style={{ display: 'flex', gap: 10 }}>
          <span style={{ width: 14, height: 14, borderRadius: '50%', backgroundColor: '#FF5555' }} />
          <span style={{ width: 14, height: 14, borderRadius: '50%', backgroundColor: '#F1FA8C' }} />
          <span style={{ width: 14, height: 14, borderRadius: '50%', backgroundColor: '#50FA7B' }} />
        </div>
        <div
          style={{
            flex: 1,
            backgroundColor: '#18181B',
            border: '1px solid #44475A',
            borderRadius: 8,
            padding: '8px 16px',
            fontSize: 20,
            color: '#50FA7B',
            overflow: 'hidden',
            textOverflow: 'ellipsis',
            whiteSpace: 'nowrap',
          }}
        >
          {urlText}
        </div>
      </div>

      <div style={{ width: '100%', height: 640, overflow: 'hidden', position: 'relative' }}>
        {hasScreenshot && screenshotFile ? (
          <Img
            src={staticFile(screenshotFile)}
            style={{
              width: '100%',
              height: 'auto',
              display: 'block',
              transform: `translateY(${translateY}px)`,
            }}
          />
        ) : (
          <div
            style={{
              width: '100%',
              height: '100%',
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
              padding: 40,
              boxSizing: 'border-box',
              background: 'linear-gradient(135deg, #18181B 0%, #282A36 100%)',
              textAlign: 'center',
              gap: 20,
            }}
          >
            <div style={{ color: '#BD93F9', fontSize: 24, fontWeight: 700 }}>
              [HEADLESS PLAYWRIGHT PREVIEW]
            </div>
            <div style={{ color: '#F8F8F2', fontSize: 28, wordBreak: 'break-all' }}>{urlText}</div>
            <div style={{ color: '#6272A4', fontSize: 20 }}>
              color-scheme: dark // 1080x1350 @ 2x
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

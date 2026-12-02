import React from 'react';
import { Audio, Sequence, staticFile, useCurrentFrame, useVideoConfig } from 'remotion';
import type { RenderPayload, WordTiming } from '../types';
import { BrowserPreview } from './components/BrowserPreview';
import { CodeBlock } from './components/CodeBlock';
import { KineticCaption } from './components/KineticCaption';
import { TerminalWindow } from './components/TerminalWindow';
import './styles.css';

export type MainCompositionProps = RenderPayload & Record<string, unknown>;

function buildFallbackWords(fullText: string, durationSec: number): WordTiming[] {
  const tokens = fullText.trim().split(/\s+/).filter(Boolean);
  if (tokens.length === 0) return [];
  const usableSec = Math.max(2, durationSec - 0.5);
  const step = usableSec / tokens.length;
  return tokens.map((word, idx) => ({
    word,
    startSec: Number((idx * step).toFixed(3)),
    endSec: Number(((idx + 0.9) * step).toFixed(3)),
  }));
}

export const MainComposition: React.FC<MainCompositionProps> = ({
  sourceUrl,
  script,
  audioFile,
  screenshotFile,
  hasAudio,
  hasScreenshot,
  durationSec,
  words,
}) => {
  const frame = useCurrentFrame();
  const { durationInFrames, fps } = useVideoConfig();

  const commands = script.visual_commands.length > 0
    ? script.visual_commands
    : [
        {
          type: 'terminal' as const,
          text_content: '$ senslabs-pipeline --ready',
          highlight_keywords: ['--ready'],
        },
      ];

  const allKeywords = Array.from(
    new Set(commands.flatMap((c) => c.highlight_keywords)),
  );

  const captionWords =
    words && words.length > 0
      ? words
      : buildFallbackWords(`${script.hook_audio} ${script.body_audio}`, durationSec);

  const stageDuration = Math.max(30, Math.floor(durationInFrames / commands.length));
  const progressPct = Math.min(100, Math.max(0, (frame / Math.max(1, durationInFrames - 1)) * 100));
  const currentSec = (frame / fps).toFixed(2);

  return (
    <div className="brutalist-root">
      {hasAudio && audioFile ? <Audio src={staticFile(audioFile)} /> : null}

      {/* Top Brutalist HUD */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            borderBottom: '2px solid #44475A',
            paddingBottom: 18,
          }}
        >
          <span
            style={{
              backgroundColor: '#50FA7B',
              color: '#18181B',
              padding: '6px 14px',
              borderRadius: 6,
              fontSize: 22,
              fontWeight: 700,
              letterSpacing: '0.04em',
            }}
          >
            SENS_LABS // DARK_TECH
          </span>
          <span style={{ color: '#BD93F9', fontSize: 22, fontWeight: 600 }}>
            T+{currentSec}s
          </span>
        </div>

        <h1
          style={{
            margin: 0,
            fontSize: 44,
            lineHeight: 1.22,
            fontWeight: 700,
            color: '#F8F8F2',
            letterSpacing: '-0.02em',
          }}
        >
          {script.title}
        </h1>
      </div>

      {/* Main Visual Stage */}
      <div
        style={{
          position: 'relative',
          flex: 1,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          marginTop: 24,
          marginBottom: 24,
        }}
      >
        {commands.map((cmd, idx) => {
          const from = idx * stageDuration;
          const isLast = idx === commands.length - 1;
          const segDuration = isLast ? Math.max(30, durationInFrames - from) : stageDuration;

          return (
            <Sequence key={`${idx}-${cmd.type}`} from={from} durationInFrames={segDuration}>
              <div
                style={{
                  width: '100%',
                  height: '100%',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                {cmd.type === 'terminal' ? (
                  <TerminalWindow
                    textContent={cmd.text_content}
                    highlightKeywords={cmd.highlight_keywords}
                    durationInFrames={segDuration}
                  />
                ) : cmd.type === 'code_block' ? (
                  <CodeBlock
                    textContent={cmd.text_content}
                    highlightKeywords={cmd.highlight_keywords}
                  />
                ) : (
                  <BrowserPreview
                    urlText={cmd.text_content.startsWith('http') ? cmd.text_content : sourceUrl}
                    screenshotFile={screenshotFile}
                    hasScreenshot={hasScreenshot}
                    durationInFrames={segDuration}
                  />
                )}
              </div>
            </Sequence>
          );
        })}
      </div>

      {/* Lower Third Kinetic Captions + Progress Footer */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 26 }}>
        <KineticCaption words={captionWords} highlightKeywords={allKeywords} />

        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div
            style={{
              width: '100%',
              height: 8,
              backgroundColor: '#282A36',
              borderRadius: 4,
              overflow: 'hidden',
              border: '1px solid #44475A',
            }}
          >
            <div
              style={{
                width: `${progressPct}%`,
                height: '100%',
                background: 'linear-gradient(90deg, #50FA7B 0%, #BD93F9 60%, #FF79C6 100%)',
              }}
            />
          </div>
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              fontSize: 18,
              color: '#6272A4',
              fontWeight: 600,
            }}
          >
            <span>DEVELOPER BRUTALISM // ZERO FLUFF</span>
            <span>SENS LABS</span>
          </div>
        </div>
      </div>
    </div>
  );
};

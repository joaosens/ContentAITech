import React from 'react';
import { random, useCurrentFrame } from 'remotion';
import type { StoryboardScene } from '../../types';
import { BrowserPreview } from '../components/BrowserPreview';
import { CodeBlock } from '../components/CodeBlock';
import { TerminalWindow } from '../components/TerminalWindow';
import { FloatingUI } from './FloatingUI';
import { WorkspaceMidground } from './WorkspaceMidground';

export const NeonGrid: React.FC = () => {
  const frame = useCurrentFrame();
  const scrollPx = (frame * 2) % 80;

  return (
    <div
      style={{
        position: 'relative',
        width: 2400,
        height: 2400,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        transformStyle: 'preserve-3d',
      }}
    >
      <div
        style={{
          width: 2400,
          height: 2400,
          transform: 'rotateX(72deg) translateY(340px)',
          backgroundImage: [
            'linear-gradient(to right, rgba(189, 147, 249, 0.25) 2px, transparent 2px)',
            'linear-gradient(to bottom, rgba(80, 250, 123, 0.15) 2px, transparent 2px)',
          ].join(', '),
          backgroundSize: '80px 80px',
          backgroundPosition: `0px ${scrollPx}px`,
          WebkitMaskImage:
            'radial-gradient(circle at 50% 45%, rgba(0,0,0,0.95) 18%, rgba(0,0,0,0) 68%)',
          maskImage:
            'radial-gradient(circle at 50% 45%, rgba(0,0,0,0.95) 18%, rgba(0,0,0,0) 68%)',
        }}
      />
    </div>
  );
};

const GLYPHS = ['{ }', '</>', '$_', 'AI', 'MCP', '//', '=>', 'npm'] as const;
const GLYPH_COLORS = ['#BD93F9', '#50FA7B', '#FF79C6'] as const;

interface FloatingGlyphsProps {
  prominent?: boolean;
}

export const FloatingGlyphs: React.FC<FloatingGlyphsProps> = ({ prominent = false }) => {
  const frame = useCurrentFrame();
  const count = prominent ? 16 : 18;

  return (
    <div
      style={{
        position: 'relative',
        width: 1080,
        height: 1200,
        transformStyle: 'preserve-3d',
      }}
    >
      {Array.from({ length: count }).map((_, i) => {
        const leftPct = 6 + random(`glyph-x-${i}`) * 84;
        const topPct = 6 + random(`glyph-y-${i}`) * 84;
        const zOffset = (random(`glyph-z-${i}`) - 0.5) * 160;
        const driftAmp = 14 + random(`glyph-amp-${i}`) * 18;
        const speed = 22 + random(`glyph-spd-${i}`) * 24;
        const driftY = Math.sin((frame + i * 19) / speed) * driftAmp;

        const glyph = GLYPHS[i % GLYPHS.length];
        const color = GLYPH_COLORS[i % GLYPH_COLORS.length];
        const fontSize = prominent
          ? Math.round(38 + random(`glyph-sz-${i}`) * 26)
          : Math.round(24 + random(`glyph-sz-${i}`) * 18);

        return (
          <span
            key={i}
            style={{
              position: 'absolute',
              left: `${leftPct.toFixed(1)}%`,
              top: `${topPct.toFixed(1)}%`,
              fontSize,
              fontWeight: 700,
              color,
              opacity: prominent ? 0.55 : 0.35,
              textShadow: `0 0 18px ${color}66`,
              transform: `translate3d(0, ${driftY.toFixed(1)}px, ${zOffset.toFixed(1)}px)`,
            }}
          >
            {glyph}
          </span>
        );
      })}
    </div>
  );
};

interface AssetLayerProps {
  scene: StoryboardScene;
  sourceUrl: string;
  screenshotFile?: string;
  hasScreenshot: boolean;
  durationInFrames: number;
}

export const AssetLayer: React.FC<AssetLayerProps> = ({
  scene,
  sourceUrl,
  screenshotFile,
  hasScreenshot,
  durationInFrames,
}) => {
  let monitorScreen: React.ReactNode;

  switch (scene.parallax_asset) {
    case 'code_snippet':
      monitorScreen = (
        <CodeBlock
          textContent={scene.asset_content || scene['3d_text_overlay']}
          highlightKeywords={scene.highlight_keywords}
        />
      );
      break;
    case 'browser_screenshot':
      monitorScreen = (
        <BrowserPreview
          urlText={
            scene.asset_content && scene.asset_content.startsWith('http')
              ? scene.asset_content
              : sourceUrl
          }
          screenshotFile={screenshotFile}
          hasScreenshot={hasScreenshot}
          durationInFrames={durationInFrames}
        />
      );
      break;
    case 'terminal_window':
    default:
      monitorScreen = (
        <TerminalWindow
          textContent={
            scene.parallax_asset === 'terminal_window'
              ? scene.asset_content || `$ ${scene['3d_text_overlay']}`
              : `$ senslabs --scene "${scene['3d_text_overlay']}"\n[ok] Engine 2.5D ativa`
          }
          highlightKeywords={scene.highlight_keywords}
          durationInFrames={durationInFrames}
        />
      );
      break;
  }

  return (
    <div
      style={{
        marginTop: 80,
        transform: 'scale(0.88)',
        transformOrigin: 'center bottom',
      }}
    >
      <WorkspaceMidground>{monitorScreen}</WorkspaceMidground>
    </div>
  );
};

export const ForegroundSceneOverlay: React.FC<{ scene: StoryboardScene }> = ({ scene }) => {
  if (
    scene.parallax_asset === 'floating_ui_chat' ||
    scene.parallax_asset === 'ui_notification' ||
    scene.parallax_asset === 'floating_icon'
  ) {
    return (
      <div style={{ marginTop: 180 }}>
        <FloatingUI
          variant={scene.parallax_asset}
          content={scene.asset_content || scene['3d_text_overlay']}
          highlightKeywords={scene.highlight_keywords}
        />
      </div>
    );
  }

  if (scene.parallax_asset === 'floating_icons') {
    return <FloatingGlyphs prominent />;
  }

  return null;
};

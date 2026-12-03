import React from 'react';
import { Audio, Sequence, interpolate, staticFile, useCurrentFrame, useVideoConfig } from 'remotion';
import type { RenderPayload, StoryboardScene, WordTiming } from '../types';
import { KineticCaption } from './components/KineticCaption';
import { CameraProvider, type CameraScene } from './engine/CameraProvider';
import { KineticText3D } from './engine/KineticText3D';
import { ParallaxContainer } from './engine/ParallaxContainer';
import { AssetLayer, FloatingGlyphs, NeonGrid } from './engine/ParallaxLayers';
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

const SceneStage: React.FC<{
  scene: StoryboardScene;
  sourceUrl: string;
  screenshotFile?: string;
  hasScreenshot: boolean;
  durationInFrames: number;
}> = ({ scene, sourceUrl, screenshotFile, hasScreenshot, durationInFrames }) => {
  const frame = useCurrentFrame();
  const opacity = interpolate(frame, [0, 8], [0, 1], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });

  return (
    <div
      style={{
        position: 'absolute',
        inset: 0,
        opacity,
        transformStyle: 'preserve-3d',
      }}
    >
      <ParallaxContainer depth={-600}>
        <NeonGrid />
      </ParallaxContainer>

      <ParallaxContainer depth={-250}>
        <FloatingGlyphs />
      </ParallaxContainer>

      <ParallaxContainer depth={0}>
        <AssetLayer
          scene={scene}
          sourceUrl={sourceUrl}
          screenshotFile={screenshotFile}
          hasScreenshot={hasScreenshot}
          durationInFrames={durationInFrames}
        />
      </ParallaxContainer>

      <ParallaxContainer
        depth={180}
        style={{ alignItems: 'flex-start', paddingTop: 40 }}
      >
        <KineticText3D
          text={scene['3d_text_overlay']}
          highlightKeywords={scene.highlight_keywords}
        />
      </ParallaxContainer>
    </div>
  );
};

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

  const storyboard: StoryboardScene[] =
    script.storyboard && script.storyboard.length > 0
      ? script.storyboard
      : [
          {
            camera_action: 'zoom_in',
            '3d_text_overlay': script.title,
            parallax_asset: 'neon_grid',
            asset_content: '',
            highlight_keywords: [],
          },
        ];

  const allKeywords = Array.from(
    new Set(storyboard.flatMap((scene) => scene.highlight_keywords)),
  );

  const captionWords =
    words && words.length > 0
      ? words
      : buildFallbackWords(`${script.hook_audio} ${script.body_audio}`, durationSec);

  const sceneDuration = Math.max(30, Math.floor(durationInFrames / storyboard.length));
  const cameraScenes: CameraScene[] = storyboard.map((scene, idx) => {
    const from = idx * sceneDuration;
    const isLast = idx === storyboard.length - 1;
    const segDuration = isLast ? Math.max(30, durationInFrames - from) : sceneDuration;
    return {
      from,
      durationInFrames: segDuration,
      action: scene.camera_action,
    };
  });

  const progressPct = Math.min(100, Math.max(0, (frame / Math.max(1, durationInFrames - 1)) * 100));
  const currentSec = (frame / fps).toFixed(2);

  return (
    <div className="brutalist-root">
      {hasAudio && audioFile ? <Audio src={staticFile(audioFile)} /> : null}

      {/* Top Brutalist HUD (Screen Space) */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 16, zIndex: 10 }}>
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            borderBottom: '2px solid #44475A',
            paddingBottom: 16,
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
            SENS_LABS // CINEMATIC_2.5D
          </span>
          <span style={{ color: '#BD93F9', fontSize: 22, fontWeight: 600 }}>
            T+{currentSec}s
          </span>
        </div>

        <h1
          style={{
            margin: 0,
            fontSize: 40,
            lineHeight: 1.2,
            fontWeight: 700,
            color: '#F8F8F2',
            letterSpacing: '-0.02em',
          }}
        >
          {script.title}
        </h1>
      </div>

      {/* 2.5D Cinematic Stage */}
      <div
        style={{
          position: 'relative',
          flex: 1,
          marginTop: 16,
          marginBottom: 16,
          border: '1px solid rgba(68, 71, 90, 0.55)',
          borderRadius: 16,
          overflow: 'hidden',
          backgroundColor: 'rgba(18, 19, 26, 0.55)',
        }}
      >
        <CameraProvider scenes={cameraScenes}>
          {storyboard.map((scene, idx) => {
            const camScene = cameraScenes[idx];
            return (
              <Sequence
                key={`${idx}-${scene.camera_action}-${scene.parallax_asset}`}
                from={camScene.from}
                durationInFrames={camScene.durationInFrames}
              >
                <SceneStage
                  scene={scene}
                  sourceUrl={sourceUrl}
                  screenshotFile={screenshotFile}
                  hasScreenshot={hasScreenshot}
                  durationInFrames={camScene.durationInFrames}
                />
              </Sequence>
            );
          })}
        </CameraProvider>
      </div>

      {/* Lower Third Kinetic Captions + Progress Footer (Screen Space) */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 22, zIndex: 10 }}>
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
            <span>CINEMATIC ENGINE 2.5D // VIBECODING</span>
            <span>SENS LABS</span>
          </div>
        </div>
      </div>
    </div>
  );
};

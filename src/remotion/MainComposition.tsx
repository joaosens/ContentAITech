import React from 'react';
import { Audio, Sequence, staticFile, useCurrentFrame, useVideoConfig } from 'remotion';
import type {
  BackgroundScene,
  CharacterPose,
  RenderPayload,
  StoryboardScene,
  VisualEvent,
  WordTiming,
} from '../types';
import { KineticCaption } from './components/KineticCaption';
import { BackgroundScenery } from './engine/BackgroundScenery';
import { CameraProvider, type CameraScene } from './engine/CameraProvider';
import { FloatingUI } from './engine/FloatingUI';
import { ParallaxContainer } from './engine/ParallaxContainer';
import { AssetLayer, ForegroundSceneOverlay } from './engine/ParallaxLayers';
import { PixelCharacter } from './engine/PixelCharacter';
import { GlitchOverlay, GlowParticles, PixelWipe } from './engine/VFX';
import './styles.css';

export type MainCompositionProps = RenderPayload & Record<string, unknown>;

const BG_CYCLE: readonly BackgroundScene[] = ['cyber_office', 'server_room', 'pixel_sky'];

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

function resolveBackgroundVariant(scene: StoryboardScene, index: number): BackgroundScene {
  if (scene.background_scene) return scene.background_scene;
  if (
    scene.parallax_asset === 'cyber_office' ||
    scene.parallax_asset === 'server_room' ||
    scene.parallax_asset === 'pixel_sky'
  ) {
    return scene.parallax_asset;
  }
  return BG_CYCLE[index % BG_CYCLE.length];
}

const SceneStage: React.FC<{
  scene: StoryboardScene;
  sceneIndex: number;
  sourceUrl: string;
  screenshotFile?: string;
  hasScreenshot: boolean;
  durationInFrames: number;
  words: WordTiming[];
  sceneFromFrame: number;
}> = ({
  scene,
  sceneIndex,
  sourceUrl,
  screenshotFile,
  hasScreenshot,
  durationInFrames,
  words,
  sceneFromFrame,
}) => {
  const localFrame = useCurrentFrame();
  const { fps } = useVideoConfig();

  const globalSec = (sceneFromFrame + localFrame) / fps;
  const isSpeaking = words.some((w) => globalSec >= w.startSec && globalSec <= w.endSec + 0.12);
  const effectivePose: CharacterPose =
    scene.character_pose ?? (isSpeaking ? 'talking' : 'idle');

  const bgVariant = resolveBackgroundVariant(scene, sceneIndex);
  const activeVfx = scene.vfx ?? (sceneIndex > 0 ? 'glitch' : 'glow_particles');

  return (
    <div
      style={{
        position: 'absolute',
        inset: 0,
        transformStyle: 'preserve-3d',
      }}
    >
      {/* Layer 1: Background (Z: -500px) */}
      <ParallaxContainer depth={-500}>
        <BackgroundScenery variant={bgVariant} />
      </ParallaxContainer>

      {/* Layer 2: Midground Desk & Monitor (Z: 0px) */}
      <ParallaxContainer depth={0}>
        <AssetLayer
          scene={scene}
          sourceUrl={sourceUrl}
          screenshotFile={screenshotFile}
          hasScreenshot={hasScreenshot}
          durationInFrames={durationInFrames}
        />
      </ParallaxContainer>

      {/* Layer 3a: Foreground Glow Particles (Z: +200px) */}
      <ParallaxContainer depth={200}>
        <GlowParticles count={18} />
      </ParallaxContainer>

      {/* Layer 3b: Foreground Pixel Character (Z: +220px) */}
      <ParallaxContainer
        depth={220}
        style={{
          alignItems: 'flex-end',
          justifyContent: 'flex-start',
          paddingLeft: 28,
          paddingBottom: 60,
        }}
      >
        <PixelCharacter isSpeaking={isSpeaking} pose={effectivePose} />
      </ParallaxContainer>

      {/* Layer 3c: Foreground FloatingUI / Prominent Icons (Z: +260px) */}
      <ParallaxContainer
        depth={260}
        style={{ alignItems: 'flex-start', paddingTop: 140 }}
      >
        <ForegroundSceneOverlay scene={scene} />
      </ParallaxContainer>

      {/* Flash Cut VFX Transitions (never dark on frame 0) */}
      {sceneIndex > 0 && activeVfx === 'glitch' ? <GlitchOverlay /> : null}
      {sceneIndex > 0 && activeVfx === 'pixel_wipe' ? <PixelWipe /> : null}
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
  const { durationInFrames, fps } = useVideoConfig();

  const storyboard: StoryboardScene[] =
    script.storyboard && script.storyboard.length > 0
      ? script.storyboard
      : [
          {
            camera_action: 'zoom_out',
            camera_target: 'center',
            '3d_text_overlay': script.title,
            parallax_asset: 'terminal_window',
            asset_content: '',
            background_scene: 'cyber_office',
            character_pose: 'talking',
            vfx: 'glow_particles',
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
      target: scene.camera_target ?? 'center',
      assetType: scene.parallax_asset,
    };
  });

  const visualEvents: VisualEvent[] = script.visual_events ?? [];
  const negativeWords = (script.highlight_words ?? [])
    .filter((hw) => hw.color.toUpperCase().startsWith('#FF'))
    .map((hw) => hw.word);

  return (
    <div className="brutalist-root">
      {hasAudio && audioFile ? <Audio src={staticFile(audioFile)} /> : null}

      {/* Full-Bleed 9:16 2.5D Stage (100% viewport, Zero Corporate Chrome) */}
      <div
        style={{
          position: 'absolute',
          inset: 0,
          width: '100%',
          height: '100%',
          overflow: 'hidden',
          backgroundColor: '#0F101A',
        }}
      >
        <CameraProvider
          scenes={cameraScenes}
          words={captionWords}
          cameraEvents={script.camera_events}
          negativeWords={negativeWords}
        >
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
                  sceneIndex={idx}
                  sourceUrl={sourceUrl}
                  screenshotFile={screenshotFile}
                  hasScreenshot={hasScreenshot}
                  durationInFrames={camScene.durationInFrames}
                  words={captionWords}
                  sceneFromFrame={camScene.from}
                />
              </Sequence>
            );
          })}

          {/* Word-triggered Visual Events */}
          {visualEvents.map((ev, idx) => {
            const word = captionWords[ev.trigger_word_index];
            if (!word) return null;
            const startFrame = Math.max(0, Math.round(word.startSec * fps));
            const durFrames = Math.min(75, Math.max(30, durationInFrames - startFrame));
            return (
              <Sequence key={`ve-${idx}`} from={startFrame} durationInFrames={durFrames}>
                <ParallaxContainer
                  depth={280}
                  style={{
                    alignItems: 'flex-start',
                    justifyContent: 'flex-end',
                    paddingTop: 180,
                    paddingRight: 44,
                  }}
                >
                  <FloatingUI
                    variant={ev.component}
                    content={ev.text || ev.asset || 'DEV HACK'}
                    highlightKeywords={allKeywords}
                  />
                </ParallaxContainer>
              </Sequence>
            );
          })}
        </CameraProvider>

        {/* Single Unified Kinetic Typography (Center-Lower Hero Band) */}
        <div
          style={{
            position: 'absolute',
            left: 0,
            right: 0,
            top: '56%',
            transform: 'translateY(-50%)',
            zIndex: 35,
            pointerEvents: 'none',
            display: 'flex',
            justifyContent: 'center',
            alignItems: 'center',
          }}
        >
          <KineticCaption
            words={captionWords}
            highlightKeywords={allKeywords}
            highlightWords={script.highlight_words}
          />
        </div>
      </div>
    </div>
  );
};

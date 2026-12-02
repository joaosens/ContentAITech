import React from 'react';
import { Composition, staticFile, type CalculateMetadataFunction } from 'remotion';
import defaultRenderData from '../../data/current_render.json';
import type { TimingsPayload } from '../types';
import { MainComposition, type MainCompositionProps } from './MainComposition';

const DEFAULT_FPS = 30;

const defaultProps = defaultRenderData as MainCompositionProps;

const calculateMetadata: CalculateMetadataFunction<MainCompositionProps> = async ({ props }) => {
  let durationSec = props.durationSec || 12;
  let words = props.words;

  if (props.hasAudio && props.timingsFile) {
    try {
      const response = await fetch(staticFile(props.timingsFile));
      if (response.ok) {
        const timings = (await response.json()) as TimingsPayload;
        if (timings.durationSec > 0) {
          durationSec = timings.durationSec;
        }
        if (Array.isArray(timings.words) && timings.words.length > 0) {
          words = timings.words;
        }
      }
    } catch {
      // Fallback para durationSec do JSON quando timings.json não estiver acessível
    }
  }

  return {
    durationInFrames: Math.max(90, Math.ceil(durationSec * DEFAULT_FPS)),
    fps: DEFAULT_FPS,
    props: {
      ...props,
      durationSec,
      words,
    },
  };
};

export const RemotionRoot: React.FC = () => {
  return (
    <Composition
      id="MainComposition"
      component={MainComposition}
      durationInFrames={Math.max(90, Math.ceil((defaultProps.durationSec || 12) * DEFAULT_FPS))}
      fps={DEFAULT_FPS}
      width={1080}
      height={1920}
      defaultProps={defaultProps}
      calculateMetadata={calculateMetadata}
    />
  );
};

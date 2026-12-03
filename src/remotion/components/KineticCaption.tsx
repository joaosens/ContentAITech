import React from 'react';
import { Sequence, interpolate, random, spring, useCurrentFrame, useVideoConfig } from 'remotion';
import type { HighlightWord, WordTiming } from '../../types';

interface KineticCaptionProps {
  words: WordTiming[];
  highlightKeywords: string[];
  highlightWords?: HighlightWord[];
}

const PAIN_WORDS = new Set([
  'erro',
  'lixo',
  'gargalo',
  'caro',
  'caros',
  'falha',
  'lento',
  'travou',
  'bug',
  'custo',
  'morreu',
  'paga',
  'pagar',
  'perde',
  'fatura',
]);

const SOLUTION_WORDS = new Set([
  'gratis',
  'open',
  'source',
  'supabase',
  'mcp',
  'skill',
  'ia',
  'local',
  'rapido',
  'vence',
  'automacao',
  'zero',
  'claude',
  'python',
]);

function normalizeWord(word: string): string {
  return word
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/^[^\w-]+|[^\w-]+$/g, '');
}

interface WordCluster {
  startFrame: number;
  durationInFrames: number;
  items: Array<{ word: string; startFrame: number; globalIdx: number }>;
}

function buildClusters(words: WordTiming[], fps: number): WordCluster[] {
  const clusters: WordCluster[] = [];
  const maxPerCluster = 4;

  for (let i = 0; i < words.length; i += maxPerCluster) {
    const slice = words.slice(i, i + maxPerCluster);
    if (slice.length === 0) continue;

    const clusterStart = Math.max(0, Math.round(slice[0].startSec * fps));
    const nextClusterWord = words[i + maxPerCluster];
    const lastWordEnd = Math.round(slice[slice.length - 1].endSec * fps);
    const clusterEnd = nextClusterWord
      ? Math.max(clusterStart + 6, Math.round(nextClusterWord.startSec * fps))
      : Math.max(clusterStart + 12, lastWordEnd + 6);

    clusters.push({
      startFrame: clusterStart,
      durationInFrames: Math.max(6, clusterEnd - clusterStart),
      items: slice.map((w, localIdx) => ({
        word: w.word,
        startFrame: Math.max(0, Math.round(w.startSec * fps) - clusterStart),
        globalIdx: i + localIdx,
      })),
    });
  }

  return clusters;
}

const BouncingCluster: React.FC<{
  cluster: WordCluster;
  keywordSet: Set<string>;
  explicitMap: Map<string, string>;
}> = ({ cluster, keywordSet, explicitMap }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  // Rapid collapse at the end of cluster lifetime so old words vanish cleanly
  const exitScale =
    frame > cluster.durationInFrames - 4
      ? interpolate(frame, [cluster.durationInFrames - 4, cluster.durationInFrames], [1, 0], {
          extrapolateLeft: 'clamp',
          extrapolateRight: 'clamp',
        })
      : 1;

  return (
    <div
      style={{
        display: 'flex',
        flexWrap: 'wrap',
        alignItems: 'center',
        justifyContent: 'center',
        gap: '10px 18px',
        padding: '0 36px',
        transform: `scale(${exitScale.toFixed(3)})`,
        opacity: exitScale,
      }}
    >
      {cluster.items.map((item) => {
        if (frame < item.startFrame) return null;

        const localFrame = frame - item.startFrame;
        const bounce = spring({
          frame: localFrame,
          fps,
          config: { damping: 8, stiffness: 240, mass: 0.55 },
        });
        // Elastic 150% overshoot peak before settling at 100%
        const overshootScale =
          localFrame < 6
            ? interpolate(bounce, [0, 0.7, 1], [0.4, 1.5, 1.0], {
                extrapolateLeft: 'clamp',
                extrapolateRight: 'clamp',
              })
            : bounce;

        const angleDeg = (random(`cap-rot-${item.globalIdx}`) - 0.5) * 4; // -2deg to +2deg
        const offsetY = (random(`cap-y-${item.globalIdx}`) - 0.5) * 24; // -12px to +12px

        const normalized = normalizeWord(item.word);
        const explicitColor = explicitMap.get(normalized);

        let color = '#F8F8F2';
        let borderColor = '#44475A';
        let bgColor = 'rgba(18, 19, 28, 0.88)';
        let glow = '0 8px 24px rgba(0, 0, 0, 0.55)';

        if (explicitColor) {
          color = explicitColor;
          borderColor = explicitColor;
          glow = `0 0 24px ${explicitColor}77`;
        } else if (PAIN_WORDS.has(normalized)) {
          color = item.globalIdx % 2 === 0 ? '#FF5555' : '#FF8800';
          borderColor = color;
          bgColor = 'rgba(255, 68, 68, 0.16)';
          glow = `0 0 26px ${color}88`;
        } else if (
          SOLUTION_WORDS.has(normalized) ||
          keywordSet.has(normalized) ||
          Array.from(keywordSet).some((kw) => kw.length > 3 && normalized.includes(kw))
        ) {
          color = item.globalIdx % 2 === 0 ? '#50FA7B' : '#22D3EE';
          borderColor = color;
          bgColor = 'rgba(34, 211, 238, 0.15)';
          glow = `0 0 26px ${color}88`;
        }

        const isImpact = color !== '#F8F8F2';

        return (
          <span
            key={item.globalIdx}
            style={{
              display: 'inline-block',
              fontSize: isImpact ? 60 : 50,
              fontWeight: 700,
              letterSpacing: '-0.02em',
              padding: '8px 20px',
              borderRadius: 12,
              color,
              backgroundColor: bgColor,
              border: `2px solid ${borderColor}`,
              boxShadow: glow,
              transform: `translateY(${offsetY.toFixed(1)}px) rotate(${angleDeg.toFixed(2)}deg) scale(${overshootScale.toFixed(3)})`,
            }}
          >
            {item.word}
          </span>
        );
      })}
    </div>
  );
};

export const KineticCaption: React.FC<KineticCaptionProps> = ({
  words,
  highlightKeywords,
  highlightWords = [],
}) => {
  const { fps } = useVideoConfig();
  const keywordSet = new Set(highlightKeywords.map(normalizeWord).filter(Boolean));
  const explicitMap = new Map<string, string>();
  for (const hw of highlightWords) {
    const key = normalizeWord(hw.word);
    if (key && hw.color) {
      explicitMap.set(key, hw.color);
    }
  }

  const clusters = buildClusters(words, fps);

  return (
    <div
      style={{
        position: 'relative',
        width: '100%',
        height: 170,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      {clusters.map((cluster, idx) => (
        <Sequence
          key={idx}
          from={cluster.startFrame}
          durationInFrames={cluster.durationInFrames}
        >
          <BouncingCluster
            cluster={cluster}
            keywordSet={keywordSet}
            explicitMap={explicitMap}
          />
        </Sequence>
      ))}
    </div>
  );
};

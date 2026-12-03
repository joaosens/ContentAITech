import React from 'react';
import { interpolate, spring, useCurrentFrame, useVideoConfig } from 'remotion';

interface FloatingUIProps {
  variant: 'floating_ui_chat' | 'ui_notification' | 'floating_icon';
  content: string;
  highlightKeywords?: string[];
}

const ICON_BADGES: Record<string, { label: string; color: string }> = {
  claude_logo: { label: 'CLAUDE', color: '#FFB86C' },
  supabase: { label: 'SUPABASE', color: '#50FA7B' },
  github: { label: 'GITHUB', color: '#BD93F9' },
  mcp: { label: 'MCP', color: '#22D3EE' },
  python: { label: 'PYTHON', color: '#F1FA8C' },
  openai: { label: 'OPENAI', color: '#50FA7B' },
  cursor: { label: 'CURSOR', color: '#22D3EE' },
  docker: { label: 'DOCKER', color: '#22D3EE' },
};

export const FloatingUI: React.FC<FloatingUIProps> = ({
  variant,
  content,
  highlightKeywords = [],
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  const enter = spring({
    frame,
    fps,
    config: { damping: 12, stiffness: 160, mass: 0.7 },
  });

  const scale = interpolate(enter, [0, 1], [0.65, 1]);
  const opacity = interpolate(frame, [0, 6], [0, 1], {
    extrapolateLeft: 'clamp',
    extrapolateRight: 'clamp',
  });

  const rotX = Math.sin(frame / 22) * 5;
  const rotY = Math.cos(frame / 26) * 7;

  if (variant === 'ui_notification') {
    return (
      <div
        style={{
          opacity,
          transform: `scale(${scale.toFixed(3)}) rotateX(${rotX.toFixed(1)}deg) rotateY(${rotY.toFixed(1)}deg)`,
          backgroundColor: 'rgba(18, 19, 28, 0.94)',
          border: '3px solid #50FA7B',
          borderRadius: 999,
          padding: '18px 34px',
          display: 'flex',
          alignItems: 'center',
          gap: 16,
          boxShadow: '0 20px 50px rgba(0, 0, 0, 0.65), 0 0 28px rgba(80, 250, 123, 0.45)',
        }}
      >
        <span
          style={{
            width: 16,
            height: 16,
            borderRadius: '50%',
            backgroundColor: '#50FA7B',
            boxShadow: '0 0 12px #50FA7B',
          }}
        />
        <span style={{ fontSize: 30, fontWeight: 700, color: '#F8F8F2' }}>
          {content || 'NOVO RECURSO ATIVO'}
        </span>
      </div>
    );
  }

  if (variant === 'floating_icon') {
    const key = content.trim().toLowerCase();
    const badge = ICON_BADGES[key] ?? {
      label: (content || 'OPEN SOURCE').toUpperCase().slice(0, 16),
      color: '#22D3EE',
    };

    return (
      <div
        style={{
          opacity,
          transform: `scale(${scale.toFixed(3)}) rotateX(${rotX.toFixed(1)}deg) rotateY(${rotY.toFixed(1)}deg)`,
          backgroundColor: 'rgba(24, 24, 34, 0.94)',
          border: `3px solid ${badge.color}`,
          borderRadius: 22,
          padding: '28px 40px',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          gap: 12,
          boxShadow: `0 24px 60px rgba(0,0,0,0.7), 0 0 36px ${badge.color}55`,
        }}
      >
        <div
          style={{
            width: 68,
            height: 68,
            borderRadius: 16,
            border: `3px solid ${badge.color}`,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            fontSize: 30,
            fontWeight: 700,
            color: badge.color,
          }}
        >
          {'</>'}
        </div>
        <span style={{ fontSize: 28, fontWeight: 700, color: '#F8F8F2', letterSpacing: '0.06em' }}>
          {badge.label}
        </span>
      </div>
    );
  }

  // 'floating_ui_chat'
  return (
    <div
      style={{
        opacity,
        width: 640,
        transform: `scale(${scale.toFixed(3)}) rotateX(${rotX.toFixed(1)}deg) rotateY(${rotY.toFixed(1)}deg)`,
        backgroundColor: 'rgba(30, 32, 43, 0.96)',
        border: '2px solid #22D3EE',
        borderRadius: 18,
        padding: '24px 28px',
        boxShadow: '0 24px 60px rgba(0,0,0,0.7), 0 0 30px rgba(34, 211, 238, 0.25)',
      }}
    >
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          marginBottom: 14,
          fontSize: 18,
          fontWeight: 700,
          color: '#22D3EE',
        }}
      >
        <span>AI_AGENT // STREAM</span>
        <span>LIVE</span>
      </div>
      <div style={{ fontSize: 28, lineHeight: 1.45, color: '#F8F8F2', fontWeight: 600 }}>
        {content || highlightKeywords.join(' · ') || 'Automação pronta em segundos.'}
      </div>
    </div>
  );
};

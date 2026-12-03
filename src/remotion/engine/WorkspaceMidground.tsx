import React from 'react';
import { useCurrentFrame } from 'remotion';

interface WorkspaceMidgroundProps {
  children?: React.ReactNode;
}

export const WorkspaceMidground: React.FC<WorkspaceMidgroundProps> = ({ children }) => {
  const frame = useCurrentFrame();
  const lampPulse = 0.75 + Math.sin(frame / 20) * 0.2;

  return (
    <div
      style={{
        position: 'relative',
        width: 980,
        height: 1120,
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'flex-end',
        transformStyle: 'preserve-3d',
      }}
    >
      {/* Practical Desk Lamp Glow (Right Side) */}
      <div
        style={{
          position: 'absolute',
          right: -10,
          bottom: 240,
          width: 140,
          height: 220,
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
        }}
      >
        <div
          style={{
            width: 84,
            height: 44,
            backgroundColor: '#282A36',
            border: '3px solid #6272A4',
            borderRadius: '18px 18px 4px 4px',
            boxShadow: `0 22px 65px rgba(255, 184, 108, ${lampPulse})`,
          }}
        />
        <div style={{ width: 10, height: 150, backgroundColor: '#44475A' }} />
        <div
          style={{
            width: 72,
            height: 14,
            backgroundColor: '#282A36',
            border: '2px solid #6272A4',
            borderRadius: 4,
          }}
        />
      </div>

      {/* Main Monitor Frame */}
      <div
        style={{
          width: 860,
          padding: 14,
          backgroundColor: '#1E202B',
          border: '3px solid #44475A',
          borderRadius: 18,
          boxShadow:
            '0 30px 80px rgba(0, 0, 0, 0.75), 0 0 42px rgba(34, 211, 238, 0.16)',
          marginBottom: 8,
        }}
      >
        <div style={{ width: '100%', overflow: 'hidden', borderRadius: 10 }}>{children}</div>
      </div>

      {/* Monitor Stand */}
      <div style={{ width: 70, height: 48, backgroundColor: '#2D3042', border: '2px solid #44475A' }} />
      <div
        style={{
          width: 240,
          height: 16,
          backgroundColor: '#282A36',
          border: '2px solid #44475A',
          borderRadius: 6,
        }}
      />

      {/* Desk Surface */}
      <div
        style={{
          width: 1180,
          height: 150,
          marginTop: -4,
          background: 'linear-gradient(180deg, #252736 0%, #151620 100%)',
          borderTop: '4px solid #44475A',
          boxShadow: '0 -10px 40px rgba(80, 250, 123, 0.12)',
        }}
      />
    </div>
  );
};

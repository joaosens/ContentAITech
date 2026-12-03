import React from 'react';
import { random, useCurrentFrame } from 'remotion';
import type { BackgroundScene } from '../../types';

interface BackgroundSceneryProps {
  variant: BackgroundScene;
}

const BOOK_COLORS = ['#FF79C6', '#50FA7B', '#BD93F9', '#22D3EE', '#FFB86C'] as const;

export const BackgroundScenery: React.FC<BackgroundSceneryProps> = ({ variant }) => {
  const frame = useCurrentFrame();

  if (variant === 'server_room') {
    const scrollPx = (frame * 2.5) % 80;
    return (
      <div
        style={{
          position: 'relative',
          width: 1400,
          height: 1800,
          background: 'radial-gradient(circle at 50% 35%, #1E1B4B 0%, #0F101A 70%)',
          overflow: 'hidden',
          transformStyle: 'preserve-3d',
        }}
      >
        {/* Left & Right Low-Poly Server Racks */}
        {[-1, 1].map((side) => (
          <div
            key={side}
            style={{
              position: 'absolute',
              top: 180,
              left: side === -1 ? 60 : undefined,
              right: side === 1 ? 60 : undefined,
              width: 240,
              height: 1120,
              backgroundColor: '#161824',
              border: '3px solid #2D3250',
              borderRadius: 10,
              padding: 18,
              display: 'flex',
              flexDirection: 'column',
              gap: 16,
              boxShadow: '0 0 40px rgba(34, 211, 238, 0.16)',
            }}
          >
            {Array.from({ length: 12 }).map((_, unitIdx) => {
              const blink = Math.floor((frame + unitIdx * 7 + (side === 1 ? 11 : 0)) / 12) % 3;
              const ledColor =
                blink === 0 ? '#50FA7B' : blink === 1 ? '#22D3EE' : '#FF79C6';
              return (
                <div
                  key={unitIdx}
                  style={{
                    height: 68,
                    backgroundColor: '#0E1019',
                    border: '2px solid #2A2E45',
                    borderRadius: 6,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    padding: '0 16px',
                  }}
                >
                  <div style={{ width: 96, height: 10, backgroundColor: '#252940', borderRadius: 4 }} />
                  <div style={{ display: 'flex', gap: 8 }}>
                    <span
                      style={{
                        width: 10,
                        height: 10,
                        borderRadius: '50%',
                        backgroundColor: ledColor,
                        boxShadow: `0 0 10px ${ledColor}`,
                      }}
                    />
                    <span
                      style={{
                        width: 10,
                        height: 10,
                        borderRadius: '50%',
                        backgroundColor: '#BD93F9',
                        opacity: 0.65,
                      }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        ))}

        {/* Perspective Neon Grid Floor */}
        <div
          style={{
            position: 'absolute',
            left: -500,
            top: 620,
            width: 2400,
            height: 1600,
            transform: 'rotateX(72deg)',
            backgroundImage: [
              'linear-gradient(to right, rgba(34, 211, 238, 0.25) 2px, transparent 2px)',
              'linear-gradient(to bottom, rgba(80, 250, 123, 0.18) 2px, transparent 2px)',
            ].join(', '),
            backgroundSize: '80px 80px',
            backgroundPosition: `0px ${scrollPx}px`,
          }}
        />
      </div>
    );
  }

  if (variant === 'pixel_sky') {
    const cloudShift = (frame * 0.8) % 1400;
    return (
      <div
        style={{
          position: 'relative',
          width: 1400,
          height: 1800,
          background: 'linear-gradient(180deg, #0B1026 0%, #1F1646 52%, #2B194E 100%)',
          overflow: 'hidden',
        }}
      >
        {/* Pixel Moon */}
        <div
          style={{
            position: 'absolute',
            top: 150,
            right: 220,
            width: 150,
            height: 150,
            backgroundColor: '#F1FA8C',
            boxShadow: '0 0 60px rgba(241, 250, 140, 0.45)',
            borderRadius: 16,
          }}
        />

        {/* Twinkling Pixel Stars */}
        {Array.from({ length: 24 }).map((_, i) => {
          const x = random(`sky-x-${i}`) * 1340;
          const y = random(`sky-y-${i}`) * 850;
          const twinkle = 0.35 + Math.abs(Math.sin((frame + i * 13) / 18)) * 0.65;
          return (
            <div
              key={i}
              style={{
                position: 'absolute',
                left: x,
                top: y,
                width: 8,
                height: 8,
                backgroundColor: i % 3 === 0 ? '#22D3EE' : '#F8F8F2',
                opacity: twinkle,
              }}
            />
          );
        })}

        {/* Drifting Pixel Clouds */}
        {[0, 1, 2].map((idx) => (
          <div
            key={idx}
            style={{
              position: 'absolute',
              top: 260 + idx * 140,
              left: ((idx * 420 + cloudShift) % 1500) - 200,
              width: 240,
              height: 44,
              backgroundColor: 'rgba(189, 147, 249, 0.22)',
              boxShadow: '36px -24px 0 rgba(189, 147, 249, 0.22)',
            }}
          />
        ))}

        {/* Distant Dark City Skyline */}
        <div
          style={{
            position: 'absolute',
            bottom: 0,
            left: 0,
            right: 0,
            height: 540,
            display: 'flex',
            alignItems: 'flex-end',
            gap: 10,
            padding: '0 20px',
          }}
        >
          {Array.from({ length: 16 }).map((_, i) => {
            const h = 180 + Math.round(random(`city-h-${i}`) * 320);
            return (
              <div
                key={i}
                style={{
                  flex: 1,
                  height: h,
                  backgroundColor: '#121324',
                  borderTop: '4px solid #44475A',
                  display: 'grid',
                  gridTemplateColumns: 'repeat(3, 1fr)',
                  gap: 8,
                  padding: 12,
                  alignContent: 'start',
                }}
              >
                {Array.from({ length: 6 }).map((_, w) => (
                  <div
                    key={w}
                    style={{
                      height: 14,
                      backgroundColor:
                        random(`win-${i}-${w}`) > 0.45 ? 'rgba(80, 250, 123, 0.45)' : '#1B1D36',
                    }}
                  />
                ))}
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  // Default: 'cyber_office'
  return (
    <div
      style={{
        position: 'relative',
        width: 1400,
        height: 1800,
        background: 'linear-gradient(180deg, #141522 0%, #1C1D2E 58%, #12121A 100%)',
        overflow: 'hidden',
      }}
    >
      {/* Night Window with Cyber Skyline */}
      <div
        style={{
          position: 'absolute',
          top: 170,
          left: '50%',
          transform: 'translateX(-50%)',
          width: 720,
          height: 520,
          background: 'linear-gradient(180deg, #0D122B 0%, #241744 100%)',
          border: '10px solid #2A2D42',
          boxShadow: '0 0 80px rgba(34, 211, 238, 0.22)',
          overflow: 'hidden',
        }}
      >
        {Array.from({ length: 14 }).map((_, i) => (
          <div
            key={i}
            style={{
              position: 'absolute',
              left: random(`off-star-x-${i}`) * 690,
              top: random(`off-star-y-${i}`) * 240,
              width: 6,
              height: 6,
              backgroundColor: '#22D3EE',
              opacity: 0.45 + Math.abs(Math.sin((frame + i * 9) / 20)) * 0.55,
            }}
          />
        ))}
        {/* Window Crossbars */}
        <div
          style={{
            position: 'absolute',
            top: 0,
            bottom: 0,
            left: '50%',
            width: 8,
            backgroundColor: '#2A2D42',
          }}
        />
        <div
          style={{
            position: 'absolute',
            left: 0,
            right: 0,
            top: '55%',
            height: 8,
            backgroundColor: '#2A2D42',
          }}
        />
      </div>

      {/* Pixel Bookshelf on Left Wall */}
      <div
        style={{
          position: 'absolute',
          top: 230,
          left: 80,
          width: 210,
          height: 460,
          backgroundColor: '#1A1C2B',
          border: '6px solid #30344D',
          padding: 16,
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
        }}
      >
        {[0, 1, 2].map((shelf) => (
          <div
            key={shelf}
            style={{
              display: 'flex',
              alignItems: 'flex-end',
              gap: 8,
              borderBottom: '8px solid #30344D',
              paddingBottom: 6,
              height: 110,
            }}
          >
            {Array.from({ length: 5 }).map((_, b) => (
              <div
                key={b}
                style={{
                  width: 24,
                  height: 54 + ((shelf * 17 + b * 13) % 36),
                  backgroundColor: BOOK_COLORS[(shelf + b) % BOOK_COLORS.length],
                  opacity: 0.78,
                }}
              />
            ))}
          </div>
        ))}
      </div>
    </div>
  );
};

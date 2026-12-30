import React from 'react';
import { AbsoluteFill } from 'remotion';
import { SceneSetting } from '../types/project';

interface VectorBackdropProps {
  setting?: SceneSetting;
}

const PALETTES: Record<
  SceneSetting,
  {
    skyTop: string;
    skyMid: string;
    skyBot: string;
    sunColor: string;
    silhouette: string;
    ground: string;
  }
> = {
  'city-dusk': {
    skyTop: '#242A3E',
    skyMid: '#4A5168',
    skyBot: '#9B7C6B',
    sunColor: 'rgba(235, 206, 130, 0.45)',
    silhouette: 'rgba(60, 66, 82, 0.42)',
    ground: '#7B6F5C',
  },
  'city-day': {
    skyTop: '#4A89B8',
    skyMid: '#7BB3D8',
    skyBot: '#C9DFEC',
    sunColor: 'rgba(255, 240, 175, 0.7)',
    silhouette: 'rgba(85, 115, 145, 0.35)',
    ground: '#8C8474',
  },
  night: {
    skyTop: '#0F1424',
    skyMid: '#1C2541',
    skyBot: '#3A4366',
    sunColor: 'rgba(240, 242, 255, 0.6)',
    silhouette: 'rgba(15, 20, 35, 0.6)',
    ground: '#3E424D',
  },
  'indoor-warm': {
    skyTop: '#4D3B32',
    skyMid: '#7D604E',
    skyBot: '#B48E72',
    sunColor: 'rgba(255, 218, 150, 0.35)',
    silhouette: 'rgba(65, 45, 35, 0.3)',
    ground: '#6E5544',
  },
  park: {
    skyTop: '#3E6B7E',
    skyMid: '#6E9EA8',
    skyBot: '#B9CBB4',
    sunColor: 'rgba(255, 232, 160, 0.6)',
    silhouette: 'rgba(55, 85, 65, 0.38)',
    ground: '#687C58',
  },
};

export const VectorBackdrop: React.FC<VectorBackdropProps> = ({
  setting = 'city-dusk',
}) => {
  const p = PALETTES[setting];

  return (
    <AbsoluteFill>
      {/* Sky gradient */}
      <AbsoluteFill
        style={{
          background: `linear-gradient(180deg, ${p.skyTop} 0%, ${p.skyMid} 48%, ${p.skyBot} 76%, ${p.ground} 76%)`,
        }}
      />

      {/* Soft sun/moon & city silhouettes */}
      <svg
        width="1080"
        height="1920"
        viewBox="0 0 1080 1920"
        style={{ position: 'absolute', inset: 0 }}
      >
        {/* Sun / Moon */}
        <circle cx="760" cy="1120" r="110" fill={p.sunColor} />

        {/* Distant building silhouettes */}
        <rect x="60" y="900" width="160" height="560" fill={p.silhouette} />
        <rect x="260" y="820" width="190" height="640" fill={p.silhouette} />
        <rect x="500" y="980" width="150" height="480" fill={p.silhouette} />
        <rect x="680" y="1040" width="170" height="420" fill={p.silhouette} />
        <rect x="880" y="880" width="150" height="580" fill={p.silhouette} />

        {/* Ground horizon line */}
        <rect x="0" y="1456" width="1080" height="464" fill={p.ground} />
        <line
          x1="0"
          y1="1456"
          x2="1080"
          y2="1456"
          stroke="#1E1B18"
          strokeWidth="4"
        />
      </svg>

      {/* Atmospheric warm vignette */}
      <AbsoluteFill
        style={{
          background:
            'radial-gradient(circle at 50% 45%, rgba(0,0,0,0) 45%, rgba(0,0,0,0.52) 100%)',
          pointerEvents: 'none',
        }}
      />
    </AbsoluteFill>
  );
};

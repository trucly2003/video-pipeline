import React from 'react';
import { AbsoluteFill, Composition } from 'remotion';
import { CharacterAppearance, TimelineData } from '../types/project';
import { CartoonCharacter } from './CartoonCharacter';
import { VectorBackdrop } from './VectorBackdrop';
import { VideoComposition, VideoCompositionProps } from './VideoComposition';

const defaultTimeline: TimelineData = {
  projectId: 'demo',
  title: 'Mười hai năm cơm nguội',
  fps: 30,
  width: 1080,
  height: 1920,
  totalDurationMs: 3600,
  scenes: [
    {
      id: 'scene-01',
      title: 'Intro',
      narration: 'Chồng tôi làm thợ hồ được 12 năm.',
      audioPath: 'demo-voice.mp3',
      startMs: 0,
      durationMs: 3600,
      emotion: 'neutral',
      cameraMotion: 'zoom-in',
      setting: 'city-dusk',
      appearance: {
        skinColor: '#D9A077',
        hairColor: '#2B2623',
        hairStyle: 'short',
        shirtColor: '#5B8DB8',
        pantsColor: '#323B4C',
        hat: 'hardhat',
        hatColor: '#E6C235',
        stubble: true,
      },
      words: [
        { word: 'Chồng', startMs: 0, endMs: 400 },
        { word: 'tôi', startMs: 400, endMs: 700 },
        { word: 'làm', startMs: 700, endMs: 1000 },
        { word: 'thợ', startMs: 1000, endMs: 1300 },
        { word: 'hồ', startMs: 1300, endMs: 1600 },
        { word: 'được', startMs: 1600, endMs: 2000 },
        { word: '12', startMs: 2000, endMs: 2400 },
        { word: 'năm.', startMs: 2400, endMs: 3000 },
      ],
    },
  ],
};

export const CharacterPreview: React.FC<{
  name: string;
  appearance?: CharacterAppearance;
}> = ({ name, appearance }) => {
  return (
    <AbsoluteFill>
      <VectorBackdrop setting="city-dusk" />
      <div
        style={{
          position: 'absolute',
          top: 90,
          left: 0,
          right: 0,
          textAlign: 'center',
          fontFamily: 'Georgia, "Times New Roman", serif',
          fontSize: 56,
          fontWeight: 700,
          color: '#FFFDF5',
          textShadow: '0 4px 12px rgba(0,0,0,0.85), -2px -2px 0 #1A1715, 2px -2px 0 #1A1715, -2px 2px 0 #1A1715, 2px 2px 0 #1A1715',
        }}
      >
        {name}
      </div>
      <div
        style={{
          position: 'absolute',
          inset: 0,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          paddingTop: 120,
        }}
      >
        <CartoonCharacter
          emotion="happy"
          isSpeaking={false}
          appearance={appearance}
          scale={1.7}
        />
      </div>
    </AbsoluteFill>
  );
};

export const RemotionRoot: React.FC = () => {
  return (
    <>
      <Composition
        id="TikTokCartoon"
        component={VideoComposition as unknown as React.FC<Record<string, unknown>>}
        durationInFrames={180}
        fps={30}
        width={1080}
        height={1920}
        defaultProps={{ timeline: defaultTimeline }}
        calculateMetadata={({ props }) => {
          const { timeline } = props as unknown as VideoCompositionProps;
          const fps = timeline.fps || 30;
          const durationInFrames = Math.max(
            30,
            Math.ceil((timeline.totalDurationMs / 1000) * fps)
          );
          return {
            durationInFrames,
            fps,
            width: timeline.width || 1080,
            height: timeline.height || 1920,
          };
        }}
      />
      <Composition
        id="CharacterPreview"
        component={CharacterPreview as unknown as React.FC<Record<string, unknown>>}
        durationInFrames={1}
        fps={30}
        width={1080}
        height={1080}
        defaultProps={{ name: 'Nhân vật' }}
      />
    </>
  );
};

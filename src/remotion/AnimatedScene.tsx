import React from 'react';
import {
  AbsoluteFill,
  Img,
  interpolate,
  staticFile,
  useCurrentFrame,
  useVideoConfig,
} from 'remotion';
import { TimelineScene } from '../types/project';
import { CartoonCharacter } from './CartoonCharacter';
import { Subtitles } from './Subtitles';
import { VectorBackdrop } from './VectorBackdrop';

interface AnimatedSceneProps {
  scene: TimelineScene;
  durationInFrames: number;
  projectTitle?: string;
}

export const AnimatedScene: React.FC<AnimatedSceneProps> = ({
  scene,
  durationInFrames,
  projectTitle,
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const currentMs = (frame / fps) * 1000;

  // Check if character is actively speaking at this frame (Level B lip-sync)
  const isSpeaking = scene.words.some(
    (w) => currentMs >= w.startMs && currentMs <= w.endMs
  );

  // Camera motion (Ken Burns)
  let camScale = 1.02;
  let camX = 0;
  if (scene.cameraMotion === 'zoom-in') {
    camScale = interpolate(frame, [0, durationInFrames], [1.0, 1.08], {
      extrapolateRight: 'clamp',
    });
  } else if (scene.cameraMotion === 'zoom-out') {
    camScale = interpolate(frame, [0, durationInFrames], [1.08, 1.0], {
      extrapolateRight: 'clamp',
    });
  } else if (scene.cameraMotion === 'pan-left') {
    camX = interpolate(frame, [0, durationInFrames], [18, -18], {
      extrapolateRight: 'clamp',
    });
  } else if (scene.cameraMotion === 'pan-right') {
    camX = interpolate(frame, [0, durationInFrames], [-18, 18], {
      extrapolateRight: 'clamp',
    });
  }

  // Smooth fade in / out at scene boundaries
  const opacity = interpolate(
    frame,
    [0, 6, Math.max(7, durationInFrames - 6), durationInFrames],
    [0.25, 1, 1, 0.25],
    { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' }
  );

  const hasCustomImage = Boolean(scene.imagePath && !scene.imagePath.endsWith('.vector.png'));

  return (
    <AbsoluteFill style={{ opacity, overflow: 'hidden' }}>
      <AbsoluteFill
        style={{
          transform: `translateX(${camX}px) scale(${camScale})`,
          transformOrigin: 'center center',
        }}
      >
        {hasCustomImage && scene.imagePath ? (
          <Img
            src={staticFile(scene.imagePath)}
            style={{ width: '100%', height: '100%', objectFit: 'cover' }}
          />
        ) : (
          <>
            <VectorBackdrop setting={scene.setting ?? 'city-dusk'} />
            {/* Character standing on the ground horizon */}
            <div
              style={{
                position: 'absolute',
                left: 0,
                right: 0,
                top: 760,
                display: 'flex',
                justifyContent: 'center',
              }}
            >
              <CartoonCharacter
                emotion={scene.emotion}
                isSpeaking={isSpeaking}
                appearance={scene.appearance}
                scale={2.05}
              />
            </div>
          </>
        )}
      </AbsoluteFill>

      {/* Top story title (matching reference style) */}
      {projectTitle ? (
        <div
          style={{
            position: 'absolute',
            top: 130,
            left: 48,
            right: 48,
            textAlign: 'center',
            fontFamily: 'Georgia, "Times New Roman", serif',
            fontSize: 66,
            fontWeight: 700,
            color: '#FFFDF5',
            textShadow:
              '0 4px 14px rgba(0,0,0,0.85), -3px -3px 0 #1A1715, 3px -3px 0 #1A1715, -3px 3px 0 #1A1715, 3px 3px 0 #1A1715',
            lineHeight: 1.2,
          }}
        >
          {projectTitle}
        </div>
      ) : null}

      <Subtitles words={scene.words} currentMs={currentMs} />
    </AbsoluteFill>
  );
};

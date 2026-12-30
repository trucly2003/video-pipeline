import React from 'react';
import { AbsoluteFill, Audio, Sequence, staticFile, useVideoConfig } from 'remotion';
import { TimelineData } from '../types/project';
import { AnimatedScene } from './AnimatedScene';

export type VideoCompositionProps = {
  timeline: TimelineData;
};

export const VideoComposition: React.FC<VideoCompositionProps> = ({
  timeline,
}) => {
  const { fps } = useVideoConfig();

  return (
    <AbsoluteFill style={{ backgroundColor: '#121212' }}>
      {timeline.bgmPath ? (
        <Audio src={staticFile(timeline.bgmPath)} volume={0.14} loop />
      ) : null}

      {timeline.scenes.map((scene) => {
        const fromFrame = Math.round((scene.startMs / 1000) * fps);
        const durationInFrames = Math.max(
          1,
          Math.round((scene.durationMs / 1000) * fps)
        );

        return (
          <Sequence
            key={scene.id}
            from={fromFrame}
            durationInFrames={durationInFrames}
          >
            <AnimatedScene
              scene={scene}
              durationInFrames={durationInFrames}
              projectTitle={timeline.title}
            />
            {scene.audioPath ? (
              <Audio src={staticFile(scene.audioPath)} volume={1} />
            ) : null}
            {scene.sfxPath ? (
              <Audio src={staticFile(scene.sfxPath)} volume={0.55} />
            ) : null}
          </Sequence>
        );
      })}
    </AbsoluteFill>
  );
};

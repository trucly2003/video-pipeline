import React, { useMemo } from 'react';
import { WordTimestamp } from '../types/project';

interface SubtitlesProps {
  words: WordTimestamp[];
  currentMs: number;
}

const WORDS_PER_CHUNK = 7;

export const Subtitles: React.FC<SubtitlesProps> = ({ words, currentMs }) => {
  const chunks = useMemo(() => {
    const result: WordTimestamp[][] = [];
    for (let i = 0; i < words.length; i += WORDS_PER_CHUNK) {
      result.push(words.slice(i, i + WORDS_PER_CHUNK));
    }
    return result;
  }, [words]);

  const activeChunk = chunks.find((chunk) => {
    if (chunk.length === 0) return false;
    const start = chunk[0].startMs;
    const end = chunk[chunk.length - 1].endMs + 300;
    return currentMs >= start && currentMs <= end;
  });

  if (!activeChunk) return null;

  return (
    <div
      style={{
        position: 'absolute',
        bottom: 185,
        left: 64,
        right: 64,
        display: 'flex',
        flexWrap: 'wrap',
        justifyContent: 'center',
        alignItems: 'center',
        gap: '8px 14px',
        textAlign: 'center',
      }}
    >
      {activeChunk.map((w, idx) => {
        const isActive = currentMs >= w.startMs && currentMs <= w.endMs;
        return (
          <span
            key={`${w.word}-${idx}`}
            style={{
              fontFamily:
                'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif',
              fontSize: 54,
              fontWeight: 800,
              color: isActive ? '#FFE66D' : '#FFFFFF',
              textShadow:
                '0 4px 10px rgba(0,0,0,0.95), -3px -3px 0 #141210, 3px -3px 0 #141210, -3px 3px 0 #141210, 3px 3px 0 #141210',
              lineHeight: 1.28,
            }}
          >
            {w.word}
          </span>
        );
      })}
    </div>
  );
};

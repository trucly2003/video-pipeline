import React from 'react';
import { useCurrentFrame, useVideoConfig } from 'remotion';
import { CharacterAppearance, CharacterEmotion } from '../types/project';

interface CartoonCharacterProps {
  emotion: CharacterEmotion;
  isSpeaking: boolean;
  appearance?: CharacterAppearance;
  scale?: number;
}

const OUTLINE = '#1E1B18';

export const CartoonCharacter: React.FC<CartoonCharacterProps> = ({
  emotion,
  isSpeaking,
  appearance,
  scale = 1,
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  const skin = appearance?.skinColor ?? '#D9A077';
  const hair = appearance?.hairColor ?? '#2B2623';
  const hairStyle = appearance?.hairStyle ?? 'short';
  const shirt = appearance?.shirtColor ?? '#5B8DB8';
  const pants = appearance?.pantsColor ?? '#323B4C';
  const hat = appearance?.hat ?? 'none';
  const hatColor = appearance?.hatColor ?? '#E6C235';
  const stubble = appearance?.stubble ?? false;

  // Natural blinking every ~3.5 seconds (starts open at frame 0)
  const blinkCycle = frame % Math.round(fps * 3.5);
  const isBlinking = blinkCycle >= 45 && blinkCycle <= 48;

  // Level B lip-sync mouth oscillation when speaking
  const mouthPhase = isSpeaking ? Math.abs(Math.sin(frame * 0.65)) : 0;
  const mouthHeight = isSpeaking ? 3 + mouthPhase * 9 : 2;

  // Subtle breathing & talking head/arm motion
  const breatheY = Math.sin(frame * 0.08) * 3;
  const talkNod = isSpeaking ? Math.sin(frame * 0.45) * 2.5 : 0;
  const armWave = isSpeaking ? Math.sin(frame * 0.25) * 6 : Math.sin(frame * 0.06) * 2;

  // Eyebrow tilt based on emotion
  const browOffsetY =
    emotion === 'sad' || emotion === 'thinking'
      ? -2
      : emotion === 'surprised' || emotion === 'excited'
        ? -5
        : 0;
  const browTilt = emotion === 'sad' ? -8 : emotion === 'happy' ? 4 : 0;

  return (
    <svg
      width={360 * scale}
      height={540 * scale}
      viewBox="0 0 240 360"
      style={{ overflow: 'visible' }}
    >
      {/* Ground Shadow */}
      <ellipse cx="120" cy="342" rx="46" ry="9" fill="rgba(0,0,0,0.28)" />

      {/* Legs */}
      <g>
        {/* Back leg */}
        <path
          d="M100 225 L94 328 L108 328 L114 225 Z"
          fill={pants}
          stroke={OUTLINE}
          strokeWidth="3.5"
          strokeLinejoin="round"
        />
        {/* Front leg */}
        <path
          d="M122 225 L126 328 L142 328 L138 225 Z"
          fill={pants}
          stroke={OUTLINE}
          strokeWidth="3.5"
          strokeLinejoin="round"
        />
        {/* Shoes */}
        <ellipse
          cx="98"
          cy="332"
          rx="16"
          ry="8"
          fill="#A9744F"
          stroke={OUTLINE}
          strokeWidth="3.5"
        />
        <ellipse
          cx="134"
          cy="332"
          rx="16"
          ry="8"
          fill="#B9825A"
          stroke={OUTLINE}
          strokeWidth="3.5"
        />
      </g>

      {/* Torso */}
      <g transform={`translate(0, ${breatheY})`}>
        {/* Back arm */}
        <g transform={`rotate(${-armWave * 0.5}, 95, 145)`}>
          <rect
            x="78"
            y="142"
            width="18"
            height="62"
            rx="9"
            fill={shirt}
            stroke={OUTLINE}
            strokeWidth="3.5"
          />
          <circle
            cx="87"
            cy="208"
            r="9"
            fill={skin}
            stroke={OUTLINE}
            strokeWidth="3.5"
          />
        </g>

        {/* Shirt body */}
        <path
          d="M90 132 C90 124, 148 124, 148 132 L145 232 L93 232 Z"
          fill={shirt}
          stroke={OUTLINE}
          strokeWidth="3.5"
          strokeLinejoin="round"
        />
        {/* Subtle shirt collar */}
        <path
          d="M108 128 L120 142 L132 128"
          fill="none"
          stroke={OUTLINE}
          strokeWidth="3"
          strokeLinecap="round"
        />

        {/* Front arm (gestures when speaking) */}
        <g transform={`rotate(${-18 + armWave}, 136, 148)`}>
          <rect
            x="128"
            y="142"
            width="18"
            height="58"
            rx="9"
            fill={shirt}
            stroke={OUTLINE}
            strokeWidth="3.5"
          />
          <circle
            cx="137"
            cy="204"
            r="9.5"
            fill={skin}
            stroke={OUTLINE}
            strokeWidth="3.5"
          />
        </g>

        {/* Neck */}
        <rect
          x="110"
          y="114"
          width="20"
          height="20"
          fill={skin}
          stroke={OUTLINE}
          strokeWidth="3.5"
        />

        {/* Head */}
        <g transform={`translate(0, ${talkNod})`}>
          {/* Long back hair */}
          {hairStyle === 'long' ? (
            <path
              d="M80 72 C76 28, 164 28, 160 72 L164 134 C150 140, 138 136, 136 122 L104 122 C102 136, 90 140, 76 134 Z"
              fill={hair}
              stroke={OUTLINE}
              strokeWidth="3.5"
              strokeLinejoin="round"
            />
          ) : null}

          {/* Ear */}
          <circle
            cx="85"
            cy="84"
            r="9"
            fill={skin}
            stroke={OUTLINE}
            strokeWidth="3.5"
          />

          {/* Face base */}
          <rect
            x="86"
            y="40"
            width="68"
            height="80"
            rx="32"
            fill={skin}
            stroke={OUTLINE}
            strokeWidth="3.5"
          />

          {/* Optional stubble */}
          {stubble ? (
            <g fill="rgba(40,30,25,0.38)">
              <circle cx="98" cy="102" r="1.2" />
              <circle cx="104" cy="107" r="1.2" />
              <circle cx="112" cy="110" r="1.2" />
              <circle cx="128" cy="110" r="1.2" />
              <circle cx="136" cy="107" r="1.2" />
              <circle cx="142" cy="102" r="1.2" />
            </g>
          ) : null}

          {/* Hair */}
          <path
            d="M84 72 C82 32, 158 32, 156 72 C142 54, 98 54, 84 72 Z"
            fill={hair}
            stroke={OUTLINE}
            strokeWidth="3.5"
            strokeLinejoin="round"
          />

          {/* Optional Hat / Hardhat */}
          {hat === 'hardhat' ? (
            <g>
              <path
                d="M82 58 C82 26, 158 26, 158 58 Z"
                fill={hatColor}
                stroke={OUTLINE}
                strokeWidth="3.5"
              />
              <rect
                x="76"
                y="54"
                width="88"
                height="9"
                rx="4.5"
                fill={hatColor}
                stroke={OUTLINE}
                strokeWidth="3.5"
              />
              <path
                d="M112 31 L112 54 M128 31 L128 54"
                stroke={OUTLINE}
                strokeWidth="2.5"
              />
            </g>
          ) : hat === 'cap' ? (
            <g>
              <path
                d="M84 58 C84 32, 154 32, 154 58 Z"
                fill={hatColor}
                stroke={OUTLINE}
                strokeWidth="3.5"
              />
              <path
                d="M120 55 L172 58 L170 64 L118 62 Z"
                fill={hatColor}
                stroke={OUTLINE}
                strokeWidth="3"
              />
            </g>
          ) : null}

          {/* Eyebrows */}
          <path
            d={`M98 ${70 + browOffsetY} Q106 ${66 + browOffsetY + browTilt} 114 ${70 + browOffsetY}`}
            fill="none"
            stroke={OUTLINE}
            strokeWidth="3.2"
            strokeLinecap="round"
          />
          <path
            d={`M126 ${70 + browOffsetY} Q134 ${66 + browOffsetY - browTilt} 142 ${70 + browOffsetY}`}
            fill="none"
            stroke={OUTLINE}
            strokeWidth="3.2"
            strokeLinecap="round"
          />

          {/* Eyes (with blinking) */}
          {isBlinking ? (
            <g stroke={OUTLINE} strokeWidth="3" strokeLinecap="round">
              <line x1="99" y1="80" x2="112" y2="80" />
              <line x1="128" y1="80" x2="141" y2="80" />
            </g>
          ) : (
            <g>
              <ellipse
                cx="106"
                cy="80"
                rx="6.5"
                ry="5"
                fill="#FFFFFF"
                stroke={OUTLINE}
                strokeWidth="2.5"
              />
              <circle cx="107" cy="80" r="3" fill={OUTLINE} />
              <ellipse
                cx="134"
                cy="80"
                rx="6.5"
                ry="5"
                fill="#FFFFFF"
                stroke={OUTLINE}
                strokeWidth="2.5"
              />
              <circle cx="135" cy="80" r="3" fill={OUTLINE} />
            </g>
          )}

          {/* Nose */}
          <path
            d="M120 84 L123 92 L117 93"
            fill="none"
            stroke={OUTLINE}
            strokeWidth="2.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />

          {/* Mouth (Level B lip-sync + emotion) */}
          {isSpeaking ? (
            <ellipse
              cx="120"
              cy="104"
              rx="8"
              ry={mouthHeight * 0.65}
              fill="#6E2626"
              stroke={OUTLINE}
              strokeWidth="2.8"
            />
          ) : emotion === 'happy' || emotion === 'excited' ? (
            <path
              d="M110 102 Q120 111 130 102"
              fill="none"
              stroke={OUTLINE}
              strokeWidth="3"
              strokeLinecap="round"
            />
          ) : emotion === 'sad' ? (
            <path
              d="M112 106 Q120 100 128 106"
              fill="none"
              stroke={OUTLINE}
              strokeWidth="3"
              strokeLinecap="round"
            />
          ) : (
            <line
              x1="112"
              y1="104"
              x2="128"
              y2="104"
              stroke={OUTLINE}
              strokeWidth="3"
              strokeLinecap="round"
            />
          )}
        </g>
      </g>
    </svg>
  );
};

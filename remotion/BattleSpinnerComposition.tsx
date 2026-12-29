import React, { useMemo } from 'react';
import {
  AbsoluteFill,
  Audio,
  Img,
  Sequence,
  interpolate,
  spring,
  staticFile,
  useCurrentFrame,
  useVideoConfig,
} from 'remotion';
import { loadFont as loadPlusJakartaSans } from '@remotion/google-fonts/PlusJakartaSans';
import { loadFont as loadChakraPetch } from '@remotion/google-fonts/ChakraPetch';
import {
  CUSTOM_SFX_PATHS,
  computeBattleScores,
  computeWheelSceneAngles,
  getBattleCommentaryCues,
  getBattleSceneStarts,
  getSpinTimingFrames,
  getWheelEaseOut,
  type BattleCompetitor,
  type BattleSide,
  type BattleVideoScene,
} from '../data/battleVideoTypes';

const { fontFamily: plusJakartaFamily } = loadPlusJakartaSans('normal', {
  weights: ['600', '700', '800'],
  subsets: ['latin'],
});

const { fontFamily: chakraPetchFamily } = loadChakraPetch('normal', {
  weights: ['600', '700'],
  subsets: ['latin'],
});

function resolveMediaSrc(src: string | undefined): string {
  if (!src) return '';
  if (/^(https?:|data:|blob:)/i.test(src)) return src;
  return staticFile(src.replace(/^\/+/, ''));
}

export interface BattleSpinnerCompositionProps {
  competitorA: BattleCompetitor;
  competitorB: BattleCompetitor;
  scenes: BattleVideoScene[];
  sliceCount: number;
  spinSeed?: number;
  spinMode?: 'natural' | 'manual';
  orientation?: 'landscape' | 'vertical';
  muteAudio?: boolean;
}

function polarToCartesian(cx: number, cy: number, radius: number, angleDeg: number) {
  const rad = ((angleDeg - 90) * Math.PI) / 180;
  return {
    x: cx + radius * Math.cos(rad),
    y: cy + radius * Math.sin(rad),
  };
}

function buildWedgePath(
  cx: number,
  cy: number,
  radius: number,
  startAngle: number,
  endAngle: number
): string {
  const start = polarToCartesian(cx, cy, radius, startAngle);
  const end = polarToCartesian(cx, cy, radius, endAngle);
  const largeArc = endAngle - startAngle > 180 ? 1 : 0;
  return [
    `M ${cx} ${cy}`,
    `L ${start.x.toFixed(2)} ${start.y.toFixed(2)}`,
    `A ${radius} ${radius} 0 ${largeArc} 1 ${end.x.toFixed(2)} ${end.y.toFixed(2)}`,
    'Z',
  ].join(' ');
}

function darkenHex(hex: string, amount = 0.14): string {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return hex;
  const r = Math.max(0, Math.round(parseInt(clean.slice(0, 2), 16) * (1 - amount)));
  const g = Math.max(0, Math.round(parseInt(clean.slice(2, 4), 16) * (1 - amount)));
  const b = Math.max(0, Math.round(parseInt(clean.slice(4, 6), 16) * (1 - amount)));
  return `#${r.toString(16).padStart(2, '0')}${g.toString(16).padStart(2, '0')}${b.toString(16).padStart(2, '0')}`;
}

/**
 * Clean minimalist portrait card + classic bold red score box directly underneath.
 * Big crisp white numbers (980 -> 1000), zero +1 popup, zero extra clutter.
 */
const CompetitorColumnCard: React.FC<{
  competitor: BattleCompetitor;
  score: number;
  isWinner: boolean;
  justWonProgress: number;
  isVertical: boolean;
}> = ({ competitor, score, isWinner, justWonProgress, isVertical }) => {
  const cardScale = isWinner ? 1 + Math.sin(justWonProgress * Math.PI) * 0.025 : 1;
  const scorePopScale = isWinner ? 1 + Math.sin(justWonProgress * Math.PI) * 0.1 : 1;
  const isFourDigits = score >= 1000;

  return (
    <div
      style={{
        position: 'relative',
        flex: 1,
        minWidth: 0,
        height: '100%',
        display: 'flex',
        flexDirection: 'column',
        gap: isVertical ? 10 : 14,
        transform: `scale(${cardScale.toFixed(4)})`,
      }}
    >
      {/* Clean Portrait Photo Card (NO points at top, NO clutter) */}
      <div
        style={{
          position: 'relative',
          flex: 1,
          minHeight: 0,
          borderRadius: isVertical ? 16 : 20,
          overflow: 'hidden',
          border: isWinner ? '5px solid #dc2626' : '3px solid #e2e8f0',
          backgroundColor: '#f1f5f9',
          boxShadow: isWinner
            ? '0 18px 36px -10px rgba(220,38,38,0.4)'
            : '0 10px 26px -10px rgba(15,23,42,0.18)',
        }}
      >
        {competitor.avatarUrl ? (
          <Img
            src={resolveMediaSrc(competitor.avatarUrl)}
            style={{
              position: 'absolute',
              inset: 0,
              width: '100%',
              height: '100%',
              objectFit: 'cover',
              objectPosition: 'center top',
            }}
          />
        ) : (
          <div
            style={{
              position: 'absolute',
              inset: 0,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              backgroundColor: competitor.color,
            }}
          >
            <span
              style={{
                fontFamily: chakraPetchFamily,
                fontSize: isVertical ? 60 : 76,
                fontWeight: 700,
                color: '#ffffff',
              }}
            >
              {competitor.initials}
            </span>
          </div>
        )}

        {/* Subtle bottom scrim strictly for clean crisp player name */}
        <div
          style={{
            position: 'absolute',
            left: 0,
            right: 0,
            bottom: 0,
            height: '30%',
            background: 'linear-gradient(180deg, transparent 0%, rgba(15,23,42,0.88) 100%)',
          }}
        />
        <div
          style={{
            position: 'absolute',
            left: 0,
            right: 0,
            bottom: isVertical ? 10 : 14,
            textAlign: 'center',
            fontFamily: chakraPetchFamily,
            fontSize: isVertical ? 26 : 30,
            fontWeight: 700,
            color: '#ffffff',
            letterSpacing: '0.04em',
            textShadow: '0 2px 10px rgba(0,0,0,0.8)',
          }}
        >
          {competitor.shortLabel}
        </div>
      </div>

      {/* Classic bold red score box (no +1 popup, clean big white numbers up to 1000) */}
      <div
        style={{
          position: 'relative',
          height: isVertical ? 94 : 118,
          flexShrink: 0,
          borderRadius: isVertical ? 14 : 18,
          backgroundColor: '#dc2626',
          boxShadow: isWinner
            ? '0 14px 30px -6px rgba(220,38,38,0.65), 0 0 0 4px #facc15'
            : '0 10px 24px -8px rgba(220,38,38,0.45)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <span
          style={{
            fontFamily: chakraPetchFamily,
            fontSize: isFourDigits ? (isVertical ? 54 : 68) : (isVertical ? 66 : 82),
            fontWeight: 700,
            color: '#ffffff',
            lineHeight: 1,
            letterSpacing: '0.02em',
            fontVariantNumeric: 'tabular-nums',
            transform: `scale(${scorePopScale.toFixed(4)})`,
          }}
        >
          {score}
        </span>
      </div>
    </div>
  );
};

/**
 * Ultra-realistic 3D physical arcade/industrial PUSH button at the Top-Right
 * corner — brushed aluminum collar, recessed cavity, extruded dark skirt,
 * convex glossy red plunger dome with overhead specular highlight, and real
 * contact shadow that flattens dynamically as the button travels down.
 */
const TopRightPushButton: React.FC<{
  pressDepth: number; // 0 = raised, 1 = fully pressed down
  isSpinning: boolean;
  rippleProgress: number;
  size: number;
}> = ({ pressDepth, isSpinning, size }) => {
  const maxTravel = Math.round(size * 0.13);
  const capOffsetY = -maxTravel * 0.55 + pressDepth * maxTravel;
  const skirtHeight = Math.max(3, Math.round(size * 0.13 - pressDepth * maxTravel * 0.85));
  const dropBlur = Math.max(3, Math.round(14 - pressDepth * 9));
  const capSize = Math.round(size * 0.72);

  return (
    <div
      style={{
        position: 'relative',
        width: size,
        height: size,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      {/* Brushed anodized aluminum outer mounting collar */}
      <div
        style={{
          position: 'relative',
          width: size,
          height: size,
          borderRadius: '50%',
          background:
            'conic-gradient(from 35deg, #cbd5e1 0deg, #f8fafc 55deg, #94a3b8 120deg, #64748b 190deg, #e2e8f0 250deg, #94a3b8 310deg, #cbd5e1 360deg)',
          border: '2px solid #64748b',
          boxShadow:
            '0 14px 26px rgba(15,23,42,0.22), 0 3px 6px rgba(15,23,42,0.16), inset 0 2px 3px rgba(255,255,255,0.85)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        {/* Recessed dark socket well */}
        <div
          style={{
            position: 'relative',
            width: Math.round(size * 0.82),
            height: Math.round(size * 0.82),
            borderRadius: '50%',
            background: 'radial-gradient(circle at 50% 60%, #0f172a 0%, #1e293b 70%, #334155 100%)',
            boxShadow: 'inset 0 6px 12px rgba(0,0,0,0.8), inset 0 -2px 4px rgba(255,255,255,0.14)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          {/* Extruded physical red plunger skirt */}
          <div
            style={{
              position: 'absolute',
              width: capSize,
              height: capSize,
              borderRadius: '50%',
              background: 'linear-gradient(180deg, #7f1d1d 0%, #450a0a 100%)',
              transform: `translateY(${(capOffsetY + skirtHeight).toFixed(2)}px)`,
              boxShadow: `0 ${Math.max(2, Math.round(skirtHeight * 0.6))}px ${dropBlur}px rgba(15,23,42,0.55)`,
            }}
          />

          {/* Convex glossy plunger cap dome */}
          <div
            style={{
              position: 'relative',
              width: capSize,
              height: capSize,
              borderRadius: '50%',
              transform: `translateY(${capOffsetY.toFixed(2)}px)`,
              background: isSpinning
                ? 'radial-gradient(circle at 38% 28%, #f87171 0%, #dc2626 38%, #991b1b 78%, #450a0a 100%)'
                : 'radial-gradient(circle at 36% 26%, #ff6b6b 0%, #ef4444 26%, #dc2626 56%, #991b1b 84%, #450a0a 100%)',
              border: '1.5px solid rgba(254,202,202,0.45)',
              boxShadow:
                'inset 0 5px 10px rgba(255,255,255,0.38), inset 0 -8px 14px rgba(69,10,10,0.72)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              overflow: 'hidden',
            }}
          >
            {/* Soft curved glass-like specular reflection */}
            <div
              style={{
                position: 'absolute',
                top: '9%',
                left: '16%',
                width: '68%',
                height: '38%',
                borderRadius: '50%',
                background:
                  'linear-gradient(180deg, rgba(255,255,255,0.52) 0%, rgba(255,255,255,0.08) 75%, transparent 100%)',
              }}
            />

            {/* Crisp recessed cap label */}
            <span
              style={{
                position: 'relative',
                zIndex: 2,
                fontFamily: chakraPetchFamily,
                fontSize: Math.round(size * 0.2),
                fontWeight: 700,
                letterSpacing: '0.07em',
                color: '#ffffff',
                textShadow: '0 2px 4px rgba(69,10,10,0.85)',
              }}
            >
              {isSpinning ? 'GO' : 'SPIN'}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
};

function lightenHex(hex: string, amount = 0.16): string {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return hex;
  const r = Math.min(255, Math.round(parseInt(clean.slice(0, 2), 16) + (255 - parseInt(clean.slice(0, 2), 16)) * amount));
  const g = Math.min(255, Math.round(parseInt(clean.slice(2, 4), 16) + (255 - parseInt(clean.slice(2, 4), 16)) * amount));
  const b = Math.min(255, Math.round(parseInt(clean.slice(4, 6), 16) + (255 - parseInt(clean.slice(4, 6), 16)) * amount));
  return `#${r.toString(16).padStart(2, '0')}${g.toString(16).padStart(2, '0')}${b.toString(16).padStart(2, '0')}`;
}

/**
 * Ultra-minimalist, slim-bezel, large-face precision Center-Needle Spinner Dial.
 * Razor-thin brushed aluminum rim lets the alternating Ronaldo & Messi slices
 * dominate the canvas with clean depth and zero dots/clutter.
 */
const CleanSpinnerDial: React.FC<{
  competitorA: BattleCompetitor;
  competitorB: BattleCompetitor;
  sliceCount: number;
  needleDeg: number;
  isSpinning: boolean;
  landedSide: BattleSide | null;
  dialPixelSize: number;
}> = ({
  competitorA,
  competitorB,
  sliceCount,
  needleDeg,
  landedSide,
  dialPixelSize,
}) => {
  const safeSlices = Math.max(4, sliceCount % 2 === 0 ? sliceCount : sliceCount + 1);
  const sliceAngle = 360 / safeSlices;
  const cx = 220;
  const cy = 220;
  const outerSliceRadius = 212;
  const labelRadius = safeSlices >= 12 ? 150 : 142;

  const pointedAngle = ((needleDeg % 360) + 360) % 360;
  const activeSliceIdx = Math.min(safeSlices - 1, Math.floor(pointedAngle / sliceAngle));
  const fontSize =
    safeSlices >= 16
      ? 11.5
      : safeSlices >= 12
        ? 13.5
        : safeSlices >= 10
          ? 15
          : safeSlices >= 8
            ? 17
            : 20;

  return (
    <div
      style={{
        position: 'relative',
        width: dialPixelSize,
        height: dialPixelSize,
        borderRadius: '50%',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      {/* Slim Brushed Anodized Aluminum Outer Rim (thin, refined, minimal) */}
      <div
        style={{
          position: 'relative',
          width: '100%',
          height: '100%',
          borderRadius: '50%',
          padding: '1.65%',
          boxSizing: 'border-box',
          background:
            'conic-gradient(from 35deg, #cbd5e1 0deg, #f8fafc 50deg, #94a3b8 118deg, #64748b 186deg, #e2e8f0 248deg, #94a3b8 310deg, #cbd5e1 360deg)',
          boxShadow:
            '0 28px 54px -14px rgba(15,23,42,0.28), 0 8px 18px -6px rgba(15,23,42,0.16), inset 0 1px 2px rgba(255,255,255,0.9)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <svg
          viewBox="0 0 440 440"
          width="100%"
          height="100%"
          style={{ display: 'block', borderRadius: '50%' }}
        >
          <defs>
            {/* Satin metallic enamel gradients */}
            <radialGradient id="dialGradALight" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor={lightenHex(competitorA.color, 0.16)} />
              <stop offset="65%" stopColor={competitorA.color} />
              <stop offset="100%" stopColor={darkenHex(competitorA.color, 0.2)} />
            </radialGradient>
            <radialGradient id="dialGradADeep" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor={lightenHex(competitorA.color, 0.04)} />
              <stop offset="65%" stopColor={darkenHex(competitorA.color, 0.11)} />
              <stop offset="100%" stopColor={darkenHex(competitorA.color, 0.3)} />
            </radialGradient>
            <radialGradient id="dialGradBLight" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor={lightenHex(competitorB.color, 0.16)} />
              <stop offset="65%" stopColor={competitorB.color} />
              <stop offset="100%" stopColor={darkenHex(competitorB.color, 0.2)} />
            </radialGradient>
            <radialGradient id="dialGradBDeep" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor={lightenHex(competitorB.color, 0.04)} />
              <stop offset="65%" stopColor={darkenHex(competitorB.color, 0.11)} />
              <stop offset="100%" stopColor={darkenHex(competitorB.color, 0.3)} />
            </radialGradient>

            {/* Hairline edge shading */}
            <radialGradient id="dialInnerShade" cx="50%" cy="48%" r="51%">
              <stop offset="80%" stopColor="rgba(0,0,0,0)" />
              <stop offset="94%" stopColor="rgba(0,0,0,0.08)" />
              <stop offset="100%" stopColor="rgba(2,6,23,0.28)" />
            </radialGradient>

            {/* Subtle top glass reflection */}
            <linearGradient id="dialGlassSheen" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="rgba(255,255,255,0.22)" />
              <stop offset="45%" stopColor="rgba(255,255,255,0.04)" />
              <stop offset="100%" stopColor="rgba(255,255,255,0)" />
            </linearGradient>

            {/* Brushed hub aluminum */}
            <linearGradient id="hubAluminum" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#f8fafc" />
              <stop offset="35%" stopColor="#cbd5e1" />
              <stop offset="70%" stopColor="#64748b" />
              <stop offset="100%" stopColor="#e2e8f0" />
            </linearGradient>

            {/* Two-tone beveled precision needle */}
            <linearGradient id="bladeLeft" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor="#f8fafc" />
              <stop offset="100%" stopColor="#cbd5e1" />
            </linearGradient>
            <linearGradient id="bladeRight" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor="#334155" />
              <stop offset="100%" stopColor="#0f172a" />
            </linearGradient>
            <linearGradient id="bladeTipGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#f87171" />
              <stop offset="55%" stopColor="#dc2626" />
              <stop offset="100%" stopColor="#991b1b" />
            </linearGradient>
            <radialGradient id="hubJewelGrad" cx="35%" cy="28%" r="70%">
              <stop offset="0%" stopColor="#ff7a7a" />
              <stop offset="35%" stopColor="#dc2626" />
              <stop offset="82%" stopColor="#991b1b" />
              <stop offset="100%" stopColor="#450a0a" />
            </radialGradient>

            <clipPath id="dialFaceClip">
              <circle cx={cx} cy={cy} r={outerSliceRadius} />
            </clipPath>
          </defs>

          {/* Subtle dark hairline ring separating aluminum rim from enameled face */}
          <circle cx={cx} cy={cy} r={outerSliceRadius + 5} fill="#0f172a" />

          {/* Clean Alternating Slices (maximized radius, slim dividers, zero heavy filters) */}
          <g clipPath="url(#dialFaceClip)">
            {Array.from({ length: safeSlices }, (_, idx) => {
              const side: BattleSide = idx % 2 === 0 ? 'a' : 'b';
              const comp = side === 'a' ? competitorA : competitorB;
              const startAngle = idx * sliceAngle;
              const endAngle = startAngle + sliceAngle;
              const midAngle = startAngle + sliceAngle / 2;
              const isWinningHit = landedSide !== null && idx === activeSliceIdx;
              const isAltShade = idx % 4 >= 2;
              const fillUrl =
                side === 'a'
                  ? isAltShade
                    ? 'url(#dialGradADeep)'
                    : 'url(#dialGradALight)'
                  : isAltShade
                    ? 'url(#dialGradBDeep)'
                    : 'url(#dialGradBLight)';

              const labelPos = polarToCartesian(cx, cy, labelRadius, midAngle);
              const flip = midAngle > 90 && midAngle < 270;
              const textAngle = flip ? midAngle - 90 + 180 : midAngle - 90;

              return (
                <g key={idx}>
                  <path
                    d={buildWedgePath(cx, cy, outerSliceRadius + 2, startAngle, endAngle)}
                    fill={fillUrl}
                    stroke="rgba(255,255,255,0.82)"
                    strokeWidth={safeSlices >= 12 ? 1.8 : 2.2}
                  />
                  {isWinningHit && (
                    <path
                      d={buildWedgePath(cx, cy, outerSliceRadius + 2, startAngle, endAngle)}
                      fill="rgba(255,255,255,0.22)"
                      stroke="#fde047"
                      strokeWidth="3.5"
                    />
                  )}
                  <text
                    x={labelPos.x}
                    y={labelPos.y}
                    fill="#ffffff"
                    fontSize={fontSize}
                    fontWeight="800"
                    fontFamily={chakraPetchFamily}
                    textAnchor="middle"
                    dominantBaseline="central"
                    letterSpacing="0.06em"
                    transform={`rotate(${textAngle} ${labelPos.x} ${labelPos.y})`}
                  >
                    {comp.shortLabel.slice(0, 9)}
                  </text>
                </g>
              );
            })}

            {/* Ultra-subtle perimeter depth shadow */}
            <circle cx={cx} cy={cy} r={outerSliceRadius} fill="url(#dialInnerShade)" />

            {/* Subtle curved satin glass reflection */}
            <ellipse
              cx={cx}
              cy={cy - 116}
              rx={184}
              ry={92}
              fill="url(#dialGlassSheen)"
            />
          </g>

          {/* Slim inner machined center collar */}
          <circle cx={cx} cy={cy} r="32" fill="url(#hubAluminum)" stroke="#475569" strokeWidth="1" />
          <circle cx={cx} cy={cy} r="26" fill="#0f172a" />

          {/* Crisp fixed-light floating needle shadow (zero expensive SVG blur filter) */}
          <g transform="translate(4 7)">
            <g transform={`rotate(${needleDeg.toFixed(4)} ${cx} ${cy})`}>
              <path
                d={`M ${cx} ${cy - 196} L ${cx - 14} ${cy - 4} L ${cx - 9} ${cy + 46} L ${cx} ${cy + 38} L ${cx + 9} ${cy + 46} L ${cx + 14} ${cy - 4} Z`}
                fill="rgba(2,6,23,0.24)"
              />
            </g>
          </g>

          {/* Sleek Long Two-Tone Beveled Precision Pointer Needle */}
          <g transform={`rotate(${needleDeg.toFixed(4)} ${cx} ${cy})`}>
            {/* Tapered counterweight tail */}
            <path
              d={`M ${cx - 8.5} ${cy + 6} L ${cx - 7} ${cy + 46} L ${cx} ${cy + 38} Z`}
              fill="#cbd5e1"
              stroke="#334155"
              strokeWidth="0.6"
              strokeLinejoin="round"
            />
            <path
              d={`M ${cx + 8.5} ${cy + 6} L ${cx + 7} ${cy + 46} L ${cx} ${cy + 38} Z`}
              fill="#334155"
              stroke="#0f172a"
              strokeWidth="0.6"
              strokeLinejoin="round"
            />

            {/* Left sunlit beveled face */}
            <path
              d={`M ${cx} ${cy - 194} L ${cx - 13} ${cy - 4} L ${cx} ${cy + 8} Z`}
              fill="url(#bladeLeft)"
              stroke="#1e293b"
              strokeWidth="0.8"
              strokeLinejoin="round"
            />
            {/* Right shadowed beveled face */}
            <path
              d={`M ${cx} ${cy - 194} L ${cx + 13} ${cy - 4} L ${cx} ${cy + 8} Z`}
              fill="url(#bladeRight)"
              stroke="#0f172a"
              strokeWidth="0.8"
              strokeLinejoin="round"
            />

            {/* Crisp razor-sharp crimson tip */}
            <path
              d={`M ${cx} ${cy - 197} L ${cx - 5.5} ${cy - 138} L ${cx} ${cy - 144} L ${cx + 5.5} ${cy - 138} Z`}
              fill="url(#bladeTipGrad)"
              stroke="#7f1d1d"
              strokeWidth="0.7"
              strokeLinejoin="round"
            />
          </g>

          {/* Compact Multi-Tier Brushed Aluminum & Crimson Center Pin */}
          <circle cx={cx} cy={cy} r="20" fill="url(#hubAluminum)" stroke="#475569" strokeWidth="1" />
          <circle cx={cx} cy={cy} r="14.5" fill="#0f172a" />
          <circle cx={cx} cy={cy} r="9.5" fill="url(#hubJewelGrad)" stroke="#fca5a5" strokeOpacity="0.4" strokeWidth="0.8" />
          <ellipse cx={cx - 2.5} cy={cy - 3.2} rx="3.4" ry="1.9" fill="rgba(255,255,255,0.55)" transform={`rotate(-25 ${cx - 2.5} ${cy - 3.2})`} />
        </svg>
      </div>
    </div>
  );
};

export const BattleSpinnerComposition: React.FC<BattleSpinnerCompositionProps> = ({
  competitorA,
  competitorB,
  scenes,
  sliceCount,
  spinSeed = 20261226,
  spinMode = 'natural',
  orientation = 'landscape',
  muteAudio = false,
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const isVertical = orientation === 'vertical';

  const safeScenes = scenes.length > 0 ? scenes : [];
  const starts = useMemo(() => getBattleSceneStarts(safeScenes, fps), [safeScenes, fps]);
  const wheelAngles = useMemo(
    () => computeWheelSceneAngles(safeScenes, sliceCount, spinSeed, spinMode),
    [safeScenes, sliceCount, spinSeed, spinMode]
  );
  const resolvedWinners = useMemo(
    () => wheelAngles.map((a) => a.resolvedWinner),
    [wheelAngles]
  );

  let activeIndex = 0;
  for (let i = 0; i < safeScenes.length; i++) {
    if (frame >= starts[i]) activeIndex = i;
  }

  const activeScene = safeScenes[activeIndex];
  const sceneStartFrame = starts[activeIndex] ?? 0;
  const sceneDurationFrames = activeScene
    ? Math.max(fps, Math.ceil(activeScene.durationSec * fps))
    : fps * 5;
  const localFrame = Math.max(0, frame - sceneStartFrame);

  const angleMeta = wheelAngles[activeIndex] ?? {
    startDeg: 0,
    targetDeg: 0,
    resolvedWinner: 'a' as BattleSide,
    spinDurationRatio: 0,
  };

  let needleDeg = angleMeta.startDeg;
  let isSpinning = false;
  let landedSide: BattleSide | null = null;
  let justWonProgress = 0;
  let pushDepth = 0;
  let rippleProgress = 0;

  if (activeScene?.kind === 'hook') {
    needleDeg = angleMeta.startDeg + Math.sin(localFrame / 16) * 8;
  } else if (activeScene?.kind === 'round') {
    const { pressStartFrame, spinStartFrame, spinEndFrame } =
      getSpinTimingFrames(sceneDurationFrames);

    // Crisp mechanical gear press-click synced to custom_push_gear.wav (boosted 0.76s)
    if (localFrame >= pressStartFrame && localFrame < spinStartFrame + 12) {
      const pressSpan = Math.max(1, spinStartFrame - pressStartFrame);
      const tDown = (localFrame - pressStartFrame) / pressSpan;
      if (tDown <= 0.45) {
        pushDepth = Math.sin((tDown / 0.45) * (Math.PI / 2));
      } else if (tDown <= 0.85) {
        pushDepth = 1;
      } else {
        const tUp = (localFrame - (pressStartFrame + pressSpan * 0.85)) / 14;
        pushDepth = Math.max(0, Math.cos(Math.min(1, tUp) * (Math.PI / 2)));
      }
      rippleProgress = 0;
    }

    if (localFrame < spinStartFrame) {
      needleDeg = angleMeta.startDeg;
    } else if (localFrame < spinEndFrame) {
      isSpinning = true;
      const progress = (localFrame - spinStartFrame) / Math.max(1, spinEndFrame - spinStartFrame);
      const eased = getWheelEaseOut(progress);
      needleDeg = angleMeta.startDeg + (angleMeta.targetDeg - angleMeta.startDeg) * eased;
    } else {
      needleDeg = angleMeta.targetDeg;
      landedSide = angleMeta.resolvedWinner;
      const sinceLand = localFrame - spinEndFrame;
      justWonProgress = Math.min(1, sinceLand / 38);
    }
  } else if (activeScene?.kind === 'outro') {
    needleDeg = angleMeta.targetDeg;
  }

  const scores = computeBattleScores(
    safeScenes,
    activeIndex,
    activeScene?.kind === 'round' && landedSide !== null,
    resolvedWinners
  );

  const finalScores = computeBattleScores(safeScenes, safeScenes.length - 1, true, resolvedWinners);
  const champion: BattleCompetitor =
    finalScores.scoreA >= finalScores.scoreB ? competitorA : competitorB;

  const totalFrames = safeScenes.reduce(
    (sum, s) => sum + Math.max(fps, Math.ceil(s.durationSec * fps)),
    0
  );

  // Frame-accurate custom SFX + uploaded broadcast commentary voice clips
  const audioSequences = useMemo(() => {
    if (muteAudio) return [];
    const list: Array<{ key: string; from: number; duration: number; src: string; volume: number }> = [];

    safeScenes.forEach((scene, i) => {
      const start = starts[i] ?? 0;
      const dur = Math.max(fps, Math.ceil(scene.durationSec * fps));

      if (scene.kind === 'round') {
        const { pressStartFrame, spinStartFrame, spinEndFrame } = getSpinTimingFrames(dur);

        // 1. Uploaded mechanical gear click on push button (boosted & full 30-frame window)
        list.push({
          key: `gear-${scene.id}`,
          from: start + pressStartFrame,
          duration: 30,
          src: CUSTOM_SFX_PATHS.pushGear,
          volume: 1,
        });

        // 2. Uploaded authentic spinning wheel SFX (full ticks + built-in stop chime)
        list.push({
          key: `wheel-${scene.id}`,
          from: start + spinStartFrame,
          duration: Math.max(20, Math.min(Math.ceil(10.77 * fps), dur - spinStartFrame)),
          src: CUSTOM_SFX_PATHS.wheelSpin,
          volume: 0.78,
        });

        // 3. Uploaded stadium crowd cheering swell right when the winner lands
        const cheerRemaining = Math.max(0, dur - spinEndFrame);
        if (cheerRemaining > 8) {
          list.push({
            key: `cheer-${scene.id}`,
            from: start + spinEndFrame,
            duration: Math.min(Math.ceil(3.8 * fps), cheerRemaining),
            src: CUSTOM_SFX_PATHS.crowdCheer,
            volume: 0.34,
          });
        }
      } else if (scene.kind === 'outro') {
        // Big stadium crowd cheer for the champion outro
        list.push({
          key: `cheer-outro-${scene.id}`,
          from: start,
          duration: Math.min(Math.ceil(5.0 * fps), dur),
          src: CUSTOM_SFX_PATHS.crowdOutro,
          volume: 0.38,
        });
      }
    });

    // 4. Uploaded commentary voice clips layered cleanly over the wheel & stadium crowd
    const voCues = getBattleCommentaryCues(safeScenes, starts, fps);
    voCues.forEach((cue) => {
      list.push({
        key: cue.key,
        from: cue.fromFrame,
        duration: cue.durationFrames,
        src: cue.src,
        volume: cue.volume,
      });
    });

    return list;
  }, [muteAudio, safeScenes, starts, fps]);

  const overlayPop = spring({
    frame: localFrame,
    fps,
    config: { damping: 14, stiffness: 140 },
  });

  const dialSize = isVertical ? 548 : 628;
  const pushButtonSize = isVertical ? 88 : 98;

  return (
    <AbsoluteFill style={{ backgroundColor: '#ffffff', overflow: 'hidden' }}>
      {/* Continuous ambient stadium crowd atmosphere across the entire battle */}
      {!muteAudio && totalFrames > 15 && (
        <Sequence from={0} durationInFrames={totalFrames}>
          <Audio src={staticFile(CUSTOM_SFX_PATHS.crowdAmbient)} volume={0.12} loop />
        </Sequence>
      )}

      {audioSequences.map((ev) => (
        <Sequence key={ev.key} from={ev.from} durationInFrames={ev.duration}>
          <Audio src={staticFile(ev.src)} volume={ev.volume} />
        </Sequence>
      ))}

      {/* Fast-decoding White/Silver/Red Stadium Studio Background */}
      <Img
        src={resolveMediaSrc('/assets/battle/arena_bg.jpg')}
        style={{
          position: 'absolute',
          inset: 0,
          width: '100%',
          height: '100%',
          objectFit: 'cover',
          objectPosition: 'center center',
        }}
      />

      {/* Layout Stage: Left 40% (2 Portraits + Big Red 980 Boxes) | Right 60% (Top-Right Push Button + Slim Spinner) */}
      <div
        style={{
          position: 'relative',
          zIndex: 2,
          width: '100%',
          height: '100%',
          padding: isVertical ? '24px 20px' : '28px 28px',
          display: 'flex',
          flexDirection: isVertical ? 'column' : 'row',
          gap: isVertical ? 20 : 28,
          boxSizing: 'border-box',
        }}
      >
        {/* LEFT 40%: Clean side-by-side Ronaldo & Messi portraits with HUGE RED 980 score boxes below */}
        <div
          style={{
            flex: isVertical ? '0 0 44%' : '0 0 40%',
            width: isVertical ? '100%' : '40%',
            height: isVertical ? 'auto' : '100%',
            display: 'flex',
            gap: isVertical ? 14 : 18,
            minHeight: 0,
          }}
        >
          <CompetitorColumnCard
            competitor={competitorA}
            score={scores.scoreA}
            isWinner={activeScene?.kind === 'round' && landedSide === 'a'}
            justWonProgress={landedSide === 'a' ? justWonProgress : 0}
            isVertical={isVertical}
          />
          <CompetitorColumnCard
            competitor={competitorB}
            score={scores.scoreB}
            isWinner={activeScene?.kind === 'round' && landedSide === 'b'}
            justWonProgress={landedSide === 'b' ? justWonProgress : 0}
            isVertical={isVertical}
          />
        </div>

        {/* RIGHT 60%: Open White Stage with Top-Right 3D Push Button + Silky-Smooth Center-Needle Spinner */}
        <div
          style={{
            position: 'relative',
            flex: isVertical ? '1 1 56%' : '1 1 60%',
            width: isVertical ? '100%' : '60%',
            height: isVertical ? 'auto' : '100%',
            minHeight: 0,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          {/* Top-Right Corner 3D PUSH Button */}
          <div
            style={{
              position: 'absolute',
              top: isVertical ? 4 : 6,
              right: isVertical ? 4 : 6,
              zIndex: 30,
            }}
          >
            <TopRightPushButton
              pressDepth={pushDepth}
              isSpinning={isSpinning}
              rippleProgress={rippleProgress}
              size={pushButtonSize}
            />
          </div>

          <CleanSpinnerDial
            competitorA={competitorA}
            competitorB={competitorB}
            sliceCount={sliceCount}
            needleDeg={needleDeg}
            isSpinning={isSpinning}
            landedSide={landedSide}
            dialPixelSize={dialSize}
          />
        </div>
      </div>

      {/* CLEAN WHITE HOOK INTRO OVERLAY */}
      {activeScene?.kind === 'hook' && (
        <div
          style={{
            position: 'absolute',
            inset: 0,
            zIndex: 45,
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: 'rgba(255,255,255,0.86)',
            padding: 32,
          }}
        >
          <div
            style={{
              transform: `scale(${(0.86 + overlayPop * 0.14).toFixed(4)})`,
              textAlign: 'center',
            }}
          >
            <div
              style={{
                fontFamily: chakraPetchFamily,
                fontSize: isVertical ? 58 : 88,
                fontWeight: 700,
                letterSpacing: '0.04em',
                lineHeight: 0.98,
              }}
            >
              <span style={{ color: competitorA.color }}>{competitorA.shortLabel}</span>
              <span style={{ color: '#0f172a', margin: '0 18px', fontSize: '0.68em' }}>VS</span>
              <span style={{ color: competitorB.color }}>{competitorB.shortLabel}</span>
            </div>
            <div
              style={{
                marginTop: 14,
                fontFamily: plusJakartaFamily,
                fontSize: isVertical ? 24 : 30,
                fontWeight: 800,
                color: '#334155',
                letterSpacing: '0.08em',
              }}
            >
              {activeScene.subtitle ?? 'SPINNER BATTLE'}
            </div>
          </div>
        </div>
      )}

      {/* CLEAN WHITE OUTRO CHAMPION OVERLAY */}
      {activeScene?.kind === 'outro' && (
        <div
          style={{
            position: 'absolute',
            inset: 0,
            zIndex: 45,
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            backgroundColor: 'rgba(255,255,255,0.9)',
            padding: 32,
          }}
        >
          <div
            style={{
              transform: `scale(${(0.86 + overlayPop * 0.14).toFixed(4)})`,
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              textAlign: 'center',
              gap: 14,
            }}
          >
            <div
              style={{
                width: isVertical ? 148 : 168,
                height: isVertical ? 178 : 204,
                borderRadius: 20,
                overflow: 'hidden',
                border: '5px solid #dc2626',
                boxShadow: '0 18px 40px rgba(220,38,38,0.28)',
                backgroundColor: champion.color,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              {champion.avatarUrl ? (
                <Img
                  src={resolveMediaSrc(champion.avatarUrl)}
                  style={{ width: '100%', height: '100%', objectFit: 'cover', objectPosition: 'center top' }}
                />
              ) : (
                <span style={{ fontFamily: chakraPetchFamily, fontSize: 56, fontWeight: 700, color: '#ffffff' }}>
                  {champion.initials}
                </span>
              )}
            </div>
            <div
              style={{
                fontFamily: chakraPetchFamily,
                fontSize: isVertical ? 52 : 66,
                fontWeight: 700,
                color: '#0f172a',
                lineHeight: 1,
              }}
            >
              {champion.name}
            </div>
            <div
              style={{
                padding: '10px 30px',
                borderRadius: 14,
                backgroundColor: '#dc2626',
                fontFamily: chakraPetchFamily,
                fontSize: isVertical ? 44 : 52,
                fontWeight: 700,
                color: '#ffffff',
                fontVariantNumeric: 'tabular-nums',
              }}
            >
              {finalScores.scoreA} — {finalScores.scoreB}
            </div>
            <div
              style={{
                marginTop: 6,
                padding: '14px 36px',
                borderRadius: 12,
                backgroundColor: '#0f172a',
                fontFamily: chakraPetchFamily,
                fontSize: 26,
                fontWeight: 700,
                color: '#ffffff',
                letterSpacing: '0.08em',
              }}
            >
              SUBSCRIBE
            </div>
          </div>
        </div>
      )}
    </AbsoluteFill>
  );
};

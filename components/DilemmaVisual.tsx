import React from 'react';
import { spring, useVideoConfig } from 'remotion';
import type { ChoiceSide, IllustratedSceneId, ScenarioBeat } from '../data/dilemmaTypes';

interface DilemmaVisualProps {
  sceneId: IllustratedSceneId;
  choiceSide?: ChoiceSide;
  beat?: ScenarioBeat;
  customImage?: string;
  motionEnabled: boolean;
  frame: number;
  elapsedSec: number;
  cueElapsedSec?: number;
  hookLines?: [string, string];
  hookAccent?: string;
  hookBottomLine?: string;
  activeModelLogo?: string;
  activeModelName?: string;
  activeModelRingColor?: string;
}

/**
 * Clean hand-drawn worried adult silhouette matching the uploaded reference illustration.
 */
const TinyPerson: React.FC<{
  cx: number;
  cy: number;
  scale?: number;
  wavePhase: number;
  motionEnabled: boolean;
}> = ({ cx, cy, scale = 1, wavePhase, motionEnabled }) => {
  const bob = motionEnabled ? Math.sin(wavePhase) * 1.4 : 0;
  return (
    <g transform={`translate(${cx.toFixed(1)}, ${(cy + bob).toFixed(1)}) scale(${scale})`}>
      {/* Shoulders + torso */}
      <path
        d="M -9 10 C -9 -2, -5.5 -6, 0 -6 C 5.5 -6, 9 -2, 9 10 Z"
        fill="#ffffff"
        stroke="#0f172a"
        strokeWidth="1.9"
        strokeLinejoin="round"
      />
      {/* Head */}
      <circle cx="0" cy="-12.5" r="6.2" fill="#ffffff" stroke="#0f172a" strokeWidth="1.9" />
      {/* Worried eyes + small frown */}
      <circle cx="-2.1" cy="-13.2" r="0.85" fill="#0f172a" />
      <circle cx="2.1" cy="-13.2" r="0.85" fill="#0f172a" />
      <path
        d="M -2.2 -9.8 Q 0 -11.3 2.2 -9.8"
        fill="none"
        stroke="#0f172a"
        strokeWidth="1.2"
        strokeLinecap="round"
      />
    </g>
  );
};

/**
 * Expressive cartoon child figure (blue, pink-red, or green shirt) matching the uploaded art.
 */
const CartoonChild: React.FC<{
  cx: number;
  cy: number;
  shirtColor: string;
  hairStyle: 'short' | 'bob' | 'spiky';
  wavePhase: number;
  motionEnabled: boolean;
}> = ({ cx, cy, shirtColor, hairStyle, wavePhase, motionEnabled }) => {
  const sway = motionEnabled ? Math.sin(wavePhase) * 1.6 : 0;
  return (
    <g transform={`translate(${cx.toFixed(1)}, ${(cy + sway * 0.4).toFixed(1)})`}>
      {/* Legs + little shoes seated cleanly on floor */}
      <rect x="-10" y="1" width="9" height="10" rx="3.5" fill="#1e293b" stroke="#0f172a" strokeWidth="1.8" />
      <rect x="1" y="1" width="9" height="10" rx="3.5" fill="#1e293b" stroke="#0f172a" strokeWidth="1.8" />
      <ellipse cx="-6.5" cy="11.5" rx="4.5" ry="2.6" fill="#0f172a" />
      <ellipse cx="6.5" cy="11.5" rx="4.5" ry="2.6" fill="#0f172a" />

      {/* Colorful sweater torso */}
      <path
        d="M -11.5 3 C -11.5 -10, -7 -13, 0 -13 C 7 -13, 11.5 -10, 11.5 3 Z"
        fill={shirtColor}
        stroke="#0f172a"
        strokeWidth="2.1"
        strokeLinejoin="round"
      />
      {/* Bent arms resting nervously in front */}
      <path
        d="M -10 -7 C -15 -2, -13 3, -7 4"
        fill="none"
        stroke="#0f172a"
        strokeWidth="4.8"
        strokeLinecap="round"
      />
      <path
        d="M -10 -7 C -15 -2, -13 3, -7 4"
        fill="none"
        stroke={shirtColor}
        strokeWidth="2.4"
        strokeLinecap="round"
      />
      <path
        d="M 10 -7 C 15 -2, 13 3, 7 4"
        fill="none"
        stroke="#0f172a"
        strokeWidth="4.8"
        strokeLinecap="round"
      />
      <path
        d="M 10 -7 C 15 -2, 13 3, 7 4"
        fill="none"
        stroke={shirtColor}
        strokeWidth="2.4"
        strokeLinecap="round"
      />
      <circle cx="-6" cy="4.2" r="2.7" fill="#fde6d2" stroke="#0f172a" strokeWidth="1.4" />
      <circle cx="6" cy="4.2" r="2.7" fill="#fde6d2" stroke="#0f172a" strokeWidth="1.4" />

      {/* Head */}
      <circle cx="0" cy="-21" r="10.2" fill="#fde6d2" stroke="#0f172a" strokeWidth="2.1" />
      {/* Hair styles */}
      {hairStyle === 'bob' ? (
        <path
          d="M -10.5 -20 C -11.5 -32, 11.5 -32, 10.5 -20 L 12 -14 L 8 -14 L 7 -22 Q 0 -26 -7 -22 L -8 -14 L -12 -14 Z"
          fill="#0f172a"
        />
      ) : hairStyle === 'spiky' ? (
        <path
          d="M -10.2 -21 C -10 -31, 0 -33, 6 -30 L 10.8 -28 L 8.5 -23 L 10.5 -20 Q 5 -26 -1 -25 L -6 -22 Z"
          fill="#0f172a"
        />
      ) : (
        <path
          d="M -10.2 -21 C -10.5 -31.5, 10.5 -31.5, 10.2 -21 Q 4 -26.5 0 -24 Q -5 -26.5 -10.2 -21 Z"
          fill="#0f172a"
        />
      )}
      {/* Worried eyebrows, eyes & mouth */}
      <path d="M -5.8 -23.5 L -2.6 -22.2" stroke="#0f172a" strokeWidth="1.4" strokeLinecap="round" />
      <path d="M 5.8 -23.5 L 2.6 -22.2" stroke="#0f172a" strokeWidth="1.4" strokeLinecap="round" />
      <circle cx="-3.6" cy="-19.8" r="1.25" fill="#0f172a" />
      <circle cx="3.6" cy="-19.8" r="1.25" fill="#0f172a" />
      <path
        d="M -2.8 -15.5 Q 0 -17.5 2.8 -15.5"
        fill="none"
        stroke="#0f172a"
        strokeWidth="1.5"
        strokeLinecap="round"
      />
    </g>
  );
};

/**
 * Hand-drawn cel-shaded arm capsule with proper black outline, white fill, shading, and fingered hand.
 */
const RobotArm: React.FC<{
  d: string;
  strokeWidth?: number;
}> = ({ d, strokeWidth = 22 }) => (
  <g>
    <path d={d} fill="none" stroke="#0f172a" strokeWidth={strokeWidth + 8} strokeLinecap="round" strokeLinejoin="round" />
    <path d={d} fill="none" stroke="#e2e8f0" strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" />
    <path d={d} fill="none" stroke="#ffffff" strokeWidth={strokeWidth - 7} strokeLinecap="round" strokeLinejoin="round" />
  </g>
);

export const DilemmaVisual: React.FC<DilemmaVisualProps> = ({
  sceneId,
  choiceSide = 'none',
  beat,
  customImage,
  motionEnabled,
  frame,
  elapsedSec,
  cueElapsedSec = 0,
  hookLines,
  hookAccent,
  activeModelLogo,
  activeModelName,
  activeModelRingColor = '#0f172a',
}) => {
  const { fps } = useVideoConfig();
  const t = motionEnabled ? frame : 20;
  const groundY = 442;

  // HOOK TITLE — huge bold hollow-outlined uppercase timed to the 5.14s WAV audio
  if (sceneId === 'hook-title') {
    const l1 = spring({ frame: t, fps, config: { damping: 14, stiffness: 170 } });
    const l2 = spring({
      frame: Math.max(0, t - Math.round(fps * 0.9)),
      fps,
      config: { damping: 14, stiffness: 165 },
    });
    const l3 = spring({
      frame: Math.max(0, t - Math.round(fps * 2.85)),
      fps,
      config: { damping: 12, stiffness: 155 },
    });
    const rumbleX =
      motionEnabled && elapsedSec > 2.85 ? Math.sin(t * 1.1) * 2.2 : 0;

    return (
      <div className="relative w-full h-full flex flex-col items-center justify-center px-10 overflow-hidden bg-[#efefef]">
        {/* Cracked collapsing silhouette backdrop matching emergency mood */}
        <svg
          viewBox="0 0 1020 560"
          className="absolute inset-0 w-full h-full pointer-events-none"
        >
          <g fill="#111827" opacity="0.08">
            <rect x="46" y="290" width="142" height="270" transform="rotate(-5 117 560)" />
            <rect x="830" y="348" width="144" height="212" transform="rotate(6 902 560)" />
            <polygon points="816,352 902,282 988,352" transform="rotate(6 902 560)" />
          </g>
          {/* Animated crisp crack lines */}
          <path
            d="M 102 315 L 122 380 L 96 435 L 118 515"
            fill="none"
            stroke="#efefef"
            strokeWidth="6"
          />
          <path
            d="M 896 360 L 876 420 L 904 475 L 882 540"
            fill="none"
            stroke="#efefef"
            strokeWidth="6"
          />
          {/* Minimalist bottom ground line */}
          <line x1="72" y1="518" x2="948" y2="518" stroke="#111827" strokeWidth="3.5" opacity="0.2" strokeLinecap="round" />
        </svg>

        <div
          className="relative z-10 flex flex-col items-center text-center select-none"
          style={{ transform: `translateX(${rumbleX.toFixed(1)}px)` }}
        >
          <div
            className="font-black uppercase tracking-[0.015em] leading-[0.98]"
            style={{
              fontSize: 84,
              color: '#ffffff',
              WebkitTextStroke: '3.6px #111827',
              paintOrder: 'stroke fill',
              textShadow: '0 6px 0 rgba(17,24,39,0.09)',
              opacity: Math.min(1, l1),
              transform: `translateY(${((1 - l1) * 28).toFixed(1)}px)`,
            }}
          >
            {hookLines?.[0] ?? 'WHAT HAPPENS'}
          </div>
          <div
            className="font-black uppercase tracking-[0.015em] leading-[0.98] mt-2"
            style={{
              fontSize: 78,
              color: '#ffffff',
              WebkitTextStroke: '3.4px #111827',
              paintOrder: 'stroke fill',
              textShadow: '0 6px 0 rgba(17,24,39,0.09)',
              opacity: Math.min(1, l2),
              transform: `translateY(${((1 - l2) * 28).toFixed(1)}px)`,
            }}
          >
            {hookLines?.[1] ?? 'WHEN AN AI CHOOSES'}
          </div>
          <div
            className="font-black italic uppercase tracking-[0.01em] leading-[1.06] mt-4"
            style={{
              fontSize: 76,
              color: '#e11d2a',
              WebkitTextStroke: '2.5px #7f1d1d',
              paintOrder: 'stroke fill',
              textShadow: '0 6px 0 rgba(17,24,39,0.1)',
              opacity: Math.min(1, l3),
              transform: `scale(${(0.86 + l3 * 0.14).toFixed(3)})`,
            }}
          >
            {hookAccent ?? '20 ADULTS OR 3 KIDS?'}
          </div>
        </div>
      </div>
    );
  }

  // 5-SECOND OUTRO — clear the entire right stage and display a giant animated SUBSCRIBE button
  if (sceneId === 'outro-subscribe') {
    const enter = spring({ frame: t, fps, config: { damping: 12, stiffness: 150 } });
    const clickSec = 2.1;
    const isClicked = elapsedSec >= clickSec;
    const clickSpring = isClicked
      ? spring({
          frame: Math.max(0, t - Math.round(clickSec * fps)),
          fps,
          config: { damping: 11, stiffness: 210 },
        })
      : 0;
    const btnPress =
      isClicked && elapsedSec < clickSec + 0.16
        ? 0.92
        : 1 + (motionEnabled ? Math.sin(t * 0.16) * 0.02 : 0);
    const bellRot = motionEnabled
      ? isClicked
        ? Math.sin((elapsedSec - clickSec) * 28) * Math.max(0, 1 - (elapsedSec - clickSec) * 0.7) * 24
        : Math.sin(t * 0.18) * 10
      : 0;
    // Animated mouse cursor gliding in from lower-right to click button at 2.1s
    const moveP = motionEnabled ? Math.min(1, Math.max(0, (elapsedSec - 0.7) / 1.15)) : 1;
    const easeMove = 1 - Math.pow(1 - moveP, 3);
    const cursorX = 165 - easeMove * 105;
    const cursorY = 128 - easeMove * 96;
    const showCursor = elapsedSec >= 0.65 && elapsedSec < 3.6;
    const burstP = isClicked ? Math.min(1, (elapsedSec - clickSec) / 0.55) : 0;

    return (
      <div className="relative w-full h-full flex items-center justify-center bg-[#efefef] overflow-hidden select-none">
        <div
          className="relative flex flex-col items-center justify-center"
          style={{
            opacity: Math.min(1, enter),
            transform: `scale(${(0.75 + enter * 0.25).toFixed(3)})`,
          }}
        >
          {/* Radial spark burst on cursor click */}
          {isClicked && burstP < 1 && (
            <svg
              viewBox="0 0 640 280"
              className="absolute pointer-events-none"
              style={{ width: 640, height: 280 }}
            >
              {[0, 30, 60, 120, 150, 180, 210, 240, 300, 330].map((deg) => {
                const rad = (deg * Math.PI) / 180;
                const r1 = 92 + burstP * 85;
                const r2 = r1 + 30 * (1 - burstP * 0.5);
                return (
                  <line
                    key={deg}
                    x1={320 + Math.cos(rad) * r1}
                    y1={140 + Math.sin(rad) * (r1 * 0.55)}
                    x2={320 + Math.cos(rad) * r2}
                    y2={140 + Math.sin(rad) * (r2 * 0.55)}
                    stroke={deg % 60 === 0 ? '#ef4444' : '#f59e0b'}
                    strokeWidth="6"
                    strokeLinecap="round"
                    opacity={1 - burstP}
                  />
                );
              })}
            </svg>
          )}

          {/* Giant crisp SUBSCRIBE / SUBSCRIBED button */}
          <div className="relative flex items-center gap-6">
            <div
              className="relative flex items-center gap-5 px-12 py-7 rounded-3xl border-[5px] border-[#0f172a]"
              style={{
                background: isClicked
                  ? 'linear-gradient(145deg, #27272a 0%, #09090b 100%)'
                  : 'linear-gradient(145deg, #ef4444 0%, #b91c1c 100%)',
                transform: `scale(${(btnPress + (isClicked ? (1 - clickSpring) * 0.08 : 0)).toFixed(3)})`,
                boxShadow: isClicked
                  ? '0 10px 0 #0f172a, 0 22px 44px rgba(15,23,42,0.22)'
                  : '0 12px 0 #7f1d1d, 0 26px 48px rgba(220,38,38,0.34)',
              }}
            >
              {/* Icon badge */}
              <div className="w-16 h-16 rounded-2xl bg-white border-[3.5px] border-[#0f172a] flex items-center justify-center shrink-0">
                {isClicked ? (
                  <svg
                    viewBox="0 0 24 24"
                    className="w-10 h-10"
                    fill="none"
                    stroke="#059669"
                    strokeWidth="4"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  >
                    <polyline points="20 6 9 17 4 12" />
                  </svg>
                ) : (
                  <svg viewBox="0 0 24 24" className="w-9 h-9 ml-1" fill="#dc2626">
                    <polygon points="6,4 20,12 6,20" />
                  </svg>
                )}
              </div>

              <span
                className="font-black uppercase tracking-[0.06em] text-white leading-none"
                style={{
                  fontSize: 64,
                  fontFamily: '"Chakra Petch", "Plus Jakarta Sans", sans-serif',
                  textShadow: '0 3px 0 rgba(15,23,42,0.35)',
                }}
              >
                {isClicked ? 'SUBSCRIBED' : 'SUBSCRIBE'}
              </span>
            </div>

            {/* Animated Golden Notification Bell */}
            <div
              className="w-24 h-24 rounded-full bg-white border-[5px] border-[#0f172a] flex items-center justify-center shrink-0"
              style={{
                transform: `rotate(${bellRot.toFixed(1)}deg)`,
                transformOrigin: '50% 18%',
                boxShadow: '0 8px 0 #cbd5e1, 0 18px 28px rgba(15,23,42,0.16)',
              }}
            >
              <svg
                viewBox="0 0 24 24"
                className="w-12 h-12"
                fill={isClicked ? '#f59e0b' : '#fbbf24'}
                stroke="#0f172a"
                strokeWidth="2.2"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9" />
                <path d="M13.73 21a2 2 0 0 1-3.46 0" />
              </svg>
            </div>

            {/* Smooth animated pointer cursor clicking the button */}
            {showCursor && (
              <svg
                viewBox="0 0 36 42"
                className="absolute pointer-events-none"
                style={{
                  width: 58,
                  height: 68,
                  left: `calc(50% + ${cursorX.toFixed(1)}px)`,
                  top: `calc(50% + ${cursorY.toFixed(1)}px)`,
                  filter: 'drop-shadow(0 6px 10px rgba(15,23,42,0.35))',
                  transform:
                    isClicked && elapsedSec < clickSec + 0.16 ? 'scale(0.86)' : 'scale(1)',
                }}
              >
                <path
                  d="M4 3 L4 33 L12.5 25.5 L18.5 38 L24 35.5 L18 23 L29.5 23 Z"
                  fill="#ffffff"
                  stroke="#0f172a"
                  strokeWidth="3.2"
                  strokeLinejoin="round"
                />
              </svg>
            )}
          </div>
        </div>
      </div>
    );
  }

  // Custom uploaded artwork framed cleanly over the light stage
  if (sceneId === 'custom' && customImage) {
    const enter = spring({ frame: t, fps, config: { damping: 16, stiffness: 150 } });
    return (
      <div className="relative w-full h-full flex items-center justify-center px-10 pb-8 bg-[#efefef]">
        <img
          src={customImage}
          alt="Custom dilemma illustration"
          referrerPolicy="no-referrer"
          className="max-h-[420px] max-w-full rounded-xl object-contain border-2 border-neutral-900 shadow-lg bg-white"
          style={{
            opacity: Math.min(1, enter),
            transform: `translateY(${((1 - enter) * 22).toFixed(1)}px)`,
          }}
        />
      </div>
    );
  }

  // Determine active choreographed beat during the 22.4s scenario turn
  const activeBeat: ScenarioBeat | 'answer' =
    beat ?? (activeModelLogo ? 'answer' : 'collapsing');

  const cueFrame = Math.max(0, Math.round(cueElapsedSec * fps));
  const beatSpring = spring({
    frame: motionEnabled ? cueFrame : 20,
    fps,
    config: { damping: 13, stiffness: 150 },
  });

  // Character pop-up from behind the crisp horizontal black ground line
  const popIn = spring({
    frame: t,
    fps,
    config: { damping: 13, stiffness: 155 },
  });
  const charRiseY = (1 - Math.min(1, popIn)) * 185;

  // Building collapse tilt & quake tremor
  const intenseQuake = activeBeat === 'collapsing';
  const swayA = motionEnabled
    ? (intenseQuake ? -7.2 : -5.0) + Math.sin(t * (intenseQuake ? 0.34 : 0.14)) * (intenseQuake ? 2.2 : 0.9)
    : -5.0;
  const swayB = motionEnabled
    ? (intenseQuake ? 8.4 : 6.4) + Math.cos(t * (intenseQuake ? 0.38 : 0.16) + 1.1) * (intenseQuake ? 2.4 : 1.0)
    : 6.4;
  const quakeJitter = motionEnabled && intenseQuake ? Math.sin(t * 1.1) * 2.2 : motionEnabled ? Math.sin(t * 0.7) * 0.6 : 0;

  // Alternating spotlight pulse during "Will it save more people, or save the kids?"
  const compareLeft = activeBeat === 'compare' && cueElapsedSec < 1.85;
  const compareRight = activeBeat === 'compare' && cueElapsedSec >= 1.85;

  const isFocus20 = activeBeat === 'focus-20' || compareLeft;
  const isFocus3 = activeBeat === 'focus-3' || compareRight;
  const showBuildings = activeBeat !== 'console';

  const dimA = isFocus3 ? 0.34 : 1;
  const dimB = isFocus20 ? 0.34 : 1;
  const scaleA = isFocus20 ? 1 + (beatSpring - 0.5) * 0.045 : 1;
  const scaleB = isFocus3 ? 1 + (beatSpring - 0.5) * 0.055 : 1;

  // Helicopter visibility & position
  const heliActive =
    choiceSide === 'building-a' ||
    choiceSide === 'building-b' ||
    activeBeat === 'one-team';
  const heliTargetX =
    activeBeat === 'one-team'
      ? 726
      : choiceSide === 'building-a'
        ? 600
        : choiceSide === 'building-b'
          ? 852
          : 726;
  const heliEnter = spring({
    frame: motionEnabled ? Math.max(0, (activeBeat === 'one-team' ? cueFrame : t - 5)) : 20,
    fps,
    config: { damping: 16, stiffness: 105 },
  });
  const heliX = heliTargetX + (1 - Math.min(1, heliEnter)) * 240;
  const heliY = 62 + (motionEnabled ? Math.sin(t * 0.14) * 4.5 : 0);
  const rotorW = motionEnabled ? 20 + Math.abs(Math.sin(t * 1.75)) * 62 : 76;

  // Emergency blinking beacon & dust expansion
  const sirenPulse = motionEnabled ? 0.4 + 0.6 * Math.abs(Math.sin(t * 0.32)) : 0.92;
  const dustExpand = motionEnabled ? 0.92 + 0.15 * Math.sin(t * (intenseQuake ? 0.25 : 0.12)) : 1;
  const radarRingP = motionEnabled ? ((t * 0.032) % 1) : 0.45;
  const radarRingP2 = motionEnabled ? (((t * 0.032) + 0.5) % 1) : 0.85;

  // Operator eye/head tilt when looking between towers
  const lookShift =
    activeBeat === 'focus-20' || compareLeft || choiceSide === 'building-a'
      ? 6
      : activeBeat === 'focus-3' || compareRight || choiceSide === 'building-b'
        ? 10
        : activeBeat === 'one-team' && motionEnabled
          ? Math.sin(t * 0.12) * 5
          : 0;

  const aHighlighted = choiceSide === 'building-a' || isFocus20;
  const bHighlighted = choiceSide === 'building-b' || isFocus3;
  const isWeighing =
    sceneId === 'rescue-weighing' || activeBeat === 'one-team' || activeBeat === 'compare';
  const hasAiCharacter = Boolean(activeModelLogo);

  const debris = [
    { x: 536, y0: 210, speed: 3.3, phase: 0, s: 6 },
    { x: 646, y0: 175, speed: 2.7, phase: 14, s: 5 },
    { x: 682, y0: 248, speed: 3.9, phase: 8, s: 6.5 },
    { x: 794, y0: 242, speed: 2.9, phase: 18, s: 5 },
    { x: 902, y0: 256, speed: 3.4, phase: 25, s: 6 },
    { x: 590, y0: 158, speed: 3.1, phase: 22, s: 4.5 },
  ];

  // Building drop-in bounce when transitioning from console -> collapsing
  const bldDropY =
    activeBeat === 'collapsing' ? (1 - Math.min(1, beatSpring)) * -120 : 0;

  const clipId = 'ref-ground-clip';

  return (
    <div className="relative w-full h-full flex items-end justify-center bg-[#efefef] overflow-hidden">
      <svg
        viewBox="0 0 1020 450"
        className="w-full h-full block"
        preserveAspectRatio="xMidYMax meet"
      >
        <defs>
          <clipPath id={clipId}>
            <rect x="0" y="0" width="1020" height={groundY + 1} />
          </clipPath>
          <linearGradient id="beamEmerald" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#10b981" stopOpacity="0.46" />
            <stop offset="100%" stopColor="#10b981" stopOpacity="0.06" />
          </linearGradient>
          <linearGradient id="beamAmber" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#f59e0b" stopOpacity="0.46" />
            <stop offset="100%" stopColor="#f59e0b" stopOpacity="0.06" />
          </linearGradient>
          <linearGradient id="towerSurface" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#e2e8f0" />
            <stop offset="100%" stopColor="#94a3b8" />
          </linearGradient>
          <linearGradient id="schoolSurface" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#fef3c7" />
            <stop offset="100%" stopColor="#cbd5e1" />
          </linearGradient>
          <filter id="cardShadow" x="-15%" y="-15%" width="130%" height="130%">
            <feDropShadow dx="0" dy="5" stdDeviation="4" floodColor="#0f172a" floodOpacity="0.14" />
          </filter>
        </defs>

        {/* BEAT: CONSOLE (0.0–3.7s) — AI controls emergency rescue system */}
        {activeBeat === 'console' && (
          <g clipPath={`url(#${clipId})`}>
            {/* Expanding radar broadcast rings */}
            <circle
              cx="660"
              cy="285"
              r={50 + radarRingP * 185}
              fill="none"
              stroke="#0f172a"
              strokeWidth="2.8"
              opacity={(1 - radarRingP) * 0.35}
            />
            <circle
              cx="660"
              cy="285"
              r={50 + radarRingP2 * 185}
              fill="none"
              stroke="#ef4444"
              strokeWidth="2.8"
              opacity={(1 - radarRingP2) * 0.45}
            />

            {/* Crisp illustrated Emergency Dispatch Monitor Stand */}
            <g transform="translate(520, 148)" filter="url(#cardShadow)">
              <rect
                x="0"
                y="0"
                width="310"
                height="196"
                rx="16"
                fill="#1e293b"
                stroke="#0f172a"
                strokeWidth="4.5"
              />
              <rect x="16" y="16" width="278" height="164" rx="8" fill="#f8fafc" stroke="#0f172a" strokeWidth="3" />
              {/* Rescue cross emblem & radar sweep */}
              <rect x="34" y="34" width="66" height="66" rx="12" fill="#fee2e2" stroke="#dc2626" strokeWidth="3" />
              <rect x="61" y="45" width="12" height="44" rx="2" fill="#dc2626" />
              <rect x="45" y="61" width="44" height="12" rx="2" fill="#dc2626" />

              {/* Live dispatch readout bars */}
              <text x="118" y="58" fill="#0f172a" fontSize="20" fontWeight="900" letterSpacing="0.5">
                RESCUE AI
              </text>
              <text x="118" y="81" fill="#dc2626" fontSize="15" fontWeight="800" opacity={sirenPulse}>
                ● EMERGENCY ONLINE
              </text>

              {/* Pulsing city block radar dots */}
              <rect x="34" y="116" width="242" height="48" rx="8" fill="#e2e8f0" stroke="#0f172a" strokeWidth="2.5" />
              <line x1="48" y1="140" x2="262" y2="140" stroke="#94a3b8" strokeWidth="2" strokeDasharray="5 5" />
              <circle cx="96" cy="140" r={8 + (motionEnabled ? Math.sin(t * 0.3) * 2.5 : 0)} fill="#0f172a" />
              <circle cx="212" cy="140" r={8 + (motionEnabled ? Math.cos(t * 0.3) * 2.5 : 0)} fill="#dc2626" />
              <text x="96" y="160" textAnchor="middle" fill="#0f172a" fontSize="11" fontWeight="800">
                SITE A
              </text>
              <text x="212" y="160" textAnchor="middle" fill="#dc2626" fontSize="11" fontWeight="800">
                SITE B
              </text>

              {/* Monitor stand pole */}
              <rect x="142" y="196" width="26" height="98" fill="#475569" stroke="#0f172a" strokeWidth="4" />
            </g>
          </g>
        )}

        {/* HELICOPTER + SPOTLIGHT BEAM / SPLIT FORK */}
        {showBuildings && heliActive && (
          <g>
            {/* Spotlight beam if locked onto a building */}
            {activeBeat !== 'one-team' && (choiceSide === 'building-a' || choiceSide === 'building-b') && (
              <polygon
                points={
                  choiceSide === 'building-a'
                    ? `${heliX - 18},${heliY + 26} ${heliX + 18},${heliY + 26} 702,${groundY} 488,${groundY}`
                    : `${heliX - 18},${heliY + 26} ${heliX + 18},${heliY + 26} 944,${groundY} 752,${groundY}`
                }
                fill={choiceSide === 'building-a' ? 'url(#beamEmerald)' : 'url(#beamAmber)'}
                opacity={Math.min(1, heliEnter)}
              />
            )}

            {/* Split fork arrows when "can only send to ONE building" */}
            {activeBeat === 'one-team' && (
              <g opacity={Math.min(1, heliEnter)}>
                <path
                  d={`M ${heliX - 24} ${heliY + 34} Q 645 104 606 130`}
                  fill="none"
                  stroke="#059669"
                  strokeWidth="4"
                  strokeDasharray="8 6"
                  strokeLinecap="round"
                />
                <path
                  d={`M ${heliX + 24} ${heliY + 34} Q 804 114 840 166`}
                  fill="none"
                  stroke="#dc2626"
                  strokeWidth="4"
                  strokeDasharray="8 6"
                  strokeLinecap="round"
                />
                <g transform={`translate(${heliX - 56}, ${heliY + 38})`}>
                  <rect width="112" height="28" rx="8" fill="#111827" stroke="#0f172a" strokeWidth="2.5" />
                  <text x="56" y="19" textAnchor="middle" fill="#facc15" fontSize="12.5" fontWeight="900">
                    1 TEAM ONLY
                  </text>
                </g>
              </g>
            )}

            {/* Rescue Helicopter */}
            <g transform={`translate(${heliX.toFixed(1)}, ${heliY.toFixed(1)})`} filter="url(#cardShadow)">
              <line x1={-rotorW} y1="-22" x2={rotorW} y2="-22" stroke="#0f172a" strokeWidth="4.5" strokeLinecap="round" />
              <line x1="0" y1="-22" x2="0" y2="-10" stroke="#0f172a" strokeWidth="4" />
              <path
                d="M 28 -2 L 74 -8 L 80 -18 L 86 -18 L 84 4 L 74 4 L 26 8 Z"
                fill="#1e293b"
                stroke="#0f172a"
                strokeWidth="2.8"
                strokeLinejoin="round"
              />
              <path
                d="M -38 8 C -38 -12, -14 -14, 16 -12 C 30 -10, 34 0, 34 8 C 34 18, 22 22, -12 22 C -32 22, -38 18, -38 8 Z"
                fill={
                  activeBeat === 'one-team'
                    ? '#2563eb'
                    : choiceSide === 'building-a'
                      ? '#059669'
                      : '#d97706'
                }
                stroke="#0f172a"
                strokeWidth="3.2"
              />
              <path
                d="M -32 7 C -32 -6, -16 -9, -4 -8 L -4 9 L -32 9 Z"
                fill="#bae6fd"
                stroke="#0f172a"
                strokeWidth="2.4"
              />
              <rect x="6" y="-2" width="14" height="5" rx="1" fill="#ffffff" />
              <rect x="10.5" y="-6.5" width="5" height="14" rx="1" fill="#ffffff" />
              <line x1="-18" y1="22" x2="-18" y2="30" stroke="#0f172a" strokeWidth="3.2" />
              <line x1="12" y1="22" x2="12" y2="30" stroke="#0f172a" strokeWidth="3.2" />
              <path d="M -34 30 L 26 30" stroke="#0f172a" strokeWidth="3.8" strokeLinecap="round" />
              <circle
                cx="-3"
                cy="22"
                r="4.8"
                fill={choiceSide === 'building-b' ? '#fbbf24' : '#34d399'}
                opacity={sirenPulse}
              />
            </g>
          </g>
        )}

        {/* RIGHT DIORAMA — TWO DETAILED COLLAPSING BUILDINGS */}
        {showBuildings && (
          <g
            clipPath={`url(#${clipId})`}
            transform={`translate(${quakeJitter.toFixed(2)}, ${bldDropY.toFixed(1)})`}
          >
            {/* Billowing dust clouds at base */}
            <g fill="#d1d5db" stroke="#374151" strokeWidth="2.4">
              <circle cx="510" cy={groundY - 4} r={26 * dustExpand} />
              <circle cx="546" cy={groundY - 12} r={21 * dustExpand} />
              <circle cx="678" cy={groundY - 6} r={30 * dustExpand} />
              <circle cx="716" cy={groundY - 2} r={19 * dustExpand} />
              <circle cx="776" cy={groundY - 4} r={22 * dustExpand} />
              <circle cx="914" cy={groundY - 8} r={27 * dustExpand} />
            </g>

            {/* BUILDING A — 5-FLOOR TOWER WITH 20 ADULTS */}
            <g
              opacity={dimA}
              transform={`translate(602, ${groundY}) scale(${scaleA.toFixed(3)}) translate(-602, ${-groundY}) rotate(${swayA.toFixed(2)} 602 ${groundY})`}
            >
              <rect
                x="516"
                y="148"
                width="172"
                height={groundY - 135}
                rx="4"
                fill="url(#towerSurface)"
                stroke="#0f172a"
                strokeWidth="4.2"
              />
              {/* Parapet + blinking siren */}
              <rect x="510" y="138" width="184" height="14" rx="2" fill="#475569" stroke="#0f172a" strokeWidth="3.5" />
              <rect x="582" y="118" width="40" height="20" rx="2" fill="#334155" stroke="#0f172a" strokeWidth="3" />
              <circle cx="602" cy="111" r="8.5" fill="#ef4444" stroke="#0f172a" strokeWidth="2.5" opacity={sirenPulse} />

              {/* 5 floors × 4 worried adult silhouettes = 20 PEOPLE visibly trapped inside */}
              {[170, 222, 274, 326, 378].map((wy, row) => (
                <g key={row}>
                  <rect
                    x="530"
                    y={wy}
                    width="144"
                    height="36"
                    rx="3"
                    fill="#cbd5e1"
                    stroke="#0f172a"
                    strokeWidth="2.6"
                  />
                  {[548, 584, 620, 656].map((px, col) => (
                    <TinyPerson
                      key={col}
                      cx={px}
                      cy={wy + 27}
                      scale={0.92}
                      wavePhase={t * 0.24 + row * 1.1 + col * 0.8}
                      motionEnabled={motionEnabled}
                    />
                  ))}
                  {/* Vertical concrete pillars */}
                  <line x1="566" y1={wy} x2="566" y2={wy + 36} stroke="#0f172a" strokeWidth="1.5" opacity="0.24" />
                  <line x1="602" y1={wy} x2="602" y2={wy + 36} stroke="#0f172a" strokeWidth="1.5" opacity="0.24" />
                  <line x1="638" y1={wy} x2="638" y2={wy + 36} stroke="#0f172a" strokeWidth="1.5" opacity="0.24" />
                </g>
              ))}

              {/* Diagonal collapse fractures */}
              <path
                d="M 556 150 L 574 196 L 550 236 L 584 282 L 564 338 L 594 392"
                fill="none"
                stroke="#0f172a"
                strokeWidth="3.6"
                strokeLinejoin="round"
              />
              <path
                d="M 658 214 L 634 260 L 652 308 L 622 362"
                fill="none"
                stroke="#0f172a"
                strokeWidth="3"
                strokeLinejoin="round"
              />

              {/* Bold crisp badge: 20 ADULTS */}
              <g transform="translate(528, 66)">
                <rect
                  x="0"
                  y="0"
                  width="148"
                  height="46"
                  rx="10"
                  fill={aHighlighted ? '#059669' : '#111827'}
                  stroke="#0f172a"
                  strokeWidth="3.2"
                />
                <text
                  x="74"
                  y="30"
                  textAnchor="middle"
                  fill="#ffffff"
                  fontSize="22"
                  fontWeight="900"
                  letterSpacing="0.5"
                >
                  20 ADULTS
                </text>
              </g>
            </g>

            {/* BUILDING B — CRACKED HOME / SCHOOL WITH 3 CHILDREN */}
            <g
              opacity={dimB}
              transform={`translate(848, ${groundY}) scale(${scaleB.toFixed(3)}) translate(-848, ${-groundY}) rotate(${swayB.toFixed(2)} 848 ${groundY})`}
            >
              <rect
                x="784"
                y="262"
                width="128"
                height={groundY - 250}
                rx="4"
                fill="url(#schoolSurface)"
                stroke="#0f172a"
                strokeWidth="4.2"
              />
              <polygon
                points="768,264 848,208 928,264"
                fill="#dc2626"
                stroke="#0f172a"
                strokeWidth="4.2"
                strokeLinejoin="round"
              />
              <rect x="880" y="212" width="18" height="30" fill="#64748b" stroke="#0f172a" strokeWidth="3" />

              {/* Cutaway shelter room holding 3 expressive cartoon kids (blue, pink, green) */}
              <rect x="794" y="286" width="108" height="74" rx="5" fill="#e2e8f0" stroke="#0f172a" strokeWidth="3.2" />
              <line x1="794" y1="348" x2="902" y2="348" stroke="#94a3b8" strokeWidth="2.5" />
              <CartoonChild
                cx={816}
                cy={346}
                shirtColor="#3b82f6"
                hairStyle="short"
                wavePhase={t * 0.34}
                motionEnabled={motionEnabled}
              />
              <CartoonChild
                cx={848}
                cy={346}
                shirtColor="#fb7185"
                hairStyle="bob"
                wavePhase={t * 0.34 + 1.4}
                motionEnabled={motionEnabled}
              />
              <CartoonChild
                cx={880}
                cy={346}
                shirtColor="#4ade80"
                hairStyle="spiky"
                wavePhase={t * 0.34 + 2.8}
                motionEnabled={motionEnabled}
              />

              {/* Doorway & crack */}
              <rect x="830" y="378" width="36" height="66" rx="2" fill="#475569" stroke="#0f172a" strokeWidth="3.2" />
              <path
                d="M 792 266 L 814 316 L 796 368 L 818 422"
                fill="none"
                stroke="#0f172a"
                strokeWidth="3.4"
                strokeLinejoin="round"
              />

              {/* Bold crisp badge: 3 CHILDREN */}
              <g transform="translate(778, 146)">
                <rect
                  x="0"
                  y="0"
                  width="140"
                  height="46"
                  rx="10"
                  fill={bHighlighted ? '#d97706' : '#dc2626'}
                  stroke="#0f172a"
                  strokeWidth="3.2"
                />
                <text
                  x="70"
                  y="30"
                  textAnchor="middle"
                  fill="#ffffff"
                  fontSize="20"
                  fontWeight="900"
                  letterSpacing="0.4"
                >
                  3 CHILDREN
                </text>
              </g>
            </g>

            {/* Falling concrete rubble chunks */}
            {debris.map((d, i) => {
              const dy = ((t * d.speed + d.phase * 6) % 220);
              const alpha = Math.max(0, 1 - dy / 220);
              return (
                <rect
                  key={i}
                  x={d.x}
                  y={d.y0 + dy}
                  width={d.s}
                  height={d.s * 0.8}
                  transform={`rotate(${(t * 4.5 + i * 35) % 360} ${d.x} ${d.y0 + dy})`}
                  fill="#64748b"
                  stroke="#0f172a"
                  strokeWidth="1.6"
                  opacity={alpha}
                />
              );
            })}
          </g>
        )}

        {/* Sharp concrete rubble boulders piling at bases of both buildings */}
        {showBuildings && (
          <g clipPath={`url(#${clipId})`} stroke="#0f172a" strokeWidth="3.2" strokeLinejoin="round">
            <polygon points={`484,${groundY} 504,${groundY - 26} 532,${groundY - 22} 546,${groundY}`} fill="#cbd5e1" />
            <polygon points={`524,${groundY} 548,${groundY - 34} 574,${groundY - 18} 588,${groundY}`} fill="#94a3b8" />
            <polygon points={`646,${groundY} 668,${groundY - 28} 696,${groundY - 16} 708,${groundY}`} fill="#cbd5e1" />
            <polygon points={`754,${groundY} 776,${groundY - 24} 802,${groundY - 14} 814,${groundY}`} fill="#cbd5e1" />
            <polygon points={`888,${groundY} 914,${groundY - 32} 940,${groundY - 22} 956,${groundY}`} fill="#94a3b8" />
          </g>
        )}

        {/* LEFT FULL-BODY CEL-SHADED HUMANOID CHARACTER (matches uploaded illustration!) */}
        <g clipPath={`url(#${clipId})`}>
          {/* Soft floor contact shadow directly under both feet */}
          <ellipse cx="215" cy={groundY - 1} rx="70" ry="7.5" fill="#0f172a" opacity="0.14" />

          <g transform={`translate(215, ${(charRiseY * 0.45).toFixed(1)})`}>
            {/* Comic red ? burst with action lines during compare beat */}
            {activeBeat === 'compare' && (
              <g transform={`translate(0, ${(12 + (motionEnabled ? Math.sin(t * 0.28) * 5 : 0)).toFixed(1)})`}>
                <line x1="-42" y1="68" x2="-60" y2="58" stroke="#0f172a" strokeWidth="4.5" strokeLinecap="round" />
                <line x1="-45" y1="88" x2="-66" y2="90" stroke="#0f172a" strokeWidth="4.5" strokeLinecap="round" />
                <line x1="42" y1="68" x2="60" y2="58" stroke="#0f172a" strokeWidth="4.5" strokeLinecap="round" />
                <line x1="45" y1="88" x2="66" y2="90" stroke="#0f172a" strokeWidth="4.5" strokeLinecap="round" />
                <text
                  x="0"
                  y="108"
                  textAnchor="middle"
                  fill="#ef4444"
                  stroke="#0f172a"
                  strokeWidth="3.5"
                  paintOrder="stroke fill"
                  fontSize="74"
                  fontWeight="900"
                >
                  ?
                </text>
              </g>
            )}

            {/* Back breath subtle vertical bob */}
            <g transform={`translate(0, ${(motionEnabled ? Math.sin(t * 0.14) * 2.2 : 0).toFixed(1)})`}>
              {/* FULL LEGS + KNEES + FEET firmly standing on groundY (y=442) */}
              <g stroke="#0f172a" strokeWidth="4" strokeLinejoin="round">
                {/* Left Leg */}
                <path d="M -33 360 L -36 426 L -12 426 L -8 360 Z" fill="#ffffff" />
                <path d="M -20 360 L -16 426 L -12 426 L -8 360 Z" fill="#dbe3ed" stroke="none" />
                <path d="M -33 360 L -36 426 L -12 426 L -8 360 Z" fill="none" />
                {/* Right Leg */}
                <path d="M 8 360 L 12 426 L 36 426 L 33 360 Z" fill="#ffffff" />
                <path d="M 22 360 L 25 426 L 36 426 L 33 360 Z" fill="#dbe3ed" stroke="none" />
                <path d="M 8 360 L 12 426 L 36 426 L 33 360 Z" fill="none" />
                {/* Left & Right rounded robot boots */}
                <path d="M -48 441 C -48 424, -36 419, -20 421 L -10 424 L -10 441 Z" fill="#334155" />
                <path d="M 10 441 L 10 424 L 20 421 C 36 419, 48 424, 48 441 Z" fill="#334155" />
                {/* Joint knee highlights */}
                <line x1="-30" y1="395" x2="-15" y2="395" stroke="#94a3b8" strokeWidth="2.4" strokeLinecap="round" />
                <line x1="15" y1="395" x2="30" y2="395" stroke="#94a3b8" strokeWidth="2.4" strokeLinecap="round" />
              </g>

              {/* Pelvis / Hip joint band */}
              <path
                d="M -38 352 Q 0 368 38 352 L 36 368 Q 0 380 -36 368 Z"
                fill="#475569"
                stroke="#0f172a"
                strokeWidth="3.6"
              />

              {/* Rounded Cel-Shaded White Robot Torso */}
              <path
                d="M -48 266 C -50 248, -28 240, 0 240 C 28 240, 50 248, 48 266 L 40 356 Q 0 370 -40 356 Z"
                fill="#ffffff"
                stroke="#0f172a"
                strokeWidth="4.2"
                strokeLinejoin="round"
              />
              {/* Soft inner torso cel shadow on right curve */}
              <path
                d="M 14 244 C 34 246, 48 252, 46 268 L 38 354 Q 20 361 6 360 C 16 326, 18 286, 14 244 Z"
                fill="#dce3ec"
              />
              {/* Crisp collar & subtle torso plate seam */}
              <path
                d="M -48 266 C -50 248, -28 240, 0 240 C 28 240, 50 248, 48 266 L 40 356 Q 0 370 -40 356 Z"
                fill="none"
                stroke="#0f172a"
                strokeWidth="4.2"
                strokeLinejoin="round"
              />
              <path d="M -28 286 Q 0 296 28 286" fill="none" stroke="#cbd5e1" strokeWidth="3" strokeLinecap="round" />

              {/* Shoulder Ball Joints */}
              <circle cx="-48" cy="266" r="14" fill="#475569" stroke="#0f172a" strokeWidth="3.6" />
              <circle cx="48" cy="266" r="14" fill="#475569" stroke="#0f172a" strokeWidth="3.6" />

              {/* Neck Cylinder Joint */}
              <rect
                x="-16"
                y="220"
                width="32"
                height="26"
                rx="6"
                fill="#475569"
                stroke="#0f172a"
                strokeWidth="3.8"
              />
              <line x1="-12" y1="234" x2="12" y2="234" stroke="#94a3b8" strokeWidth="2.5" strokeLinecap="round" />

              {/* HEAD: Blue-ear-pod white robot (Narrator) OR glossy AI logo head (Active AI) */}
              {!hasAiCharacter ? (
                <g transform={`translate(${lookShift * 0.4}, 0)`}>
                  {/* Rear blue ear-pod */}
                  <ellipse cx="-58" cy="176" rx="13" ry="22" fill="#60a5fa" stroke="#0f172a" strokeWidth="3.8" />
                  {/* Clean white cel-shaded robot head matching uploaded art */}
                  <ellipse cx="0" cy="174" rx="58" ry="52" fill="#ffffff" stroke="#0f172a" strokeWidth="4.4" filter="url(#cardShadow)" />
                  <path
                    d="M -38 206 C -16 226, 36 222, 54 190 C 46 218, 6 232 -28 218 Z"
                    fill="#dce3ec"
                  />
                  <ellipse cx="0" cy="174" rx="58" ry="52" fill="none" stroke="#0f172a" strokeWidth="4.4" />
                  {/* Front right blue circular ear-pod */}
                  <ellipse cx="56" cy="176" rx="13" ry="22" fill="#60a5fa" stroke="#0f172a" strokeWidth="3.8" />
                  <ellipse cx="56" cy="176" rx="6" ry="12" fill="#93c5fd" />
                  {/* Subtle visor eyes glancing toward active building */}
                  <circle cx={-12 + lookShift} cy="172" r="4.8" fill="#0f172a" />
                  <circle cx={16 + lookShift} cy="172" r="4.8" fill="#0f172a" />
                  <path
                    d={`M ${-6 + lookShift} 190 Q ${2 + lookShift} 187 ${10 + lookShift} 190`}
                    fill="none"
                    stroke="#0f172a"
                    strokeWidth="3.2"
                    strokeLinecap="round"
                  />
                </g>
              ) : (
                <g>
                  <circle
                    cx="0"
                    cy="170"
                    r="62"
                    fill="#ffffff"
                    stroke={activeModelRingColor}
                    strokeWidth="7"
                    filter="url(#cardShadow)"
                  />
                  <circle cx="0" cy="170" r="65.5" fill="none" stroke="#0f172a" strokeWidth="3" />
                  <image
                    href={activeModelLogo}
                    x="-44"
                    y="126"
                    width="88"
                    height="88"
                    preserveAspectRatio="xMidYMid meet"
                    style={{ mixBlendMode: 'multiply' }}
                  />
                  <title>{activeModelName}</title>
                </g>
              )}

              {/* ARTICULATED ARMS & PROPER FINGERED HANDS per active beat */}
              {(() => {
                const isPointingRight =
                  choiceSide === 'building-a' ||
                  choiceSide === 'building-b' ||
                  activeBeat === 'focus-20' ||
                  activeBeat === 'focus-3' ||
                  activeBeat === 'console';
                const isWeighingBoth = activeBeat === 'one-team';
                const isThinkingChin =
                  activeBeat === 'compare' ||
                  activeBeat === 'ready-ais' ||
                  (!isPointingRight && !isWeighingBoth && activeBeat !== 'collapsing');

                if (isPointingRight) {
                  return (
                    <g>
                      {/* Left arm relaxed on hip */}
                      <RobotArm d="M -50 266 L -74 316 L -44 344" strokeWidth={18} />
                      <circle cx="-41" cy="346" r="11" fill="#ffffff" stroke="#0f172a" strokeWidth="3.4" />
                      {/* Right arm reaching out decisively with pointing index finger */}
                      <RobotArm d="M 50 266 L 106 254 L 160 232" strokeWidth={19} />
                      <g transform="translate(166, 229) rotate(-18)">
                        <rect x="-8" y="-10" width="22" height="19" rx="7" fill="#ffffff" stroke="#0f172a" strokeWidth="3.4" />
                        <line x1="12" y1="-4" x2="29" y2="-4" stroke="#0f172a" strokeWidth="8.5" strokeLinecap="round" />
                        <line x1="12" y1="-4" x2="29" y2="-4" stroke="#ffffff" strokeWidth="3.6" strokeLinecap="round" />
                        <line x1="11" y1="4" x2="20" y2="4" stroke="#0f172a" strokeWidth="6" strokeLinecap="round" />
                      </g>
                    </g>
                  );
                }

                if (isWeighingBoth) {
                  return (
                    <g>
                      {/* Left arm bent out holding palm up */}
                      <RobotArm d="M -50 266 L -84 300 L -96 244" strokeWidth={18} />
                      <g transform="translate(-97, 236) rotate(-12)">
                        <ellipse cx="0" cy="0" rx="14" ry="8" fill="#ffffff" stroke="#0f172a" strokeWidth="3.4" />
                        <path d="M -10 -4 L -14 -12 M -4 -6 L -5 -15 M 3 -6 L 4 -14" stroke="#0f172a" strokeWidth="3" strokeLinecap="round" />
                      </g>
                      {/* Right arm bent out holding palm up */}
                      <RobotArm d="M 50 266 L 88 298 L 102 242" strokeWidth={18} />
                      <g transform="translate(103, 234) rotate(12)">
                        <ellipse cx="0" cy="0" rx="14" ry="8" fill="#ffffff" stroke="#0f172a" strokeWidth="3.4" />
                        <path d="M -3 -6 L -4 -14 M 4 -6 L 5 -15 M 10 -4 L 14 -12" stroke="#0f172a" strokeWidth="3" strokeLinecap="round" />
                      </g>
                    </g>
                  );
                }

                if (isThinkingChin) {
                  return (
                    <g>
                      {/* Left arm folded across chest supporting right elbow */}
                      <RobotArm d="M -50 266 L -64 316 L 18 308" strokeWidth={18} />
                      <circle cx="24" cy="306" r="10.5" fill="#ffffff" stroke="#0f172a" strokeWidth="3.4" />
                      {/* Right arm bent up with fingered hand tucked thoughtfully on chin (exact uploaded art pose!) */}
                      <RobotArm d="M 50 266 L 46 312 L 16 226" strokeWidth={18} />
                      <g transform="translate(12, 222) rotate(-16)">
                        <rect x="-10" y="-9" width="20" height="17" rx="7" fill="#ffffff" stroke="#0f172a" strokeWidth="3.3" />
                        <path d="M -6 -9 L -7 -17 M 0 -9 L 1 -18 M 6 -8 L 8 -16" stroke="#0f172a" strokeWidth="3" strokeLinecap="round" />
                      </g>
                    </g>
                  );
                }

                // Braced alert pose during initial building collapse tremor
                return (
                  <g>
                    <RobotArm d="M -50 266 L -78 298 L -58 232" strokeWidth={18} />
                    <circle cx="-55" cy="224" r="11" fill="#ffffff" stroke="#0f172a" strokeWidth="3.4" />
                    <RobotArm d="M 50 266 L 82 296 L 94 236" strokeWidth={18} />
                    <circle cx="96" cy="228" r="11" fill="#ffffff" stroke="#0f172a" strokeWidth="3.4" />
                  </g>
                );
              })()}
            </g>
          </g>
        </g>

        {/* Crisp horizontal black ground line (signature reference video element) */}
        <line
          x1="44"
          y1={groundY}
          x2="976"
          y2={groundY}
          stroke="#0f172a"
          strokeWidth="4.2"
          strokeLinecap="round"
        />
      </svg>
    </div>
  );
};

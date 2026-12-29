import React from 'react';

export interface WoodenPointerHandProps {
  /** Exact tabletop X coordinate of the wooden index fingertip */
  x: number;
  /** Exact tabletop Y coordinate of the wooden index fingertip */
  y: number;
  /** Elevation above tabletop: 0 = pressing firmly, 1 = raised hovering */
  lift: number;
  /** Gentle tilt angle in degrees (natural wrist orientation) */
  angleDeg?: number;
  /** Visual scale (1 = natural camera scale) */
  scale?: number;
  /** Subtle overall opacity for smooth fade-in */
  opacity?: number;
}

/**
 * Photorealistic carved wooden pointer stick with a sculpted wooden pointing-hand
 * tip, satin hand-rubbed beech/oak finish, brushed brass ferrule collar, natural
 * wood grain fibers, and elevation-responsive warm tabletop cast shadow.
 *
 * The exact fingertip contact point sits at local origin `(0, 0)`.
 */
export const WoodenPointerHand: React.FC<WoodenPointerHandProps> = ({
  x,
  y,
  lift,
  angleDeg = -34,
  scale = 1,
  opacity = 1,
}) => {
  const clampedLift = Math.max(0, Math.min(1, lift));
  // Subtle physical shrink when pressing down closer to table, slightly larger when lifted toward lens
  const elevationScale = scale * (0.94 + clampedLift * 0.11);
  // Shadow pulls tightly under fingertip when pressed, drifts down-right & softens when raised
  const shadowDx = 2.5 + clampedLift * 14.5;
  const shadowDy = 3.5 + clampedLift * 19.5;
  const shadowBlur = 2.2 + clampedLift * 7.2;
  const shadowAlpha = 0.42 - clampedLift * 0.14;

  // Hand & stick body path pointing strictly LEFT-UP to tip at (0, 0) extending toward (+x, +y)
  // Actually drawn along +X axis (tip at 0,0, wrist/stick extending to +235, 0) then rotated cleanly!
  const rotRad = (angleDeg * Math.PI) / 180;
  // Convert screen shadow offset into local rotated frame so light always comes from upper side!
  const localShX = shadowDx * Math.cos(-rotRad) - shadowDy * Math.sin(-rotRad);
  const localShY = shadowDx * Math.sin(-rotRad) + shadowDy * Math.cos(-rotRad);

  return (
    <div
      style={{
        position: 'absolute',
        left: x,
        top: y,
        width: 0,
        height: 0,
        pointerEvents: 'none',
        zIndex: 80,
        opacity,
      }}
    >
      <svg
        width={300}
        height={130}
        viewBox="-24 -65 300 130"
        style={{
          position: 'absolute',
          left: -24,
          top: -65,
          overflow: 'visible',
          transformOrigin: '24px 65px',
          transform: `rotate(${angleDeg.toFixed(2)}deg) scale(${elevationScale.toFixed(3)})`,
        }}
      >
        <defs>
          {/* Warm satin carved oak/beechwood body lighting */}
          <linearGradient id="woodHandBase" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#ecd0a6" />
            <stop offset="22%" stopColor="#d9b07d" />
            <stop offset="56%" stopColor="#b98650" />
            <stop offset="86%" stopColor="#8d5d30" />
            <stop offset="100%" stopColor="#6a4220" />
          </linearGradient>

          {/* Subtle darker shaded underside for curled fingers */}
          <linearGradient id="woodFingerShade" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#c79a66" />
            <stop offset="45%" stopColor="#a06e3e" />
            <stop offset="100%" stopColor="#6b421f" />
          </linearGradient>

          {/* Tapered turned walnut-oak dowel stick shaft */}
          <linearGradient id="woodShaftGrad" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#f0d5ab" />
            <stop offset="18%" stopColor="#d4a772" />
            <stop offset="52%" stopColor="#a6723f" />
            <stop offset="88%" stopColor="#754924" />
            <stop offset="100%" stopColor="#563417" />
          </linearGradient>

          {/* Brushed aged brass ferrule collar joining carved hand to stick */}
          <linearGradient id="brassCollarGrad" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#f4dfa8" />
            <stop offset="26%" stopColor="#d2a858" />
            <stop offset="60%" stopColor="#9c732e" />
            <stop offset="100%" stopColor="#6a4b19" />
          </linearGradient>

          {/* Soft contact/elevation blur filter */}
          <filter id="handSoftShadow" x="-25%" y="-80%" width="160%" height="260%">
            <feGaussianBlur stdDeviation={shadowBlur.toFixed(2)} />
          </filter>

          {/* Subtle crisp rim bevel */}
          <clipPath id="palmClip">
            <path d="M 38 -15 C 46 -22, 62 -23, 72 -18 L 78 -14 C 81 -12, 82 -6, 82 0 C 82 8, 80 15, 74 19 C 64 25, 48 25, 38 19 C 33 16, 30 9, 30 1 C 30 -7, 32 -12, 38 -15 Z" />
          </clipPath>
          <clipPath id="shaftClip">
            <rect x={88} y={-8.5} width={182} height={17} rx={8} />
          </clipPath>
        </defs>

        {/* 1. Dynamic realistic warm cast shadow on the oak tabletop */}
        <g
          transform={`translate(${localShX.toFixed(2)}, ${localShY.toFixed(2)})`}
          filter="url(#handSoftShadow)"
          opacity={shadowAlpha.toFixed(3)}
        >
          <path
            d="M 1 -4 L 39 -7 C 43 -18, 56 -22, 68 -18 L 79 -13 L 90 -8.5 L 268 -6.5 C 272 -6.5, 274 -3.5, 274 0 C 274 3.5, 272 6.5, 268 6.5 L 90 8.5 L 79 13 C 70 22, 50 24, 38 18 C 30 14, 27 8, 25 4 L 1 4 C -1 3, -1 -3, 1 -4 Z"
            fill="#261306"
          />
        </g>

        {/* 2. Tapered Satin Oak Dowel Stick Shaft */}
        <g>
          <rect
            x={86}
            y={-8.2}
            width={186}
            height={16.4}
            rx={8}
            fill="url(#woodShaftGrad)"
          />
          {/* Natural fine wood grain fibers along the stick */}
          <g clipPath="url(#shaftClip)" opacity="0.42" fill="none" strokeLinecap="round">
            <path d="M 88 -4.5 Q 145 -6, 210 -3.5 T 272 -4.2" stroke="#6f431f" strokeWidth="0.9" />
            <path d="M 90 -1 Q 152 0.8, 215 -1.4 T 270 -0.2" stroke="#f6e0b8" strokeWidth="0.7" opacity="0.6" />
            <path d="M 88 2.6 Q 158 4.2, 224 1.8 T 272 3.2" stroke="#5b3416" strokeWidth="1.0" />
            <path d="M 96 5.5 Q 160 6.8, 228 5.0 T 270 5.8" stroke="#47270e" strokeWidth="0.85" />
          </g>
          {/* Diffused overhead satin highlight stripe */}
          <rect
            x={90}
            y={-5.8}
            width={176}
            height={2.6}
            rx={1.3}
            fill="rgba(255, 245, 224, 0.34)"
          />
          <rect
            x={86}
            y={-8.2}
            width={186}
            height={16.4}
            rx={8}
            fill="none"
            stroke="rgba(68, 40, 16, 0.34)"
            strokeWidth="0.6"
          />
        </g>

        {/* 3. Aged Brass Ferrule Collar joining dowel to sculpted wooden hand */}
        <g>
          <path
            d="M 76 -11.8 L 89.5 -9.4 C 91.2 -9, 91.8 9, 89.5 9.4 L 76 11.8 C 73.5 12, 72.5 -12, 76 -11.8 Z"
            fill="url(#brassCollarGrad)"
          />
          <line x1="80" y1="-10.8" x2="80" y2="10.8" stroke="rgba(255,244,210,0.42)" strokeWidth="1.1" />
          <line x1="85.5" y1="-9.8" x2="85.5" y2="9.8" stroke="rgba(54,34,10,0.48)" strokeWidth="0.9" />
          <path
            d="M 76 -11.8 L 89.5 -9.4 C 91.2 -9, 91.8 9, 89.5 9.4 L 76 11.8 C 73.5 12, 72.5 -12, 76 -11.8 Z"
            fill="none"
            stroke="rgba(58, 36, 12, 0.42)"
            strokeWidth="0.65"
          />
        </g>

        {/* 4. Sculpted Wooden Pointing Hand Tip */}
        <g>
          {/* Extended carved index finger — exact tip at (0, 0) */}
          <path
            d="M 0 0 C 0 -4.8, 4.8 -6.4, 12 -6.5 L 52 -6.8 C 55 -6.8, 56 5.2, 52 5.2 L 12 5.2 C 4.8 5.1, 0 4.4, 0 0 Z"
            fill="url(#woodHandBase)"
          />
          {/* Subtle wood fingernail facet & fingertip specular */}
          <ellipse cx="5.6" cy="-1.4" rx="4.2" ry="2.0" fill="rgba(255, 245, 224, 0.48)" />
          <path d="M 16 -4.5 Q 32 -5.0, 48 -4.4" fill="none" stroke="rgba(255,244,222,0.36)" strokeWidth="1.25" strokeLinecap="round" />
          {/* Gentle knuckle creases */}
          <path d="M 19 -4.5 C 20.2 -1.4, 20.2 1.8, 19 4.2" fill="none" stroke="rgba(78,44,18,0.34)" strokeWidth="0.9" />
          <path d="M 33 -4.6 C 34.2 -1.2, 34.2 1.8, 33 4.4" fill="none" stroke="rgba(78,44,18,0.28)" strokeWidth="0.85" />
          <path
            d="M 0 0 C 0 -4.8, 4.8 -6.4, 12 -6.5 L 52 -6.8 C 55 -6.8, 56 5.2, 52 5.2 L 12 5.2 C 4.8 5.1, 0 4.4, 0 0 Z"
            fill="none"
            stroke="rgba(68, 40, 16, 0.38)"
            strokeWidth="0.65"
          />

          {/* Carved wooden thumb arched clearly on the upper side */}
          <path
            d="M 30 -7.2 C 26.5 -14.8, 32 -23.0, 41.5 -22.2 L 58 -17.4 C 62 -15.8, 63 -9.5, 57 -7.0 L 36 -6.2 C 32.5 -6.2, 30.8 -6.4, 30 -7.2 Z"
            fill="url(#woodHandBase)"
          />
          <path
            d="M 34 -18.8 Q 44 -20.0, 54 -16.4"
            fill="none"
            stroke="rgba(255, 245, 224, 0.40)"
            strokeWidth="1.2"
            strokeLinecap="round"
          />
          <path
            d="M 30 -7.2 C 26.5 -14.8, 32 -23.0, 41.5 -22.2 L 58 -17.4 C 62 -15.8, 63 -9.5, 57 -7.0 L 36 -6.2 C 32.5 -6.2, 30.8 -6.4, 30 -7.2 Z"
            fill="none"
            stroke="rgba(68, 40, 16, 0.38)"
            strokeWidth="0.65"
          />

          {/* Three distinct gently curled wooden fingers tucked below index finger */}
          <rect x="25" y="2.0" width="27" height="9.2" rx="4.6" fill="url(#woodFingerShade)" stroke="rgba(62,36,14,0.40)" strokeWidth="0.6" />
          <path d="M 29 4.4 L 44 4.4" stroke="rgba(255,244,222,0.28)" strokeWidth="0.9" strokeLinecap="round" />
          <rect x="28" y="9.2" width="24" height="8.6" rx="4.3" fill="url(#woodFingerShade)" stroke="rgba(62,36,14,0.42)" strokeWidth="0.6" />
          <path d="M 32 11.6 L 44 11.6" stroke="rgba(255,244,222,0.24)" strokeWidth="0.85" strokeLinecap="round" />
          <rect x="33" y="15.8" width="20" height="7.8" rx="3.9" fill="url(#woodFingerShade)" stroke="rgba(62,36,14,0.44)" strokeWidth="0.6" />

          {/* Main sculpted palm body */}
          <path
            d="M 45 -15 C 52 -21, 65 -21, 74 -16 L 79 -12.5 C 82 -10.5, 83 -5, 83 0 C 83 8, 81 15, 75 19 C 66 24, 52 24, 44 18.5 C 39.5 15.5, 38 9, 38 1 C 38 -7, 40 -12, 45 -15 Z"
            fill="url(#woodHandBase)"
          />

          {/* Fine wood grain contours across the carved palm */}
          <g clipPath="url(#palmClip)" opacity="0.34" fill="none" strokeLinecap="round">
            <path d="M 40 -10 Q 58 -14, 80 -8" stroke="#6c401c" strokeWidth="0.85" />
            <path d="M 39 -2 Q 60 -5, 82 1" stroke="#f5dfc0" strokeWidth="0.7" opacity="0.65" />
            <path d="M 40 7 Q 59 4, 80 9" stroke="#5c3515" strokeWidth="0.9" />
            <path d="M 42 15 Q 60 12, 77 16" stroke="#4a280e" strokeWidth="0.85" />
          </g>

          {/* Subtle satin rim highlight & outline */}
          <path
            d="M 48 -14 C 55 -18.5, 65 -18.5, 73 -14.5"
            fill="none"
            stroke="rgba(255, 245, 224, 0.36)"
            strokeWidth="1.4"
            strokeLinecap="round"
          />
          <path
            d="M 45 -15 C 52 -21, 65 -21, 74 -16 L 79 -12.5 C 82 -10.5, 83 -5, 83 0 C 83 8, 81 15, 75 19 C 66 24, 52 24, 44 18.5 C 39.5 15.5, 38 9, 38 1 C 38 -7, 40 -12, 45 -15 Z"
            fill="none"
            stroke="rgba(68, 40, 16, 0.38)"
            strokeWidth="0.65"
          />
        </g>
      </svg>
    </div>
  );
};

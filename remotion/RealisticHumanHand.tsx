import React from 'react';

export interface RealisticHumanHandProps {
  /** Exact tabletop X coordinate of the thumb-index pinch center */
  x: number;
  /** Exact tabletop Y coordinate of the thumb-index pinch center */
  y: number;
  /** Elevation above the oak tabletop: 0 = touching/pressing, 1 = lifted toward camera */
  lift: number;
  /** Finger grip closure: 0 = open reaching hand (reference pose), 1 = pinched tightly on piece */
  pinch: number;
  /** Slight extra spread while holding/turning piece to read the white circular number clearly */
  inspectSpread?: number;
  /** Overall wrist/arm orientation in degrees (0 = extending gracefully down-right like reference photo) */
  wristAngleDeg?: number;
  /** Visual scale (1 = natural human hand over 300-piece puzzle) */
  scale?: number;
  /** Soft fade opacity */
  opacity?: number;
  /**
   * 'back': shadow + continuous forearm/wrist/palm + pinky/ring/middle + index finger (sits behind piece)
   * 'front': foreground pinching thumb gripping cleanly over the piece edge (true sandwich grip!)
   */
  layer: 'back' | 'front';
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

/**
 * Seamless, continuous-contour articulated right human hand & forearm modeled
 * directly on the user's reference photo (`image_de4ffbc9.png`):
 * - Uses userSpaceOnUse perpendicular cylindrical lighting so the ENTIRE arm
 *   from knuckles through wrist to elbow shares one smooth 3D skin tone (zero cuff/band seam!)
 * - Curved anatomical wrist taper flaring organically off bottom-right edge
 * - Independent thumb / index / middle / ring / pinky articulation with real
 *   two-layer pinch depth around the lifted puzzle piece.
 */
export const RealisticHumanHand: React.FC<RealisticHumanHandProps> = ({
  x,
  y,
  lift,
  pinch,
  inspectSpread = 0,
  wristAngleDeg = 6,
  scale = 1,
  opacity = 1,
  layer,
}) => {
  const cLift = Math.max(0, Math.min(1, lift));
  const cPinch = Math.max(0, Math.min(1, pinch));
  const cSpread = Math.max(0, Math.min(1, inspectSpread));

  const effScale = scale * (0.95 + cLift * 0.10);

  const shadowDx = 5 + cLift * 18;
  const shadowDy = 7 + cLift * 24;
  const shadowBlur = 6 + cLift * 12;
  const shadowAlpha = 0.34 - cLift * 0.11;

  // --- Articulated Finger Kinematics (origin = thumb-index pinch center `(0, 0)`) ---
  const thumbAngle = lerp(-10, 14, cPinch) - cSpread * 10;
  const thumbDistalBend = lerp(-4, 14, cPinch) - cSpread * 6;

  const indexAngle = lerp(12, -19, cPinch) + cSpread * 9;
  const indexDistalBend = lerp(10, -24, cPinch) + cSpread * 7;

  const middleAngle = lerp(15, -13, cPinch) + cSpread * 12;
  const middleDistalBend = lerp(12, -18, cPinch) + cSpread * 8;
  const ringAngle = lerp(19, -7, cPinch) + cSpread * 10;
  const pinkyAngle = lerp(24, -2, cPinch) + cSpread * 8;

  const rad = (wristAngleDeg * Math.PI) / 180;
  const locShX = shadowDx * Math.cos(-rad) - shadowDy * Math.sin(-rad);
  const locShY = shadowDx * Math.sin(-rad) + shadowDy * Math.cos(-rad);

  const svgCommonStyle: React.CSSProperties = {
    position: 'absolute',
    left: -130,
    top: -140,
    overflow: 'visible',
    transformOrigin: '130px 140px',
    transform: `rotate(${wristAngleDeg.toFixed(2)}deg) scale(${effScale.toFixed(3)})`,
  };

  const uid = layer === 'back' ? 'hb3' : 'hf3';

  if (layer === 'front') {
    return (
      <div
        style={{
          position: 'absolute',
          left: x,
          top: y,
          width: 0,
          height: 0,
          pointerEvents: 'none',
          zIndex: 68,
          opacity,
        }}
      >
        <svg width={1200} height={800} viewBox="-130 -140 1200 800" style={svgCommonStyle}>
          <defs>
            <linearGradient id={`${uid}-thumbBody`} x1="15%" y1="0%" x2="10%" y2="100%">
              <stop offset="0%" stopColor="#eec298" />
              <stop offset="32%" stopColor="#d99d70" />
              <stop offset="70%" stopColor="#b5744a" />
              <stop offset="100%" stopColor="#854c2c" />
            </linearGradient>
            <linearGradient id={`${uid}-nail`} x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stopColor="#fae8de" />
              <stop offset="55%" stopColor="#ddb09b" />
              <stop offset="100%" stopColor="#bc8067" />
            </linearGradient>
            <filter id={`${uid}-ao`} x="-40%" y="-40%" width="180%" height="180%">
              <feGaussianBlur stdDeviation="2.8" />
            </filter>
            <filter id={`${uid}-soft`} x="-15%" y="-15%" width="130%" height="130%">
              <feGaussianBlur stdDeviation="1.0" />
            </filter>
          </defs>

          {/* Soft contact shadow cast onto the puzzle piece rim by the pinching thumb */}
          {cPinch > 0.12 && (
            <g
              transform={`translate(76, 36) rotate(${thumbAngle.toFixed(2)})`}
              opacity={(cPinch * 0.25 * (1 - cSpread * 0.6)).toFixed(3)}
            >
              <g transform={`translate(-46, -12) rotate(${thumbDistalBend.toFixed(2)})`}>
                <ellipse cx="-22" cy="-5" rx="19" ry="8" fill="#2c1608" filter={`url(#${uid}-ao)`} />
              </g>
            </g>
          )}

          {/* Articulated Thumb blending smoothly out of the thenar eminence */}
          <g transform={`translate(76, 36) rotate(${thumbAngle.toFixed(2)})`}>
            {/* Seamless broad base feathering invisibly into the palm */}
            <path
              d="M 28 16 C 4 20, -20 11, -48 -3 C -53 -6, -50 -20, -40 -22 C -18 -18, 6 -12, 30 -1 C 36 5, 34 14, 28 16 Z"
              fill={`url(#${uid}-thumbBody)`}
            />
            <path
              d="M -38 -17 C -20 -13, 0 -7, 18 -1"
              fill="none"
              stroke="rgba(255, 232, 206, 0.28)"
              strokeWidth="3.6"
              strokeLinecap="round"
              filter={`url(#${uid}-soft)`}
            />

            {/* Distal Thumb segment rotating naturally at IP joint (-44, -12) */}
            <g transform={`translate(-44, -12) rotate(${thumbDistalBend.toFixed(2)})`}>
              <path
                d="M 10 -10 C -4 -12, -20 -11.5, -31 -7.5 C -39 -4.5, -42 3, -36 8 C -27 13, -10 12.5, 10 9 C 16 7, 16 -8, 10 -10 Z"
                fill={`url(#${uid}-thumbBody)`}
              />
              <ellipse cx="-26" cy="4.2" rx="12" ry="4.6" fill="rgba(162, 74, 48, 0.20)" />
              <path d="M -3 -8 C -2 -2, -2 3, -3 7" fill="none" stroke="rgba(110, 56, 32, 0.22)" strokeWidth="1.0" />
              <path d="M -6 -7 C -5 -2, -5 2, -6 6" fill="none" stroke="rgba(110, 56, 32, 0.14)" strokeWidth="0.8" />
              <path
                d="M -21 -8 C -28 -8.8, -35 -6, -37.2 -1.5 C -37.2 3, -31 5, -24 4.2 C -19 3.6, -18 -6.5, -21 -8 Z"
                fill={`url(#${uid}-nail)`}
              />
              <path
                d="M -22.5 -6.2 C -20.5 -4.0, -20.8 0.5, -23.5 2.5"
                fill="none"
                stroke="rgba(255, 246, 238, 0.62)"
                strokeWidth="1.6"
                strokeLinecap="round"
              />
              <path
                d="M -25 -5.8 C -29 -6.2, -33.5 -4.5, -35 -2"
                fill="none"
                stroke="rgba(255, 252, 248, 0.48)"
                strokeWidth="1.0"
                strokeLinecap="round"
              />
            </g>
          </g>
        </svg>
      </div>
    );
  }

  return (
    <div
      style={{
        position: 'absolute',
        left: x,
        top: y,
        width: 0,
        height: 0,
        pointerEvents: 'none',
        zIndex: 62,
        opacity,
      }}
    >
      <svg width={1200} height={800} viewBox="-130 -140 1200 800" style={svgCommonStyle}>
        <defs>
          {/*
            Perpendicular cylindrical skin gradient across the diagonal arm axis!
            Vector from sunlit upper edge (160, -18) -> shaded lower edge (92, 92).
            Gives 100% uniform, seamless 3D volume from hand to elbow with ZERO band seams!
          */}
          <linearGradient
            id={`${uid}-armCyl`}
            gradientUnits="userSpaceOnUse"
            x1="158"
            y1="-22"
            x2="90"
            y2="96"
          >
            <stop offset="0%" stopColor="#f3cca6" />
            <stop offset="22%" stopColor="#e3aa7e" />
            <stop offset="52%" stopColor="#cc8d60" />
            <stop offset="80%" stopColor="#a7663f" />
            <stop offset="100%" stopColor="#7f492a" />
          </linearGradient>

          <linearGradient id={`${uid}-fingerFront`} x1="10%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#efc59d" />
            <stop offset="38%" stopColor="#d7996c" />
            <stop offset="80%" stopColor="#ac6b44" />
            <stop offset="100%" stopColor="#854c2c" />
          </linearGradient>

          <linearGradient id={`${uid}-fingerMid`} x1="10%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#e2b187" />
            <stop offset="48%" stopColor="#c18357" />
            <stop offset="100%" stopColor="#8b502e" />
          </linearGradient>

          <linearGradient id={`${uid}-fingerDeep`} x1="10%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#d29a6f" />
            <stop offset="55%" stopColor="#aa6c45" />
            <stop offset="100%" stopColor="#7a4326" />
          </linearGradient>

          <linearGradient id={`${uid}-nail`} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#fae7dc" />
            <stop offset="55%" stopColor="#dfb09b" />
            <stop offset="100%" stopColor="#bc8067" />
          </linearGradient>

          <radialGradient id={`${uid}-knuckleBlush`} cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="rgba(166, 72, 46, 0.24)" />
            <stop offset="100%" stopColor="rgba(166, 72, 46, 0)" />
          </radialGradient>

          <radialGradient id={`${uid}-webShadow`} cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="rgba(96, 46, 22, 0.30)" />
            <stop offset="100%" stopColor="rgba(96, 46, 22, 0)" />
          </radialGradient>

          <filter id={`${uid}-softSh`} x="-20%" y="-25%" width="145%" height="155%">
            <feGaussianBlur stdDeviation={shadowBlur.toFixed(2)} />
          </filter>

          <filter id={`${uid}-tendonBlur`} x="-20%" y="-20%" width="140%" height="140%">
            <feGaussianBlur stdDeviation="2.0" />
          </filter>
        </defs>

        {/* 1. Continuous soft warm tabletop cast shadow extending completely off-screen */}
        <g
          transform={`translate(${locShX.toFixed(2)}, ${locShY.toFixed(2)})`}
          filter={`url(#${uid}-softSh)`}
          opacity={shadowAlpha.toFixed(3)}
        >
          <path
            d="M 4 -22 L 46 -32 L 72 -38 C 98 -32, 128 -10, 162 8 C 228 42, 420 132, 1100 470 L 1010 618 C 365 255, 192 138, 134 96 C 106 76, 86 68, 62 56 C 36 46, 12 38, -2 22 C -4 12, 18 10, 34 6 C 18 -2, -2 -10, 4 -22 Z"
            fill="#281406"
          />
        </g>

        {/* 2. Pinky Finger (farthest back, gracefully curved) */}
        <g transform={`translate(94, -28) rotate(${pinkyAngle.toFixed(2)})`}>
          <path
            d="M 10 -2 C -12 -18, -32 -34, -48 -46 C -54 -52, -46 -62, -38 -56 C -18 -40, 2 -24, 20 -8 C 24 -2, 18 4, 10 -2 Z"
            fill={`url(#${uid}-fingerDeep)`}
          />
          <ellipse cx="-44" cy="-50" rx="5.5" ry="3.2" transform="rotate(38 -44 -50)" fill={`url(#${uid}-nail)`} opacity="0.88" />
        </g>

        {/* 3. Ring Finger (behind middle) */}
        <g transform={`translate(82, -28) rotate(${ringAngle.toFixed(2)})`}>
          <path
            d="M 12 4 C -14 -10, -40 -22, -62 -28 C -72 -31, -76 -42, -65 -44 C -42 -40, -16 -28, 14 -10 C 20 -6, 18 6, 12 4 Z"
            fill={`url(#${uid}-fingerDeep)`}
          />
          <path d="M -32 -28 C -30 -24, -30 -20, -32 -17" fill="none" stroke="rgba(108, 56, 30, 0.20)" strokeWidth="0.9" />
          <ellipse cx="-66" cy="-36" rx="6.5" ry="3.6" transform="rotate(20 -66 -36)" fill={`url(#${uid}-nail)`} opacity="0.92" />
        </g>

        {/* 4. Middle Finger (smooth organic articulation) */}
        <g transform={`translate(68, -26) rotate(${middleAngle.toFixed(2)})`}>
          <path
            d="M 14 9 C -10 -2, -32 -10, -50 -14 C -56 -16, -54 -28, -44 -28 C -22 -24, -2 -14, 18 -3 C 24 1, 20 11, 14 9 Z"
            fill={`url(#${uid}-fingerMid)`}
          />
          <g transform={`translate(-46, -21) rotate(${middleDistalBend.toFixed(2)})`}>
            <path
              d="M 10 -8 C -8 -12, -24 -12, -34 -8 C -42 -5, -43 3, -36 7 C -24 10, -6 9, 10 6 C 16 4, 16 -6, 10 -8 Z"
              fill={`url(#${uid}-fingerMid)`}
            />
            <path
              d="M -30 -7.5 C -35 -7.5, -39 -5, -40 -1.5 C -40 1.5, -35 2.5, -30 1.5 C -27 0.8, -27 -7, -30 -7.5 Z"
              fill={`url(#${uid}-nail)`}
            />
            <path d="M -32 -5.5 C -35.5 -5.5, -38 -3.5, -38.5 -1.5" fill="none" stroke="rgba(255,250,245,0.48)" strokeWidth="0.8" strokeLinecap="round" />
          </g>
        </g>

        {/* 5. SINGLE CONTINUOUS ANATOMICAL HAND -> CURVED WRIST -> FLARED FOREARM (zero seams!) */}
        <g>
          <path
            d={[
              'M 46 -18',
              'C 56 -28, 76 -34, 96 -28',
              'C 116 -22, 132 -8, 152 0',
              'C 182 12, 224 28, 304 64',
              'C 452 132, 700 264, 1110 478',
              'L 1018 626',
              'C 628 400, 396 244, 250 152',
              'C 192 116, 152 84, 122 72',
              'C 98 62, 74 58, 56 44',
              'C 42 32, 36 8, 40 -8',
              'C 42 -12, 44 -16, 46 -18 Z',
            ].join(' ')}
            fill={`url(#${uid}-armCyl)`}
          />

          {/* Subtle curved highlight tracing upper radial bone/tendon ridge along whole arm */}
          <path
            d="M 106 -14 C 148 2, 212 32, 310 78 C 460 150, 710 282, 1080 486"
            fill="none"
            stroke="rgba(255, 236, 214, 0.28)"
            strokeWidth="20"
            strokeLinecap="round"
            filter={`url(#${uid}-tendonBlur)`}
          />

          {/* Gentle warm ambient shadow tracing lower ulnar underside */}
          <path
            d="M 100 56 C 146 78, 206 116, 304 178 C 452 270, 680 416, 1030 612"
            fill="none"
            stroke="rgba(96, 46, 24, 0.22)"
            strokeWidth="22"
            strokeLinecap="round"
            filter={`url(#${uid}-tendonBlur)`}
          />

          {/* Subtle organic dorsal extensor tendons from wrist to knuckles */}
          <g fill="none" strokeLinecap="round" filter={`url(#${uid}-tendonBlur)`}>
            <path d="M 138 10 C 114 -4, 88 -15, 62 -22" stroke="rgba(255, 232, 206, 0.28)" strokeWidth="4.0" />
            <path d="M 146 4 C 122 -12, 98 -22, 78 -27" stroke="rgba(255, 228, 198, 0.22)" strokeWidth="3.4" />
            <path d="M 130 22 C 106 10, 82 -2, 60 -12" stroke="rgba(112, 56, 30, 0.16)" strokeWidth="3.2" />
            <path d="M 152 20 C 134 34, 118 46, 106 58" stroke="rgba(112, 56, 30, 0.14)" strokeWidth="2.8" />
          </g>

          {/* Subtle wrist flexion lines */}
          <path d="M 136 14 C 128 30, 120 44, 110 56" fill="none" stroke="rgba(104, 54, 30, 0.13)" strokeWidth="1.2" strokeLinecap="round" />
          <path d="M 144 20 C 136 36, 128 50, 118 62" fill="none" stroke="rgba(104, 54, 30, 0.09)" strokeWidth="1.0" strokeLinecap="round" />

          {/* Warm natural knuckle blush & soft thumb web ambient occlusion */}
          <ellipse cx="62" cy="-22" rx="14" ry="10" fill={`url(#${uid}-knuckleBlush)`} />
          <ellipse cx="78" cy="-24" rx="12" ry="9" fill={`url(#${uid}-knuckleBlush)`} />
          <ellipse cx="92" cy="-25" rx="10" ry="8" fill={`url(#${uid}-knuckleBlush)`} />
          <ellipse cx="66" cy="24" rx="18" ry="12" fill={`url(#${uid}-webShadow)`} />
          <path d="M 56 22 C 68 18, 78 24, 84 36" fill="none" stroke="rgba(104, 52, 28, 0.22)" strokeWidth="1.4" strokeLinecap="round" />
        </g>

        {/* 6. Articulated Index Finger (blending seamlessly out of knuckle ridge) */}
        <g transform={`translate(58, -22) rotate(${indexAngle.toFixed(2)})`}>
          <path
            d="M 18 13 C -4 10, -24 7, -42 4 C -48 3, -47 -12, -39 -13 C -20 -14, 0 -13, 20 -9 C 28 -6, 26 13, 18 13 Z"
            fill={`url(#${uid}-fingerFront)`}
          />
          <path
            d="M -36 -9 C -20 -10, -2 -9, 14 -6"
            fill="none"
            stroke="rgba(255, 236, 212, 0.30)"
            strokeWidth="3.0"
            strokeLinecap="round"
            filter={`url(#${uid}-tendonBlur)`}
          />
          <path d="M -38 -11 C -37 -5, -37 0, -38 4" fill="none" stroke="rgba(110, 56, 32, 0.20)" strokeWidth="0.9" />

          <g transform={`translate(-40, -4) rotate(${indexDistalBend.toFixed(2)})`}>
            <path
              d="M 10 -9 C -6 -10, -24 -9, -35 -6 C -42 -4, -43 4, -36 7.5 C -26 11, -7 10, 10 8 C 16 6, 16 -7, 10 -9 Z"
              fill={`url(#${uid}-fingerFront)`}
            />
            <ellipse cx="-29" cy="4.2" rx="9" ry="3.8" fill="rgba(164, 78, 52, 0.18)" />
            <path d="M -14 -8 C -13 -3, -13 2, -14 6" fill="none" stroke="rgba(110, 56, 32, 0.18)" strokeWidth="0.85" />
            <path
              d="M -28 -7.8 C -34 -8.2, -39.5 -5.8, -41 -2.2 C -41 1.5, -35.5 3.2, -29 2.4 C -25 1.8, -24.5 -6.8, -28 -7.8 Z"
              fill={`url(#${uid}-nail)`}
            />
            <path
              d="M -30 -5.6 C -34.5 -6.0, -38 -4.0, -39 -1.8"
              fill="none"
              stroke="rgba(255, 250, 245, 0.58)"
              strokeWidth="1.05"
              strokeLinecap="round"
            />
          </g>
        </g>
      </svg>
    </div>
  );
};

import React from 'react';

export interface PixelHandCursorProps {
  /** Exact tabletop X coordinate of the index fingertip hotspot */
  x: number;
  /** Exact tabletop Y coordinate of the index fingertip hotspot */
  y: number;
  /** Finger press depth: 0 = resting/hovering open hand, 1 = actively pressing/clicking */
  press: number;
  /** Optional subtle click ripple strength (0..1) right under the fingertip */
  clickRing?: number;
  /** Hover elevation above table (0 = touching table during click/place, 1 = carrying gently) */
  lift?: number;
  /** Display scale (1 = natural classic pointer size over 300-piece puzzle) */
  scale?: number;
  /** Fade opacity */
  opacity?: number;
}

/**
 * Exact pixel-art pointing hand cursor modeled on the user's reference image
 * (`image_6a4b9123.png`), rendered on a clean transparent SVG grid with
 * authentic finger-press articulation when clicking or picking puzzle pieces.
 *
 * Grid coordinate system: 19 × 24 crisp pixels.
 * Exact fingertip hotspot: (x=7, y=0) mapped cleanly to component origin (0, 0).
 */
const OPEN_ROWS: readonly string[] = [
  '      ##           ', // 0  - index tip cap
  '     #..#          ', // 1
  '     #..#          ', // 2
  '     #..#          ', // 3
  '     #..#          ', // 4
  '     #..#          ', // 5
  '     #..###        ', // 6  - middle knuckle cap
  '     #..#..##      ', // 7  - ring knuckle cap
  '     #..#..#.##    ', // 8  - pinky knuckle cap
  '     #..#..#..##   ', // 9
  ' #   #..#..#..#.#  ', // 10 - thumb top
  '###  #..#..#..#.#  ', // 11
  '#..# #..#..#..#.#  ', // 12
  '#...##..........#  ', // 13
  ' #...#..........#  ', // 14
  '  #..#..........#  ', // 15
  '  #.............#  ', // 16
  '   #...........#   ', // 17
  '   #...........#   ', // 18
  '    #.........#    ', // 19
  '    #.........#    ', // 20
  '     #.......#     ', // 21
  '     #.......#     ', // 22
  '      #######      ', // 23 - flat cuff base
];

/**
 * Pressed/clicked pose: the index finger dips downward by 2 pixels with a
 * subtle pressed knuckle bend while the other fingers stay compactly grounded.
 */
const PRESSED_ROWS: readonly string[] = [
  '                   ', // 0  - dipped!
  '                   ', // 1  - dipped!
  '      ##           ', // 2  - pressed index tip
  '     #..#          ', // 3
  '     #..#          ', // 4
  '     #..#          ', // 5
  '     #..###        ', // 6  - middle knuckle cap
  '     #..#..##      ', // 7  - ring knuckle cap
  '     #..#..#.##    ', // 8  - pinky knuckle cap
  '     #..#..#..##   ', // 9
  ' #   #..#..#..#.#  ', // 10
  '###  #..#..#..#.#  ', // 11
  '#..# #..#..#..#.#  ', // 12
  '#...##..........#  ', // 13
  ' #...#..........#  ', // 14
  '  #..#..........#  ', // 15
  '  #.............#  ', // 16
  '   #...........#   ', // 17
  '   #...........#   ', // 18
  '    #.........#    ', // 19
  '    #.........#    ', // 20
  '     #.......#     ', // 21
  '     #.......#     ', // 22
  '      #######      ', // 23
];

function buildPixelPaths(rows: readonly string[]): { blackD: string; whiteD: string } {
  let blackD = '';
  let whiteD = '';
  for (let y = 0; y < rows.length; y++) {
    const row = rows[y];
    for (let x = 0; x < row.length; x++) {
      const ch = row[x];
      if (ch === '#') {
        blackD += `M${x},${y}h1v1h-1z`;
      } else if (ch === '.') {
        whiteD += `M${x},${y}h1v1h-1z`;
      }
    }
  }
  return { blackD, whiteD };
}

const OPEN_PATHS = buildPixelPaths(OPEN_ROWS);
const PRESSED_PATHS = buildPixelPaths(PRESSED_ROWS);

const PIXEL_SIZE = 2.55; // Crisp ~48×61px pointer matched nicely to 300-piece tabletop
const HOTSPOT_X = 6.5 * PIXEL_SIZE;
const HOTSPOT_Y = 0.8 * PIXEL_SIZE;

export const PixelHandCursor: React.FC<PixelHandCursorProps> = ({
  x,
  y,
  press,
  clickRing = 0,
  lift = 0.35,
  scale = 1,
  opacity = 1,
}) => {
  const p = Math.max(0, Math.min(1, press));
  const l = Math.max(0, Math.min(1, lift));
  const ring = Math.max(0, Math.min(1, clickRing));

  const isPressed = p >= 0.42;
  const activePaths = isPressed ? PRESSED_PATHS : OPEN_PATHS;

  // Natural tactile press compression & slight downward tilt
  const effScale = scale * (0.97 + l * 0.06 - p * 0.06);
  const dipY = p * 3.8;
  const dipX = p * 0.8;
  const tiltDeg = -p * 2.5;

  const shX = (1.6 + l * 5.2 - p * 1.1).toFixed(1);
  const shY = (2.2 + l * 6.8 - p * 1.4).toFixed(1);
  const shBlur = (1.6 + l * 3.6 - p * 0.8).toFixed(1);
  const shAlpha = (0.34 - l * 0.08 + p * 0.1).toFixed(3);

  const svgW = 19 * PIXEL_SIZE;
  const svgH = 24 * PIXEL_SIZE;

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
      {/* Subtle tactile click ripple right beneath the fingertip on click */}
      {ring > 0.01 && (
        <div
          style={{
            position: 'absolute',
            left: 0,
            top: 0,
            width: 14 + ring * 34,
            height: 14 + ring * 34,
            borderRadius: '999px',
            border: '2px solid rgba(255, 248, 228, 0.92)',
            boxShadow: '0 0 8px rgba(32, 18, 6, 0.35)',
            transform: 'translate(-50%, -50%)',
            opacity: (1 - ring) * 0.88,
          }}
        />
      )}

      {/* Razor-sharp transparent pixel hand cursor */}
      <svg
        width={svgW}
        height={svgH}
        viewBox="0 0 19 24"
        shapeRendering="crispEdges"
        style={{
          position: 'absolute',
          left: -HOTSPOT_X + dipX,
          top: -HOTSPOT_Y + dipY,
          overflow: 'visible',
          transformOrigin: `${HOTSPOT_X}px ${HOTSPOT_Y}px`,
          transform: `scale(${effScale.toFixed(3)}) rotate(${tiltDeg.toFixed(2)}deg)`,
          filter: `drop-shadow(${shX}px ${shY}px ${shBlur}px rgba(24, 12, 4, ${shAlpha}))`,
        }}
      >
        <path d={activePaths.whiteD} fill="#ffffff" />
        <path d={activePaths.blackD} fill="#0b0b0b" />
      </svg>
    </div>
  );
};

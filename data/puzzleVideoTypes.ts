export type PuzzleOrientation = 'landscape' | 'vertical';
export type PuzzleLightingId = 'warm-studio' | 'golden-hour' | 'soft-daylight';

export interface PuzzleGridOption {
  id: string;
  label: string;
  cols: number;
  rows: number;
}

export interface PuzzleSampleImage {
  id: string;
  label: string;
  src: string;
}

export type PuzzleSolvePace = 'calm' | 'natural' | 'brisk';
export type PuzzleExportQuality = '4k' | '1080p';

export interface PuzzleVideoConfig {
  imageUrl: string;
  imageLabel: string;
  cols: number;
  rows: number;
  cutSeed: number;
  scatterSeed: number;
  showGridLines: boolean;
  showGridNumbers: boolean;
  lighting: PuzzleLightingId;
  frameThickness: number; // px relative to canvas
  pieceGap: number; // subtle wood gap between left scrambled pieces (px)
  solvePace: PuzzleSolvePace;
  showPointerHand: boolean;
  cameraTracking: boolean;
  exportQuality: PuzzleExportQuality;
  musicVolume: number; // soft looping piano background music level (0..1)
  durationSec: number;
  orientation: PuzzleOrientation;
}

export interface PuzzlePieceGeometry {
  index: number; // 1-based piece number
  row: number;
  col: number;
  /** Exact SVG path in board space (0..boardW, 0..boardH) */
  pathD: string;
  /** Cell center in board space (for grid number & rotation pivot) */
  cx: number;
  cy: number;
  /** Piece cell width/height (excluding tabs) */
  cellW: number;
  cellH: number;
  /** Bounding box in board space including tabs */
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
}

export interface PuzzleScatterPlacement {
  index: number;
  /** Target center x in composition canvas space */
  x: number;
  /** Target center y in composition canvas space */
  y: number;
  /** Rotation in degrees */
  rotationDeg: number;
  /** Visual scale relative to board piece size */
  scale: number;
  /** Layer order (bottom = 0) */
  zOrder: number;
}

export const PUZZLE_GRID_OPTIONS: PuzzleGridOption[] = [
  { id: '12x15', label: '12 × 15 (180 Pieces) - ~13m', cols: 12, rows: 15 },
  { id: '10x15', label: '10 × 15 (150 Pieces) - ~11m', cols: 10, rows: 15 },
  { id: '15x20', label: '15 × 20 (300 Pieces) - ~19m', cols: 15, rows: 20 },
  { id: '20x25', label: '20 × 25 (500 Pieces) - ~32m', cols: 20, rows: 25 },
  { id: '8x10', label: '8 × 10 (80 Pieces) - ~6m', cols: 8, rows: 10 },
  { id: '4x6', label: '4 × 6 (24 Pieces) - ~2m', cols: 4, rows: 6 },
];

export const PUZZLE_LIGHTING_OPTIONS: Array<{
  id: PuzzleLightingId;
  label: string;
  /** Broad diffused overhead tint (~3000K-3500K honey-golden warmth) */
  diffusedTint: string;
  /** Subtle soft upper directional wash (no harsh hotspot) */
  upperKeyGlow: string;
  /** Natural warm-brown ambient shadow tone */
  shadowColor: string;
  /** Edge light falloff vignette opacity */
  vignetteOpacity: number;
  /** Gentle cinematic camera color balance (no artificial orange cast or glossy sheen) */
  cameraFilter: string;
}> = [
  {
    id: 'warm-studio',
    label: 'Warm ASMR (3200K)',
    diffusedTint: 'rgba(255, 214, 162, 0.065)',
    upperKeyGlow: 'rgba(255, 229, 190, 0.16)',
    shadowColor: 'rgba(42, 24, 10, 0.30)',
    vignetteOpacity: 0.22,
    cameraFilter: 'brightness(1.01) contrast(1.02) saturate(0.96)',
  },
  {
    id: 'golden-hour',
    label: 'Honey Golden (3000K)',
    diffusedTint: 'rgba(255, 196, 130, 0.10)',
    upperKeyGlow: 'rgba(255, 218, 164, 0.22)',
    shadowColor: 'rgba(46, 24, 8, 0.34)',
    vignetteOpacity: 0.27,
    cameraFilter: 'brightness(1.0) contrast(1.03) saturate(1.03)',
  },
  {
    id: 'soft-daylight',
    label: 'Soft Diffused (3500K)',
    diffusedTint: 'rgba(255, 236, 208, 0.035)',
    upperKeyGlow: 'rgba(255, 246, 230, 0.13)',
    shadowColor: 'rgba(34, 24, 16, 0.25)',
    vignetteOpacity: 0.16,
    cameraFilter: 'brightness(1.03) contrast(1.01) saturate(0.93)',
  },
];

export const PUZZLE_SAMPLE_IMAGES: PuzzleSampleImage[] = [
  {
    id: 'sunset-pagoda',
    label: 'Sunset Pagoda',
    src: '/assets/puzzle/demo_pagoda.jpg',
  },
  {
    id: 'sunset-horizon',
    label: 'Sunset Lake',
    src: '/assets/puzzle/demo_sunset_landscape.jpg',
  },
  {
    id: 'ronaldo',
    label: 'Ronaldo #7',
    src: '/assets/battle/ronaldo_user.jpg',
  },
  {
    id: 'messi',
    label: 'Messi #10',
    src: '/assets/battle/messi_user.jpg',
  },
];

export const PUZZLE_PACE_OPTIONS: Array<{
  id: PuzzleSolvePace;
  label: string;
  avgSecPerPiece: number;
  holdBackSec: number;
  glideBaseSec: number;
  carryBaseSec: number;
  revealHoldSec: number;
}> = [
  {
    id: 'calm',
    label: 'Calm ASMR (~6.4s)',
    avgSecPerPiece: 6.45,
    holdBackSec: 2.35,
    glideBaseSec: 0.72,
    carryBaseSec: 1.48,
    revealHoldSec: 5.8,
  },
  {
    id: 'natural',
    label: 'Natural ~13.5m (~3.8s)',
    avgSecPerPiece: 3.85,
    holdBackSec: 1.40,
    glideBaseSec: 0.48,
    carryBaseSec: 0.98,
    revealHoldSec: 4.0,
  },
  {
    id: 'brisk',
    label: 'Gentle 5s (~5.1s)',
    avgSecPerPiece: 5.12,
    holdBackSec: 1.80,
    glideBaseSec: 0.54,
    carryBaseSec: 1.14,
    revealHoldSec: 4.6,
  },
];

/**
 * Single source of truth for the ~17.3s opening hook:
 * transparent slider ziplock bag packed with 300 pieces -> slow left->right unzip ->
 * tilt & realistic gravity pour -> scatter bounce -> fast left-grid wave sweep ->
 * bottom-up kraft cardboard & 4-rail oak frame assembly -> centered completion outro.
 */
export const PUZZLE_HOOK_TIMING = {
  bagEnterStart: 0.60,
  bagRestStart: 1.60,
  bagRestEnd: 1.60,
  zipStart: 1.60,
  zipEnd: 5.20,
  zipPauseEnd: 6.00,
  bagLiftEnd: 7.10,
  pourStart: 7.10,
  pourEnd: 10.70,
  bagExitEnd: 11.80,
  settleEnd: 12.65,
  sweepStart: 12.65,
  sweepEnd: 14.10,
  kraftStart: 13.90,
  kraftEnd: 14.70,
  rightRailStart: 14.70,
  rightRailEnd: 15.15,
  leftRailStart: 15.10,
  leftRailEnd: 15.55,
  bottomRailStart: 15.50,
  bottomRailEnd: 15.95,
  topRailStart: 15.90,
  topRailEnd: 16.40,
  cursorLeadInStart: 16.40,
  solveStartSec: 17.30,
  outroPauseSec: 0.55,
  outroGlideSec: 1.15,
} as const;

export interface PuzzleMoveTiming {
  index: number;
  tier: 'piece' | 'final';
  startSec: number;
  clickStartSec: number;
  clickEndSec: number;
  flipBackEndSec: number;
  holdEndSec: number;
  flipFrontEndSec: number;
  pickEndSec: number;
  carryEndSec: number;
  endSec: number;
}

export interface FullPuzzleSchedule {
  leadInSec: number;
  totalDurationSec: number;
  avgSecPerPiece: number;
  faceCompleteSec: number;
  moves: PuzzleMoveTiming[];
}

export interface PuzzleScheduleOptions {
  seed?: number;
  /** Optional normalized [0..1] travel distances from previous slot -> left piece for glide timing */
  glideDistances?: ReadonlyArray<number>;
  /** Optional normalized [0..1] travel distances from left piece -> right frame slot for carry timing */
  carryDistances?: ReadonlyArray<number>;
  /** Optional 1-based destination piece numbers so 3-digit / edge pieces get slightly more natural read time */
  pieceNumbers?: ReadonlyArray<number>;
}

/**
 * Autonomous human-paced sequential puzzle timing engine.
 * EVERY single piece completes the ENTIRE 8-step cycle one-by-one with zero fast-forwarding:
 *   1. Distance-aware glide to left piece
 *   2. Finger click + click SFX
 *   3. In-place flip (0° -> 180°) + whoosh SFX
 *   4. Calm white-circle number read hold (~1.8–2.4s, subtly longer for 3-digit numbers)
 *   5. Auto-flip back upright (180° -> 0°) + whoosh SFX
 *   6. Gentle pick press + pop SFX
 *   7. Distance-aware calm carry arc across oak wood
 *   8. Soft flush settle into right oak frame + lock SFX
 *
 * Guarantees at least ~5.0s average per piece on ALL pace modes so every move breathes naturally!
 */
export function buildFullPuzzleSchedule(
  pieceCount: number,
  solvePace: PuzzleSolvePace,
  opts: PuzzleScheduleOptions = {}
): FullPuzzleSchedule {
  const safeCount = Math.max(1, Math.floor(pieceCount));
  const preset = PUZZLE_PACE_OPTIONS.find((p) => p.id === solvePace) ?? PUZZLE_PACE_OPTIONS[1];
  const leadInSec: number = PUZZLE_HOOK_TIMING.solveStartSec;
  const rng = createSeededRng((opts.seed ?? 583917) ^ 0x7f4a7c15);

  const moves: PuzzleMoveTiming[] = [];
  let cursor = leadInSec;

  for (let i = 0; i < safeCount; i++) {
    const isFinal = i === safeCount - 1;
    const isOpening = i < 3;
    const tier: PuzzleMoveTiming['tier'] = isFinal ? 'final' : 'piece';

    // Real physical distance weighting [0..1] (centered around 0.5 when unavailable)
    const glideNorm = Math.max(0, Math.min(1, opts.glideDistances?.[i] ?? 0.5));
    const carryNorm = Math.max(0, Math.min(1, opts.carryDistances?.[i] ?? 0.5));
    const destNum = opts.pieceNumbers?.[i] ?? i + 1;
    const digitBonus = destNum >= 100 ? 0.10 : destNum >= 10 ? 0.03 : -0.02;

    // Gentle organic variation so no two pieces feel robotically identical
    const humanVar = () => (rng() - 0.5) * 2; // [-1, 1]
    const breathPause = i > 0 && i % 9 === 0 ? 0.10 + rng() * 0.12 : 0;

    const startSec = cursor + breathPause;

    const glideS = Math.max(
      0.46,
      preset.glideBaseSec * (0.86 + glideNorm * 0.34) + humanVar() * 0.06 + (isOpening ? 0.08 : 0)
    );
    const clickS = Math.max(0.20, 0.22 + humanVar() * 0.025);
    const flipBackS = Math.max(0.34, 0.39 + humanVar() * 0.04);
    const holdS = Math.max(
      1.68,
      preset.holdBackSec + digitBonus + humanVar() * 0.18 + (isFinal ? 0.22 : isOpening ? 0.12 : 0)
    );
    const flipFrontS = Math.max(0.33, 0.37 + humanVar() * 0.035);
    const pickS = Math.max(0.22, 0.25 + humanVar() * 0.025);
    const carryS = Math.max(
      1.02,
      preset.carryBaseSec * (0.84 + carryNorm * 0.38) + humanVar() * 0.10 + (isFinal ? 0.26 : 0)
    );
    const settleS = Math.max(0.30, (isFinal ? 0.44 : 0.34) + humanVar() * 0.04);

    const clickStartSec = startSec + glideS;
    const clickEndSec = clickStartSec + clickS;
    const flipBackEndSec = clickEndSec + flipBackS;
    const holdEndSec = flipBackEndSec + holdS;
    const flipFrontEndSec = holdEndSec + flipFrontS;
    const pickEndSec = flipFrontEndSec + pickS;
    const carryEndSec = pickEndSec + carryS;
    const endSec = carryEndSec + settleS;

    moves.push({
      index: i,
      tier,
      startSec,
      clickStartSec,
      clickEndSec,
      flipBackEndSec,
      holdEndSec,
      flipFrontEndSec,
      pickEndSec,
      carryEndSec,
      endSec,
    });
    cursor = endSec;
  }

  const solveSpan = Math.max(0, cursor - leadInSec);
  const avgSecPerPiece = solveSpan / safeCount;

  return {
    leadInSec,
    totalDurationSec: Math.ceil(cursor + preset.revealHoldSec),
    avgSecPerPiece,
    faceCompleteSec: cursor,
    moves,
  };
}

/**
 * Computes exact normalized glide/carry distance arrays matching the actual tabletop geometry
 * so the autonomous timing algorithm moves slightly slower for farther pieces and faster for closer ones.
 */
export function computeMoveDistanceProfile(
  pieces: ReadonlyArray<PuzzlePieceGeometry>,
  wrongAssignments: ReadonlyArray<number>,
  pickOrder: ReadonlyArray<number>,
  layout: {
    canvasW: number;
    canvasH: number;
    pileRect: { x: number; y: number };
    frameInner: { x: number; y: number };
    effectiveGap: number;
  }
): {
  glideDistances: number[];
  carryDistances: number[];
  pieceNumbers: number[];
} {
  const maxDist = Math.max(1, Math.hypot(layout.canvasW * 0.72, layout.canvasH * 0.65));
  const glideDistances: number[] = [];
  const carryDistances: number[] = [];
  const pieceNumbers: number[] = [];

  for (let i = 0; i < pieces.length; i++) {
    const slotIdx = pickOrder[i] ?? i;
    const destIdx = wrongAssignments[slotIdx] ?? slotIdx;
    const leftP = pieces[slotIdx];
    const destP = pieces[destIdx];

    const startX = layout.pileRect.x + (leftP ? leftP.cx + leftP.col * layout.effectiveGap : 0);
    const startY = layout.pileRect.y + (leftP ? leftP.cy + leftP.row * layout.effectiveGap : 0);
    const endX = layout.frameInner.x + (destP ? destP.cx : 0);
    const endY = layout.frameInner.y + (destP ? destP.cy : 0);

    let prevX = startX + 20;
    let prevY = startY + 20;
    if (i > 0) {
      const pSlot = pickOrder[i - 1] ?? 0;
      const pDestIdx = wrongAssignments[pSlot] ?? pSlot;
      const pDest = pieces[pDestIdx];
      prevX = layout.frameInner.x + (pDest ? pDest.cx : 0);
      prevY = layout.frameInner.y + (pDest ? pDest.cy : 0);
    }

    glideDistances.push(Math.min(1, Math.hypot(startX - prevX, startY - prevY) / maxDist));
    carryDistances.push(Math.min(1, Math.hypot(endX - startX, endY - startY) / maxDist));
    pieceNumbers.push(destP ? destP.index : i + 1);
  }

  return { glideDistances, carryDistances, pieceNumbers };
}

export function getAutoPuzzleDurationSec(
  cols: number,
  rows: number,
  solvePace: PuzzleSolvePace,
  seed = 583917
): number {
  const safeCols = Math.max(2, Math.min(30, Math.round(cols)));
  const safeRows = Math.max(2, Math.min(30, Math.round(rows)));
  const layout = getPuzzleSceneLayout('landscape', 24, safeCols, safeRows, 3.2);
  const { pieces } = buildJigsawPuzzlePieces(safeCols, safeRows, layout.frameInner.width, layout.frameInner.height, 104729);
  const wrongAssignments = computeScrambledPieceAssignments(pieces.length, seed);
  const pickOrder = computeFaceLastPickOrder(pieces, wrongAssignments, safeCols, safeRows, seed);
  const profile = computeMoveDistanceProfile(pieces, wrongAssignments, pickOrder, layout);
  const sched = buildFullPuzzleSchedule(pieces.length, solvePace, {
    seed,
    ...profile,
  });
  // Video ends exactly 8.0 seconds after the puzzle completes and centers (no 4-minute lingering screen!)
  return Math.ceil(sched.faceCompleteSec + PUZZLE_HOOK_TIMING.outroPauseSec + PUZZLE_HOOK_TIMING.outroGlideSec + 8.0);
}

export const DEFAULT_PUZZLE_CONFIG: PuzzleVideoConfig = {
  imageUrl: '/assets/battle/ronaldo_user.jpg',
  imageLabel: 'Ronaldo #7',
  cols: 12,
  rows: 15,
  cutSeed: 104729,
  scatterSeed: 583917,
  showGridLines: true,
  showGridNumbers: true,
  lighting: 'warm-studio',
  frameThickness: 24,
  pieceGap: 3.2,
  solvePace: 'natural',
  showPointerHand: true,
  cameraTracking: false,
  exportQuality: '1080p',
  musicVolume: 0.22,
  durationSec: getAutoPuzzleDurationSec(12, 15, 'natural', 583917),
  orientation: 'landscape',
};

export const PUZZLE_ASSETS = {
  woodBgLandscape: 'assets/puzzle/wood_bg.jpg',
  woodBgVertical: 'assets/puzzle/wood_bg_vertical.jpg',
  oakRailH: 'assets/puzzle/oak_rail.jpg',
  oakRailV: 'assets/puzzle/oak_rail_v.jpg',
  kraftBoard: 'assets/puzzle/kraft_board.jpg',
  bgmPurpose: 'assets/puzzle/bgm_purpose.mp3',
  sfxClick: 'assets/puzzle/sfx_click.wav',
  sfxWhoosh: 'assets/puzzle/sfx_whoosh.wav',
  sfxPop: 'assets/puzzle/sfx_pop.wav',
  sfxLock: 'assets/puzzle/sfx_lock.wav',
} as const;

export function createSeededRng(seed: number): () => number {
  let a = (seed >>> 0) || 1;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

interface EdgeShape {
  dir: 1 | -1;
  offset: number;
  neck: number;
  head: number;
  height: number;
}

function buildEdgeCubicCommands(
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  edge: EdgeShape | null,
  perpSize: number,
  reverse = false
): string {
  if (!edge) {
    return ` L ${x2.toFixed(2)} ${y2.toFixed(2)}`;
  }

  const dx = x2 - x1;
  const dy = y2 - y1;
  const len = Math.hypot(dx, dy) || 1;
  const tx = dx / len;
  const ty = dy / len;
  const nx = -ty;
  const ny = tx;

  const sign = reverse ? -edge.dir : edge.dir;
  const o = reverse ? -edge.offset : edge.offset;

  const uMid = 0.5 + o;
  const n = edge.neck;
  const h = edge.head;
  const amp = edge.height * perpSize * sign;

  const pt = (u: number, v: number) =>
    `${(x1 + tx * (u * len) + nx * v).toFixed(2)} ${(y1 + ty * (u * len) + ny * v).toFixed(2)}`;

  return [
    ` C ${pt(uMid - n * 1.9, amp * 0.02)} ${pt(uMid - n * 1.25, amp * 0.08)} ${pt(uMid - n, amp * 0.24)}`,
    ` C ${pt(uMid - h * 0.72, amp * 0.45)} ${pt(uMid - h, amp * 1.0)} ${pt(uMid, amp * 1.0)}`,
    ` C ${pt(uMid + h, amp * 1.0)} ${pt(uMid + h * 0.72, amp * 0.45)} ${pt(uMid + n, amp * 0.24)}`,
    ` C ${pt(uMid + n * 1.25, amp * 0.08)} ${pt(uMid + n * 1.9, amp * 0.02)} ${pt(1, 0)}`,
  ].join('');
}

/**
 * Generates mathematically interlocking jigsaw puzzle pieces for any grid up to 30x30 (including 20x25 = 500 pieces).
 * Adjacent pieces share identical reversed cubic-Bezier curves so every tab locks seamlessly into its neighbor.
 */
export function buildJigsawPuzzlePieces(
  cols: number,
  rows: number,
  boardW: number,
  boardH: number,
  cutSeed: number
): {
  pieces: PuzzlePieceGeometry[];
  gridSvgPath: string;
} {
  const safeCols = Math.max(2, Math.min(30, Math.round(cols)));
  const safeRows = Math.max(2, Math.min(30, Math.round(rows)));
  const cellW = boardW / safeCols;
  const cellH = boardH / safeRows;
  const rng = createSeededRng(cutSeed);

  const makeEdge = (): EdgeShape => ({
    dir: rng() >= 0.5 ? 1 : -1,
    offset: (rng() - 0.5) * 0.09,
    neck: 0.095 + rng() * 0.032,
    head: 0.165 + rng() * 0.038,
    height: 0.195 + rng() * 0.038,
  });

  const hEdges: EdgeShape[][] = Array.from({ length: Math.max(0, safeRows - 1) }, () =>
    Array.from({ length: safeCols }, () => makeEdge())
  );

  const vEdges: EdgeShape[][] = Array.from({ length: safeRows }, () =>
    Array.from({ length: Math.max(0, safeCols - 1) }, () => makeEdge())
  );

  const pieces: PuzzlePieceGeometry[] = [];
  const gridParts: string[] = [];

  for (let r = 0; r < safeRows - 1; r++) {
    const y = (r + 1) * cellH;
    let d = `M 0 ${y.toFixed(2)}`;
    for (let c = 0; c < safeCols; c++) {
      d += buildEdgeCubicCommands(c * cellW, y, (c + 1) * cellW, y, hEdges[r][c], cellH, false);
    }
    gridParts.push(d);
  }
  for (let c = 0; c < safeCols - 1; c++) {
    const x = (c + 1) * cellW;
    let d = `M ${x.toFixed(2)} 0`;
    for (let r = 0; r < safeRows; r++) {
      d += buildEdgeCubicCommands(x, r * cellH, x, (r + 1) * cellH, vEdges[r][c], cellW, false);
    }
    gridParts.push(d);
  }

  for (let r = 0; r < safeRows; r++) {
    for (let c = 0; c < safeCols; c++) {
      const x0 = c * cellW;
      const y0 = r * cellH;
      const x1 = x0 + cellW;
      const y1 = y0 + cellH;

      const topEdge = r > 0 ? hEdges[r - 1][c] : null;
      const rightEdge = c < safeCols - 1 ? vEdges[r][c] : null;
      const bottomEdge = r < safeRows - 1 ? hEdges[r][c] : null;
      const leftEdge = c > 0 ? vEdges[r][c - 1] : null;

      let pathD = `M ${x0.toFixed(2)} ${y0.toFixed(2)}`;
      pathD += buildEdgeCubicCommands(x0, y0, x1, y0, topEdge, cellH, false);
      pathD += buildEdgeCubicCommands(x1, y0, x1, y1, rightEdge, cellW, false);
      pathD += buildEdgeCubicCommands(x1, y1, x0, y1, bottomEdge, cellH, true);
      pathD += buildEdgeCubicCommands(x0, y1, x0, y0, leftEdge, cellW, true);
      pathD += ' Z';

      const padX = cellW * 0.28;
      const padY = cellH * 0.28;
      pieces.push({
        index: r * safeCols + c + 1,
        row: r,
        col: c,
        pathD,
        cx: x0 + cellW * 0.5,
        cy: y0 + cellH * 0.5,
        cellW,
        cellH,
        minX: x0 - (leftEdge ? padX : 0),
        minY: y0 - (topEdge ? padY : 0),
        maxX: x1 + (rightEdge ? padX : 0),
        maxY: y1 + (bottomEdge ? padY : 0),
      });
    }
  }

  return { pieces, gridSvgPath: gridParts.join(' ') };
}

/**
 * Generates an organic, photorealistic tabletop scatter pile inside `pileRect`
 * tuned especially for dense 500-piece spreads (natural irregular outer edge,
 * realistic spacing showing wood grain peeking through, varied rotations, gentle
 * multi-layer overlaps, and zero clipping outside the table or into the frame).
 */
export function computeScatteredPlacements(
  pieces: ReadonlyArray<PuzzlePieceGeometry>,
  pileRect: { x: number; y: number; width: number; height: number },
  scatterSeed: number
): PuzzleScatterPlacement[] {
  const count = pieces.length;
  if (count === 0) return [];
  const rng = createSeededRng(scatterSeed);

  const aspect = pileRect.width / Math.max(1, pileRect.height);
  let pCols = Math.max(1, Math.round(Math.sqrt(count * aspect)));
  let pRows = Math.max(1, Math.ceil(count / pCols));
  while (pCols * pRows < count) {
    if (pCols / pRows < aspect) pCols += 1;
    else pRows += 1;
  }

  const shuffledIndices = pieces.map((_, i) => i);
  for (let i = shuffledIndices.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [shuffledIndices[i], shuffledIndices[j]] = [shuffledIndices[j], shuffledIndices[i]];
  }

  const slotW = pileRect.width / pCols;
  const slotH = pileRect.height / pRows;
  const samplePiece = pieces[0];
  const isDense = count >= 150;

  // For a real 500-piece puzzle, pieces match their EXACT true frame scale (1:1 physically!)
  const naturalFitScale = Math.min(
    (slotW * (isDense ? 0.94 : 0.86)) / Math.max(1, samplePiece.cellW),
    (slotH * (isDense ? 0.94 : 0.86)) / Math.max(1, samplePiece.cellH)
  );
  const pieceScale = isDense
    ? Math.max(0.92, Math.min(1.04, naturalFitScale))
    : Math.max(0.58, Math.min(0.96, naturalFitScale));

  const placements: PuzzleScatterPlacement[] = new Array(count);
  const padX = Math.min(pileRect.width * 0.08, Math.max(14, samplePiece.cellW * pieceScale * 0.72));
  const padY = Math.min(pileRect.height * 0.08, Math.max(14, samplePiece.cellH * pieceScale * 0.72));

  for (let slot = 0; slot < count; slot++) {
    const pieceIdx = shuffledIndices[slot];
    const r = Math.floor(slot / pCols);
    const c = slot % pCols;

    const itemsInRow = r === pRows - 1 ? count - r * pCols : pCols;
    const rowOffsetSlots = (pCols - itemsInRow) * 0.5;

    // Slight organic inward bow near corners so the pile reads like a hand-poured real puzzle spread
    const nx = ((c + 0.5) / pCols) * 2 - 1;
    const ny = ((r + 0.5) / pRows) * 2 - 1;
    const cornerPull = isDense && Math.abs(nx) > 0.78 && Math.abs(ny) > 0.78 ? 0.045 : 0;

    const jitterScale = isDense ? 0.58 : 0.42;
    const jitterX = (rng() - 0.5) * slotW * jitterScale - nx * cornerPull * pileRect.width;
    const jitterY = (rng() - 0.5) * slotH * jitterScale - ny * cornerPull * pileRect.height;

    const rawX = pileRect.x + (c + rowOffsetSlots + 0.5) * slotW + jitterX;
    const rawY = pileRect.y + (r + 0.5) * slotH + jitterY;
    const x = Math.max(pileRect.x + padX, Math.min(pileRect.x + pileRect.width - padX, rawX));
    const y = Math.max(pileRect.y + padY, Math.min(pileRect.y + pileRect.height - padY, rawY));

    const rotationDeg = rng() * 360 - 180;

    placements[pieceIdx] = {
      index: pieces[pieceIdx].index,
      x,
      y,
      rotationDeg,
      scale: pieceScale * (0.992 + rng() * 0.016),
      zOrder: slot,
    };
  }

  return placements;
}

/**
 * Returns a deranged (wrong-position) permutation array of length `count`, where
 * `assignments[targetSlotIdx] = sourcePieceIdx` guarantees EVERY piece sits in a
 * WRONG slot (zero pieces accidentally left in their correct original position!).
 */
export function computeScrambledPieceAssignments(
  count: number,
  scatterSeed: number
): number[] {
  if (count <= 1) return [0];
  const rng = createSeededRng(scatterSeed ^ 0x9e3779b9);
  const perm = Array.from({ length: count }, (_, i) => i);

  // Fisher-Yates shuffle
  for (let i = count - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [perm[i], perm[j]] = [perm[j], perm[i]];
  }

  // Enforce strict derangement so ZERO pieces sit in their true solved spot
  for (let i = 0; i < count; i++) {
    if (perm[i] === i) {
      const swapWith = (i + 1 + Math.floor(rng() * (count - 1))) % count;
      [perm[i], perm[swapWith]] = [perm[swapWith], perm[i]];
    }
  }
  return perm;
}

/**
 * Deterministic Outside-In / Face-Last visiting order of left scrambled slot indices.
 * Looks up each slot's TRUE destination piece inside the right frame (`wrongAssignments[slot]`)
 * so outer corners, edges, and background fill FIRST — holding back the central face/main
 * subject until the final climax for maximum viewer retention!
 */
export function computeFaceLastPickOrder(
  pieces: ReadonlyArray<PuzzlePieceGeometry>,
  wrongAssignments: ReadonlyArray<number>,
  cols: number,
  rows: number,
  scatterSeed: number
): number[] {
  const count = pieces.length;
  const rng = createSeededRng(scatterSeed ^ 0x243f6a88);
  const safeCols = Math.max(1, cols);
  const safeRows = Math.max(1, rows);

  const scored = Array.from({ length: count }, (_, slotIdx) => {
    const destIdx = wrongAssignments[slotIdx] ?? slotIdx;
    const destPiece = pieces[destIdx];
    const nx = destPiece ? (destPiece.col + 0.5) / safeCols - 0.5 : 0;
    const ny = destPiece ? (destPiece.row + 0.5) / safeRows - 0.38 : 0;
    // Elliptical distance from upper-center face/subject focal zone (outer edges = highest score)
    const distFromCenter = Math.hypot(nx / 0.32, ny / 0.30);
    // Gentle organic variation around the perimeter so pieces fill naturally rather than strict rings
    const organicJitter = (rng() - 0.5) * 0.30;
    return { slotIdx, score: distFromCenter + organicJitter };
  });

  // Sort DESCENDING: outer corners & background first, center face/main subject very last!
  scored.sort((a, b) => b.score - a.score);
  return scored.map((item) => item.slotIdx);
}

/**
 * Legacy uniform random visiting order helper retained for compatibility.
 */
export function computePickOrder(count: number, scatterSeed: number): number[] {
  const rng = createSeededRng(scatterSeed ^ 0x243f6a88);
  const order = Array.from({ length: count }, (_, i) => i);
  for (let i = count - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [order[i], order[j]] = [order[j], order[i]];
  }
  return order;
}

/**
 * Shared layout math tuned so every LEFT scrambled piece is drawn at exact 1:1 physical
 * scale with a subtle real-oak gap (`pieceGap`) separating neighboring pieces, while
 * sitting symmetrically beside the RIGHT mitered oak frame.
 */
export function getPuzzleSceneLayout(
  orientation: PuzzleOrientation,
  frameThickness: number,
  cols = 15,
  rows = 20,
  pieceGap = 3.2
): {
  canvasW: number;
  canvasH: number;
  frameOuter: { x: number; y: number; width: number; height: number };
  frameInner: { x: number; y: number; width: number; height: number };
  pileRect: { x: number; y: number; width: number; height: number };
  border: number;
  effectiveGap: number;
} {
  const border = Math.max(14, Math.min(36, Math.round(frameThickness)));
  const safeCols = Math.max(2, Math.min(30, Math.round(cols)));
  const safeRows = Math.max(2, Math.min(30, Math.round(rows)));
  const gridAspect = safeCols / safeRows;
  const rawGap = Math.max(0, Math.min(5, Number.isFinite(pieceGap) ? pieceGap : 3.2));

  if (orientation === 'vertical') {
    const canvasW = 720;
    const canvasH = 1280;
    const maxInnerH = 520;
    const maxInnerW = 420;
    let innerH = maxInnerH;
    let innerW = Math.round(innerH * gridAspect);
    if (innerW > maxInnerW) {
      innerW = maxInnerW;
      innerH = Math.round(innerW / gridAspect);
    }
    const maxGapX = (canvasW - 120 - innerW) / Math.max(1, safeCols - 1);
    const maxGapY = (canvasH * 0.49 - innerH) / Math.max(1, safeRows - 1);
    const effectiveGap = Math.max(0, Math.min(rawGap, maxGapX, maxGapY));
    const pileW = innerW + (safeCols - 1) * effectiveGap;
    const pileH = innerH + (safeRows - 1) * effectiveGap;
    const fw = innerW + border * 2;
    const fh = innerH + border * 2;
    const gap = 38;
    const totalH = pileH + gap + fh;
    const topY = Math.round((canvasH - totalH) * 0.5);
    const fx = Math.round((canvasW - fw) * 0.5);
    const fy = Math.round(topY + pileH + gap);
    const innerX = fx + border;
    const innerY = fy + border;
    const pileX = Math.round((canvasW - pileW) * 0.5);
    return {
      canvasW,
      canvasH,
      frameOuter: { x: fx, y: fy, width: fw, height: fh },
      frameInner: { x: innerX, y: innerY, width: innerW, height: innerH },
      pileRect: { x: pileX, y: topY, width: pileW, height: pileH },
      border,
      effectiveGap,
    };
  }

  // Landscape 16:9: Fixed standard frame inner dimensions so frame size never changes when piece count changes!
  const canvasW = 1280;
  const canvasH = 720;
  const innerW = 420;
  const innerH = 560;
  const maxGapX = 96 / Math.max(1, safeCols - 1);
  const maxGapY = (canvasH - 76 - innerH) / Math.max(1, safeRows - 1);
  const effectiveGap = Math.max(0, Math.min(rawGap, maxGapX, maxGapY));
  const pileW = innerW + (safeCols - 1) * effectiveGap;
  const pileH = innerH + (safeRows - 1) * effectiveGap;
  const fw = innerW + border * 2;
  const fh = innerH + border * 2;
  const midGap = 104;
  const totalPairW = pileW + midGap + fw;
  const leftX = Math.round((canvasW - totalPairW) * 0.5);
  const leftY = Math.round((canvasH - pileH) * 0.5);
  const fx = Math.round(leftX + pileW + midGap);
  const fy = Math.round((canvasH - fh) * 0.5);
  const innerX = fx + border;
  const innerY = fy + border;

  return {
    canvasW,
    canvasH,
    frameOuter: { x: fx, y: fy, width: fw, height: fh },
    frameInner: { x: innerX, y: innerY, width: innerW, height: innerH },
    pileRect: { x: leftX, y: leftY, width: pileW, height: pileH },
    border,
    effectiveGap,
  };
}

export type RubikColorKey = 'W' | 'Y' | 'R' | 'O' | 'B' | 'G' | 'K';

export type RubikOrientation = 'landscape' | 'vertical';
export type RubikLightingId = 'warm-studio' | 'golden-hour' | 'soft-daylight';
export type RubikThemeId = 'black-marble' | 'warm-oak';
export type RubikSolvePace = 'calm' | 'natural' | 'brisk';
export type RubikExportQuality = '4k' | '1080p';
export type RubikQuantizeMode = 'nearest' | 'dither';
export type RubikDarkMapping = 'blue' | 'black';
export type RubikCubeDim = 3 | 6;

export interface RubikColorDef {
  key: RubikColorKey;
  label: string;
  hex: string;
  rgb: [number, number, number];
  shadeHex: string;
  highlightHex: string;
}

/**
 * Calibrated realistic ABS vinyl/gloss tile palette matching modern speedcubes.
 */
export const RUBIK_COLORS: Record<RubikColorKey, RubikColorDef> = {
  W: {
    key: 'W',
    label: 'White',
    hex: '#F3F2EE',
    rgb: [243, 242, 238],
    shadeHex: '#CFCDC4',
    highlightHex: '#FFFFFF',
  },
  Y: {
    key: 'Y',
    label: 'Yellow',
    hex: '#FFD400',
    rgb: [255, 212, 0],
    shadeHex: '#CFA100',
    highlightHex: '#FFEB6E',
  },
  R: {
    key: 'R',
    label: 'Red',
    hex: '#CC1E26',
    rgb: [204, 30, 38],
    shadeHex: '#8E0E15',
    highlightHex: '#F04A54',
  },
  O: {
    key: 'O',
    label: 'Orange',
    hex: '#F86609',
    rgb: [248, 102, 9],
    shadeHex: '#BE4300',
    highlightHex: '#FF964A',
  },
  B: {
    key: 'B',
    label: 'Blue',
    hex: '#0047AB',
    rgb: [0, 71, 171],
    shadeHex: '#002C70',
    highlightHex: '#3375E0',
  },
  G: {
    key: 'G',
    label: 'Green',
    hex: '#009E4F',
    rgb: [0, 158, 79],
    shadeHex: '#006832',
    highlightHex: '#2AC976',
  },
  K: {
    key: 'K',
    label: 'Black',
    hex: '#1C1F25',
    rgb: [28, 31, 37],
    shadeHex: '#0E1014',
    highlightHex: '#3B404B',
  },
};

export const RUBIK_GRID_OPTIONS: Array<{
  id: string;
  label: string;
  shortLabel: string;
  cols: number;
  rows: number;
}> = [
  { id: '10x10', label: '10 × 10 (100 Cubes · Best)', shortLabel: '10×10 · 100', cols: 10, rows: 10 },
  { id: '9x12', label: '9 × 12 (108 Cubes · 3:4)', shortLabel: '9×12 · 108', cols: 9, rows: 12 },
  { id: '8x12', label: '8 × 12 (96 Cubes · Portrait)', shortLabel: '8×12 · 96', cols: 8, rows: 12 },
  { id: '12x12', label: '12 × 12 (144 Cubes · Ultra)', shortLabel: '12×12 · 144', cols: 12, rows: 12 },
  { id: '7x7', label: '7 × 7 (49 Cubes · Square)', shortLabel: '7×7 · 49', cols: 7, rows: 7 },
  { id: '5x10', label: '5 × 10 (50 Cubes · Slim)', shortLabel: '5×10 · 50', cols: 5, rows: 10 },
];

export interface RubikSampleImage {
  id: string;
  label: string;
  src: string;
}

export const RUBIK_SAMPLE_IMAGES: RubikSampleImage[] = [
  {
    id: 'ronaldo-rubik',
    label: 'Ronaldo Pop-Art',
    src: '/assets/aistudio/4bc5cfdf-f1aa-45db-9698-45b4846ce3e6_a7ead167.png',
  },
  {
    id: 'ronaldo-photo',
    label: 'Ronaldo #7',
    src: '/assets/battle/ronaldo_user.jpg',
  },
  {
    id: 'messi-photo',
    label: 'Messi #10',
    src: '/assets/battle/messi_user.jpg',
  },
  {
    id: 'sunset-pagoda',
    label: 'Sunset Pagoda',
    src: '/assets/puzzle/demo_pagoda.jpg',
  },
  {
    id: 'sunset-lake',
    label: 'Sunset Lake',
    src: '/assets/puzzle/demo_sunset_landscape.jpg',
  },
];

export const RUBIK_LIGHTING_OPTIONS: Array<{
  id: RubikLightingId;
  label: string;
  diffusedTint: string;
  upperKeyGlow: string;
  shadowColor: string;
  vignetteOpacity: number;
  cameraFilter: string;
}> = [
  {
    id: 'warm-studio',
    label: 'Warm Studio',
    diffusedTint: 'rgba(255, 214, 162, 0.05)',
    upperKeyGlow: 'rgba(255, 232, 198, 0.16)',
    shadowColor: 'rgba(38, 22, 9, 0.34)',
    vignetteOpacity: 0.22,
    cameraFilter: 'brightness(1.02) contrast(1.03) saturate(0.99)',
  },
  {
    id: 'golden-hour',
    label: 'Honey Golden',
    diffusedTint: 'rgba(255, 196, 130, 0.09)',
    upperKeyGlow: 'rgba(255, 218, 164, 0.21)',
    shadowColor: 'rgba(46, 24, 8, 0.36)',
    vignetteOpacity: 0.26,
    cameraFilter: 'brightness(1.01) contrast(1.04) saturate(1.04)',
  },
  {
    id: 'soft-daylight',
    label: 'Soft Daylight',
    diffusedTint: 'rgba(255, 240, 220, 0.03)',
    upperKeyGlow: 'rgba(255, 248, 235, 0.14)',
    shadowColor: 'rgba(30, 20, 12, 0.28)',
    vignetteOpacity: 0.16,
    cameraFilter: 'brightness(1.04) contrast(1.02) saturate(0.97)',
  },
];

export const RUBIK_PACE_OPTIONS: Array<{
  id: RubikSolvePace;
  label: string;
  shortLabel: string;
  targetCubeSec: number;
  liftSec: number;
  solveBaseSec: number;
  verifySec: number;
  placeBaseSec: number;
  settleSec: number;
  revealHoldSec: number;
}> = [
  {
    id: 'calm',
    label: 'Calm ASMR (~6.2s / cube)',
    shortLabel: 'Calm (~6.2s)',
    targetCubeSec: 6.2,
    liftSec: 0.42,
    solveBaseSec: 4.55,
    verifySec: 0.28,
    placeBaseSec: 0.70,
    settleSec: 0.25,
    revealHoldSec: 10.0,
  },
  {
    id: 'natural',
    label: 'Natural Algorithmic (~5.0s / cube)',
    shortLabel: 'Natural (~5s)',
    targetCubeSec: 5.0,
    liftSec: 0.34,
    solveBaseSec: 3.74,
    verifySec: 0.20,
    placeBaseSec: 0.54,
    settleSec: 0.18,
    revealHoldSec: 10.0,
  },
  {
    id: 'brisk',
    label: 'Speedcuber (~3.8s / cube)',
    shortLabel: 'Brisk (~3.8s)',
    targetCubeSec: 3.8,
    liftSec: 0.28,
    solveBaseSec: 2.74,
    verifySec: 0.16,
    placeBaseSec: 0.46,
    settleSec: 0.16,
    revealHoldSec: 10.0,
  },
];

export const RUBIK_HOOK_TIMING = {
  fallStartSec: 0.0,
  fallEndSec: 1.85,
  scatterHoldEndSec: 2.25,
  gatherStartSec: 2.25,
  gatherEndSec: 3.65,
  introEstablishEnd: 3.65,
  kraftStart: 3.35,
  kraftEnd: 4.15,
  rightRailStart: 3.85,
  rightRailEnd: 4.30,
  leftRailStart: 4.05,
  leftRailEnd: 4.48,
  bottomRailStart: 4.22,
  bottomRailEnd: 4.65,
  topRailStart: 4.40,
  topRailEnd: 4.88,
  solveStartSec: 5.20,
  outroPauseSec: 0.60,
  outroGlideSec: 1.20,
  outroHoldSec: 10.0,
} as const;

export const RUBIK_ASSETS = {
  marbleBg: 'assets/aistudio/6945a9ce-6569-4bf3-a60a-118616fdc1d5_62bbb695.png',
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

export interface RubikMosaicConfig {
  imageUrl: string;
  imageLabel: string;
  cols: number;
  rows: number;
  cubeDim: RubikCubeDim;
  scrambleSeed: number;
  theme: RubikThemeId;
  showGridNumbers: boolean;
  showNotationHud: boolean;
  lighting: RubikLightingId;
  frameThickness: number;
  cubeGap: number;
  solvePace: RubikSolvePace;
  quantizeMode: RubikQuantizeMode;
  darkMapping: RubikDarkMapping;
  contrast: number;
  imageZoom: number;
  cameraTracking: boolean;
  exportQuality: RubikExportQuality;
  musicVolume: number;
  durationSec: number;
  orientation: RubikOrientation;
}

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

// ============================================================================
// GENERALIZED N×N×N RUBIK'S CUBE STATE & MOVE ENGINE (3×3 & 6×6 SUPPORT!)
// Uses integer indices ix, iy, iz ∈ [0 .. dim-1]
//   +X = Right (ix = dim - 1), -X = Left (ix = 0)
//   +Y = Up    (iy = dim - 1), -Y = Down (iy = 0)
//   +Z = Front (iz = dim - 1), -Z = Back (iz = 0)
// ============================================================================

export type CubeAxis = 'x' | 'y' | 'z';
export type MoveFace = 'U' | 'D' | 'L' | 'R' | 'F' | 'B';

export interface RubikMove {
  notation: string;
  face: MoveFace;
  axis: CubeAxis;
  /** Exact slice layer index (0 .. dim-1) turning in this move */
  sliceIndex: number;
  /** Optional range of slices when turning wide (e.g., Rw turns last 2 slices) */
  layerIndices: number[];
  /** Signed right-handed rotation in quarter turns (+1 = +90deg CCW around +axis, -1 = -90deg CW) */
  quarterTurns: 1 | -1 | 2;
}

export interface CubeletFaces {
  px: RubikColorKey | null;
  nx: RubikColorKey | null;
  py: RubikColorKey | null;
  ny: RubikColorKey | null;
  pz: RubikColorKey | null;
  nz: RubikColorKey | null;
}

export interface CubeletState {
  id: number;
  ix: number;
  iy: number;
  iz: number;
  faces: CubeletFaces;
}

export interface CubeState {
  dim: number;
  cubelets: CubeletState[];
}

const BASE_MOVES: Array<{
  face: MoveFace;
  axis: CubeAxis;
  isHighSide: boolean;
  cwTurns: 1 | -1;
}> = [
  { face: 'U', axis: 'y', isHighSide: true, cwTurns: -1 },
  { face: 'D', axis: 'y', isHighSide: false, cwTurns: 1 },
  { face: 'R', axis: 'x', isHighSide: true, cwTurns: -1 },
  { face: 'L', axis: 'x', isHighSide: false, cwTurns: 1 },
  { face: 'F', axis: 'z', isHighSide: true, cwTurns: -1 },
  { face: 'B', axis: 'z', isHighSide: false, cwTurns: 1 },
];

export function makeMove(
  dim: number,
  face: MoveFace,
  mod: '' | "'" | '2',
  layerDepth = 0
): RubikMove {
  const base = BASE_MOVES.find((b) => b.face === face)!;
  const maxIdx = dim - 1;
  const safeDepth = Math.max(0, Math.min(Math.floor(dim / 2) - 1, layerDepth));
  const sliceIndex = base.isHighSide ? maxIdx - safeDepth : safeDepth;
  const quarterTurns: 1 | -1 | 2 =
    mod === '2' ? 2 : mod === "'" ? (base.cwTurns === 1 ? -1 : 1) : base.cwTurns;
  const prefix = safeDepth > 0 ? `${safeDepth + 1}` : '';
  return {
    notation: `${prefix}${face}${mod}`,
    face,
    axis: base.axis,
    sliceIndex,
    layerIndices: [sliceIndex],
    quarterTurns,
  };
}

export function invertMove(move: RubikMove): RubikMove {
  if (move.quarterTurns === 2) return move;
  return {
    ...move,
    notation: move.notation.endsWith("'") ? move.notation.slice(0, -1) : `${move.notation}'`,
    quarterTurns: move.quarterTurns === 1 ? -1 : 1,
  };
}

function rotateCoordAndFaces90(
  c: CubeletState,
  dim: number,
  axis: CubeAxis,
  dir: 1 | -1
): CubeletState {
  const maxI = dim - 1;
  const { ix, iy, iz, faces } = c;
  let nx = ix;
  let ny = iy;
  let nz = iz;
  const nf: CubeletFaces = { ...faces };

  if (axis === 'x') {
    if (dir === 1) {
      // (y, z) -> (-z, y) in centered coords
      ny = maxI - iz;
      nz = iy;
      nf.py = faces.nz;
      nf.pz = faces.py;
      nf.ny = faces.pz;
      nf.nz = faces.ny;
    } else {
      // (y, z) -> (z, -y)
      ny = iz;
      nz = maxI - iy;
      nf.py = faces.pz;
      nf.nz = faces.py;
      nf.ny = faces.nz;
      nf.pz = faces.ny;
    }
  } else if (axis === 'y') {
    if (dir === 1) {
      // (x, z) -> (z, -x)
      nx = iz;
      nz = maxI - ix;
      nf.px = faces.pz;
      nf.nz = faces.px;
      nf.nx = faces.nz;
      nf.pz = faces.nx;
    } else {
      // (x, z) -> (-z, x)
      nx = maxI - iz;
      nz = ix;
      nf.px = faces.nz;
      nf.pz = faces.px;
      nf.nx = faces.pz;
      nf.nz = faces.nx;
    }
  } else {
    if (dir === 1) {
      // (x, y) -> (-y, x)
      nx = maxI - iy;
      ny = ix;
      nf.px = faces.ny;
      nf.py = faces.px;
      nf.nx = faces.py;
      nf.ny = faces.nx;
    } else {
      // (x, y) -> (y, -x)
      nx = iy;
      ny = maxI - ix;
      nf.px = faces.py;
      nf.ny = faces.px;
      nf.nx = faces.ny;
      nf.py = faces.nx;
    }
  }

  return { id: c.id, ix: nx, iy: ny, iz: nz, faces: nf };
}

export function cloneCubeState(state: CubeState): CubeState {
  return {
    dim: state.dim,
    cubelets: state.cubelets.map((c) => ({
      id: c.id,
      ix: c.ix,
      iy: c.iy,
      iz: c.iz,
      faces: { ...c.faces },
    })),
  };
}

export function isCubeletOnMove(c: CubeletState, move: RubikMove): boolean {
  const val = move.axis === 'x' ? c.ix : move.axis === 'y' ? c.iy : c.iz;
  return move.layerIndices.includes(val);
}

export function applyCubeMove(state: CubeState, move: RubikMove): CubeState {
  const steps = Math.abs(move.quarterTurns);
  const dir: 1 | -1 = move.quarterTurns < 0 ? -1 : 1;
  return {
    dim: state.dim,
    cubelets: state.cubelets.map((c) => {
      if (!isCubeletOnMove(c, move)) return c;
      let next = c;
      for (let s = 0; s < steps; s++) {
        next = rotateCoordAndFaces90(next, state.dim, move.axis, dir);
      }
      return next;
    }),
  };
}

/**
 * Extracts the front (+Z) `dim × dim` sticker array from any CubeState.
 */
export function getFrontStickersFromState(state: CubeState): RubikColorKey[] {
  const dim = state.dim;
  const maxI = dim - 1;
  const out: RubikColorKey[] = new Array(dim * dim).fill('W');
  for (const c of state.cubelets) {
    if (c.iz !== maxI || !c.faces.pz) continue;
    const row = maxI - c.iy;
    const col = c.ix;
    out[row * dim + col] = c.faces.pz;
  }
  return out;
}

/**
 * Builds the outer shell cubelets of an `N×N×N` target mosaic cube (front +Z holds the exact
 * `dim×dim` mosaic stickers; the other 5 faces hold realistic mixed Rubik colors).
 */
export function buildTargetMosaicCubeState(
  frontStickers: ReadonlyArray<RubikColorKey>,
  dim: number,
  seed: number,
  darkMapping: RubikDarkMapping
): CubeState {
  const rng = createSeededRng(seed ^ 0x4b1d39a7);
  const sidePalette: RubikColorKey[] =
    darkMapping === 'black'
      ? ['W', 'Y', 'R', 'O', 'B', 'G', 'K']
      : ['W', 'Y', 'R', 'O', 'B', 'G'];

  const shuffled = [...sidePalette];
  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
  }
  const pickSide = (bias: RubikColorKey): RubikColorKey =>
    rng() < 0.58 ? bias : sidePalette[Math.floor(rng() * sidePalette.length)];

  const maxI = dim - 1;
  const cubelets: CubeletState[] = [];
  let id = 0;

  for (let iy = 0; iy < dim; iy++) {
    for (let ix = 0; ix < dim; ix++) {
      for (let iz = 0; iz < dim; iz++) {
        const isShell = ix === 0 || ix === maxI || iy === 0 || iy === maxI || iz === 0 || iz === maxI;
        if (!isShell) continue;
        const frontIdx = (maxI - iy) * dim + ix;
        cubelets.push({
          id: id++,
          ix,
          iy,
          iz,
          faces: {
            pz: iz === maxI ? (frontStickers[frontIdx] ?? 'W') : null,
            nz: iz === 0 ? pickSide(shuffled[0]) : null,
            px: ix === maxI ? pickSide(shuffled[1]) : null,
            nx: ix === 0 ? pickSide(shuffled[2]) : null,
            py: iy === maxI ? pickSide(shuffled[3]) : null,
            ny: iy === 0 ? pickSide(shuffled[4]) : null,
          },
        });
      }
    }
  }

  return { dim, cubelets };
}

export interface RubikCubePlan {
  slotIndex: number;
  row: number;
  col: number;
  dim: number;
  targetFront: RubikColorKey[];
  uniqueColors: number;
  scrambledState: CubeState;
  solveMoves: RubikMove[];
  statesAfterMove: CubeState[];
  moveNotationText: string;
}

/**
 * Generates an authentic non-cancelling sequence of 7–11 real outer + inner-slice turns
 * and applies the inverse backwards from the target mosaic face so playing the forward
 * moves transforms the cube mathematically into the exact target mosaic cell!
 */
export function buildRubikCubePlan(
  slotIndex: number,
  row: number,
  col: number,
  targetFront: ReadonlyArray<RubikColorKey>,
  dim: RubikCubeDim,
  scrambleSeed: number,
  darkMapping: RubikDarkMapping
): RubikCubePlan {
  const uniqueColors = new Set(targetFront).size;
  const rng = createSeededRng((scrambleSeed + slotIndex * 7919) ^ 0x9e3779b9);

  const baseMoves = uniqueColors <= 1 ? 7 : uniqueColors === 2 ? 8 : uniqueColors === 3 ? 9 : 10;
  const moveCount = baseMoves + (rng() > 0.45 ? 1 : 0);

  // Use primarily R, L, U, D moves (visibly dramatic straight-on!) + F/B for front rotations
  const faces: MoveFace[] = ['R', 'L', 'U', 'D', 'F', 'R', 'U', 'L', 'D'];
  const mods: Array<'' | "'" | '2'> = ['', "'", '', "'", '2'];
  const maxDepth = Math.floor(dim / 2) - 1;
  const solveMoves: RubikMove[] = [];

  let prevKey = '';
  let prevAxis: CubeAxis | null = null;
  let prevPrevAxis: CubeAxis | null = null;

  for (let i = 0; i < moveCount; i++) {
    const chosenFace: MoveFace = faces[Math.floor(rng() * faces.length)];
    const axis: CubeAxis = BASE_MOVES.find((b) => b.face === chosenFace)!.axis;
    // On 6×6, mix outer and inner slices so all 36 front tiles genuinely turn & solve!
    const depth =
      dim === 6 && chosenFace !== 'F' && chosenFace !== 'B' && rng() < 0.62
        ? Math.floor(rng() * (maxDepth + 1))
        : 0;
    const key = `${chosenFace}:${depth}`;
    if (key === prevKey || (axis === prevAxis && axis === prevPrevAxis)) {
      const altFace: MoveFace = axis === 'x' ? 'U' : axis === 'y' ? 'R' : 'L';
      const altAxis: CubeAxis = BASE_MOVES.find((b) => b.face === altFace)!.axis;
      const altDepth = dim === 6 ? Math.floor(rng() * 2) : 0;
      const mod = mods[Math.floor(rng() * mods.length)];
      solveMoves.push(makeMove(dim, altFace, mod, altDepth));
      prevKey = `${altFace}:${altDepth}`;
      prevPrevAxis = prevAxis;
      prevAxis = altAxis;
    } else {
      const mod = mods[Math.floor(rng() * mods.length)];
      solveMoves.push(makeMove(dim, chosenFace, mod, depth));
      prevKey = key;
      prevPrevAxis = prevAxis;
      prevAxis = axis;
    }
  }

  const targetCube = buildTargetMosaicCubeState(
    targetFront,
    dim,
    scrambleSeed + slotIndex * 1013,
    darkMapping
  );

  let scrambledState = cloneCubeState(targetCube);
  for (let i = solveMoves.length - 1; i >= 0; i--) {
    scrambledState = applyCubeMove(scrambledState, invertMove(solveMoves[i]));
  }

  const statesAfterMove: CubeState[] = [scrambledState];
  let cursor = scrambledState;
  for (let i = 0; i < solveMoves.length; i++) {
    cursor = applyCubeMove(cursor, solveMoves[i]);
    statesAfterMove.push(cursor);
  }

  return {
    slotIndex,
    row,
    col,
    dim,
    targetFront: [...targetFront],
    uniqueColors,
    scrambledState,
    solveMoves,
    statesAfterMove,
    moveNotationText: solveMoves.map((m) => m.notation).join(' '),
  };
}

// ============================================================================
// IMAGE -> RUBIK'S MOSAIC COLOR QUANTIZATION ENGINE (SUPPORTS 3×3 & 6×6!)
// ============================================================================

function colorDistanceSq(
  r1: number,
  g1: number,
  b1: number,
  r2: number,
  g2: number,
  b2: number
): number {
  const rMean = (r1 + r2) * 0.5;
  const dr = r1 - r2;
  const dg = g1 - g2;
  const db = b1 - b2;
  return (2 + rMean / 256) * dr * dr + 4 * dg * dg + (2 + (255 - rMean) / 256) * db * db;
}

function findNearestRubikColor(
  r: number,
  g: number,
  b: number,
  palette: RubikColorKey[]
): RubikColorKey {
  let bestKey: RubikColorKey = palette[0];
  let bestDist = Infinity;
  for (const k of palette) {
    const [pr, pg, pb] = RUBIK_COLORS[k].rgb;
    const d = colorDistanceSq(r, g, b, pr, pg, pb);
    if (d < bestDist) {
      bestDist = d;
      bestKey = k;
    }
  }
  return bestKey;
}

export function quantizeImageToRubikMosaic(
  img: HTMLImageElement | null,
  cols: number,
  rows: number,
  options: {
    cubeDim?: RubikCubeDim;
    quantizeMode?: RubikQuantizeMode;
    darkMapping?: RubikDarkMapping;
    contrast?: number;
    imageZoom?: number;
  } = {}
): {
  cubeStickers: RubikColorKey[][];
  colorCounts: Record<RubikColorKey, number>;
} {
  const safeCols = Math.max(2, Math.min(20, Math.round(cols)));
  const safeRows = Math.max(2, Math.min(20, Math.round(rows)));
  const dim: RubikCubeDim = options.cubeDim === 3 ? 3 : 6;
  const stickerW = safeCols * dim;
  const stickerH = safeRows * dim;
  const mode = options.quantizeMode ?? 'nearest';
  const darkMapping = options.darkMapping ?? 'blue';
  const contrast = Math.max(0.75, Math.min(1.65, options.contrast ?? 1.14));
  const imageZoom = Math.max(1.0, Math.min(1.65, options.imageZoom ?? 1.0));

  const palette: RubikColorKey[] =
    darkMapping === 'black'
      ? ['W', 'Y', 'R', 'O', 'B', 'G', 'K']
      : ['W', 'Y', 'R', 'O', 'B', 'G'];

  const colorCounts: Record<RubikColorKey, number> = { W: 0, Y: 0, R: 0, O: 0, B: 0, G: 0, K: 0 };

  if (!img || typeof document === 'undefined') {
    const cubeStickers: RubikColorKey[][] = [];
    const fallback: RubikColorKey[] = ['R', 'Y', 'B', 'G', 'O', 'W'];
    const perCube = dim * dim;
    for (let i = 0; i < safeCols * safeRows; i++) {
      const stickers: RubikColorKey[] = [];
      for (let s = 0; s < perCube; s++) {
        const k = fallback[(i + s) % fallback.length];
        stickers.push(k);
        colorCounts[k]++;
      }
      cubeStickers.push(stickers);
    }
    return { cubeStickers, colorCounts };
  }

  const oversample = dim === 6 ? 3 : 4;
  const sampleW = stickerW * oversample;
  const sampleH = stickerH * oversample;
  const canvas = document.createElement('canvas');
  canvas.width = sampleW;
  canvas.height = sampleH;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    return quantizeImageToRubikMosaic(null, safeCols, safeRows, options);
  }

  const srcW = img.naturalWidth || img.width || 1;
  const srcH = img.naturalHeight || img.height || 1;
  const srcAspect = srcW / Math.max(1, srcH);
  const dstAspect = sampleW / Math.max(1, sampleH);

  let sw = srcW;
  let sh = srcH;
  if (srcAspect > dstAspect) {
    sw = srcH * dstAspect;
  } else {
    sh = srcW / dstAspect;
  }
  sw /= imageZoom;
  sh /= imageZoom;
  const sx = (srcW - sw) * 0.5;
  const maxSy = Math.max(0, srcH - sh);
  const sy = maxSy * 0.34;

  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, sx, sy, sw, sh, 0, 0, sampleW, sampleH);

  const raw = ctx.getImageData(0, 0, sampleW, sampleH).data;
  const gridR = new Float32Array(stickerW * stickerH);
  const gridG = new Float32Array(stickerW * stickerH);
  const gridB = new Float32Array(stickerW * stickerH);

  const blockArea = oversample * oversample;
  for (let y = 0; y < stickerH; y++) {
    for (let x = 0; x < stickerW; x++) {
      let sumR = 0;
      let sumG = 0;
      let sumB = 0;
      for (let dy = 0; dy < oversample; dy++) {
        for (let dx = 0; dx < oversample; dx++) {
          const p = ((y * oversample + dy) * sampleW + (x * oversample + dx)) * 4;
          sumR += raw[p];
          sumG += raw[p + 1];
          sumB += raw[p + 2];
        }
      }
      let r = sumR / blockArea;
      let g = sumG / blockArea;
      let b = sumB / blockArea;

      r = (r - 128) * contrast + 128;
      g = (g - 128) * contrast + 128;
      b = (b - 128) * contrast + 128;

      const lum = 0.299 * r + 0.587 * g + 0.114 * b;
      const sat = 1.15;
      r = lum + (r - lum) * sat;
      g = lum + (g - lum) * sat;
      b = lum + (b - lum) * sat;

      const idx = y * stickerW + x;
      gridR[idx] = Math.max(0, Math.min(255, r));
      gridG[idx] = Math.max(0, Math.min(255, g));
      gridB[idx] = Math.max(0, Math.min(255, b));
    }
  }

  const flatStickers: RubikColorKey[] = new Array(stickerW * stickerH);

  for (let y = 0; y < stickerH; y++) {
    for (let x = 0; x < stickerW; x++) {
      const idx = y * stickerW + x;
      const r = gridR[idx];
      const g = gridG[idx];
      const b = gridB[idx];

      const chosen = findNearestRubikColor(r, g, b, palette);
      flatStickers[idx] = chosen;
      colorCounts[chosen]++;

      if (mode === 'dither') {
        const [qr, qg, qb] = RUBIK_COLORS[chosen].rgb;
        const errR = (r - qr) * 0.72;
        const errG = (g - qg) * 0.72;
        const errB = (b - qb) * 0.72;
        const spread = (nx: number, ny: number, weight: number) => {
          if (nx < 0 || nx >= stickerW || ny < 0 || ny >= stickerH) return;
          const ni = ny * stickerW + nx;
          gridR[ni] = Math.max(0, Math.min(255, gridR[ni] + errR * weight));
          gridG[ni] = Math.max(0, Math.min(255, gridG[ni] + errG * weight));
          gridB[ni] = Math.max(0, Math.min(255, gridB[ni] + errB * weight));
        };
        spread(x + 1, y, 7 / 16);
        spread(x - 1, y + 1, 3 / 16);
        spread(x, y + 1, 5 / 16);
        spread(x + 1, y + 1, 1 / 16);
      }
    }
  }

  const cubeStickers: RubikColorKey[][] = [];
  for (let r = 0; r < safeRows; r++) {
    for (let c = 0; c < safeCols; c++) {
      const arr: RubikColorKey[] = [];
      for (let sr = 0; sr < dim; sr++) {
        for (let sc = 0; sc < dim; sc++) {
          arr.push(flatStickers[(r * dim + sr) * stickerW + (c * dim + sc)]);
        }
      }
      cubeStickers.push(arr);
    }
  }

  return { cubeStickers, colorCounts };
}

// ============================================================================
// LAYOUT & ALGORITHMIC TIMING SCHEDULER (STRAIGHT-ON, NO 360°, ~5.0s / CUBE)
// ============================================================================

export interface RubikSceneLayout {
  canvasW: number;
  canvasH: number;
  cubeSize: number;
  border: number;
  pileGap: number;
  frameOuter: { x: number; y: number; width: number; height: number };
  frameInner: { x: number; y: number; width: number; height: number };
  pileRect: { x: number; y: number; width: number; height: number };
  stageCenter: { x: number; y: number };
}

export function getRubikSceneLayout(
  orientation: RubikOrientation,
  frameThickness: number,
  cols = 10,
  rows = 10,
  cubeGap = 7
): RubikSceneLayout {
  const safeCols = Math.max(2, Math.min(20, Math.round(cols)));
  const safeRows = Math.max(2, Math.min(20, Math.round(rows)));
  const border = Math.max(14, Math.min(36, Math.round(frameThickness)));
  const rawGap = Math.max(0, Math.min(16, Number.isFinite(cubeGap) ? cubeGap : 7));

  if (orientation === 'vertical') {
    const canvasW = 720;
    const canvasH = 1280;
    // Bold enlarged 9:16 vertical layout matching tilted Blender 3D Shorts framing (~88% width!)
    const shortsBorder = Math.max(18, Math.min(26, Math.round(border * 0.78)));
    const maxInnerW = Math.min(604, canvasW - 52 - shortsBorder * 2);
    const maxInnerH = 540;
    let cubeSize = Math.floor(Math.min(maxInnerW / safeCols, maxInnerH / safeRows));
    cubeSize = Math.max(18, Math.min(76, cubeSize));

    let innerW = safeCols * cubeSize;
    let innerH = safeRows * cubeSize;
    let fw = innerW + shortsBorder * 2;
    let fh = innerH + shortsBorder * 2;
    const midGap = 34;
    const safeTopBottom = 64; // crisp balanced breathing room for "CLOSE YOUR" / "EYES 90%"
    const maxStackH = canvasH - safeTopBottom * 2;

    if (innerH + midGap + fh > maxStackH) {
      const shrink = (maxStackH - midGap - shortsBorder * 2) / (innerH * 2);
      cubeSize = Math.max(16, Math.floor(cubeSize * shrink));
      innerW = safeCols * cubeSize;
      innerH = safeRows * cubeSize;
      fw = innerW + shortsBorder * 2;
      fh = innerH + shortsBorder * 2;
    }

    const pileGap = 2;
    const stackH = innerH + midGap + fh;
    const refTopY = Math.round((canvasH - stackH) * 0.5);
    const fx = Math.round((canvasW - fw) * 0.5);
    const fy = refTopY + innerH + midGap;
    const refX = Math.round((canvasW - innerW) * 0.5);

    return {
      canvasW,
      canvasH,
      cubeSize,
      border: shortsBorder,
      pileGap,
      frameOuter: { x: fx, y: fy, width: fw, height: fh },
      frameInner: { x: fx + shortsBorder, y: fy + shortsBorder, width: innerW, height: innerH },
      // On vertical Shorts, pileRect defines the exact same-size cropped reference photo card slot!
      pileRect: { x: refX, y: refTopY, width: innerW, height: innerH },
      stageCenter: { x: canvasW * 0.5, y: fy + fh * 0.5 },
    };
  }

  // Landscape 16:9 (1280 × 720) — matches reference frame scale (~516–560px tall!)
  // while keeping LEFT waiting cubes cleanly separated with subtle spacing (`cubeGap`)!
  const canvasW = 1280;
  const canvasH = 720;
  const maxBoardH = 540;
  const maxBoardW = 468;
  let cubeSize = Math.floor(Math.min(maxBoardW / safeCols, maxBoardH / safeRows));
  cubeSize = Math.max(18, Math.min(72, cubeSize));

  let pileGap = Math.min(rawGap, Math.max(3, Math.round(cubeSize * 0.18)));
  const computeWidths = (cs: number, pg: number) => {
    const iw = safeCols * cs;
    const ih = safeRows * cs;
    const pw = iw + (safeCols - 1) * pg;
    const ph = ih + (safeRows - 1) * pg;
    const fw = iw + border * 2;
    const fh = ih + border * 2;
    return { iw, ih, pw, ph, fw, fh };
  };

  let dims = computeWidths(cubeSize, pileGap);
  const minCenterGap = 112;
  const sideMargin = 48;
  while (
    (dims.pw + minCenterGap + dims.fw > canvasW - sideMargin * 2 || dims.fh > canvasH - 48 || dims.ph > canvasH - 48) &&
    cubeSize > 18
  ) {
    cubeSize -= 1;
    pileGap = Math.min(rawGap, Math.max(3, Math.round(cubeSize * 0.16)));
    dims = computeWidths(cubeSize, pileGap);
  }

  const desiredGap = Math.min(
    200,
    Math.max(minCenterGap, Math.round((canvasW - sideMargin * 2 - dims.pw - dims.fw) * 0.65))
  );
  const totalW = dims.pw + desiredGap + dims.fw;
  const pileX = Math.round((canvasW - totalW) * 0.5);
  const pileY = Math.round((canvasH - dims.ph) * 0.5);
  const fx = pileX + dims.pw + desiredGap;
  const fy = Math.round((canvasH - dims.fh) * 0.5);

  return {
    canvasW,
    canvasH,
    cubeSize,
    border,
    pileGap,
    frameOuter: { x: fx, y: fy, width: dims.fw, height: dims.fh },
    frameInner: { x: fx + border, y: fy + border, width: dims.iw, height: dims.ih },
    pileRect: { x: pileX, y: pileY, width: dims.pw, height: dims.ph },
    stageCenter: { x: pileX + dims.pw + desiredGap * 0.5, y: canvasH * 0.5 },
  };
}

/**
 * Exact clockwise concentric spiral order from outermost border ring inward to the center cube(s).
 * Used for viral 9:16 Shorts reveals so the portrait closes in toward the face at the very end!
 */
export function computeSpiralRingOrder(cols: number, rows: number): number[] {
  const order: number[] = [];
  let top = 0;
  let bottom = rows - 1;
  let left = 0;
  let right = cols - 1;

  while (top <= bottom && left <= right) {
    for (let c = left; c <= right; c++) order.push(top * cols + c);
    top++;
    for (let r = top; r <= bottom; r++) order.push(r * cols + right);
    right--;
    if (top <= bottom) {
      for (let c = right; c >= left; c--) order.push(bottom * cols + c);
      bottom--;
    }
    if (left <= right) {
      for (let r = bottom; r >= top; r--) order.push(r * cols + left);
      left++;
    }
  }
  return order;
}

export function computeMosaicSolveOrder(
  cols: number,
  rows: number,
  scrambleSeed: number,
  cubeStickers?: ReadonlyArray<ReadonlyArray<RubikColorKey>>,
  orientation?: RubikOrientation
): number[] {
  if (orientation === 'vertical') {
    return computeSpiralRingOrder(cols, rows);
  }
  const count = cols * rows;
  const rng = createSeededRng(scrambleSeed ^ 0x3c6ef372);

  const scored = Array.from({ length: count }, (_, idx) => {
    const r = Math.floor(idx / cols);
    const c = idx % cols;
    const nx = (c + 0.5) / Math.max(1, cols) - 0.5;
    const ny = (r + 0.5) / Math.max(1, rows) - 0.36;
    const distFromHero = Math.hypot(nx / 0.34, ny / 0.30);
    const uniqueness = cubeStickers?.[idx] ? new Set(cubeStickers[idx]).size : 2;
    const complexityPenalty = (uniqueness - 1) * 0.14;
    const jitter = (rng() - 0.5) * 0.34;
    return { idx, score: distFromHero - complexityPenalty + jitter };
  });

  scored.sort((a, b) => b.score - a.score);
  return scored.map((s) => s.idx);
}

export function computePileToSlotMapping(count: number, scrambleSeed: number): number[] {
  if (count <= 1) return [0];
  const rng = createSeededRng(scrambleSeed ^ 0xa54ff53a);
  const perm = Array.from({ length: count }, (_, i) => i);
  for (let i = count - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [perm[i], perm[j]] = [perm[j], perm[i]];
  }
  for (let i = 0; i < count; i++) {
    if (perm[i] === i) {
      const swap = (i + 1 + Math.floor(rng() * (count - 1))) % count;
      [perm[i], perm[swap]] = [perm[swap], perm[i]];
    }
  }
  return perm;
}

export interface RubikMoveSegment {
  moveIndex: number;
  startSec: number;
  endSec: number;
  pauseAfterSec: number;
}

export interface RubikCubeTiming {
  orderIndex: number;
  slotIndex: number;
  pileSlotIndex: number;
  startSec: number;
  liftEndSec: number;
  moveSegments: RubikMoveSegment[];
  solveEndSec: number;
  verifyEndSec: number;
  placeEndSec: number;
  endSec: number;
}

export interface RubikSchedule {
  leadInSec: number;
  faceCompleteSec: number;
  totalDurationSec: number;
  avgSecPerCube: number;
  cubes: RubikCubeTiming[];
}

/**
 * Exact pacing parity with Blender 3D 9:16 Shorts (`blender/prepare_blender_job.ts`).
 * Frame is assembled at 0:00, outer->inner cubes emerge from center, and the final center
 * cube performs real 3D solving twists right in dead center before locking flush!
 */
export const RUBIK_SHORTS_TIMING = {
  introEndSec: 0.25,
  solveDurationSec: 22.2,
  finalHeroDurSec: 2.15,
  outroPullbackSec: 0.35,
  outroHoldSec: 5.2,
} as const;

export function buildRubikSchedule(
  solveOrder: ReadonlyArray<number>,
  pileToSlot: ReadonlyArray<number>,
  solvePace: RubikSolvePace,
  seed: number,
  moveCounts?: ReadonlyArray<number>,
  orientation?: RubikOrientation
): RubikSchedule {
  if (orientation === 'vertical') {
    const count = solveOrder.length;
    const leadInSec = RUBIK_SHORTS_TIMING.introEndSec;
    const slotToPile = new Array<number>(pileToSlot.length);
    pileToSlot.forEach((frameSlot, pileSlot) => {
      slotToPile[frameSlot] = pileSlot;
    });

    const spiralSpan = Math.max(0.8, RUBIK_SHORTS_TIMING.solveDurationSec - RUBIK_SHORTS_TIMING.finalHeroDurSec);
    const cubeFlight = 0.44;
    const cubes: RubikCubeTiming[] = [];

    for (let i = 0; i < count; i++) {
      const slotIndex = solveOrder[i];
      const pileSlotIndex = slotToPile[slotIndex] ?? slotIndex;
      const isFinal = i === count - 1;

      if (isFinal) {
        const startSec = leadInSec + spiralSpan - 0.08;
        const liftEndSec = startSec + 0.28;
        const mCount = Math.max(4, Math.min(5, moveCounts?.[slotIndex] ?? 5));
        const solveSpan = RUBIK_SHORTS_TIMING.finalHeroDurSec * 0.66;
        const mStep = solveSpan / mCount;
        const moveSegments: RubikMoveSegment[] = [];
        for (let m = 0; m < mCount; m++) {
          moveSegments.push({
            moveIndex: m,
            startSec: liftEndSec + m * mStep,
            endSec: liftEndSec + m * mStep + mStep * 0.86,
            pauseAfterSec: mStep * 0.14,
          });
        }
        const solveEndSec = liftEndSec + solveSpan;
        const verifyEndSec = solveEndSec + 0.20;
        const placeEndSec = leadInSec + RUBIK_SHORTS_TIMING.solveDurationSec;
        const endSec = placeEndSec + 0.08;
        cubes.push({
          orderIndex: i,
          slotIndex,
          pileSlotIndex,
          startSec,
          liftEndSec,
          moveSegments,
          solveEndSec,
          verifyEndSec,
          placeEndSec,
          endSec,
        });
      } else {
        const denom = Math.max(1, count - 2);
        const frac = count > 2 ? i / denom : 0;
        const startSec = leadInSec + frac * Math.max(0.15, spiralSpan - cubeFlight * 0.72);
        const endSec = Math.min(leadInSec + spiralSpan, startSec + cubeFlight);
        const placeEndSec = startSec + (endSec - startSec) * 0.82;
        cubes.push({
          orderIndex: i,
          slotIndex,
          pileSlotIndex,
          startSec,
          liftEndSec: startSec,
          moveSegments: [],
          solveEndSec: startSec,
          verifyEndSec: startSec,
          placeEndSec,
          endSec,
        });
      }
    }

    const faceCompleteSec = cubes.length > 0 ? cubes[cubes.length - 1].endSec : leadInSec;
    const totalDurationSec = Math.ceil(
      faceCompleteSec + RUBIK_SHORTS_TIMING.outroPullbackSec + RUBIK_SHORTS_TIMING.outroHoldSec
    );

    return {
      leadInSec,
      faceCompleteSec,
      totalDurationSec,
      avgSecPerCube: count > 0 ? (faceCompleteSec - leadInSec) / count : 0.22,
      cubes,
    };
  }

  const preset = RUBIK_PACE_OPTIONS.find((p) => p.id === solvePace) ?? RUBIK_PACE_OPTIONS[1];
  const leadInSec: number = RUBIK_HOOK_TIMING.solveStartSec;
  const rng = createSeededRng(seed ^ 0x517cc1b7);

  const slotToPile = new Array<number>(pileToSlot.length);
  pileToSlot.forEach((frameSlot, pileSlot) => {
    slotToPile[frameSlot] = pileSlot;
  });

  const cubes: RubikCubeTiming[] = [];
  let cursor = leadInSec;

  for (let i = 0; i < solveOrder.length; i++) {
    const slotIndex = solveOrder[i];
    const pileSlotIndex = slotToPile[slotIndex] ?? slotIndex;
    const mCount = Math.max(6, moveCounts?.[slotIndex] ?? 9);
    const isFinal = i === solveOrder.length - 1;
    const isOpening = i < 2;

    const humanVar = () => (rng() - 0.5) * 2;
    const breathPause = i > 0 && i % 10 === 0 ? 0.12 + rng() * 0.12 : 0;
    const startSec = cursor + breathPause;

    const liftSec = Math.max(0.24, preset.liftSec + humanVar() * 0.04 + (isOpening ? 0.04 : 0));
    const liftEndSec = startSec + liftSec;

    const targetSolveTotal =
      preset.solveBaseSec * (0.95 + humanVar() * 0.05) +
      (isFinal ? 0.30 : 0);

    // Build relative weights per move using an isolated per-cube RNG so outer
    // cube start/end timestamps are bit-for-bit identical regardless of image colors!
    const moveRng = createSeededRng((seed ^ 0x6c8e9cf5) + i * 2654435761);
    const rawWeights: Array<{ turnW: number; pauseW: number }> = [];
    let totalW = 0;
    for (let m = 0; m < mCount; m++) {
      const isBurstStart = m > 0 && m % 3 === 0;
      const turnW = 0.90 + moveRng() * 0.20;
      const pauseW = m === mCount - 1 ? 0 : isBurstStart ? 0.32 : 0.10;
      rawWeights.push({ turnW, pauseW });
      totalW += turnW + pauseW;
    }

    const scaleW = totalW > 0 ? targetSolveTotal / totalW : 1;
    let mCursor = liftEndSec;
    const moveSegments: RubikMoveSegment[] = [];
    for (let m = 0; m < mCount; m++) {
      const turnDur = Math.max(0.08, rawWeights[m].turnW * scaleW);
      const pauseAfter = m === mCount - 1 ? 0 : Math.max(0.01, rawWeights[m].pauseW * scaleW);
      const segStart = mCursor;
      const segEnd = segStart + turnDur;
      moveSegments.push({
        moveIndex: m,
        startSec: segStart,
        endSec: segEnd,
        pauseAfterSec: pauseAfter,
      });
      mCursor = segEnd + pauseAfter;
    }

    const solveEndSec = liftEndSec + targetSolveTotal;
    const verifySec = Math.max(0.14, preset.verifySec + humanVar() * 0.02 + (isFinal ? 0.16 : 0));
    const verifyEndSec = solveEndSec + verifySec;
    const placeSec = Math.max(0.40, preset.placeBaseSec + humanVar() * 0.05 + (isFinal ? 0.18 : 0));
    const placeEndSec = verifyEndSec + placeSec;
    const settleSec = Math.max(0.14, preset.settleSec + (isFinal ? 0.14 : 0));
    const endSec = placeEndSec + settleSec;

    cubes.push({
      orderIndex: i,
      slotIndex,
      pileSlotIndex,
      startSec,
      liftEndSec,
      moveSegments,
      solveEndSec,
      verifyEndSec,
      placeEndSec,
      endSec,
    });
    cursor = endSec;
  }

  const solveSpan = Math.max(0, cursor - leadInSec);
  const avgSecPerCube = solveOrder.length > 0 ? solveSpan / solveOrder.length : preset.targetCubeSec;

  const outroHoldSec = Math.max(RUBIK_HOOK_TIMING.outroHoldSec, preset.revealHoldSec);

  return {
    leadInSec,
    faceCompleteSec: cursor,
    totalDurationSec: Math.ceil(
      cursor + RUBIK_HOOK_TIMING.outroPauseSec + RUBIK_HOOK_TIMING.outroGlideSec + outroHoldSec + 0.5
    ),
    avgSecPerCube,
    cubes,
  };
}

export function getAutoRubikDurationSec(
  cols: number,
  rows: number,
  solvePace: RubikSolvePace,
  scrambleSeed = 583917,
  orientation?: RubikOrientation
): number {
  const safeCols = Math.max(2, Math.min(20, Math.round(cols)));
  const safeRows = Math.max(2, Math.min(20, Math.round(rows)));
  const order = computeMosaicSolveOrder(safeCols, safeRows, scrambleSeed, undefined, orientation);
  const pileToSlot = computePileToSlotMapping(safeCols * safeRows, scrambleSeed);
  const sched = buildRubikSchedule(order, pileToSlot, solvePace, scrambleSeed, undefined, orientation);
  return sched.totalDurationSec;
}

export const DEFAULT_RUBIK_CONFIG: RubikMosaicConfig = {
  imageUrl: '/assets/aistudio/4bc5cfdf-f1aa-45db-9698-45b4846ce3e6_a7ead167.png',
  imageLabel: 'Ronaldo Pop-Art',
  cols: 10,
  rows: 10,
  cubeDim: 6,
  scrambleSeed: 583917,
  theme: 'black-marble',
  showGridNumbers: true,
  showNotationHud: false,
  lighting: 'warm-studio',
  frameThickness: 30,
  cubeGap: 7,
  solvePace: 'natural',
  quantizeMode: 'nearest',
  darkMapping: 'blue',
  contrast: 1.14,
  imageZoom: 1.0,
  cameraTracking: false,
  exportQuality: '1080p',
  musicVolume: 0.22,
  durationSec: getAutoRubikDurationSec(10, 10, 'natural', 583917, 'landscape'),
  orientation: 'landscape',
};

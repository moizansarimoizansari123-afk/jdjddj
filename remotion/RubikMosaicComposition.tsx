import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AbsoluteFill,
  Audio,
  Img,
  Sequence,
  continueRender,
  delayRender,
  getRemotionEnvironment,
  staticFile,
  useCurrentFrame,
  useVideoConfig,
} from 'remotion';
import { loadFont as loadPlusJakartaSans } from '@remotion/google-fonts/PlusJakartaSans';
import {
  DEFAULT_RUBIK_CONFIG,
  RUBIK_ASSETS,
  RUBIK_HOOK_TIMING,
  RUBIK_LIGHTING_OPTIONS,
  RUBIK_SHORTS_TIMING,
  buildRubikCubePlan,
  buildRubikSchedule,
  computeMosaicSolveOrder,
  computePileToSlotMapping,
  getFrontStickersFromState,
  getRubikSceneLayout,
  quantizeImageToRubikMosaic,
  type RubikCubeDim,
  type RubikDarkMapping,
  type RubikLightingId,
  type RubikOrientation,
  type RubikQuantizeMode,
  type RubikSolvePace,
  type RubikThemeId,
} from '../data/rubikMosaicTypes';
import {
  drawRealisticRubikCube3D,
  drawSeatedRubikCubeFlat,
} from './rubikRenderer3D';

const { fontFamily: jakartaFamily } = loadPlusJakartaSans('normal', {
  weights: ['500', '600', '700', '800'],
  subsets: ['latin'],
});

export interface RubikMosaicCompositionProps {
  imageUrl: string;
  imageLabel?: string;
  cols: number;
  rows: number;
  cubeDim?: RubikCubeDim;
  scrambleSeed: number;
  theme?: RubikThemeId;
  showGridNumbers: boolean;
  showNotationHud?: boolean;
  lighting: RubikLightingId;
  frameThickness: number;
  cubeGap?: number;
  solvePace?: RubikSolvePace;
  quantizeMode?: RubikQuantizeMode;
  darkMapping?: RubikDarkMapping;
  contrast?: number;
  imageZoom?: number;
  cameraTracking?: boolean;
  musicVolume?: number;
  bgmUrl?: string;
  durationSec: number;
  orientation?: RubikOrientation;
}

function resolveMediaSrc(src: string | undefined): string {
  if (!src) return '';
  if (/^(https?:|data:|blob:)/i.test(src)) return src;
  const cleaned = src.startsWith('/') ? src : `/${src}`;
  const qIdx = cleaned.indexOf('?');
  if (qIdx >= 0) {
    const pathPart = cleaned.slice(0, qIdx);
    const queryPart = cleaned.slice(qIdx);
    const baseUrl = staticFile(pathPart);
    return getRemotionEnvironment().isRendering ? baseUrl : `${baseUrl}${queryPart}`;
  }
  return staticFile(cleaned);
}

function loadHtmlImage(src: string): Promise<HTMLImageElement | null> {
  if (!src) return Promise.resolve(null);
  return new Promise((resolve) => {
    const img = new Image();
    if (/^https?:/i.test(src)) img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

function easeInOutCubic(t: number): number {
  const x = Math.max(0, Math.min(1, t));
  return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
}

function easeOutCubic(t: number): number {
  const x = Math.max(0, Math.min(1, t));
  return 1 - Math.pow(1 - x, 3);
}

/**
 * Physical magnetic speedcube detent easing: smooth acceleration + crisp snap settle.
 */
function easeMagneticTurn(t: number): number {
  const x = Math.max(0, Math.min(1, t));
  if (x < 0.86) {
    const u = x / 0.86;
    return (u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2) * 1.032;
  }
  const u = (x - 0.86) / 0.14;
  return 1.032 - 0.032 * easeOutCubic(u);
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function quadBezier(p0: number, p1: number, p2: number, t: number): number {
  const u = 1 - t;
  return u * u * p0 + 2 * u * t * p1 + t * t * p2;
}

function createPaperGrainCanvas(size = 128, alpha = 9): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');
  if (!ctx) return c;
  const img = ctx.createImageData(size, size);
  let seed = 738193;
  const next = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  for (let i = 0; i < img.data.length; i += 4) {
    const v = next() > 0.5 ? 255 : 28;
    img.data[i] = v;
    img.data[i + 1] = v;
    img.data[i + 2] = v;
    img.data[i + 3] = Math.round(next() * alpha);
  }
  ctx.putImageData(img, 0, 0);
  return c;
}

/**
 * Generates a realistic tactile white architectural matte board / ceramic plaster
 * texture so the empty recessed frame interior feels photographic, never flat white.
 */
function createRealisticWhiteTrayTexture(size = 256): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');
  if (!ctx) return c;

  // Base warm gallery off-white ceramic tone
  ctx.fillStyle = '#EAE8E3';
  ctx.fillRect(0, 0, size, size);

  let seed = 1839247;
  const next = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };

  // Soft cloudy stone/plaster mottling layers
  for (let i = 0; i < 65; i++) {
    const cx = next() * size;
    const cy = next() * size;
    const r = 14 + next() * 44;
    const light = next() > 0.48;
    const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, r);
    g.addColorStop(0, light ? 'rgba(255, 255, 255, 0.16)' : 'rgba(148, 144, 136, 0.085)');
    g.addColorStop(1, 'rgba(234, 232, 227, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Subtle fine paper/ceramic fibers
  for (let i = 0; i < 190; i++) {
    const x = next() * size;
    const y = next() * size;
    const len = 3 + next() * 11;
    const ang = next() * Math.PI * 2;
    ctx.strokeStyle =
      next() > 0.5 ? 'rgba(255, 255, 255, 0.24)' : 'rgba(116, 112, 104, 0.09)';
    ctx.lineWidth = 0.6 + next() * 0.7;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + Math.cos(ang) * len, y + Math.sin(ang) * len);
    ctx.stroke();
  }

  // Fine tactile mineral speckle grain
  const img = ctx.getImageData(0, 0, size, size);
  for (let i = 0; i < img.data.length; i += 4) {
    const n = (next() - 0.5) * 14;
    const fleck = next() > 0.994 ? -22 : next() > 0.997 ? 16 : 0;
    const d = n + fleck;
    img.data[i] = Math.max(0, Math.min(255, img.data[i] + d));
    img.data[i + 1] = Math.max(0, Math.min(255, img.data[i + 1] + d - 0.4));
    img.data[i + 2] = Math.max(0, Math.min(255, img.data[i + 2] + d - 1.1));
  }
  ctx.putImageData(img, 0, 0);
  return c;
}

/**
 * Gravity drop with two realistic damped bounces against the marble table surface.
 * Returns normalized height above table (0 = resting flush, 1+ = high in air).
 */
function evalFallBounceHeight(u: number, startHeight: number, bounce1: number, bounce2: number): number {
  const t = Math.max(0, Math.min(1, u));
  if (t < 0.60) {
    const p = t / 0.60;
    return startHeight * (1 - p * p);
  }
  if (t < 0.84) {
    const p = (t - 0.60) / 0.24;
    return bounce1 * 4 * p * (1 - p);
  }
  const p = (t - 0.84) / 0.16;
  return bounce2 * 4 * p * (1 - p);
}

const PILE_DPR = 3;
const BOARD_DPR = 3;
const HERO_DPR = 2;
const INTRO_DPR = 2;

export const RubikMosaicComposition: React.FC<RubikMosaicCompositionProps> = ({
  imageUrl,
  cols = DEFAULT_RUBIK_CONFIG.cols,
  rows = DEFAULT_RUBIK_CONFIG.rows,
  cubeDim = DEFAULT_RUBIK_CONFIG.cubeDim,
  scrambleSeed = DEFAULT_RUBIK_CONFIG.scrambleSeed,
  theme = DEFAULT_RUBIK_CONFIG.theme,
  showGridNumbers = DEFAULT_RUBIK_CONFIG.showGridNumbers,
  showNotationHud = DEFAULT_RUBIK_CONFIG.showNotationHud,
  lighting = DEFAULT_RUBIK_CONFIG.lighting,
  frameThickness = DEFAULT_RUBIK_CONFIG.frameThickness,
  cubeGap = DEFAULT_RUBIK_CONFIG.cubeGap,
  solvePace = DEFAULT_RUBIK_CONFIG.solvePace,
  quantizeMode = DEFAULT_RUBIK_CONFIG.quantizeMode,
  darkMapping = DEFAULT_RUBIK_CONFIG.darkMapping,
  contrast = DEFAULT_RUBIK_CONFIG.contrast,
  imageZoom = DEFAULT_RUBIK_CONFIG.imageZoom,
  cameraTracking = DEFAULT_RUBIK_CONFIG.cameraTracking,
  musicVolume = DEFAULT_RUBIK_CONFIG.musicVolume,
  bgmUrl,
  orientation = DEFAULT_RUBIK_CONFIG.orientation,
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const timeSec = frame / Math.max(1, fps);

  const isVerticalShorts = orientation === 'vertical';
  const isMarble = isVerticalShorts || theme !== 'warm-oak';
  const dim: RubikCubeDim = cubeDim === 3 ? 3 : 6;
  const safeCols = Math.max(2, Math.min(20, Math.round(cols)));
  const safeRows = Math.max(2, Math.min(20, Math.round(rows)));
  const totalCubes = safeCols * safeRows;

  const layout = useMemo(
    () => getRubikSceneLayout(orientation, frameThickness, safeCols, safeRows, cubeGap),
    [orientation, frameThickness, safeCols, safeRows, cubeGap]
  );

  const { canvasW, canvasH, cubeSize, border, pileGap, frameOuter, frameInner, pileRect, stageCenter } =
    layout;
  const fw = frameOuter.width;
  const fh = frameOuter.height;

  // Tall physical depth wall height inside shadowbox frame
  const innerWallDepth = Math.max(9, Math.min(15, Math.round(border * 0.38)));

  const lightPreset = useMemo(
    () => RUBIK_LIGHTING_OPTIONS.find((l) => l.id === lighting) ?? RUBIK_LIGHTING_OPTIONS[0],
    [lighting]
  );

  // Asset URLs
  const bgSrc = useMemo(
    () =>
      resolveMediaSrc(isMarble ? RUBIK_ASSETS.marbleBg : RUBIK_ASSETS.woodBgLandscape),
    [isMarble]
  );
  const oakRailHSrc = useMemo(() => resolveMediaSrc(RUBIK_ASSETS.oakRailH), []);
  const oakRailVSrc = useMemo(() => resolveMediaSrc(RUBIK_ASSETS.oakRailV), []);
  const bgmPurposeSrc = useMemo(() => resolveMediaSrc(bgmUrl || RUBIK_ASSETS.bgmPurpose), [bgmUrl]);
  const sfxClickSrc = useMemo(() => resolveMediaSrc(RUBIK_ASSETS.sfxClick), []);
  const sfxWhooshSrc = useMemo(() => resolveMediaSrc(RUBIK_ASSETS.sfxWhoosh), []);
  const sfxPopSrc = useMemo(() => resolveMediaSrc(RUBIK_ASSETS.sfxPop), []);
  const sfxLockSrc = useMemo(() => resolveMediaSrc(RUBIK_ASSETS.sfxLock), []);
  const resolvedArtworkSrc = useMemo(() => resolveMediaSrc(imageUrl), [imageUrl]);

  // Load artwork + generate fine subtle film grain
  const [loadedArt, setLoadedArt] = useState<HTMLImageElement | null>(null);
  const [filmGrainUrl, setFilmGrainUrl] = useState<string>('');
  const [assetsReady, setAssetsReady] = useState<boolean>(false);

  useEffect(() => {
    let active = true;
    const handle = delayRender('Loading Rubik mosaic artwork');
    loadHtmlImage(resolvedArtworkSrc)
      .then((art) => {
        if (!active) return;
        setLoadedArt(art);
        try {
          setFilmGrainUrl(createPaperGrainCanvas(128, isMarble ? 8 : 11).toDataURL('image/png'));
        } catch {
          setFilmGrainUrl('');
        }
        setAssetsReady(true);
      })
      .finally(() => {
        continueRender(handle);
      });
    return () => {
      active = false;
    };
  }, [resolvedArtworkSrc, isMarble]);

  // Compute exact 6×6 (or 3×3) mosaic quantization + solvable cube move plans
  const mosaicData = useMemo(() => {
    const { cubeStickers, colorCounts } = quantizeImageToRubikMosaic(loadedArt, safeCols, safeRows, {
      cubeDim: dim,
      quantizeMode,
      darkMapping,
      contrast,
      imageZoom,
    });
    const solveOrder = computeMosaicSolveOrder(safeCols, safeRows, scrambleSeed, cubeStickers, orientation);
    const pileToSlot = computePileToSlotMapping(totalCubes, scrambleSeed);
    const plans = cubeStickers.map((stickers, slotIdx) => {
      const r = Math.floor(slotIdx / safeCols);
      const c = slotIdx % safeCols;
      return buildRubikCubePlan(slotIdx, r, c, stickers, dim, scrambleSeed, darkMapping);
    });
    const moveCounts = plans.map((p) => p.solveMoves.length);
    const schedule = buildRubikSchedule(
      solveOrder,
      pileToSlot,
      solvePace,
      scrambleSeed,
      moveCounts,
      orientation
    );

    return { cubeStickers, colorCounts, solveOrder, pileToSlot, plans, schedule };
  }, [
    loadedArt,
    safeCols,
    safeRows,
    totalCubes,
    dim,
    scrambleSeed,
    quantizeMode,
    darkMapping,
    contrast,
    imageZoom,
    solvePace,
    orientation,
  ]);

  const { plans, schedule, pileToSlot } = mosaicData;

  // Deterministic falling & scattering positions covering the ENTIRE table surface!
  const introScatterItems = useMemo(() => {
    let s = (scrambleSeed ^ 0x5f3759df) >>> 0;
    const rng = () => {
      s = (s * 1664525 + 1013904223) >>> 0;
      return s / 4294967296;
    };

    const marginX = Math.max(48, cubeSize * 0.95);
    const marginY = Math.max(44, cubeSize * 0.95);
    const usableW = Math.max(120, canvasW - marginX * 2);
    const usableH = Math.max(120, canvasH - marginY * 2);

    const items = Array.from({ length: totalCubes }, (_, pileSlot) => {
      const pRow = Math.floor(pileSlot / safeCols);
      const pCol = pileSlot % safeCols;
      const homeX = pileRect.x + pCol * (cubeSize + pileGap) + cubeSize * 0.5;
      const homeY = pileRect.y + pRow * (cubeSize + pileGap) + cubeSize * 0.5;

      // Stratified random across full table so cubes scatter everywhere cleanly!
      const cellX = (pCol + 0.14 + rng() * 0.72) / safeCols;
      const cellY = (pRow + 0.14 + rng() * 0.72) / safeRows;
      // Shuffle pairing lightly so cubes cross paths organically when gathering left
      const jitterX = (rng() - 0.5) * 95;
      const jitterY = (rng() - 0.5) * 80;
      const scatterX = Math.max(marginX, Math.min(canvasW - marginX, marginX + cellX * usableW + jitterX));
      const scatterY = Math.max(marginY, Math.min(canvasH - marginY, marginY + cellY * usableH + jitterY));

      return {
        pileSlot,
        homeX,
        homeY,
        scatterX,
        scatterY,
        scatterAngle: (rng() - 0.5) * 1.15, // ±33° natural scatter rotation
        dropStartX: scatterX + (rng() - 0.5) * 90,
        dropStartAngle: (rng() - 0.5) * 2.2,
        fallDelay: rng() * 0.72,
        fallDur: 0.78 + rng() * 0.28,
        bounce1: 0.16 + rng() * 0.14,
        bounce2: 0.045 + rng() * 0.055,
        gatherDelay: (pCol / Math.max(1, safeCols - 1)) * 0.18 + rng() * 0.22,
        gatherDur: 0.76 + rng() * 0.24,
        arcLift: (rng() - 0.5) * 92,
      };
    });

    // Gentle separation passes so scattered cubes sit side-by-side instead of piling on one pixel
    const minDist = cubeSize * 0.92;
    for (let pass = 0; pass < 3; pass++) {
      for (let i = 0; i < items.length; i++) {
        for (let j = i + 1; j < items.length; j++) {
          const dx = items[j].scatterX - items[i].scatterX;
          const dy = items[j].scatterY - items[i].scatterY;
          const d = Math.hypot(dx, dy) || 0.01;
          if (d < minDist) {
            const push = (minDist - d) * 0.42;
            const nx = dx / d;
            const ny = dy / d;
            items[i].scatterX = Math.max(marginX, Math.min(canvasW - marginX, items[i].scatterX - nx * push));
            items[i].scatterY = Math.max(marginY, Math.min(canvasH - marginY, items[i].scatterY - ny * push));
            items[j].scatterX = Math.max(marginX, Math.min(canvasW - marginX, items[j].scatterX + nx * push));
            items[j].scatterY = Math.max(marginY, Math.min(canvasH - marginY, items[j].scatterY + ny * push));
          }
        }
      }
    }

    // Sort by gather order / bottom-up slightly for clean depth stacking
    return items;
  }, [scrambleSeed, totalCubes, safeCols, safeRows, cubeSize, pileGap, pileRect.x, pileRect.y, canvasW, canvasH]);

  const isIntroScatterActive = !isVerticalShorts && timeSec < RUBIK_HOOK_TIMING.gatherEndSec + 0.04;

  // Determine active cube & placed set
  const animState = useMemo(() => {
    const completedSlots = new Set<number>();
    const pickedPileSlots = new Set<number>();
    const activeSnaps: Array<(typeof schedule.cubes)[number]> = [];
    let activeTiming: (typeof schedule.cubes)[number] | null = null;

    for (let i = 0; i < schedule.cubes.length; i++) {
      const ct = schedule.cubes[i];
      if (timeSec >= ct.endSec) {
        completedSlots.add(ct.slotIndex);
        pickedPileSlots.add(ct.pileSlotIndex);
      } else if (timeSec >= ct.startSec && timeSec < ct.endSec) {
        activeTiming = ct;
        activeSnaps.push(ct);
        pickedPileSlots.add(ct.pileSlotIndex);
      }
    }

    return { completedSlots, pickedPileSlots, activeTiming, activeSnaps };
  }, [schedule, timeSec]);

  // Active hero cube:
  // - On 16:9 Long: lifts from left pile -> solves dead-straight on stage -> seats in frame.
  // - On 9:16 Shorts: used exclusively for the VERY FINAL CENTER CUBE so it rises bold in dead center,
  //   performs crisp 3D Rubik's slice-turn solving moves, and slams flush to finish the portrait!
  const activeHero = useMemo(() => {
    if (isVerticalShorts) {
      const finalCt = schedule.cubes[schedule.cubes.length - 1];
      if (!finalCt || timeSec < finalCt.startSec || timeSec >= finalCt.endSec) return null;
      const plan = plans[finalCt.slotIndex];
      if (!plan) return null;

      const destX = frameInner.x + plan.col * cubeSize + cubeSize * 0.5;
      const destY = frameInner.y + plan.row * cubeSize + cubeSize * 0.5;
      const heroSize = cubeSize * 1.95;

      let size = heroSize;
      let lift = 1.0;
      let rotX = -0.22;
      let rotY = 0.16;
      let rotZ = 0;
      let stateToDraw = plan.scrambledState;
      let activeMove: (typeof plan.solveMoves)[number] | null = null;
      let activeMoveProgress = 0;
      let currentMoveIdx = -1;

      if (timeSec < finalCt.liftEndSec) {
        const k = easeOutCubic((timeSec - finalCt.startSec) / Math.max(0.01, finalCt.liftEndSec - finalCt.startSec));
        size = lerp(cubeSize * 0.55, heroSize, k);
        lift = k;
        rotX = lerp(-0.34, -0.22, k);
        rotY = lerp(0.26, 0.16, k);
        stateToDraw = plan.scrambledState;
      } else if (timeSec < finalCt.solveEndSec) {
        size = heroSize;
        lift = 1.0;
        let completedMoves = 0;
        for (let m = 0; m < finalCt.moveSegments.length; m++) {
          const seg = finalCt.moveSegments[m];
          if (timeSec >= seg.endSec) {
            completedMoves = m + 1;
          } else if (timeSec >= seg.startSec && timeSec < seg.endSec) {
            currentMoveIdx = m;
            const rawT = (timeSec - seg.startSec) / Math.max(0.01, seg.endSec - seg.startSec);
            stateToDraw = plan.statesAfterMove[m] ?? plan.scrambledState;
            activeMove = plan.solveMoves[m] ?? null;
            activeMoveProgress = easeMagneticTurn(rawT);
            break;
          } else {
            completedMoves = m;
            currentMoveIdx = m - 1;
            break;
          }
        }
        if (!activeMove) {
          stateToDraw = plan.statesAfterMove[completedMoves] ?? plan.statesAfterMove[plan.statesAfterMove.length - 1];
        }
      } else if (timeSec < finalCt.verifyEndSec) {
        const vK = easeOutCubic((timeSec - finalCt.solveEndSec) / Math.max(0.01, finalCt.verifyEndSec - finalCt.solveEndSec));
        size = lerp(heroSize, heroSize * 0.94, vK);
        rotX = lerp(-0.22, 0, vK);
        rotY = lerp(0.16, 0, vK);
        lift = lerp(1.0, 0.72, vK);
        stateToDraw = plan.statesAfterMove[plan.statesAfterMove.length - 1];
      } else {
        const pK = easeInOutCubic((timeSec - finalCt.verifyEndSec) / Math.max(0.01, finalCt.placeEndSec - finalCt.verifyEndSec));
        size = lerp(heroSize * 0.94, cubeSize, Math.min(1, pK));
        rotX = 0;
        rotY = 0;
        lift = lerp(0.72, 0.0, Math.min(1, pK));
        stateToDraw = plan.statesAfterMove[plan.statesAfterMove.length - 1];
      }

      return {
        orderIndex: finalCt.orderIndex,
        slotIndex: finalCt.slotIndex,
        plan,
        x: destX,
        y: destY,
        size,
        lift,
        rotX,
        rotY,
        rotZ,
        stateToDraw,
        activeMove,
        activeMoveProgress,
        currentMoveIdx,
      };
    }

    const ct = animState.activeTiming;
    if (!ct) return null;
    const plan = plans[ct.slotIndex];
    if (!plan) return null;

    const pRow = Math.floor(ct.pileSlotIndex / safeCols);
    const pCol = ct.pileSlotIndex % safeCols;

    const startX = pileRect.x + pCol * (cubeSize + pileGap) + cubeSize * 0.5;
    const startY = pileRect.y + pRow * (cubeSize + pileGap) + cubeSize * 0.5;

    const destX = frameInner.x + plan.col * cubeSize + cubeSize * 0.5;
    const destY = frameInner.y + plan.row * cubeSize + cubeSize * 0.5;

    // Large ultra-crisp hero size between left pile & right frame (16:9 Long only)
    const maxStageSize = 162;
    const heroScale = Math.max(1.85, Math.min(3.5, maxStageSize / Math.max(1, cubeSize)));

    let x = startX;
    let y = startY;
    let size = cubeSize;
    let lift = 0;
    let stateToDraw = plan.scrambledState;
    let activeMove: (typeof plan.solveMoves)[number] | null = null;
    let activeMoveProgress = 0;
    let currentMoveIdx = -1;

    if (timeSec < ct.liftEndSec) {
      const k = easeInOutCubic((timeSec - ct.startSec) / Math.max(0.01, ct.liftEndSec - ct.startSec));
      const arcMidX = (startX + stageCenter.x) * 0.5;
      const arcMidY = Math.min(startY, stageCenter.y) - 28;
      x = quadBezier(startX, arcMidX, stageCenter.x, k);
      y = quadBezier(startY, arcMidY, stageCenter.y, k);
      size = lerp(cubeSize, cubeSize * heroScale, k);
      lift = Math.sin(k * Math.PI * 0.5);
      stateToDraw = plan.scrambledState;
    } else if (timeSec < ct.solveEndSec) {
      x = stageCenter.x;
      y = stageCenter.y;
      size = cubeSize * heroScale;
      lift = 1.0;

      let completedMoves = 0;
      for (let m = 0; m < ct.moveSegments.length; m++) {
        const seg = ct.moveSegments[m];
        if (timeSec >= seg.endSec) {
          completedMoves = m + 1;
        } else if (timeSec >= seg.startSec && timeSec < seg.endSec) {
          currentMoveIdx = m;
          const rawT = (timeSec - seg.startSec) / Math.max(0.01, seg.endSec - seg.startSec);
          stateToDraw = plan.statesAfterMove[m] ?? plan.scrambledState;
          activeMove = plan.solveMoves[m] ?? null;
          activeMoveProgress = easeMagneticTurn(rawT);
          break;
        } else {
          completedMoves = m;
          currentMoveIdx = m - 1;
          break;
        }
      }
      if (!activeMove) {
        stateToDraw = plan.statesAfterMove[completedMoves] ?? plan.statesAfterMove[plan.statesAfterMove.length - 1];
      }
    } else if (timeSec < ct.verifyEndSec) {
      x = stageCenter.x;
      y = stageCenter.y;
      size = cubeSize * heroScale;
      lift = 0.92;
      stateToDraw = plan.statesAfterMove[plan.statesAfterMove.length - 1];
    } else if (timeSec < ct.placeEndSec) {
      const k = easeInOutCubic((timeSec - ct.verifyEndSec) / Math.max(0.01, ct.placeEndSec - ct.verifyEndSec));
      const arcMidX = (stageCenter.x + destX) * 0.5;
      const arcMidY = Math.min(stageCenter.y, destY) - 36;
      x = quadBezier(stageCenter.x, arcMidX, destX, k);
      y = quadBezier(stageCenter.y, arcMidY, destY, k);
      size = lerp(cubeSize * heroScale, cubeSize, k);
      lift = lerp(0.92, 0.05, k);
      stateToDraw = plan.statesAfterMove[plan.statesAfterMove.length - 1];
    } else {
      const k = easeOutCubic((timeSec - ct.placeEndSec) / Math.max(0.01, ct.endSec - ct.placeEndSec));
      x = destX;
      y = destY;
      size = cubeSize * (1.03 - 0.03 * k);
      lift = (1 - k) * 0.05;
      stateToDraw = plan.statesAfterMove[plan.statesAfterMove.length - 1];
    }

    return {
      orderIndex: ct.orderIndex,
      slotIndex: ct.slotIndex,
      plan,
      x,
      y,
      size,
      lift,
      stateToDraw,
      activeMove,
      activeMoveProgress,
      currentMoveIdx,
    };
  }, [isVerticalShorts, animState.activeTiming, plans, safeCols, pileRect, cubeSize, pileGap, frameInner, orientation, stageCenter, timeSec]);

  // Canvas refs
  const introCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const cubeSpriteCacheRef = useRef<{ key: string; sprites: HTMLCanvasElement[] }>({ key: '', sprites: [] });
  const leftCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const gridCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const rightPlacedCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const heroCanvasRef = useRef<HTMLCanvasElement | null>(null);

  const prevCompletedKeyRef = useRef<string>('');
  const prevPickedKeyRef = useRef<string>('');

  // 1. Draw REALISTIC TEXTURED WHITE Plaster/Ceramic Interior Tray with recessed grid cells & 1..100 numbers
  useEffect(() => {
    const canvas = gridCanvasRef.current;
    if (!canvas) return;
    const W = Math.round(frameInner.width * BOARD_DPR);
    const H = Math.round(frameInner.height * BOARD_DPR);
    if (canvas.width !== W) canvas.width = W;
    if (canvas.height !== H) canvas.height = H;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.setTransform(BOARD_DPR, 0, 0, BOARD_DPR, 0, 0);
    ctx.clearRect(0, 0, frameInner.width, frameInner.height);

    // Tile tactile off-white ceramic/plaster board texture
    const tex = createRealisticWhiteTrayTexture(256);
    const pat = ctx.createPattern(tex, 'repeat');
    if (pat) {
      ctx.fillStyle = pat;
      ctx.fillRect(0, 0, frameInner.width, frameInner.height);
    } else {
      ctx.fillStyle = '#EAE8E3';
      ctx.fillRect(0, 0, frameInner.width, frameInner.height);
    }

    // Soft gallery studio lighting wash across the matte white board
    const trayGrad = ctx.createLinearGradient(0, 0, frameInner.width, frameInner.height);
    trayGrad.addColorStop(0, 'rgba(255, 255, 255, 0.28)');
    trayGrad.addColorStop(0.5, 'rgba(242, 240, 235, 0.04)');
    trayGrad.addColorStop(1, 'rgba(130, 126, 118, 0.22)');
    ctx.fillStyle = trayGrad;
    ctx.fillRect(0, 0, frameInner.width, frameInner.height);

    const radGrad = ctx.createRadialGradient(
      frameInner.width * 0.44,
      frameInner.height * 0.42,
      frameInner.width * 0.08,
      frameInner.width * 0.5,
      frameInner.height * 0.5,
      frameInner.width * 0.80
    );
    radGrad.addColorStop(0, 'rgba(255, 255, 255, 0.22)');
    radGrad.addColorStop(1, 'rgba(110, 108, 102, 0.16)');
    ctx.fillStyle = radGrad;
    ctx.fillRect(0, 0, frameInner.width, frameInner.height);

    // Tactile precision-molded recessed slot cells
    for (let r = 0; r < safeRows; r++) {
      for (let c = 0; c < safeCols; c++) {
        const sx = c * cubeSize;
        const sy = r * cubeSize;

        // Subtle micro-tone shift per cell mimicking real ceramic/plaster tiles
        const tone = ((r * 7 + c * 13) % 5) * 0.008;
        ctx.fillStyle = (r + c) % 2 === 0 ? `rgba(255,255,255,${(0.06 + tone).toFixed(3)})` : `rgba(40,42,48,${(0.025 + tone).toFixed(3)})`;
        ctx.fillRect(sx + 1, sy + 1, cubeSize - 2, cubeSize - 2);

        // Recessed inner top-left micro-shadow (molded pocket feel)
        ctx.strokeStyle = 'rgba(28, 30, 36, 0.22)';
        ctx.lineWidth = 1.0;
        ctx.beginPath();
        ctx.moveTo(sx + 1.2, sy + cubeSize - 1.2);
        ctx.lineTo(sx + 1.2, sy + 1.2);
        ctx.lineTo(sx + cubeSize - 1.2, sy + 1.2);
        ctx.stroke();

        // Recessed inner bottom-right subtle catchlight bevel
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.62)';
        ctx.lineWidth = 0.9;
        ctx.beginPath();
        ctx.moveTo(sx + cubeSize - 1.2, sy + 1.2);
        ctx.lineTo(sx + cubeSize - 1.2, sy + cubeSize - 1.2);
        ctx.lineTo(sx + 1.2, sy + cubeSize - 1.2);
        ctx.stroke();

        // Crisp physical molded groove dividing each cube slot
        ctx.strokeStyle = 'rgba(24, 28, 34, 0.44)';
        ctx.lineWidth = 1.05;
        ctx.strokeRect(sx + 0.5, sy + 0.5, cubeSize - 1, cubeSize - 1);

        if (showGridNumbers) {
          const slotNum = r * safeCols + c + 1;
          const fontSize = Math.max(8, Math.min(16, cubeSize * 0.30));
          ctx.font = `700 ${fontSize.toFixed(1)}px "${jakartaFamily}", system-ui, sans-serif`;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          // Subtle debossed print effect on real matte board
          ctx.fillStyle = 'rgba(255, 255, 255, 0.55)';
          ctx.fillText(String(slotNum), sx + cubeSize * 0.5 + 0.5, sy + cubeSize * 0.5 + 0.9);
          ctx.fillStyle = 'rgba(24, 28, 36, 0.72)';
          ctx.fillText(String(slotNum), sx + cubeSize * 0.5, sy + cubeSize * 0.5 + 0.3);
        }
      }
    }
  }, [frameInner.width, frameInner.height, safeCols, safeRows, cubeSize, showGridNumbers, assetsReady]);

  // 1b. INTRO HOOK: Falling & scattering cubes pouring across entire table -> sliding neatly to left!
  useEffect(() => {
    const canvas = introCanvasRef.current;
    if (!canvas) return;
    if (!isIntroScatterActive) return;

    const W = Math.round(canvasW * INTRO_DPR);
    const H = Math.round(canvasH * INTRO_DPR);
    if (canvas.width !== W) canvas.width = W;
    if (canvas.height !== H) canvas.height = H;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    // Cache pre-rendered ultra-crisp mini-cube sprites once so intro frames render instantly!
    const spriteKey = `${safeCols}x${safeRows}:${dim}:${cubeSize}:${scrambleSeed}:${quantizeMode}:${darkMapping}:${loadedArt ? 1 : 0}`;
    if (cubeSpriteCacheRef.current.key !== spriteKey) {
      const spPad = 4;
      const spSize = Math.round((cubeSize + spPad * 2) * PILE_DPR);
      const sprites: HTMLCanvasElement[] = [];
      for (let pileSlot = 0; pileSlot < totalCubes; pileSlot++) {
        const frameSlot = pileToSlot[pileSlot] ?? pileSlot;
        const plan = plans[frameSlot];
        const sc = document.createElement('canvas');
        sc.width = spSize;
        sc.height = spSize;
        const sctx = sc.getContext('2d');
        if (sctx && plan) {
          sctx.setTransform(PILE_DPR, 0, 0, PILE_DPR, 0, 0);
          // Thin solid black ABS lower rim showing real cube height
          sctx.fillStyle = '#0a0b0e';
          sctx.beginPath();
          sctx.roundRect(spPad + 0.3, spPad + 2.0, cubeSize - 0.6, cubeSize - 0.3, Math.max(1.6, cubeSize * 0.042));
          sctx.fill();
          const frontStickers = getFrontStickersFromState(plan.scrambledState);
          drawSeatedRubikCubeFlat(sctx, spPad, spPad, cubeSize, frontStickers, 0.88, dim);
        }
        sprites.push(sc);
      }
      cubeSpriteCacheRef.current = { key: spriteKey, sprites };
    }

    const sprites = cubeSpriteCacheRef.current.sprites;
    const spPad = 4;
    const drawDim = cubeSize + spPad * 2;

    ctx.setTransform(INTRO_DPR, 0, 0, INTRO_DPR, 0, 0);
    ctx.clearRect(0, 0, canvasW, canvasH);

    // Build per-cube render state so cubes higher in the air render cleanly on top
    const drawList = introScatterItems.map((it) => {
      let x = it.scatterX;
      let y = it.scatterY;
      let angle = it.scatterAngle;
      let heightZ = 0;
      let visible = true;

      if (timeSec < RUBIK_HOOK_TIMING.scatterHoldEndSec) {
        const localT = (timeSec - it.fallDelay) / it.fallDur;
        if (localT < -0.02) {
          visible = false;
        } else {
          const u = Math.max(0, Math.min(1, localT));
          heightZ = evalFallBounceHeight(u, 1.0, it.bounce1, it.bounce2);
          // Smooth horizontal drift from entry above screen to resting scatter spot
          const horizK = easeOutCubic(Math.min(1, u / 0.68));
          x = lerp(it.dropStartX, it.scatterX, horizK);
          // Slight vertical elevation above resting table spot while airborne
          y = it.scatterY - heightZ * (canvasH * 0.72 + 120);
          angle = lerp(it.dropStartAngle, it.scatterAngle, easeOutCubic(Math.min(1, u / 0.88)));
        }
      } else {
        const localG = (timeSec - (RUBIK_HOOK_TIMING.gatherStartSec + it.gatherDelay)) / it.gatherDur;
        const g = easeInOutCubic(Math.max(0, Math.min(1, localG)));
        const midX = (it.scatterX + it.homeX) * 0.5;
        const midY = (it.scatterY + it.homeY) * 0.5 + it.arcLift * (1 - g);
        x = quadBezier(it.scatterX, midX, it.homeX, g);
        y = quadBezier(it.scatterY, midY, it.homeY, g);
        angle = lerp(it.scatterAngle, 0, g);
        heightZ = Math.sin(g * Math.PI) * 0.08;
      }

      return { item: it, x, y, angle, heightZ, visible };
    });

    drawList.sort((a, b) => a.heightZ - b.heightZ || a.y - b.y);

    for (let i = 0; i < drawList.length; i++) {
      const d = drawList[i];
      if (!d.visible) continue;
      const sprite = sprites[d.item.pileSlot];
      if (!sprite) continue;

      const scale = 1 + Math.min(0.65, d.heightZ * 0.48);
      const shadowDx = 1.5 + d.heightZ * 26;
      const shadowDy = 3.2 + d.heightZ * 42;
      const shadowAlpha = Math.max(0.10, 0.78 - d.heightZ * 0.55);

      // Soft physical contact/drop shadow projected onto the marble surface
      const shX = d.x + (timeSec < RUBIK_HOOK_TIMING.scatterHoldEndSec ? d.item.scatterX - d.x : 0) * 0.12;
      const shY =
        timeSec < RUBIK_HOOK_TIMING.scatterHoldEndSec
          ? d.item.scatterY
          : d.y;

      ctx.save();
      ctx.translate(shX + shadowDx * 0.45, shY + shadowDy * 0.35);
      ctx.rotate(d.angle);
      const shScale = 1 + d.heightZ * 0.12;
      ctx.fillStyle = isMarble
        ? `rgba(0, 0, 0, ${shadowAlpha.toFixed(3)})`
        : `rgba(26, 14, 4, ${(shadowAlpha * 0.65).toFixed(3)})`;
      ctx.beginPath();
      ctx.roundRect(
        -(cubeSize * 0.5) * shScale,
        -(cubeSize * 0.5) * shScale,
        cubeSize * shScale,
        cubeSize * shScale,
        Math.max(2, cubeSize * 0.06)
      );
      ctx.fill();
      ctx.restore();

      // Cube body drawn with altitude scale & scatter angle
      ctx.save();
      ctx.translate(d.x, d.y);
      ctx.rotate(d.angle);
      ctx.scale(scale, scale);
      ctx.drawImage(sprite, -drawDim * 0.5, -drawDim * 0.5, drawDim, drawDim);
      ctx.restore();
    }
  }, [
    isIntroScatterActive,
    introScatterItems,
    timeSec,
    canvasW,
    canvasH,
    cubeSize,
    safeCols,
    safeRows,
    totalCubes,
    dim,
    scrambleSeed,
    quantizeMode,
    darkMapping,
    loadedArt,
    pileToSlot,
    plans,
    isMarble,
  ]);

  // 2. Draw LEFT waiting straight 6×6 (or 3×3) cubes cleanly separated with subtle gap! (16:9 only)
  useEffect(() => {
    if (isVerticalShorts) return;
    const canvas = leftCanvasRef.current;
    if (!canvas) return;
    const pad = 20;
    const W = Math.round((pileRect.width + pad * 2) * PILE_DPR);
    const H = Math.round((pileRect.height + pad * 2) * PILE_DPR);
    if (canvas.width !== W) canvas.width = W;
    if (canvas.height !== H) canvas.height = H;

    const pickedKey = `${safeCols}x${safeRows}:${dim}:${scrambleSeed}:${quantizeMode}:${darkMapping}:${theme}:${cubeGap}:${loadedArt ? 1 : 0}:${animState.pickedPileSlots.size}:${Array.from(animState.pickedPileSlots).join(',')}`;
    if (prevPickedKeyRef.current === pickedKey) return;
    prevPickedKeyRef.current = pickedKey;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.setTransform(PILE_DPR, 0, 0, PILE_DPR, 0, 0);
    ctx.clearRect(0, 0, pileRect.width + pad * 2, pileRect.height + pad * 2);

    // Clean marble/wood background left behind once a cube lifts off — NO faint ghost grid boxes!

    // Draw EVERY waiting cube dead-straight, separated cleanly by `pileGap`, ultra-realistic!
    for (let r = 0; r < safeRows; r++) {
      for (let c = 0; c < safeCols; c++) {
        const pileSlot = r * safeCols + c;
        if (animState.pickedPileSlots.has(pileSlot)) continue;
        const frameSlot = pileToSlot[pileSlot] ?? pileSlot;
        const plan = plans[frameSlot];
        if (!plan) continue;

        const x = pad + c * (cubeSize + pileGap);
        const y = pad + r * (cubeSize + pileGap);

        // Crisp physical cube base shadow on marble/wood so each separated cube pops individually
        ctx.save();
        ctx.fillStyle = isMarble ? 'rgba(0, 0, 0, 0.82)' : 'rgba(26, 14, 4, 0.44)';
        ctx.shadowColor = isMarble ? 'rgba(0, 0, 0, 0.88)' : 'rgba(28, 15, 5, 0.40)';
        ctx.shadowBlur = 4.5;
        ctx.shadowOffsetX = 1.2;
        ctx.shadowOffsetY = 3.2;
        ctx.beginPath();
        ctx.roundRect(x + 0.5, y + 0.5, cubeSize - 1, cubeSize - 1, Math.max(1.8, cubeSize * 0.045));
        ctx.fill();
        ctx.restore();

        // Thin solid black ABS lower rim showing real cube height
        ctx.fillStyle = '#0a0b0e';
        ctx.beginPath();
        ctx.roundRect(x + 0.3, y + 2.0, cubeSize - 0.6, cubeSize - 0.3, Math.max(1.6, cubeSize * 0.042));
        ctx.fill();

        const frontStickers = getFrontStickersFromState(plan.scrambledState);
        drawSeatedRubikCubeFlat(ctx, x, y, cubeSize, frontStickers, 0.86, dim);
      }
    }
  }, [
    pileRect.width,
    pileRect.height,
    safeCols,
    safeRows,
    dim,
    cubeSize,
    pileGap,
    cubeGap,
    pileToSlot,
    plans,
    animState.pickedPileSlots,
    scrambleSeed,
    quantizeMode,
    darkMapping,
    theme,
    isVerticalShorts,
    isMarble,
    loadedArt,
  ]);

  // 3. Draw placed solved 6×6 (or 3×3) cubes seated deep inside raised frame!
  // On 9:16 Shorts, also animate airborne solved cubes snapping one-by-one into place (Outer -> Inner -> Center).
  useEffect(() => {
    const canvas = rightPlacedCanvasRef.current;
    if (!canvas) return;
    const W = Math.round(frameInner.width * BOARD_DPR);
    const H = Math.round(frameInner.height * BOARD_DPR);
    if (canvas.width !== W) canvas.width = W;
    if (canvas.height !== H) canvas.height = H;

    if (!isVerticalShorts) {
      const compKey = `${safeCols}x${safeRows}:${dim}:${scrambleSeed}:${quantizeMode}:${darkMapping}:${loadedArt ? 1 : 0}:${animState.completedSlots.size}:${Array.from(animState.completedSlots).join(',')}`;
      if (prevCompletedKeyRef.current === compKey) return;
      prevCompletedKeyRef.current = compKey;
    } else {
      prevCompletedKeyRef.current = '';
    }

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.setTransform(BOARD_DPR, 0, 0, BOARD_DPR, 0, 0);
    ctx.clearRect(0, 0, frameInner.width, frameInner.height);

    for (const slotIdx of animState.completedSlots) {
      const plan = plans[slotIdx];
      if (!plan) continue;
      drawSeatedRubikCubeFlat(
        ctx,
        plan.col * cubeSize,
        plan.row * cubeSize,
        cubeSize,
        plan.targetFront,
        0.88,
        dim
      );
    }

    if (isVerticalShorts && animState.activeSnaps.length > 0) {
      const originX = frameInner.width * 0.5;
      const originY = frameInner.height * 0.5;

      for (const ct of animState.activeSnaps) {
        const isFinal = ct.orderIndex === schedule.cubes.length - 1;
        if (isFinal) continue; // Rendered via real 3D slice-turning heroCanvasRef!
        const plan = plans[ct.slotIndex];
        if (!plan) continue;
        const dur = Math.max(0.01, ct.endSec - ct.startSec);
        const rawT = Math.max(0, Math.min(1, (timeSec - ct.startSec) / dur));

        const destX = plan.col * cubeSize + cubeSize * 0.5;
        const destY = plan.row * cubeSize + cubeSize * 0.5;

        let cx = originX;
        let cy = originY;
        let scale = 1;
        let lift = 0;
        let rot = 0;
        let alpha = 1;
        const dirSign = ct.orderIndex % 2 === 0 ? 1 : -1;

        if (rawT < 0.22) {
          // Emerge cleanly upward out of the dead-center opening (zero side wall clipping!)
          const k = easeOutCubic(rawT / 0.22);
          cx = originX;
          cy = originY + (1 - k) * cubeSize * 0.45;
          lift = k * 1.15;
          scale = lerp(0.58, 1.24, k);
          rot = dirSign * lerp(0.24, 0.14, k);
          alpha = Math.min(1, rawT / 0.10);
        } else if (rawT < 0.78) {
          // Glide smoothly outward in a crisp arc over the placed ring straight to destination slot!
          const g = easeInOutCubic((rawT - 0.22) / 0.56);
          cx = lerp(originX, destX, g);
          cy = lerp(originY, destY, g) - Math.sin(g * Math.PI) * cubeSize * 0.55;
          lift = lerp(1.15, 0.18, g);
          scale = lerp(1.24, 1.03, g);
          rot = dirSign * lerp(0.14, 0.0, g);
        } else {
          // Crisp magnetic drop & micro-bounce seat flush in slot!
          const b = (rawT - 0.78) / 0.22;
          cx = destX;
          cy = destY;
          lift = (1 - b) * 0.18;
          scale = 1 + Math.sin(b * Math.PI) * 0.045;
          rot = 0;
        }

        ctx.save();
        ctx.globalAlpha = alpha;

        // Soft directional contact shadow floating cleanly below the airborne cube
        if (lift > 0.01) {
          ctx.save();
          ctx.translate(cx + lift * 4.5, cy + lift * 8.5);
          ctx.rotate(rot);
          ctx.fillStyle = `rgba(0, 0, 0, ${(0.24 + (1 - Math.min(1, lift)) * 0.26).toFixed(3)})`;
          ctx.shadowColor = 'rgba(0, 0, 0, 0.42)';
          ctx.shadowBlur = 4 + lift * 12;
          const shSize = cubeSize * (0.94 + lift * 0.08);
          ctx.beginPath();
          ctx.roundRect(-shSize * 0.5, -shSize * 0.5, shSize, shSize, Math.max(2, cubeSize * 0.05));
          ctx.fill();
          ctx.restore();
        }

        ctx.translate(cx, cy - lift * cubeSize * 0.22);
        ctx.rotate(rot);
        ctx.scale(scale, scale);

        // Crisp dark ABS side wall thickness showing sharp 3D Rubik's cube body while flying!
        if (lift > 0.04) {
          const wallDrop = Math.max(2.2, lift * cubeSize * 0.16);
          ctx.fillStyle = '#090a0d';
          ctx.beginPath();
          ctx.roundRect(
            -cubeSize * 0.5,
            -cubeSize * 0.5 + wallDrop,
            cubeSize,
            cubeSize,
            Math.max(1.2, cubeSize * 0.03)
          );
          ctx.fill();
        }

        drawSeatedRubikCubeFlat(
          ctx,
          -cubeSize * 0.5,
          -cubeSize * 0.5,
          cubeSize,
          plan.targetFront,
          0.92,
          dim
        );
        ctx.restore();
      }
    }
  }, [
    isVerticalShorts,
    frameInner.width,
    frameInner.height,
    safeCols,
    safeRows,
    dim,
    cubeSize,
    plans,
    schedule.cubes.length,
    animState.completedSlots,
    animState.activeSnaps,
    timeSec,
    scrambleSeed,
    quantizeMode,
    darkMapping,
    loadedArt,
  ]);

  // 4. Draw ACTIVE HERO dead-straight ultra-realistic 6×6 (or 3×3) cube with real slice turns!
  useEffect(() => {
    const canvas = heroCanvasRef.current;
    if (!canvas) return;
    const W = Math.round(canvasW * HERO_DPR);
    const H = Math.round(canvasH * HERO_DPR);
    if (canvas.width !== W) canvas.width = W;
    if (canvas.height !== H) canvas.height = H;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.setTransform(HERO_DPR, 0, 0, HERO_DPR, 0, 0);
    ctx.clearRect(0, 0, canvasW, canvasH);

    if (!activeHero) return;

    drawRealisticRubikCube3D(ctx, activeHero.stateToDraw, {
      cx: activeHero.x,
      cy: activeHero.y,
      size: activeHero.size,
      rotX: 'rotX' in activeHero ? Number(activeHero.rotX) : 0,
      rotY: 'rotY' in activeHero ? Number(activeHero.rotY) : 0,
      rotZ: 'rotZ' in activeHero ? Number(activeHero.rotZ) : 0,
      activeMove: activeHero.activeMove,
      activeMoveProgress: activeHero.activeMoveProgress,
      perspectiveDist: isVerticalShorts ? 3.5 : 4.1,
      lift: activeHero.lift,
      drawShadow: true,
      gloss: 0.96,
    });
  }, [activeHero, canvasW, canvasH, isVerticalShorts]);

  // Sequential deep marble shadowbox frame assembly (16:9 only; 9:16 Shorts starts 100% assembled!)
  const segProg = (start: number, end: number) =>
    easeOutCubic(Math.max(0, Math.min(1, (timeSec - start) / Math.max(0.01, end - start))));

  const kraftK = isVerticalShorts ? 1 : segProg(RUBIK_HOOK_TIMING.kraftStart, RUBIK_HOOK_TIMING.kraftEnd);
  const rightRailK = isVerticalShorts ? 1 : segProg(RUBIK_HOOK_TIMING.rightRailStart, RUBIK_HOOK_TIMING.rightRailEnd);
  const leftRailK = isVerticalShorts ? 1 : segProg(RUBIK_HOOK_TIMING.leftRailStart, RUBIK_HOOK_TIMING.leftRailEnd);
  const bottomRailK = isVerticalShorts ? 1 : segProg(RUBIK_HOOK_TIMING.bottomRailStart, RUBIK_HOOK_TIMING.bottomRailEnd);
  const topRailK = isVerticalShorts ? 1 : segProg(RUBIK_HOOK_TIMING.topRailStart, RUBIK_HOOK_TIMING.topRailEnd);
  const railsReady = Math.min(1, (rightRailK + leftRailK + bottomRailK + topRailK) * 0.25);

  const slideRightDist = canvasW - frameOuter.x + 120;
  const slideBottomDist = canvasH - frameOuter.y + 90;
  const slideTopDist = frameOuter.y + fh + 90;

  // Completion Outro: completed framed mosaic glides smoothly to DEAD CENTER on 16:9,
  // or stays locked dead-center on 9:16 Shorts while "CLOSE YOUR / EYES 90%" fades cleanly!
  const outroStartSec =
    schedule.faceCompleteSec + (isVerticalShorts ? 0.05 : RUBIK_HOOK_TIMING.outroPauseSec);
  const outroGlideDur = isVerticalShorts
    ? RUBIK_SHORTS_TIMING.outroPullbackSec
    : RUBIK_HOOK_TIMING.outroGlideSec;
  const outroK = easeInOutCubic(
    Math.max(0, Math.min(1, (timeSec - outroStartSec) / Math.max(0.05, outroGlideDur)))
  );
  const textK = easeOutCubic(
    Math.max(
      0,
      Math.min(
        1,
        (timeSec - (outroStartSec + (isVerticalShorts ? 0.06 : 0.35))) /
          (isVerticalShorts ? 0.42 : 0.70)
      )
    )
  );
  const frameCenterX = frameOuter.x + fw * 0.5;
  const frameCenterY = frameOuter.y + fh * 0.5;
  const outroShiftX = isVerticalShorts ? 0 : (canvasW * 0.5 - frameCenterX) * outroK;
  const outroShiftY = isVerticalShorts ? 0 : (canvasH * 0.5 - frameCenterY) * outroK;
  const maxOutroScale = Math.min((canvasW * 0.56) / fw, (canvasH * 0.84) / fh);
  const outroScale = isVerticalShorts ? 1.0 : lerp(1.0, Math.min(1.08, maxOutroScale), outroK);

  const centeredFrameHalfW = (fw * outroScale) * 0.5;
  const leftTextCenterX = Math.max(120, (canvasW * 0.5 - centeredFrameHalfW) * 0.5);
  const rightTextCenterX = Math.min(canvasW - 120, canvasW * 0.5 + centeredFrameHalfW + (canvasW * 0.5 - centeredFrameHalfW) * 0.5);

  const sheenProgress = Math.max(
    0,
    Math.min(
      1,
      (timeSec - (outroStartSec + outroGlideDur + (isVerticalShorts ? 0.2 : 0.35))) /
        (isVerticalShorts ? 1.8 : 2.2)
    )
  );

  // Subtle camera tracking (optional)
  let camScale = 1.0;
  let camX = 0;
  let camY = 0;
  if (cameraTracking && activeHero) {
    camScale = 1.035;
    camX = (canvasW * 0.5 - activeHero.x) * 0.08;
    camY = (canvasH * 0.5 - activeHero.y) * 0.08;
  }

  // Audio cue scheduler
  const safeMusicVol = Math.max(0, Math.min(1, Number.isFinite(musicVolume) ? musicVolume : 0.22));
  const bgmVolumeAtFrame = useMemo(() => safeMusicVol * Math.min(1, timeSec / 1.2), [safeMusicVol, timeSec]);

  const audioCues = useMemo(() => {
    const cues: Array<{ key: string; from: number; dur: number; kind: 'pop' | 'click' | 'whoosh' | 'lock'; volume: number }> = [];
    const windowFrames = fps * 8;

    const addCue = (key: string, sec: number, kind: 'pop' | 'click' | 'whoosh' | 'lock', volume: number, durSec = 0.45) => {
      const from = Math.round(sec * fps);
      if (from < frame - windowFrames || from > frame + windowFrames) return;
      if (from < 0) return;
      cues.push({ key, from, dur: Math.max(4, Math.round(durSec * fps)), kind, volume });
    };

    if (isVerticalShorts) {
      // Crisp spiral snap clicks + real slice-turn clicks & slam lock on final center cube!
      for (let i = 0; i < schedule.cubes.length; i++) {
        const ct = schedule.cubes[i];
        const isFinal = i === schedule.cubes.length - 1;
        if ((ct.endSec + 1) * fps < frame - windowFrames || (ct.startSec - 1) * fps > frame + windowFrames) {
          continue;
        }
        if (isFinal) {
          addCue('s-final-pop', ct.startSec + 0.04, 'pop', 0.28, 0.28);
          for (let m = 0; m < ct.moveSegments.length; m++) {
            const seg = ct.moveSegments[m];
            addCue(`s-final-m${m}`, seg.startSec + (seg.endSec - seg.startSec) * 0.65, 'click', 0.34, 0.20);
          }
          addCue('s-final-lock', ct.placeEndSec - 0.02, 'lock', 0.62, 0.45);
        } else {
          const snapTime = ct.startSec + (ct.endSec - ct.startSec) * 0.78;
          addCue(
            `s${i}-snap`,
            snapTime,
            i % 2 === 0 ? 'click' : 'pop',
            0.22 + (i % 3) * 0.03,
            0.16
          );
        }
      }
      addCue('s-reveal', outroStartSec + 0.04, 'whoosh', 0.22, 0.55);
      return cues;
    }

    // Realistic cascading drop/bounce clatter while cubes rain across the table
    for (let k = 0; k < 14; k++) {
      const t = 0.46 + k * 0.095;
      addCue(`drop-${k}`, t, k % 3 === 0 ? 'lock' : 'click', 0.14 + (k % 4) * 0.03, 0.22);
    }
    addCue('gather-whoosh', RUBIK_HOOK_TIMING.gatherStartSec + 0.06, 'whoosh', 0.26, 0.65);

    addCue('rail-r', RUBIK_HOOK_TIMING.rightRailEnd - 0.05, 'lock', 0.20, 0.35);
    addCue('rail-l', RUBIK_HOOK_TIMING.leftRailEnd - 0.05, 'lock', 0.20, 0.35);
    addCue('rail-b', RUBIK_HOOK_TIMING.bottomRailEnd - 0.05, 'lock', 0.22, 0.35);
    addCue('rail-t', RUBIK_HOOK_TIMING.topRailEnd - 0.05, 'lock', 0.26, 0.40);

    for (let i = 0; i < schedule.cubes.length; i++) {
      const ct = schedule.cubes[i];
      if ((ct.endSec + 1) * fps < frame - windowFrames || (ct.startSec - 1) * fps > frame + windowFrames) {
        continue;
      }
      addCue(`c${i}-pop`, ct.startSec + 0.04, 'pop', 0.22, 0.30);

      for (let m = 0; m < ct.moveSegments.length; m++) {
        const seg = ct.moveSegments[m];
        const clickVol = 0.25 + ((i + m) % 3) * 0.05;
        addCue(`c${i}-m${m}`, seg.startSec + (seg.endSec - seg.startSec) * 0.62, 'click', clickVol, 0.22);
      }

      addCue(`c${i}-whoosh`, ct.verifyEndSec + 0.02, 'whoosh', 0.20, 0.45);
      addCue(`c${i}-lock`, ct.placeEndSec - 0.02, 'lock', 0.44, 0.40);
    }

    // Subtle triumphant whoosh when completed frame glides to center
    addCue('outro-glide', outroStartSec + 0.05, 'whoosh', 0.26, 0.70);

    return cues;
  }, [isVerticalShorts, schedule, fps, frame, outroStartSec]);

  const gentleLightPulse = 0.96 + 0.04 * Math.sin(timeSec * 0.6);

  return (
    <AbsoluteFill
      style={{
        backgroundColor: isVerticalShorts ? '#F2F3F5' : isMarble ? '#08090b' : '#1d140c',
        overflow: 'hidden',
        fontFamily: `"${jakartaFamily}", system-ui, sans-serif`,
      }}
    >
      <div
        style={{
          position: 'absolute',
          inset: 0,
          filter: isVerticalShorts ? 'none' : isMarble ? 'brightness(1.04) contrast(1.04)' : lightPreset.cameraFilter,
          transformOrigin: 'center center',
          transform: `translate3d(${camX.toFixed(2)}px, ${camY.toFixed(2)}px, 0) scale(${camScale.toFixed(4)})`,
        }}
      >
        {/* 1. Background Surface: Crisp off-white studio for 9:16 Shorts squint illusion, OR marble/oak for 16:9 */}
        {isVerticalShorts ? (
          <div
            style={{
              position: 'absolute',
              inset: 0,
              background:
                'radial-gradient(circle at 50% 44%, #FFFFFF 0%, #F4F5F7 58%, #E6E8EC 100%)',
            }}
          />
        ) : (
          <Img
            src={bgSrc}
            style={{
              position: 'absolute',
              inset: 0,
              width: '100%',
              height: '100%',
              objectFit: 'cover',
            }}
          />
        )}

        {/* Soft overhead gallery spotlight over center solving stage */}
        {!isVerticalShorts && (
          <div
            style={{
              position: 'absolute',
              inset: 0,
              background: isMarble
                ? `radial-gradient(ellipse 62% 58% at ${((stageCenter.x / canvasW) * 100).toFixed(1)}% ${((stageCenter.y / canvasH) * 100).toFixed(1)}%, rgba(255, 255, 255, 0.09) 0%, rgba(255, 255, 255, 0) 70%)`
                : `radial-gradient(ellipse 68% 62% at ${((stageCenter.x / canvasW) * 100).toFixed(1)}% ${((stageCenter.y / canvasH) * 100).toFixed(1)}%, rgba(255, 232, 194, 0.14) 0%, rgba(255, 224, 178, 0) 72%)`,
              pointerEvents: 'none',
            }}
          />
        )}

        {/* 2. INTRO HOOK (16:9 Long only): Falling & scattering cubes -> sliding left */}
        {!isVerticalShorts && isIntroScatterActive && (
          <canvas
            ref={introCanvasRef}
            width={Math.round(canvasW * INTRO_DPR)}
            height={Math.round(canvasH * INTRO_DPR)}
            style={{
              position: 'absolute',
              inset: 0,
              width: canvasW,
              height: canvasH,
              pointerEvents: 'none',
              zIndex: 55,
            }}
          />
        )}

        {/* 2b. TOP (9:16 Shorts): Physical matte photographic print tilted to match the 3D studio table */}
        {isVerticalShorts && (
          <div
            style={{
              position: 'absolute',
              left: pileRect.x,
              top: pileRect.y,
              width: pileRect.width,
              height: pileRect.height,
              borderRadius: 2,
              backgroundColor: '#F3F2EE',
              padding: 0,
              transformOrigin: 'center bottom',
              transform: 'perspective(1120px) rotateX(13deg) scale(0.93)',
              boxShadow:
                '0 18px 34px rgba(16, 18, 22, 0.14), 0 6px 12px rgba(16, 18, 22, 0.11), 0 1px 2px rgba(16, 18, 22, 0.18), 0 0 0 1px rgba(16, 18, 22, 0.18)',
            }}
          >
            <div
              style={{
                position: 'relative',
                width: '100%',
                height: '100%',
                overflow: 'hidden',
                borderRadius: 1,
                backgroundColor: '#EAE8E3',
              }}
            >
              <Img
                src={resolvedArtworkSrc}
                style={{
                  width: '100%',
                  height: '100%',
                  objectFit: 'cover',
                  objectPosition: 'center center',
                  filter: 'contrast(0.95) saturate(0.92) brightness(0.99)',
                  transform: `scale(${Math.max(1, Math.min(1.6, Number(imageZoom) || 1)).toFixed(3)})`,
                  transformOrigin: 'center center',
                }}
              />
              {/* Fine matte photo-paper surface grain matching white studio table */}
              {filmGrainUrl && (
                <div
                  style={{
                    position: 'absolute',
                    inset: 0,
                    backgroundImage: `url(${filmGrainUrl})`,
                    backgroundRepeat: 'repeat',
                    opacity: 0.24,
                    mixBlendMode: 'soft-light',
                    pointerEvents: 'none',
                  }}
                />
              )}
              {/* Soft directional studio light falloff across satin-matte print */}
              <div
                style={{
                  position: 'absolute',
                  inset: 0,
                  background:
                    'linear-gradient(135deg, rgba(255,255,255,0.14) 0%, rgba(255,255,255,0.03) 36%, rgba(20,22,26,0.00) 60%, rgba(20,22,26,0.09) 100%)',
                  pointerEvents: 'none',
                }}
              />
              {/* Tiny beveled top-left print highlight & bottom-right paper edge */}
              <div
                style={{
                  position: 'absolute',
                  inset: 0,
                  boxShadow:
                    'inset 1px 1px 0 rgba(255,255,255,0.34), inset -1px -1px 0 rgba(0,0,0,0.22)',
                  pointerEvents: 'none',
                }}
              />
            </div>
          </div>
        )}

        {/* 2c. LEFT SIDE (16:9 Long only): Waiting supply pile */}
        {!isVerticalShorts && (
          <div
            style={{
              position: 'absolute',
              left: pileRect.x - 20,
              top: pileRect.y - 20,
              width: pileRect.width + 40,
              height: pileRect.height + 40,
              opacity: isIntroScatterActive ? 0 : lerp(1, 0, Math.min(1, outroK * 1.4)),
              pointerEvents: 'none',
            }}
          >
            <canvas
              ref={leftCanvasRef}
              width={Math.round((pileRect.width + 40) * PILE_DPR)}
              height={Math.round((pileRect.height + 40) * PILE_DPR)}
              style={{
                display: 'block',
                width: '100%',
                height: '100%',
              }}
            />
          </div>
        )}

        {/* 3. MOSAIC SHADOWBOX FRAME (tilted 3D perspective on 9:16 Shorts with visible front wall depth!) */}
        <div
          style={{
            position: 'absolute',
            left: frameOuter.x,
            top: frameOuter.y,
            width: fw,
            height: fh,
            boxShadow: isVerticalShorts
              ? '0 32px 54px rgba(0, 0, 0, 0.24), 0 12px 22px rgba(0, 0, 0, 0.18)'
              : undefined,
            transformOrigin: 'center center',
            transform: isVerticalShorts
              ? 'perspective(1120px) rotateX(13deg) scale(1.01)'
              : `translate3d(${outroShiftX.toFixed(2)}px, ${outroShiftY.toFixed(2)}px, 0) scale(${outroScale.toFixed(4)})`,
          }}
        >
          {/* Solid extruded 3D front shadowbox wall visible from tilted Shorts camera */}
          {isVerticalShorts && (
            <div
              style={{
                position: 'absolute',
                left: 0,
                right: 0,
                top: fh - 2,
                height: 24,
                background:
                  'linear-gradient(180deg, #16181E 0%, #090A0D 68%, #040507 100%)',
                borderBottomLeftRadius: 3,
                borderBottomRightRadius: 3,
                boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.16)',
                pointerEvents: 'none',
              }}
            />
          )}
          {/* Recessed Textured White Plaster/Ceramic Interior Tray — glides smoothly in from RIGHT */}
          <div
            style={{
              position: 'absolute',
              left: border,
              top: border,
              width: frameInner.width,
              height: frameInner.height,
              overflow: 'hidden',
              backgroundColor: '#EAE8E3',
              opacity: kraftK > 0.005 ? Math.min(1, kraftK * 1.35) : 0,
              transform: `translate3d(${((1 - kraftK) * slideRightDist).toFixed(2)}px, 0, 0)`,
            }}
          >
            <canvas
              ref={gridCanvasRef}
              width={Math.round(frameInner.width * BOARD_DPR)}
              height={Math.round(frameInner.height * BOARD_DPR)}
              style={{ display: 'block', width: '100%', height: '100%' }}
            />

            <canvas
              ref={rightPlacedCanvasRef}
              width={Math.round(frameInner.width * BOARD_DPR)}
              height={Math.round(frameInner.height * BOARD_DPR)}
              style={{ position: 'absolute', inset: 0, display: 'block', width: '100%', height: '100%' }}
            />

            {sheenProgress > 0 && sheenProgress < 1 && (
              <div
                style={{
                  position: 'absolute',
                  inset: 0,
                  background: `linear-gradient(118deg, rgba(255,255,255,0) ${Math.round(sheenProgress * 140 - 38)}%, rgba(255,255,255,0.28) ${Math.round(sheenProgress * 140 - 20)}%, rgba(255,255,255,0) ${Math.round(sheenProgress * 140 - 2)}%)`,
                  pointerEvents: 'none',
                }}
              />
            )}

            {/* DEEP 3D INNER SHADOWBOX WALLS drawn OVER seated cubes */}
            <svg
              width={frameInner.width}
              height={frameInner.height}
              viewBox={`0 0 ${frameInner.width} ${frameInner.height}`}
              style={{ position: 'absolute', inset: 0, pointerEvents: 'none', opacity: railsReady }}
            >
              <polygon
                points={`0,0 ${frameInner.width},0 ${frameInner.width - innerWallDepth},${innerWallDepth} ${innerWallDepth},${innerWallDepth}`}
                fill={isMarble ? 'rgba(8, 10, 14, 0.58)' : 'rgba(34, 20, 8, 0.44)'}
              />
              <polygon
                points={`0,0 ${innerWallDepth},${innerWallDepth} ${innerWallDepth},${frameInner.height - innerWallDepth} 0,${frameInner.height}`}
                fill={isMarble ? 'rgba(14, 16, 22, 0.46)' : 'rgba(42, 24, 9, 0.34)'}
              />
              <polygon
                points={`${frameInner.width},0 ${frameInner.width},${frameInner.height} ${frameInner.width - innerWallDepth},${frameInner.height - innerWallDepth} ${frameInner.width - innerWallDepth},${innerWallDepth}`}
                fill={isMarble ? 'rgba(18, 22, 28, 0.32)' : 'rgba(48, 28, 12, 0.24)'}
              />
              <polygon
                points={`0,${frameInner.height} ${innerWallDepth},${frameInner.height - innerWallDepth} ${frameInner.width - innerWallDepth},${frameInner.height - innerWallDepth} ${frameInner.width},${frameInner.height}`}
                fill={isMarble ? 'rgba(26, 30, 38, 0.26)' : 'rgba(54, 30, 12, 0.20)'}
              />
              <rect
                x={0.5}
                y={0.5}
                width={frameInner.width - 1}
                height={frameInner.height - 1}
                fill="none"
                stroke="rgba(0,0,0,0.72)"
                strokeWidth={1.3}
              />
            </svg>

            <div
              style={{
                position: 'absolute',
                inset: 0,
                opacity: railsReady,
                boxShadow:
                  'inset 10px 14px 26px rgba(0, 0, 0, 0.48), inset 3px 5px 9px rgba(0, 0, 0, 0.34), inset -6px -8px 16px rgba(0, 0, 0, 0.24)',
                pointerEvents: 'none',
              }}
            />
          </div>

          {/* Step 5: TOP Raised Border (Actual Black Marble Texture or Oak!) */}
          <div
            style={{
              position: 'absolute',
              left: 0,
              top: 0,
              width: fw,
              height: border,
              overflow: 'hidden',
              clipPath: `polygon(0 0, 100% 0, calc(100% - ${border}px) 100%, ${border}px 100%)`,
              opacity: topRailK > 0.005 ? 1 : 0,
              transform: `translate3d(0, ${(-(1 - topRailK) * slideTopDist).toFixed(2)}px, 0)`,
            }}
          >
            <Img
              src={isMarble ? bgSrc : oakRailHSrc}
              style={{
                width: '100%',
                height: '100%',
                objectFit: 'cover',
                objectPosition: isMarble ? '35% 18%' : 'center',
                filter: isMarble ? 'brightness(1.32) contrast(1.18)' : undefined,
              }}
            />
            <div
              style={{
                position: 'absolute',
                inset: 0,
                background: isMarble
                  ? 'linear-gradient(180deg, rgba(255,255,255,0.28) 0%, rgba(255,255,255,0.06) 24%, rgba(0,0,0,0.22) 72%, rgba(0,0,0,0.68) 100%)'
                  : 'linear-gradient(180deg, rgba(255,242,216,0.22) 0%, rgba(255,236,204,0.03) 34%, rgba(62,36,14,0.08) 78%, rgba(36,18,6,0.34) 100%)',
              }}
            />
          </div>

          {/* Step 3: LEFT Raised Border */}
          <div
            style={{
              position: 'absolute',
              left: 0,
              top: 0,
              width: border,
              height: fh,
              overflow: 'hidden',
              clipPath: `polygon(0 0, 100% ${border}px, 100% calc(100% - ${border}px), 0 100%)`,
              opacity: leftRailK > 0.005 ? 1 : 0,
              transform: `translate3d(0, ${((1 - leftRailK) * slideBottomDist).toFixed(2)}px, 0)`,
            }}
          >
            <Img
              src={isMarble ? bgSrc : oakRailVSrc}
              style={{
                width: '100%',
                height: '100%',
                objectFit: 'cover',
                objectPosition: isMarble ? '14% 55%' : 'center',
                filter: isMarble ? 'brightness(1.24) contrast(1.16)' : undefined,
              }}
            />
            <div
              style={{
                position: 'absolute',
                inset: 0,
                background: isMarble
                  ? 'linear-gradient(90deg, rgba(255,255,255,0.22) 0%, rgba(255,255,255,0.04) 24%, rgba(0,0,0,0.26) 72%, rgba(0,0,0,0.72) 100%)'
                  : 'linear-gradient(90deg, rgba(255,238,210,0.18) 0%, rgba(255,232,198,0.02) 38%, rgba(56,30,10,0.10) 80%, rgba(30,14,4,0.34) 100%)',
              }}
            />
          </div>

          {/* Step 2: RIGHT Raised Border */}
          <div
            style={{
              position: 'absolute',
              right: 0,
              top: 0,
              width: border,
              height: fh,
              overflow: 'hidden',
              clipPath: `polygon(0 ${border}px, 100% 0, 100% 100%, 0 calc(100% - ${border}px))`,
              opacity: rightRailK > 0.005 ? 1 : 0,
              transform: `translate3d(0, ${((1 - rightRailK) * slideBottomDist).toFixed(2)}px, 0)`,
            }}
          >
            <Img
              src={isMarble ? bgSrc : oakRailVSrc}
              style={{
                width: '100%',
                height: '100%',
                objectFit: 'cover',
                objectPosition: isMarble ? '86% 42%' : 'center',
                transform: isMarble ? 'scaleY(-1)' : 'scaleX(-1)',
                filter: isMarble ? 'brightness(1.18) contrast(1.18)' : undefined,
              }}
            />
            <div
              style={{
                position: 'absolute',
                inset: 0,
                background: isMarble
                  ? 'linear-gradient(90deg, rgba(0,0,0,0.70) 0%, rgba(0,0,0,0.28) 28%, rgba(255,255,255,0.12) 76%, rgba(0,0,0,0.36) 100%)'
                  : 'linear-gradient(90deg, rgba(38,18,6,0.34) 0%, rgba(62,34,12,0.10) 32%, rgba(56,30,10,0.16) 84%, rgba(28,14,4,0.32) 100%)',
              }}
            />
          </div>

          {/* Step 4: BOTTOM Raised Border */}
          <div
            style={{
              position: 'absolute',
              left: 0,
              bottom: 0,
              width: fw,
              height: border,
              overflow: 'hidden',
              clipPath: `polygon(${border}px 0, calc(100% - ${border}px) 0, 100% 100%, 0 100%)`,
              opacity: bottomRailK > 0.005 ? 1 : 0,
              transform: `translate3d(0, ${((1 - bottomRailK) * slideBottomDist).toFixed(2)}px, 0)`,
            }}
          >
            <Img
              src={isMarble ? bgSrc : oakRailHSrc}
              style={{
                width: '100%',
                height: '100%',
                objectFit: 'cover',
                objectPosition: isMarble ? '64% 84%' : 'center',
                transform: isMarble ? 'scaleX(-1)' : 'scaleY(-1)',
                filter: isMarble ? 'brightness(1.22) contrast(1.16)' : undefined,
              }}
            />
            <div
              style={{
                position: 'absolute',
                inset: 0,
                background: isMarble
                  ? 'linear-gradient(180deg, rgba(0,0,0,0.74) 0%, rgba(0,0,0,0.26) 26%, rgba(255,255,255,0.16) 76%, rgba(0,0,0,0.34) 100%)'
                  : 'linear-gradient(180deg, rgba(255,228,186,0.10) 0%, rgba(52,28,10,0.14) 32%, rgba(54,28,10,0.22) 80%, rgba(28,12,4,0.38) 100%)',
              }}
            />
          </div>

          {/* Crisp platinum/silver 45° miter joinery & elevated crest highlight */}
          <svg
            width={fw}
            height={fh}
            viewBox={`0 0 ${fw} ${fh}`}
            style={{ position: 'absolute', inset: 0, pointerEvents: 'none', opacity: Math.min(1, topRailK * 1.15) }}
          >
            <rect
              x={0.5}
              y={0.5}
              width={fw - 1}
              height={fh - 1}
              fill="none"
              stroke={isMarble ? 'rgba(255, 255, 255, 0.28)' : 'rgba(48, 28, 12, 0.34)'}
              strokeWidth={1.1}
            />
            <path
              d={`M 2 ${fh - 2} L 2 2 L ${fw - 2} 2`}
              fill="none"
              stroke={isMarble ? 'rgba(255, 255, 255, 0.38)' : 'rgba(255, 244, 222, 0.42)'}
              strokeWidth={1.15}
            />
            <rect
              x={border - 0.5}
              y={border - 0.5}
              width={frameInner.width + 1}
              height={frameInner.height + 1}
              fill="none"
              stroke={isMarble ? 'rgba(255, 255, 255, 0.22)' : 'rgba(42, 22, 8, 0.42)'}
              strokeWidth={1}
            />
            <line x1={0} y1={0} x2={border} y2={border} stroke={isMarble ? 'rgba(255,255,255,0.18)' : 'rgba(48,28,12,0.38)'} strokeWidth={1.1} />
            <line x1={fw} y1={0} x2={fw - border} y2={border} stroke={isMarble ? 'rgba(255,255,255,0.18)' : 'rgba(48,28,12,0.38)'} strokeWidth={1.1} />
            <line x1={0} y1={fh} x2={border} y2={fh - border} stroke={isMarble ? 'rgba(255,255,255,0.18)' : 'rgba(48,28,12,0.38)'} strokeWidth={1.1} />
            <line x1={fw} y1={fh} x2={fw - border} y2={fh - border} stroke={isMarble ? 'rgba(255,255,255,0.20)' : 'rgba(36,18,6,0.44)'} strokeWidth={1.15} />
          </svg>
        </div>

        {/* 4. OUTRO REVEAL TYPOGRAPHY: Crisp dark charcoal + red on white 9:16 Shorts backdrop; white + red on 16:9 */}
        {textK > 0.005 && (
          <>
            <div
              style={{
                position: 'absolute',
                left: isVerticalShorts ? canvasW * 0.5 : leftTextCenterX,
                top: isVerticalShorts ? 24 : canvasH * 0.5,
                transform: isVerticalShorts
                  ? `translate(-50%, ${((1 - textK) * -14).toFixed(1)}px)`
                  : `translate(-50%, -50%) translateX(${((1 - textK) * -28).toFixed(1)}px)`,
                opacity: textK,
                textAlign: 'center',
                lineHeight: 0.96,
                pointerEvents: 'none',
                zIndex: 85,
              }}
            >
              {isVerticalShorts ? (
                <div
                  style={{
                    fontSize: 52,
                    fontWeight: 900,
                    letterSpacing: '0.05em',
                    color: '#14161A',
                    textTransform: 'uppercase',
                    whiteSpace: 'nowrap',
                  }}
                >
                  CLOSE YOUR
                </div>
              ) : (
                <>
                  <div
                    style={{
                      fontSize: 66,
                      fontWeight: 900,
                      letterSpacing: '0.04em',
                      color: '#FFFFFF',
                      textShadow: '0 8px 28px rgba(0,0,0,0.92), 0 2px 6px rgba(0,0,0,0.85)',
                      textTransform: 'uppercase',
                    }}
                  >
                    CLOSE
                  </div>
                  <div
                    style={{
                      fontSize: 88,
                      fontWeight: 900,
                      letterSpacing: '0.03em',
                      color: '#FFFFFF',
                      textShadow: '0 10px 32px rgba(0,0,0,0.95), 0 2px 8px rgba(0,0,0,0.88)',
                      textTransform: 'uppercase',
                    }}
                  >
                    YOUR
                  </div>
                </>
              )}
            </div>

            <div
              style={{
                position: 'absolute',
                left: isVerticalShorts ? canvasW * 0.5 : rightTextCenterX,
                top: isVerticalShorts ? canvasH - 24 : canvasH * 0.5,
                transform: isVerticalShorts
                  ? `translate(-50%, calc(-100% + ${((1 - textK) * 14).toFixed(1)}px))`
                  : `translate(-50%, -50%) translateX(${((1 - textK) * 28).toFixed(1)}px)`,
                opacity: textK,
                textAlign: 'center',
                lineHeight: 0.96,
                pointerEvents: 'none',
                zIndex: 85,
              }}
            >
              {isVerticalShorts ? (
                <div
                  style={{
                    fontSize: 56,
                    fontWeight: 900,
                    letterSpacing: '0.04em',
                    color: '#14161A',
                    textTransform: 'uppercase',
                    whiteSpace: 'nowrap',
                  }}
                >
                  EYES <span style={{ color: '#FF2436' }}>90%</span>
                </div>
              ) : (
                <>
                  <div
                    style={{
                      fontSize: 66,
                      fontWeight: 900,
                      letterSpacing: '0.04em',
                      color: '#FFFFFF',
                      textShadow: '0 8px 28px rgba(0,0,0,0.92), 0 2px 6px rgba(0,0,0,0.85)',
                      textTransform: 'uppercase',
                    }}
                  >
                    EYES
                  </div>
                  <div
                    style={{
                      fontSize: 96,
                      fontWeight: 900,
                      letterSpacing: '0.02em',
                      color: '#FF2436',
                      textShadow: '0 10px 34px rgba(255,36,54,0.38), 0 4px 12px rgba(0,0,0,0.95)',
                      textTransform: 'uppercase',
                    }}
                  >
                    90%
                  </div>
                </>
              )}
            </div>
          </>
        )}

        {/* 5. ACTIVE HERO STRAIGHT-ON 6×6 (or 3×3) RUBIK'S CUBE */}
        <canvas
          ref={heroCanvasRef}
          width={Math.round(canvasW * HERO_DPR)}
          height={Math.round(canvasH * HERO_DPR)}
          style={{
            position: 'absolute',
            inset: 0,
            width: canvasW,
            height: canvasH,
            pointerEvents: 'none',
            zIndex: 65,
          }}
        />

        {/* Optional subtle move notation chip (16:9 solving mode only) */}
        {!isVerticalShorts && showNotationHud && activeHero && (
          <div
            style={{
              position: 'absolute',
              left: stageCenter.x,
              top: Math.min(canvasH - 42, stageCenter.y + 128),
              transform: 'translateX(-50%)',
              padding: '6px 14px',
              borderRadius: 999,
              backgroundColor: 'rgba(10, 12, 16, 0.84)',
              border: '1px solid rgba(255, 255, 255, 0.22)',
              color: '#f7f7f5',
              fontSize: 11.5,
              fontWeight: 600,
              letterSpacing: '0.03em',
              whiteSpace: 'nowrap',
              boxShadow: '0 8px 22px rgba(0,0,0,0.5)',
              zIndex: 75,
            }}
          >
            <span style={{ opacity: 0.72, marginRight: 8 }}>
              #{activeHero.slotIndex + 1} ({activeHero.orderIndex + 1}/{totalCubes})
            </span>
            {activeHero.plan.solveMoves.map((m, idx) => (
              <span
                key={`${activeHero.slotIndex}-${idx}`}
                style={{
                  marginRight: idx < activeHero.plan.solveMoves.length - 1 ? 5 : 0,
                  color:
                    idx === activeHero.currentMoveIdx
                      ? '#ffd300'
                      : idx < activeHero.currentMoveIdx
                        ? '#7ee0a8'
                        : 'rgba(247,247,245,0.62)',
                }}
              >
                {m.notation}
              </span>
            ))}
          </div>
        )}

        {/* 6. Overhead Gallery Lighting & Subtle Vignette */}
        <div
          style={{
            position: 'absolute',
            inset: 0,
            background: isMarble
              ? 'radial-gradient(ellipse 104% 88% at 50% 4%, rgba(255,255,255,0.08) 0%, rgba(255,255,255,0.01) 56%, rgba(0,0,0,0) 85%)'
              : `radial-gradient(ellipse 108% 92% at 50% 6%, ${lightPreset.upperKeyGlow} 0%, rgba(255,228,186,0.03) 58%, rgba(255,220,170,0) 88%)`,
            opacity: gentleLightPulse,
            pointerEvents: 'none',
            zIndex: 80,
          }}
        />
        <div
          style={{
            position: 'absolute',
            inset: 0,
            boxShadow: isVerticalShorts
              ? 'inset 0 0 88px rgba(24, 28, 36, 0.11)'
              : isMarble
                ? 'inset 0 0 120px rgba(0, 0, 0, 0.48)'
                : `inset 0 0 110px rgba(30, 16, 6, ${lightPreset.vignetteOpacity})`,
            pointerEvents: 'none',
            zIndex: 82,
          }}
        />
        {filmGrainUrl && (
          <div
            style={{
              position: 'absolute',
              inset: 0,
              backgroundImage: `url(${filmGrainUrl})`,
              backgroundRepeat: 'repeat',
              opacity: isVerticalShorts ? 0.08 : isMarble ? 0.14 : 0.18,
              mixBlendMode: isVerticalShorts ? 'multiply' : 'overlay',
              pointerEvents: 'none',
              zIndex: 83,
            }}
          />
        )}
      </div>

      {/* ROOT AUDIO LAYER */}
      {bgmPurposeSrc && safeMusicVol > 0 && (
        <Audio src={bgmPurposeSrc} loop volume={bgmVolumeAtFrame} />
      )}
      {audioCues.map((cue) => (
        <Sequence key={cue.key} from={cue.from} durationInFrames={cue.dur} layout="none">
          <Audio
            src={
              cue.kind === 'click'
                ? sfxClickSrc
                : cue.kind === 'whoosh'
                  ? sfxWhooshSrc
                  : cue.kind === 'pop'
                    ? sfxPopSrc
                    : sfxLockSrc
            }
            volume={cue.volume}
          />
        </Sequence>
      ))}
    </AbsoluteFill>
  );
};

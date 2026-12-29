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
  PUZZLE_ASSETS,
  PUZZLE_HOOK_TIMING,
  PUZZLE_LIGHTING_OPTIONS,
  buildFullPuzzleSchedule,
  buildJigsawPuzzlePieces,
  computeFaceLastPickOrder,
  computeMoveDistanceProfile,
  computeScrambledPieceAssignments,
  createSeededRng,
  getPuzzleSceneLayout,
  type PuzzleLightingId,
  type PuzzleOrientation,
  type PuzzlePieceGeometry,
  type PuzzleSolvePace,
} from '../data/puzzleVideoTypes';
import { PixelHandCursor } from './PixelHandCursor';
import {
  createPlasticBagLayers,
  drawPlasticBagZipper,
  type ProceduralPlasticBagLayers,
} from './ProceduralPlasticBag';

const { fontFamily: jakartaFamily } = loadPlusJakartaSans('normal', {
  weights: ['500', '600', '700', '800'],
  subsets: ['latin'],
});

export interface PuzzleVideoCompositionProps {
  imageUrl: string;
  imageLabel?: string;
  cols: number;
  rows: number;
  cutSeed: number;
  scatterSeed: number;
  showGridLines: boolean;
  showGridNumbers: boolean;
  lighting: PuzzleLightingId;
  frameThickness: number;
  pieceGap?: number;
  solvePace?: PuzzleSolvePace;
  showPointerHand?: boolean;
  cameraTracking?: boolean;
  musicVolume?: number;
  bgmUrl?: string;
  durationSec: number;
  orientation?: PuzzleOrientation;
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

function getCoverRect(
  srcW: number,
  srcH: number,
  destW: number,
  destH: number
): { sx: number; sy: number; sw: number; sh: number } {
  const srcAspect = srcW / Math.max(1, srcH);
  const destAspect = destW / Math.max(1, destH);
  if (srcAspect > destAspect) {
    const sw = srcH * destAspect;
    return { sx: (srcW - sw) * 0.5, sy: 0, sw, sh: srcH };
  }
  const sh = srcW / destAspect;
  return { sx: 0, sy: (srcH - sh) * 0.5, sw: srcW, sh };
}

function createPaperGrainCanvas(size = 128, alpha = 10): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');
  if (!ctx) return c;
  const img = ctx.createImageData(size, size);
  let seed = 918273;
  const next = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  for (let i = 0; i < img.data.length; i += 4) {
    const v = next() > 0.5 ? 255 : 28;
    img.data[i] = v;
    img.data[i + 1] = v > 128 ? 248 : 20;
    img.data[i + 2] = v > 128 ? 236 : 12;
    img.data[i + 3] = Math.round(next() * alpha);
  }
  ctx.putImageData(img, 0, 0);
  return c;
}

/**
 * Tactile matte linen-embossed cardboard texture tile for placed & active jigsaw pieces
 * so every interlocking piece reads like real die-cut board stock at 1080p and 4K.
 */
function createLinenCardboardCanvas(size = 96): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');
  if (!ctx) return c;

  // Fine cross-woven matte linen embossing lines
  const step = 4;
  for (let y = 0; y < size; y += step) {
    ctx.fillStyle = (y / step) % 2 === 0 ? 'rgba(255, 246, 228, 0.085)' : 'rgba(24, 13, 5, 0.065)';
    ctx.fillRect(0, y, size, 1);
  }
  for (let x = 0; x < size; x += step) {
    ctx.fillStyle = (x / step) % 2 === 0 ? 'rgba(255, 246, 228, 0.055)' : 'rgba(24, 13, 5, 0.055)';
    ctx.fillRect(x, 0, 1, size);
  }

  // Subtle organic paper speckle
  const img = ctx.getImageData(0, 0, size, size);
  let seed = 442197;
  const next = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  for (let i = 0; i < img.data.length; i += 4) {
    const n = next();
    if (n > 0.72) {
      img.data[i] = 255;
      img.data[i + 1] = 247;
      img.data[i + 2] = 232;
      img.data[i + 3] = Math.min(255, img.data[i + 3] + Math.round((n - 0.72) * 85));
    } else if (n < 0.24) {
      img.data[i] = 22;
      img.data[i + 1] = 12;
      img.data[i + 2] = 4;
      img.data[i + 3] = Math.min(255, img.data[i + 3] + Math.round((0.24 - n) * 80));
    }
  }
  ctx.putImageData(img, 0, 0);
  return c;
}

function easeInOutCubic(t: number): number {
  const x = Math.max(0, Math.min(1, t));
  return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
}

function easeOutCubic(t: number): number {
  const x = Math.max(0, Math.min(1, t));
  return 1 - Math.pow(1 - x, 3);
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function quadBezier(p0: number, p1: number, p2: number, t: number): number {
  const u = 1 - t;
  return u * u * p0 + 2 * u * t * p1 + t * t * p2;
}

const PILE_DPR = 3; // Crisp 3x HiDPI raster for razor-sharp 4K puzzle artwork
const GRID_DPR = 4; // Ultra-sharp 4x HiDPI raster for crystal-clear 1..300 frame numbers at 4K
const ACTIVE_SCALE_FACTOR = 4; // Ultra-sharp 4x supersampled active flipping piece

interface ActivePieceProps {
  sourceCanvas: HTMLCanvasElement | null;
  piece: PuzzlePieceGeometry;
  boardW: number;
  boardH: number;
  x: number;
  y: number;
  scale: number;
  rotateYDeg: number;
  rotateZDeg: number;
  lift: number;
  pieceNumber: number;
  grainPatternUrl: string;
}

const ActiveFlipPiece: React.FC<ActivePieceProps> = ({
  sourceCanvas,
  piece,
  boardW,
  boardH,
  x,
  y,
  scale,
  rotateYDeg,
  rotateZDeg,
  lift,
  pieceNumber,
  grainPatternUrl,
}) => {
  const frontCanvasRef = useRef<HTMLCanvasElement | null>(null);

  const boxMinX = piece.minX - 2;
  const boxMinY = piece.minY - 2;
  const boxW = piece.maxX - piece.minX + 4;
  const boxH = piece.maxY - piece.minY + 4;
  const originX = piece.cx - boxMinX;
  const originY = piece.cy - boxMinY;

  useEffect(() => {
    const canvas = frontCanvasRef.current;
    if (!canvas) return;
    const W = Math.max(4, Math.round(boxW * ACTIVE_SCALE_FACTOR));
    const H = Math.max(4, Math.round(boxH * ACTIVE_SCALE_FACTOR));
    if (canvas.width !== W) canvas.width = W;
    if (canvas.height !== H) canvas.height = H;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.setTransform(ACTIVE_SCALE_FACTOR, 0, 0, ACTIVE_SCALE_FACTOR, 0, 0);
    ctx.clearRect(0, 0, boxW, boxH);
    ctx.translate(-boxMinX, -boxMinY);

    const p2d = new Path2D(piece.pathD);

    ctx.save();
    ctx.translate(0.65, 0.75);
    ctx.fillStyle = '#6c5238';
    ctx.fill(p2d);
    ctx.restore();

    ctx.save();
    ctx.clip(p2d);
    if (sourceCanvas) {
      ctx.drawImage(sourceCanvas, 0, 0, sourceCanvas.width, sourceCanvas.height, 0, 0, boardW, boardH);
    } else {
      ctx.fillStyle = '#d4a373';
      ctx.fillRect(boxMinX, boxMinY, boxW, boxH);
    }

    // Matching inner cardboard bevel highlight & bottom-right bevel shade for seamless lock-in
    ctx.save();
    ctx.translate(-0.65, -0.65);
    ctx.strokeStyle = 'rgba(255, 248, 228, 0.52)';
    ctx.lineWidth = 1.25;
    ctx.lineJoin = 'round';
    ctx.stroke(p2d);
    ctx.restore();

    ctx.save();
    ctx.translate(0.65, 0.65);
    ctx.strokeStyle = 'rgba(20, 10, 3, 0.46)';
    ctx.lineWidth = 1.25;
    ctx.lineJoin = 'round';
    ctx.stroke(p2d);
    ctx.restore();
    ctx.restore();

    ctx.strokeStyle = 'rgba(18, 9, 2, 0.72)';
    ctx.lineWidth = 1.05;
    ctx.lineJoin = 'round';
    ctx.stroke(p2d);
  }, [sourceCanvas, piece.pathD, boxMinX, boxMinY, boxW, boxH, boardW, boardH]);

  const clampedLift = Math.max(0, Math.min(1, lift));
  const shadowX = 3 + clampedLift * 14;
  const shadowY = 4 + clampedLift * 20;
  const shadowBlur = 3 + clampedLift * 10;
  const shadowAlpha = 0.36 - clampedLift * 0.08;

  // Bulletproof cos(rotateY) flip (immune to Chromium preserve-3d + drop-shadow flattening!)
  const rad = (rotateYDeg * Math.PI) / 180;
  const cosVal = Math.cos(rad);
  const showingBack = cosVal < 0;
  const flipScaleX = Math.max(0.03, Math.abs(cosVal));
  const tiltShade = 1 - Math.abs(Math.sin(rad)) * 0.16;
  const rimThickness = Math.abs(Math.sin(rad)) * 2.2;

  const cellMin = Math.min(piece.cellW, piece.cellH);
  const circleR = cellMin * 0.42;
  const numStr = String(pieceNumber);
  const fontSize =
    numStr.length === 3 ? circleR * 0.78 : numStr.length === 2 ? circleR * 0.98 : circleR * 1.15;

  const clipId = `active-back-clip-${pieceNumber}`;
  const gradId = `active-white-card-${pieceNumber}`;

  return (
    <div
      style={{
        position: 'absolute',
        left: x - originX,
        top: y - originY,
        width: boxW,
        height: boxH,
        pointerEvents: 'none',
        zIndex: 65,
      }}
    >
      <div
        style={{
          position: 'relative',
          width: boxW,
          height: boxH,
          transformOrigin: `${originX}px ${originY}px`,
          transform: `scale(${scale.toFixed(4)}) rotateZ(${rotateZDeg.toFixed(2)}deg) scaleX(${flipScaleX.toFixed(4)})`,
          filter: `brightness(${tiltShade.toFixed(3)}) drop-shadow(${shadowX.toFixed(1)}px ${shadowY.toFixed(1)}px ${shadowBlur.toFixed(1)}px rgba(24, 12, 4, ${shadowAlpha.toFixed(3)}))`,
        }}
      >
        {rimThickness > 0.35 && (
          <svg
            width={boxW}
            height={boxH}
            viewBox={`${boxMinX} ${boxMinY} ${boxW} ${boxH}`}
            style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', overflow: 'visible' }}
          >
            <path
              d={piece.pathD}
              fill="#7c5d3f"
              transform={`translate(${(cosVal >= 0 ? rimThickness : -rimThickness).toFixed(2)}, 0.4)`}
            />
          </svg>
        )}

        <canvas
          ref={frontCanvasRef}
          width={Math.max(4, Math.round(boxW * ACTIVE_SCALE_FACTOR))}
          height={Math.max(4, Math.round(boxH * ACTIVE_SCALE_FACTOR))}
          style={{
            position: 'absolute',
            inset: 0,
            width: '100%',
            height: '100%',
            display: showingBack ? 'none' : 'block',
          }}
        />

        {showingBack && (
          <svg
            width={boxW}
            height={boxH}
            viewBox={`${boxMinX} ${boxMinY} ${boxW} ${boxH}`}
            style={{
              position: 'absolute',
              inset: 0,
              width: '100%',
              height: '100%',
              overflow: 'visible',
            }}
          >
            <defs>
              <radialGradient id={gradId} cx="40%" cy="35%" r="74%">
                <stop offset="0%" stopColor="#ffffff" />
                <stop offset="68%" stopColor="#f6f2e8" />
                <stop offset="100%" stopColor="#e5dccb" />
              </radialGradient>
              <clipPath id={clipId}>
                <path d={piece.pathD} />
              </clipPath>
            </defs>

            <path d={piece.pathD} fill="#8c6d4c" transform="translate(0.55, 0.7)" />
            <path d={piece.pathD} fill={`url(#${gradId})`} />

            {grainPatternUrl && (
              <image
                href={grainPatternUrl}
                x={boxMinX}
                y={boxMinY}
                width={boxW}
                height={boxH}
                opacity="0.22"
                clipPath={`url(#${clipId})`}
                preserveAspectRatio="none"
              />
            )}

            <path
              d={piece.pathD}
              fill="none"
              stroke="rgba(86, 66, 44, 0.50)"
              strokeWidth={0.62}
            />

            <circle
              cx={piece.cx}
              cy={piece.cy}
              r={circleR}
              fill="#ffffff"
              stroke="#241508"
              strokeWidth={Math.max(0.95, cellMin * 0.048)}
            />
            <circle
              cx={piece.cx}
              cy={piece.cy}
              r={circleR * 0.87}
              fill="none"
              stroke="rgba(68, 44, 22, 0.30)"
              strokeWidth={0.34}
            />

            <text
              x={piece.cx}
              y={piece.cy + fontSize * 0.04}
              textAnchor="middle"
              dominantBaseline="central"
              fill="#170c03"
              fontFamily={`${jakartaFamily}, system-ui, sans-serif`}
              fontWeight="800"
              fontSize={fontSize}
            >
              {numStr}
            </text>
          </svg>
        )}
      </div>
    </div>
  );
};

export const PuzzleVideoComposition: React.FC<PuzzleVideoCompositionProps> = ({
  imageUrl,
  cols,
  rows,
  cutSeed,
  scatterSeed,
  showGridLines = true,
  showGridNumbers = true,
  lighting = 'warm-studio',
  frameThickness = 24,
  pieceGap = 3.2,
  solvePace = 'natural',
  showPointerHand = true,
  cameraTracking = false,
  musicVolume = 0.22,
  bgmUrl = '',
  orientation = 'landscape',
}) => {
  const frame = useCurrentFrame();
  const { fps, durationInFrames } = useVideoConfig();

  const layout = useMemo(
    () => getPuzzleSceneLayout(orientation, frameThickness, cols, rows, pieceGap),
    [orientation, frameThickness, cols, rows, pieceGap]
  );

  const { canvasW, canvasH, frameOuter, frameInner, pileRect, border, effectiveGap } = layout;

  const lightPreset = useMemo(
    () => PUZZLE_LIGHTING_OPTIONS.find((l) => l.id === lighting) ?? PUZZLE_LIGHTING_OPTIONS[0],
    [lighting]
  );

  const { pieces, gridSvgPath } = useMemo(
    () => buildJigsawPuzzlePieces(cols, rows, frameInner.width, frameInner.height, cutSeed),
    [cols, rows, frameInner.width, frameInner.height, cutSeed]
  );

  const wrongAssignments = useMemo(
    () => computeScrambledPieceAssignments(pieces.length, scatterSeed),
    [pieces.length, scatterSeed]
  );

  // Outside-In / Face-Last smart order: outer corners & background build FIRST, central face/subject LAST for retention!
  const pickOrder = useMemo(
    () => computeFaceLastPickOrder(pieces, wrongAssignments, cols, rows, scatterSeed),
    [pieces, wrongAssignments, cols, rows, scatterSeed]
  );

  const leftFlipFlags = useMemo(() => {
    const rng = createSeededRng(scatterSeed ^ 0x517cc1b7);
    return pieces.map(() => ({
      flip180: rng() < 0.30,
      microLight: (rng() - 0.5) * 0.085,
    }));
  }, [pieces, scatterSeed]);

  const woodBgSrc = resolveMediaSrc(
    orientation === 'vertical' ? PUZZLE_ASSETS.woodBgVertical : PUZZLE_ASSETS.woodBgLandscape
  );
  const oakRailHSrc = resolveMediaSrc(PUZZLE_ASSETS.oakRailH);
  const oakRailVSrc = resolveMediaSrc(PUZZLE_ASSETS.oakRailV);
  const kraftBoardSrc = resolveMediaSrc(PUZZLE_ASSETS.kraftBoard);
  const bgmPurposeSrc = bgmUrl ? resolveMediaSrc(bgmUrl) : '';
  const sfxClickSrc = resolveMediaSrc(PUZZLE_ASSETS.sfxClick);
  const sfxWhooshSrc = resolveMediaSrc(PUZZLE_ASSETS.sfxWhoosh);
  const sfxPopSrc = resolveMediaSrc(PUZZLE_ASSETS.sfxPop);
  const sfxLockSrc = resolveMediaSrc(PUZZLE_ASSETS.sfxLock);
  const puzzleImgSrc = resolveMediaSrc(imageUrl);

  const leftCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const hookCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const rightPlacedCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const gridCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const grainCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const linenCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const sourceCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const bagLayersRef = useRef<ProceduralPlasticBagLayers | null>(null);
  const pieceSpritesRef = useRef<Array<{
    canvas: HTMLCanvasElement;
    boxW: number;
    boxH: number;
    originX: number;
    originY: number;
  }>>([]);
  const boardPathsRef = useRef<Path2D[]>([]);
  const lastLeftDoneRef = useRef<number>(-1);
  const lastRightDoneRef = useRef<number>(-1);
  const [sourceReadyVersion, setSourceReadyVersion] = useState(0);
  const [bagReadyVersion, setBagReadyVersion] = useState(0);
  const [filmGrainUrl, setFilmGrainUrl] = useState<string>('');

  useEffect(() => {
    const gc = createPaperGrainCanvas(160, 11);
    grainCanvasRef.current = gc;
    linenCanvasRef.current = createLinenCardboardCanvas(96);
    setFilmGrainUrl(gc.toDataURL('image/png'));
  }, []);

  useEffect(() => {
    boardPathsRef.current = pieces.map((p) => new Path2D(p.pathD));
    lastLeftDoneRef.current = -1;
    lastRightDoneRef.current = -1;
  }, [pieces]);

  useEffect(() => {
    let cancelled = false;
    const handle = delayRender('Preparing puzzle artwork canvas');
    (async () => {
      try {
        const img = await loadHtmlImage(puzzleImgSrc);
        if (cancelled) return;
        const sc = document.createElement('canvas');
        sc.width = Math.round(frameInner.width * PILE_DPR);
        sc.height = Math.round(frameInner.height * PILE_DPR);
        const sctx = sc.getContext('2d');
        if (sctx) {
          sctx.setTransform(PILE_DPR, 0, 0, PILE_DPR, 0, 0);
          if (img) {
            const cov = getCoverRect(
              img.naturalWidth,
              img.naturalHeight,
              frameInner.width,
              frameInner.height
            );
            sctx.drawImage(
              img,
              cov.sx,
              cov.sy,
              cov.sw,
              cov.sh,
              0,
              0,
              frameInner.width,
              frameInner.height
            );
          } else {
            sctx.fillStyle = '#d4a373';
            sctx.fillRect(0, 0, frameInner.width, frameInner.height);
          }
        }
        sourceCanvasRef.current = sc;
        lastLeftDoneRef.current = -1;
        lastRightDoneRef.current = -1;
        setSourceReadyVersion((v) => v + 1);
      } finally {
        continueRender(handle);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [puzzleImgSrc, frameInner.width, frameInner.height]);

  useEffect(() => {
    const canvas = gridCanvasRef.current;
    if (!canvas) return;
    let cancelled = false;
    const handle = delayRender('Painting crisp 300-cell numbered kraft frame');

    (async () => {
      try {
        const kraftImg = await loadHtmlImage(kraftBoardSrc);
        if (cancelled) return;

        const W = Math.round(frameInner.width * GRID_DPR);
        const H = Math.round(frameInner.height * GRID_DPR);
        if (canvas.width !== W) canvas.width = W;
        if (canvas.height !== H) canvas.height = H;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;

        ctx.setTransform(GRID_DPR, 0, 0, GRID_DPR, 0, 0);
        ctx.clearRect(0, 0, frameInner.width, frameInner.height);

        if (kraftImg) {
          const cov = getCoverRect(
            kraftImg.naturalWidth,
            kraftImg.naturalHeight,
            frameInner.width,
            frameInner.height
          );
          ctx.drawImage(
            kraftImg,
            cov.sx,
            cov.sy,
            cov.sw,
            cov.sh,
            0,
            0,
            frameInner.width,
            frameInner.height
          );
          ctx.fillStyle = 'rgba(246, 228, 200, 0.24)';
          ctx.fillRect(0, 0, frameInner.width, frameInner.height);
        } else {
          ctx.fillStyle = '#c8a782';
          ctx.fillRect(0, 0, frameInner.width, frameInner.height);
        }

        const baseGrad = ctx.createLinearGradient(0, 0, frameInner.width, frameInner.height);
        baseGrad.addColorStop(0, 'rgba(255, 246, 228, 0.12)');
        baseGrad.addColorStop(0.55, 'rgba(255, 238, 210, 0.02)');
        baseGrad.addColorStop(1, 'rgba(54, 32, 14, 0.07)');
        ctx.fillStyle = baseGrad;
        ctx.fillRect(0, 0, frameInner.width, frameInner.height);

        const grain = grainCanvasRef.current ?? createPaperGrainCanvas(128, 7);
        const pattern = ctx.createPattern(grain, 'repeat');
        if (pattern) {
          ctx.save();
          ctx.globalAlpha = 0.22;
          ctx.fillStyle = pattern;
          ctx.fillRect(0, 0, frameInner.width, frameInner.height);
          ctx.restore();
        }

        const isDense = pieces.length >= 150;
        if (showGridLines && gridSvgPath) {
          const gridPath = new Path2D(gridSvgPath);
          ctx.lineCap = 'round';
          ctx.lineJoin = 'round';

          ctx.save();
          ctx.translate(isDense ? 0.45 : 0.7, isDense ? 0.45 : 0.7);
          ctx.strokeStyle = 'rgba(255, 246, 228, 0.48)';
          ctx.lineWidth = isDense ? 0.78 : 1.15;
          ctx.stroke(gridPath);
          ctx.restore();

          ctx.strokeStyle = isDense ? 'rgba(46, 27, 11, 0.52)' : 'rgba(44, 26, 10, 0.54)';
          ctx.lineWidth = isDense ? 0.88 : 1.25;
          ctx.stroke(gridPath);
        }

        if (showGridNumbers) {
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          const cellMin = Math.min(
            frameInner.width / Math.max(1, cols),
            frameInner.height / Math.max(1, rows)
          );

          for (const p of pieces) {
            const txt = String(p.index);
            const digits = txt.length;
            const sizeFactor = isDense
              ? digits === 3
                ? 0.34
                : digits === 2
                  ? 0.40
                  : 0.44
              : 0.38;
            const fontSize = Math.max(7.6, Math.min(26, cellMin * sizeFactor));
            const maxTextW = p.cellW * (digits === 3 ? 0.72 : 0.68);

            ctx.font = `800 ${fontSize.toFixed(2)}px ${jakartaFamily}, system-ui, sans-serif`;

            ctx.save();
            ctx.lineJoin = 'round';
            ctx.strokeStyle = 'rgba(248, 232, 206, 0.64)';
            ctx.lineWidth = isDense ? 1.45 : 1.9;
            ctx.strokeText(txt, p.cx, p.cy, maxTextW);

            ctx.fillStyle = 'rgba(30, 17, 6, 0.92)';
            ctx.fillText(txt, p.cx, p.cy, maxTextW);
            ctx.restore();
          }
        }
      } finally {
        continueRender(handle);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [
    kraftBoardSrc,
    frameInner.width,
    frameInner.height,
    gridSvgPath,
    pieces,
    cols,
    rows,
    showGridLines,
    showGridNumbers,
  ]);

  // --- Autonomous Full-Puzzle Face-First Sequential Schedule (>=5s/piece, 100% Complete!) ---
  const distanceProfile = useMemo(
    () => computeMoveDistanceProfile(pieces, wrongAssignments, pickOrder, layout),
    [pieces, wrongAssignments, pickOrder, layout]
  );

  const schedule = useMemo(
    () =>
      buildFullPuzzleSchedule(pieces.length, solvePace, {
        seed: scatterSeed,
        ...distanceProfile,
      }),
    [pieces.length, solvePace, scatterSeed, distanceProfile]
  );
  const nowSec = frame / Math.max(1, fps);
  const isStarted = nowSec >= schedule.leadInSec;

  // Binary search exact active move index for instant O(log N) lookup across long 30-min timelines
  const moves = schedule.moves;
  let moveIndex = pieces.length;
  let activeMove = null as (typeof moves)[number] | null;
  if (!isStarted) {
    moveIndex = 0;
  } else if (moves.length > 0 && nowSec < moves[moves.length - 1].endSec) {
    let lo = 0;
    let hi = moves.length - 1;
    while (lo <= hi) {
      const mid = (lo + hi) >> 1;
      const m = moves[mid];
      if (nowSec < m.startSec) {
        if (mid === 0 || nowSec >= moves[mid - 1].endSec) {
          // Inside a gentle inter-piece breathing pause: keep cursor resting at prev slot
          moveIndex = mid;
          activeMove = null;
          break;
        }
        hi = mid - 1;
      } else if (nowSec >= m.endSec) {
        lo = mid + 1;
      } else {
        moveIndex = mid;
        activeMove = m;
        break;
      }
    }
  }

  // Exact zero-flicker handoff between left canvas, ActiveFlipPiece, and right canvas
  const leftRemovedCount = !isStarted
    ? 0
    : activeMove
      ? Math.min(pieces.length, moveIndex + (nowSec >= activeMove.clickEndSec ? 1 : 0))
      : moveIndex < pieces.length
        ? moveIndex
        : pieces.length;
  const rightPlacedCount = !isStarted
    ? 0
    : activeMove
      ? Math.min(
          pieces.length,
          moveIndex + (nowSec >= activeMove.carryEndSec + (activeMove.endSec - activeMove.carryEndSec) * 0.45 ? 1 : 0)
        )
      : moveIndex < pieces.length
        ? moveIndex
        : pieces.length;

  // Windowed frame-locked SFX cues: mounts ONLY the current + neighboring move's cues (<=15 Audio tags!)
  // Prevents browser WebAudio overload/silence on 300-500 piece timelines while playing ALL 5 crisp sounds for EVERY piece.
  const visibleAudioCues = useMemo(() => {
    const cues: Array<{ key: string; from: number; dur: number; kind: 'click' | 'whoosh' | 'pop' | 'lock'; volume: number }> = [];
    const pushCue = (
      id: string,
      sec: number,
      durFrames: number,
      kind: 'click' | 'whoosh' | 'pop' | 'lock',
      volume: number
    ) => {
      const from = Math.round(sec * fps);
      if (from >= 0 && from < durationInFrames) {
        cues.push({
          key: id,
          from,
          dur: Math.min(durFrames, durationInFrames - from),
          kind,
          volume,
        });
      }
    };

    const windowStart = Math.max(0, Math.min(moves.length - 1, moveIndex - 1));
    const windowEnd = Math.min(moves.length - 1, moveIndex + 1);
    for (let i = windowStart; i <= windowEnd; i++) {
      const m = moves[i];
      if (!m) continue;
      const isFinal = m.tier === 'final';
      pushCue(`m${i}-click`, m.clickStartSec, 12, 'click', isFinal ? 0.98 : 0.94);
      pushCue(`m${i}-flip1`, m.clickEndSec, 12, 'whoosh', isFinal ? 0.90 : 0.84);
      pushCue(`m${i}-flip2`, m.holdEndSec, 12, 'whoosh', isFinal ? 0.80 : 0.72);
      pushCue(`m${i}-pop`, m.flipFrontEndSec, 14, 'pop', isFinal ? 0.92 : 0.86);
      pushCue(`m${i}-lock`, m.carryEndSec, 22, 'lock', 1.0);
    }

    // Subtle tactile cues during frame assembly (user can swap in custom hook SFX later)
    if (nowSec < PUZZLE_HOOK_TIMING.solveStartSec + 1.0) {
      pushCue('hook-kraft', PUZZLE_HOOK_TIMING.kraftStart, 14, 'whoosh', 0.24);
      pushCue('hook-rail-r', PUZZLE_HOOK_TIMING.rightRailEnd - 0.04, 18, 'lock', 0.28);
      pushCue('hook-rail-l', PUZZLE_HOOK_TIMING.leftRailEnd - 0.04, 18, 'lock', 0.30);
      pushCue('hook-rail-b', PUZZLE_HOOK_TIMING.bottomRailEnd - 0.04, 18, 'lock', 0.32);
      pushCue('hook-rail-t', PUZZLE_HOOK_TIMING.topRailEnd - 0.04, 20, 'lock', 0.42);
    }

    return cues;
  }, [moves, moveIndex, nowSec, durationInFrames, fps]);

  const safeMusicVol = Math.max(0, Math.min(1, Number.isFinite(musicVolume) ? musicVolume : 0.22));
  const bgmVolumeAtFrame = (f: number) => {
    if (safeMusicVol <= 0) return 0;
    const sec = f / Math.max(1, fps);
    const totalSec = durationInFrames / Math.max(1, fps);
    const fadeIn = Math.min(1, sec / 1.5);
    const fadeOut = Math.min(1, Math.max(0, (totalSec - sec) / 2.5));
    return safeMusicVol * fadeIn * fadeOut;
  };

  const activePickSlot =
    activeMove && moveIndex < pieces.length ? (pickOrder[moveIndex] ?? 0) : -1;
  const activeSourceIdx =
    activePickSlot >= 0 ? (wrongAssignments[activePickSlot] ?? activePickSlot) : -1;
  const activeTargetPiece = activePickSlot >= 0 ? pieces[activePickSlot] : null;
  const activeDestPiece = activeSourceIdx >= 0 ? pieces[activeSourceIdx] : null;

  const prevSlot =
    moveIndex > 0 && moveIndex - 1 < pieces.length ? (pickOrder[moveIndex - 1] ?? 0) : -1;
  const prevSourceIdx = prevSlot >= 0 ? (wrongAssignments[prevSlot] ?? prevSlot) : -1;
  const prevDestPiece = prevSourceIdx >= 0 ? pieces[prevSourceIdx] : null;

  // LEFT separated scrambled board (exact 1:1 square pieces with crisp oak gaps)
  useEffect(() => {
    const canvas = leftCanvasRef.current;
    const srcCanvas = sourceCanvasRef.current;
    if (!canvas || !srcCanvas || pieces.length === 0) return;

    const W = Math.round(pileRect.width * PILE_DPR);
    const H = Math.round(pileRect.height * PILE_DPR);
    const sizeChanged = canvas.width !== W || canvas.height !== H;
    if (sizeChanged) {
      canvas.width = W;
      canvas.height = H;
    }

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    if (!sizeChanged && lastLeftDoneRef.current === leftRemovedCount) return;

    const removedSet = new Set<number>();
    for (let k = 0; k < leftRemovedCount; k++) removedSet.add(pickOrder[k]);

    ctx.setTransform(PILE_DPR, 0, 0, PILE_DPR, 0, 0);
    ctx.clearRect(0, 0, pileRect.width, pileRect.height);

    const isDense = pieces.length >= 150;
    const grain = grainCanvasRef.current ?? createPaperGrainCanvas(128, 11);
    const grainPattern = ctx.createPattern(grain, 'repeat');
    const paths = boardPathsRef.current;

    // Pass 1: Soft warm oak drop shadow + 2mm cardboard thickness lip under every remaining piece
    for (let i = 0; i < pieces.length; i++) {
      if (removedSet.has(i)) continue;
      const p = pieces[i];
      const path = paths[i];
      if (!path) continue;
      const ox = p.col * effectiveGap;
      const oy = p.row * effectiveGap;

      ctx.save();
      ctx.translate(ox, oy);

      ctx.save();
      ctx.translate(effectiveGap > 0.6 ? 2.2 : 1.0, effectiveGap > 0.6 ? 2.7 : 1.2);
      ctx.fillStyle = effectiveGap > 0.6 ? 'rgba(28, 15, 5, 0.36)' : 'rgba(28, 15, 5, 0.22)';
      ctx.fill(path);
      ctx.restore();

      ctx.save();
      ctx.translate(0.95, 1.15);
      ctx.fillStyle = '#5c442c';
      ctx.fill(path);
      ctx.restore();

      ctx.restore();
    }

    // Pass 2: Full-bleed scrambled piece artwork + matte grain + crisp bevel
    for (let i = 0; i < pieces.length; i++) {
      if (removedSet.has(i)) continue;
      const targetPiece = pieces[i];
      const path = paths[i];
      if (!path) continue;
      const sourceIdx = wrongAssignments[i] ?? i;
      const sourcePiece = pieces[sourceIdx] ?? targetPiece;
      const meta = leftFlipFlags[i] ?? { flip180: false, microLight: 0 };
      const ox = targetPiece.col * effectiveGap;
      const oy = targetPiece.row * effectiveGap;

      const padLeft = targetPiece.cx - targetPiece.minX + 2;
      const padRight = targetPiece.maxX - targetPiece.cx + 2;
      const padTop = targetPiece.cy - targetPiece.minY + 2;
      const padBottom = targetPiece.maxY - targetPiece.cy + 2;
      const minCx = meta.flip180 ? padRight : padLeft;
      const maxCx = frameInner.width - (meta.flip180 ? padLeft : padRight);
      const minCy = meta.flip180 ? padBottom : padTop;
      const maxCy = frameInner.height - (meta.flip180 ? padTop : padBottom);
      const sampleCx = Math.max(minCx, Math.min(maxCx, sourcePiece.cx));
      const sampleCy = Math.max(minCy, Math.min(maxCy, sourcePiece.cy));

      ctx.save();
      ctx.translate(ox, oy);
      ctx.save();
      ctx.clip(path);

      ctx.save();
      ctx.translate(targetPiece.cx, targetPiece.cy);
      if (meta.flip180) ctx.rotate(Math.PI);
      ctx.drawImage(
        srcCanvas,
        0,
        0,
        srcCanvas.width,
        srcCanvas.height,
        -sampleCx,
        -sampleCy,
        frameInner.width,
        frameInner.height
      );
      ctx.restore();

      if (grainPattern) {
        ctx.save();
        ctx.globalAlpha = isDense ? 0.28 : 0.22;
        ctx.fillStyle = grainPattern;
        ctx.fillRect(
          targetPiece.minX - 2,
          targetPiece.minY - 2,
          targetPiece.maxX - targetPiece.minX + 4,
          targetPiece.maxY - targetPiece.minY + 4
        );
        ctx.restore();
      }

      if (meta.microLight > 0) {
        ctx.fillStyle = `rgba(255, 246, 228, ${meta.microLight.toFixed(3)})`;
      } else {
        ctx.fillStyle = `rgba(34, 18, 6, ${(-meta.microLight * 0.9).toFixed(3)})`;
      }
      ctx.fillRect(
        targetPiece.minX - 2,
        targetPiece.minY - 2,
        targetPiece.maxX - targetPiece.minX + 4,
        targetPiece.maxY - targetPiece.minY + 4
      );
      ctx.restore();

      ctx.strokeStyle = 'rgba(255, 248, 232, 0.36)';
      ctx.lineWidth = 0.7;
      ctx.stroke(path);
      ctx.strokeStyle = 'rgba(32, 18, 7, 0.56)';
      ctx.lineWidth = 0.65;
      ctx.stroke(path);

      ctx.restore();
    }

    lastLeftDoneRef.current = leftRemovedCount;
  }, [
    sourceReadyVersion,
    leftRemovedCount,
    pieces,
    wrongAssignments,
    pickOrder,
    leftFlipFlags,
    pileRect.width,
    pileRect.height,
    frameInner.width,
    frameInner.height,
    effectiveGap,
  ]);

  // RIGHT frame permanently placed solved pieces — crisp tactile linen cardboard + 3D die-cut bevel + recessed seams
  useEffect(() => {
    const canvas = rightPlacedCanvasRef.current;
    const srcCanvas = sourceCanvasRef.current;
    if (!canvas || !srcCanvas || pieces.length === 0) return;

    const W = Math.round(frameInner.width * PILE_DPR);
    const H = Math.round(frameInner.height * PILE_DPR);
    const sizeChanged = canvas.width !== W || canvas.height !== H;
    if (sizeChanged) {
      canvas.width = W;
      canvas.height = H;
    }

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    if (!sizeChanged && lastRightDoneRef.current === rightPlacedCount) return;

    let startK = 0;
    if (sizeChanged || lastRightDoneRef.current < 0 || rightPlacedCount < lastRightDoneRef.current) {
      ctx.setTransform(PILE_DPR, 0, 0, PILE_DPR, 0, 0);
      ctx.clearRect(0, 0, frameInner.width, frameInner.height);
      startK = 0;
    } else {
      ctx.setTransform(PILE_DPR, 0, 0, PILE_DPR, 0, 0);
      startK = lastRightDoneRef.current;
    }

    const isDense = pieces.length >= 150;
    const grain = grainCanvasRef.current ?? createPaperGrainCanvas(128, 12);
    const grainPattern = ctx.createPattern(grain, 'repeat');
    const linen = linenCanvasRef.current ?? createLinenCardboardCanvas(96);
    const linenPattern = ctx.createPattern(linen, 'repeat');
    const paths = boardPathsRef.current;

    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';

    for (let k = startK; k < rightPlacedCount; k++) {
      const slotIdx = pickOrder[k];
      const sourceIdx = wrongAssignments[slotIdx] ?? slotIdx;
      const p = pieces[sourceIdx];
      const path = paths[sourceIdx];
      if (!p || !path) continue;
      const microLight = (leftFlipFlags[sourceIdx]?.microLight ?? 0) * 0.85;
      const bx = p.minX - 2;
      const by = p.minY - 2;
      const bw = p.maxX - p.minX + 4;
      const bh = p.maxY - p.minY + 4;

      ctx.save();
      ctx.clip(path);

      // 1. Crisp 3x HiDPI artwork
      ctx.drawImage(
        srcCanvas,
        0,
        0,
        srcCanvas.width,
        srcCanvas.height,
        0,
        0,
        frameInner.width,
        frameInner.height
      );

      // 2. Tactile matte linen cross-weave texture (real die-cut puzzle board finish)
      if (linenPattern) {
        ctx.save();
        ctx.globalAlpha = isDense ? 0.58 : 0.48;
        ctx.fillStyle = linenPattern;
        ctx.fillRect(bx, by, bw, bh);
        ctx.restore();
      }

      // 3. Subtle organic matte paper grain
      if (grainPattern) {
        ctx.save();
        ctx.globalAlpha = isDense ? 0.34 : 0.28;
        ctx.fillStyle = grainPattern;
        ctx.fillRect(bx, by, bw, bh);
        ctx.restore();
      }

      // 4. Subtle per-piece overhead studio micro-lighting shift so individual tiles pop even in solid areas
      if (Math.abs(microLight) > 0.002) {
        ctx.fillStyle =
          microLight > 0
            ? `rgba(255, 246, 224, ${(microLight * 1.15).toFixed(3)})`
            : `rgba(28, 14, 5, ${(-microLight * 1.1).toFixed(3)})`;
        ctx.fillRect(bx, by, bw, bh);
      }

      // 5. Real 3D beveled die-cut top-left catchlight inside the piece edge
      ctx.save();
      ctx.translate(-0.7, -0.7);
      ctx.strokeStyle = 'rgba(255, 248, 228, 0.56)';
      ctx.lineWidth = isDense ? 1.25 : 1.65;
      ctx.stroke(path);
      ctx.restore();

      // 6. Real 3D beveled bottom-right inner cardboard slope shadow
      ctx.save();
      ctx.translate(0.7, 0.7);
      ctx.strokeStyle = 'rgba(20, 10, 2, 0.50)';
      ctx.lineWidth = isDense ? 1.25 : 1.65;
      ctx.stroke(path);
      ctx.restore();

      // 7. Gentle interior rim darkening for crisp recessed feel
      ctx.strokeStyle = 'rgba(26, 13, 4, 0.28)';
      ctx.lineWidth = isDense ? 1.6 : 2.1;
      ctx.stroke(path);

      ctx.restore();

      // 8. Sharp recessed espresso cut groove right along the interlocking seam
      ctx.strokeStyle = 'rgba(18, 9, 2, 0.78)';
      ctx.lineWidth = isDense ? 1.18 : 1.48;
      ctx.stroke(path);
    }

    lastRightDoneRef.current = rightPlacedCount;
  }, [
    sourceReadyVersion,
    rightPlacedCount,
    pieces,
    wrongAssignments,
    pickOrder,
    leftFlipFlags,
    frameInner.width,
    frameInner.height,
  ]);

  // --- INTRO HOOK: Realistic Transparent Plastic Slider Ziplock Bag + 300-Piece Gravity Pour & Sweep ---
  const hookActive = nowSec < PUZZLE_HOOK_TIMING.sweepEnd;
  const bagW = orientation === 'vertical' ? 276 : 308;
  const bagH = Math.round(bagW * 1.25);

  useEffect(() => {
    // Only allocate bag textures while the intro hook is active (frees RAM for 28-min renders!)
    if (!hookActive) {
      bagLayersRef.current = null;
      return;
    }
    if (
      bagLayersRef.current &&
      bagLayersRef.current.width === bagW &&
      bagLayersRef.current.height === bagH
    ) {
      return;
    }
    bagLayersRef.current = createPlasticBagLayers(bagW, bagH, 2);
    setBagReadyVersion((v) => v + 1);
  }, [hookActive, bagW, bagH]);

  // Pre-render exact pixel-matched mini sprites for all pieces ONLY while hookActive is true
  useEffect(() => {
    if (!hookActive) {
      pieceSpritesRef.current = [];
      return;
    }
    const srcCanvas = sourceCanvasRef.current;
    if (!srcCanvas || pieces.length === 0) return;

    const spriteDpr = 2.0;
    const isDense = pieces.length >= 150;
    const grain = grainCanvasRef.current ?? createPaperGrainCanvas(128, 11);
    const patternHost = document.createElement('canvas');
    const grainPattern = patternHost.getContext('2d')?.createPattern(grain, 'repeat') ?? null;
    const paths = boardPathsRef.current;

    const sprites: Array<{
      canvas: HTMLCanvasElement;
      boxW: number;
      boxH: number;
      originX: number;
      originY: number;
    }> = [];

    for (let i = 0; i < pieces.length; i++) {
      const targetPiece = pieces[i];
      const path = paths[i];
      if (!path) continue;
      const sourceIdx = wrongAssignments[i] ?? i;
      const sourcePiece = pieces[sourceIdx] ?? targetPiece;
      const meta = leftFlipFlags[i] ?? { flip180: false, microLight: 0 };

      const pad = 2.2;
      const boxMinX = targetPiece.minX - pad;
      const boxMinY = targetPiece.minY - pad;
      const boxW = targetPiece.maxX - targetPiece.minX + pad * 2;
      const boxH = targetPiece.maxY - targetPiece.minY + pad * 2;

      const sc = document.createElement('canvas');
      sc.width = Math.max(4, Math.round(boxW * spriteDpr));
      sc.height = Math.max(4, Math.round(boxH * spriteDpr));
      const sctx = sc.getContext('2d');
      if (sctx) {
        sctx.setTransform(spriteDpr, 0, 0, spriteDpr, 0, 0);
        sctx.translate(-boxMinX, -boxMinY);

        // Cardboard thickness lip
        sctx.save();
        sctx.translate(0.95, 1.15);
        sctx.fillStyle = '#5c442c';
        sctx.fill(path);
        sctx.restore();

        const padLeft = targetPiece.cx - targetPiece.minX + 2;
        const padRight = targetPiece.maxX - targetPiece.cx + 2;
        const padTop = targetPiece.cy - targetPiece.minY + 2;
        const padBottom = targetPiece.maxY - targetPiece.cy + 2;
        const minCx = meta.flip180 ? padRight : padLeft;
        const maxCx = frameInner.width - (meta.flip180 ? padLeft : padRight);
        const minCy = meta.flip180 ? padBottom : padTop;
        const maxCy = frameInner.height - (meta.flip180 ? padTop : padBottom);
        const sampleCx = Math.max(minCx, Math.min(maxCx, sourcePiece.cx));
        const sampleCy = Math.max(minCy, Math.min(maxCy, sourcePiece.cy));

        sctx.save();
        sctx.clip(path);
        sctx.save();
        sctx.translate(targetPiece.cx, targetPiece.cy);
        if (meta.flip180) sctx.rotate(Math.PI);
        sctx.drawImage(
          srcCanvas,
          0,
          0,
          srcCanvas.width,
          srcCanvas.height,
          -sampleCx,
          -sampleCy,
          frameInner.width,
          frameInner.height
        );
        sctx.restore();

        if (grainPattern) {
          sctx.save();
          sctx.globalAlpha = isDense ? 0.28 : 0.22;
          sctx.fillStyle = grainPattern;
          sctx.fillRect(boxMinX, boxMinY, boxW, boxH);
          sctx.restore();
        }

        sctx.fillStyle =
          meta.microLight > 0
            ? `rgba(255, 246, 228, ${meta.microLight.toFixed(3)})`
            : `rgba(34, 18, 6, ${(-meta.microLight * 0.9).toFixed(3)})`;
        sctx.fillRect(boxMinX, boxMinY, boxW, boxH);
        sctx.restore();

        sctx.strokeStyle = 'rgba(255, 248, 232, 0.36)';
        sctx.lineWidth = 0.7;
        sctx.stroke(path);
        sctx.strokeStyle = 'rgba(32, 18, 7, 0.56)';
        sctx.lineWidth = 0.65;
        sctx.stroke(path);
      }

      sprites.push({
        canvas: sc,
        boxW,
        boxH,
        originX: targetPiece.cx - boxMinX,
        originY: targetPiece.cy - boxMinY,
      });
    }

    pieceSpritesRef.current = sprites;
  }, [
    hookActive,
    sourceReadyVersion,
    pieces,
    wrongAssignments,
    leftFlipFlags,
    frameInner.width,
    frameInner.height,
  ]);

  // Deterministic physical unzip, pour & scatter trajectories for every single piece
  const hookPhysics = useMemo(() => {
    const rng = createSeededRng(scatterSeed ^ 0x3c6ef372);
    const pourSpan = PUZZLE_HOOK_TIMING.pourEnd - PUZZLE_HOOK_TIMING.pourStart;
    const count = pieces.length;
    const isVert = orientation === 'vertical';

    const heapCx = isVert ? canvasW * 0.50 : canvasW * 0.50;
    const heapCy = isVert ? canvasH * 0.50 : canvasH * 0.56;
    const heapRx = isVert ? 245 : 350;
    const heapRy = isVert ? 235 : 185;

    // Bag interior local coordinates (origin at bag center: -bagW/2..+bagW/2, -bagH/2..+bagH/2)
    const innerMinX = -bagW * 0.5 + 32;
    const innerMaxX = bagW * 0.5 - 32;
    const mouthLocalY = -bagH * 0.5 + 26;
    const fillTopY = -bagH * 0.5 + 88;
    const fillBottomY = bagH * 0.5 - 30;

    return pieces.map((p) => {
      const targetX = pileRect.x + p.cx + p.col * effectiveGap;
      const targetY = pileRect.y + p.cy + p.row * effectiveGap;

      // Densely packed inside lower ~78% of transparent ziplock pouch (slightly fuller at bottom!)
      const uX = rng();
      const uY = Math.pow(rng(), 0.78);
      const localX = lerp(innerMinX, innerMaxX, uX) + (rng() - 0.5) * 6;
      const localY = lerp(fillTopY, fillBottomY, uY);
      const bagRot = (rng() - 0.5) * 340;
      const mouthX = lerp(innerMinX + 6, innerMaxX - 6, uX);

      // Upper pieces nearest the unzipped top mouth tumble out first, bottom pieces last!
      const depthNorm = Math.max(0, Math.min(1, (localY - fillTopY) / Math.max(1, fillBottomY - fillTopY)));
      const releaseT = Math.max(0, Math.min(1, depthNorm * 0.72 + rng() * 0.28));
      const releaseSec = PUZZLE_HOOK_TIMING.pourStart + 0.22 + releaseT * (pourSpan - 0.58);

      // Organic scatter landing zone across center oak tabletop
      const sAngle = rng() * Math.PI * 2;
      const isStray = rng() < 0.13;
      const sRad = isStray ? 0.84 + rng() * 0.36 : Math.pow(rng(), 0.62) * 0.94;
      const restX = Math.max(
        64,
        Math.min(canvasW - 64, heapCx + Math.cos(sAngle) * heapRx * sRad)
      );
      const restY = Math.max(
        68,
        Math.min(canvasH - 64, heapCy + Math.sin(sAngle) * heapRy * sRad)
      );
      const restRot = (rng() - 0.5) * 340;

      // Realistic gravity flight + damped double bounce
      const fallDur = 0.38 + rng() * 0.20;
      const z0 = 84 + rng() * 54;
      const bounceH1 = 14 + rng() * 20;
      const bounceDur1 = 0.21 + rng() * 0.09;
      const bounceH2 = bounceH1 * (0.24 + rng() * 0.12);
      const bounceDur2 = 0.12 + rng() * 0.05;
      const spinTurns = (rng() > 0.5 ? 1 : -1) * (145 + rng() * 255);
      const slideDx = (rng() - 0.5) * 34;
      const slideDy = (rng() - 0.5) * 26;

      // Fast left-to-right magnetic sweep wave timing
      const sweepNormX = Math.max(0, Math.min(1, p.col / Math.max(1, cols - 1)));
      const sweepStart =
        PUZZLE_HOOK_TIMING.sweepStart + sweepNormX * 0.24 + rng() * 0.12;
      const sweepDur = 0.54 + rng() * 0.14;

      return {
        targetX,
        targetY,
        localX,
        localY,
        mouthX,
        mouthY: mouthLocalY,
        bagRot,
        releaseSec,
        restX,
        restY,
        restRot,
        fallDur,
        z0,
        bounceH1,
        bounceDur1,
        bounceH2,
        bounceDur2,
        spinTurns,
        slideDx,
        slideDy,
        sweepStart,
        sweepDur,
        drawOrder: Math.floor(rng() * count),
      };
    });
  }, [pieces, scatterSeed, orientation, canvasW, canvasH, bagW, bagH, pileRect.x, pileRect.y, effectiveGap, cols]);

  // Draw the realistic transparent crinkled plastic ziplock bag + animated slider + 300 pieces!
  useEffect(() => {
    const canvas = hookCanvasRef.current;
    if (!canvas || !hookActive) return;

    const HOOK_DPR = 2;
    const W = Math.round(canvasW * HOOK_DPR);
    const H = Math.round(canvasH * HOOK_DPR);
    if (canvas.width !== W) canvas.width = W;
    if (canvas.height !== H) canvas.height = H;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.setTransform(HOOK_DPR, 0, 0, HOOK_DPR, 0, 0);
    ctx.clearRect(0, 0, canvasW, canvasH);

    const bag = bagLayersRef.current;
    const sprites = pieceSpritesRef.current;
    const isVert = orientation === 'vertical';

    // Bag kinematic poses (pour position sits upper-left so pieces cascade downward-right cleanly!)
    const bagRestX = isVert ? canvasW * 0.50 : canvasW * 0.48;
    const bagRestY = isVert ? canvasH * 0.48 : canvasH * 0.50;
    const bagLiftX = isVert ? canvasW * 0.38 : canvasW * 0.34;
    const bagLiftY = isVert ? canvasH * 0.28 : canvasH * 0.26;
    const bagExitX = -bagW * 0.92;
    const bagExitY = isVert ? canvasH * 0.14 : canvasH * 0.16;

    if (nowSec < PUZZLE_HOOK_TIMING.bagEnterStart) return;

    let bagVisible = false;
    let bx = bagRestX;
    let by = bagRestY;
    let bagAngleDeg = -2.0;
    let bagScale = 1.0;
    let bagLiftNorm = 0;
    let sliderProgress = 0;
    let openMouthFactor = 0;
    let slideToMouthNorm = 0;

    if (nowSec < PUZZLE_HOOK_TIMING.bagRestStart) {
      bagVisible = true;
      const k = easeOutCubic(
        (nowSec - PUZZLE_HOOK_TIMING.bagEnterStart) /
          Math.max(0.01, PUZZLE_HOOK_TIMING.bagRestStart - PUZZLE_HOOK_TIMING.bagEnterStart)
      );
      bx = bagRestX;
      by = lerp(canvasH + bagH * 0.7, bagRestY, k);
      bagAngleDeg = -2.0;
      bagScale = lerp(0.94, 1.0, k);
    } else if (nowSec < PUZZLE_HOOK_TIMING.zipEnd) {
      bagVisible = true;
      const k =
        (nowSec - PUZZLE_HOOK_TIMING.zipStart) /
        Math.max(0.01, PUZZLE_HOOK_TIMING.zipEnd - PUZZLE_HOOK_TIMING.zipStart);
      sliderProgress = easeInOutCubic(k);
      openMouthFactor = Math.min(1, easeOutCubic(Math.min(1, k * 1.25)));
      bx = bagRestX;
      by = bagRestY;
      bagAngleDeg = -2.0;
    } else if (nowSec < PUZZLE_HOOK_TIMING.zipPauseEnd) {
      bagVisible = true;
      sliderProgress = 1;
      openMouthFactor = 1;
      bx = bagRestX;
      by = bagRestY;
      bagAngleDeg = -2.0;
    } else if (nowSec < PUZZLE_HOOK_TIMING.bagLiftEnd) {
      bagVisible = true;
      sliderProgress = 1;
      openMouthFactor = 1;
      const k = easeInOutCubic(
        (nowSec - PUZZLE_HOOK_TIMING.zipPauseEnd) /
          Math.max(0.01, PUZZLE_HOOK_TIMING.bagLiftEnd - PUZZLE_HOOK_TIMING.zipPauseEnd)
      );
      bx = lerp(bagRestX, bagLiftX, k);
      by = lerp(bagRestY, bagLiftY, k);
      bagAngleDeg = lerp(-2.0, 48, k);
      bagScale = lerp(1.0, 1.04, k);
      bagLiftNorm = k;
      slideToMouthNorm = Math.pow(k, 2) * 0.14;
    } else if (nowSec < PUZZLE_HOOK_TIMING.pourEnd) {
      bagVisible = true;
      sliderProgress = 1;
      openMouthFactor = 1;
      const k =
        (nowSec - PUZZLE_HOOK_TIMING.pourStart) /
        Math.max(0.01, PUZZLE_HOOK_TIMING.pourEnd - PUZZLE_HOOK_TIMING.pourStart);
      const tiltEase = Math.min(1, k * 1.42);
      const tilt = easeInOutCubic(tiltEase);
      bx = bagLiftX;
      by = bagLiftY;
      bagAngleDeg = lerp(48, 128, tilt);
      bagScale = 1.04;
      bagLiftNorm = 1;
      slideToMouthNorm = Math.min(1, 0.14 + easeInOutCubic(Math.min(1, k * 1.15)) * 0.86);
    } else if (nowSec < PUZZLE_HOOK_TIMING.bagExitEnd) {
      bagVisible = true;
      sliderProgress = 1;
      openMouthFactor = 0.72;
      const k = easeInOutCubic(
        (nowSec - PUZZLE_HOOK_TIMING.pourEnd) /
          Math.max(0.01, PUZZLE_HOOK_TIMING.bagExitEnd - PUZZLE_HOOK_TIMING.pourEnd)
      );
      bx = lerp(bagLiftX, bagExitX, k);
      by = lerp(bagLiftY, bagExitY, k);
      bagAngleDeg = lerp(128, 18, Math.min(1, k * 1.15));
      bagScale = lerp(1.04, 0.92, k);
      bagLiftNorm = 1 - k * 0.35;
    }

    const bagRad = (bagAngleDeg * Math.PI) / 180;
    const cosB = Math.cos(bagRad);
    const sinB = Math.sin(bagRad);
    // Outward unit normal of the open top zipper mouth in world space (points away from bag interior!)
    const mouthOutX = sinB;
    const mouthOutY = -cosB;

    // 1. Soft grounded drop shadow beneath transparent plastic bag on oak table
    if (bagVisible && bag) {
      const shOffX = 8 + bagLiftNorm * 32;
      const shOffY = 12 + bagLiftNorm * 44;
      const shAlpha = lerp(0.34, 0.24, bagLiftNorm);
      const shScale = 1.0 + bagLiftNorm * 0.16;

      ctx.save();
      ctx.translate(bx + shOffX, by + shOffY);
      ctx.rotate(bagRad * 0.85);
      ctx.scale(shScale, shScale * 1.02);
      const sr = Math.max(bagW, bagH) * 0.52;
      const sg = ctx.createRadialGradient(0, 0, sr * 0.24, 0, 0, sr);
      sg.addColorStop(0, `rgba(22, 12, 4, ${shAlpha.toFixed(3)})`);
      sg.addColorStop(0.58, `rgba(24, 13, 4, ${(shAlpha * 0.52).toFixed(3)})`);
      sg.addColorStop(1, 'rgba(24, 13, 4, 0)');
      ctx.fillStyle = sg;
      ctx.beginPath();
      ctx.ellipse(0, 0, bagW * 0.52, bagH * 0.50, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      // Layer A: Frosted clear rear polyethylene sheet
      ctx.save();
      ctx.translate(bx, by);
      ctx.rotate(bagRad);
      ctx.scale(bagScale, bagScale);
      ctx.drawImage(bag.backCanvas, -bagW * 0.5, -bagH * 0.5, bagW, bagH);
      ctx.restore();
    }

    // Separate pieces into INSIDE ziplock bag vs FREE (falling / bouncing / resting / sweeping)
    const insideBag: number[] = [];
    const freePieces: Array<{ idx: number; z: number; x: number; y: number; rot: number; scale: number }> = [];

    for (let i = 0; i < hookPhysics.length; i++) {
      const hp = hookPhysics[i];
      if (!sprites[i]) continue;

      if (nowSec < hp.releaseSec) {
        if (bagVisible) insideBag.push(i);
        continue;
      }

      if (nowSec < hp.sweepStart) {
        // Spawn straight at the open zipper mouth and arc outward along mouth normal so zero pieces cross sealed walls!
        const spawnX = bx + (hp.mouthX * cosB - hp.mouthY * sinB) * bagScale;
        const spawnY = by + (hp.mouthX * sinB + hp.mouthY * cosB) * bagScale;
        const dt = nowSec - hp.releaseSec;
        const landX = hp.restX - hp.slideDx;
        const landY = hp.restY - hp.slideDy;

        let x = hp.restX;
        let y = hp.restY;
        let z = 0;
        let rot = hp.restRot;

        if (dt < hp.fallDur) {
          const u = dt / hp.fallDur;
          const hEase = 1 - Math.pow(1 - u, 1.38);
          const ctrlX = spawnX + mouthOutX * 145 + (landX - spawnX) * 0.28;
          const ctrlY = spawnY + mouthOutY * 145 + (landY - spawnY) * 0.28;
          x = quadBezier(spawnX, ctrlX, landX, hEase);
          y = quadBezier(spawnY, ctrlY, landY, hEase);
          z = hp.z0 * (1 - u * u);
          rot = hp.bagRot + hp.spinTurns * u;
        } else if (dt < hp.fallDur + hp.bounceDur1) {
          const u = (dt - hp.fallDur) / hp.bounceDur1;
          x = lerp(landX, hp.restX - hp.slideDx * 0.25, u);
          y = lerp(landY, hp.restY - hp.slideDy * 0.25, u);
          z = 4 * hp.bounceH1 * u * (1 - u);
          rot = lerp(hp.bagRot + hp.spinTurns, hp.restRot, easeOutCubic(u * 0.85));
        } else if (dt < hp.fallDur + hp.bounceDur1 + hp.bounceDur2) {
          const u = (dt - hp.fallDur - hp.bounceDur1) / hp.bounceDur2;
          x = lerp(hp.restX - hp.slideDx * 0.25, hp.restX, u);
          y = lerp(hp.restY - hp.slideDy * 0.25, hp.restY, u);
          z = 4 * hp.bounceH2 * u * (1 - u);
          rot = hp.restRot;
        }

        const scale = 1.0 + z * 0.0033;
        freePieces.push({ idx: i, z, x, y, rot, scale });
      } else {
        // Fast curved magnetic wave sweep straight to exact left scrambled grid slot!
        const u = Math.min(1, (nowSec - hp.sweepStart) / Math.max(0.01, hp.sweepDur));
        const k = easeInOutCubic(u);
        const ctrlX = (hp.restX + hp.targetX) * 0.5;
        const ctrlY = Math.min(hp.restY, hp.targetY) - 42;
        const x = quadBezier(hp.restX, ctrlX, hp.targetX, k);
        const y = quadBezier(hp.restY, ctrlY, hp.targetY, k);
        const arcLift = Math.sin(k * Math.PI);
        const z = arcLift * 28;
        const rot = lerp(hp.restRot, 0, k);
        const scale = 1.0 + arcLift * 0.08;
        freePieces.push({ idx: i, z, x, y, rot, scale });
      }
    }

    // Layer B: All remaining pieces visibly packed inside & sliding out of the clear pouch!
    if (bagVisible && bag && insideBag.length > 0) {
      ctx.save();
      ctx.translate(bx, by);
      ctx.rotate(bagRad);
      ctx.scale(bagScale, bagScale);
      ctx.save();
      ctx.translate(-bagW * 0.5, -bagH * 0.5);
      bag.clipPathFn(ctx);
      ctx.clip();
      ctx.translate(bagW * 0.5, bagH * 0.5);

      for (let m = 0; m < insideBag.length; m++) {
        const idx = insideBag[m];
        const hp = hookPhysics[idx];
        const sp = sprites[idx];
        // As the bag tilts upside down, pieces smoothly funnel toward the open zipper mouth!
        const timeToRelease = hp.releaseSec - nowSec;
        const individualFunnel =
          slideToMouthNorm > 0.01
            ? Math.max(
                slideToMouthNorm * 0.35,
                Math.min(1, 1 - Math.max(0, timeToRelease) / 1.35)
              )
            : 0;
        const px = lerp(hp.localX, hp.mouthX, individualFunnel * 0.65);
        const py = lerp(hp.localY, hp.mouthY + 12, individualFunnel * 0.85);
        const pRot = hp.bagRot + individualFunnel * 24;

        ctx.save();
        ctx.translate(px, py);
        ctx.rotate((pRot * Math.PI) / 180);
        ctx.drawImage(sp.canvas, -sp.originX, -sp.originY, sp.boxW, sp.boxH);
        ctx.restore();
      }
      ctx.restore();
      ctx.restore();
    }

    // Layer C: Crystal-clear crinkled front plastic film + glossy softbox sheen + animated slider track
    if (bagVisible && bag) {
      ctx.save();
      ctx.translate(bx, by);
      ctx.rotate(bagRad);
      ctx.scale(bagScale, bagScale);
      ctx.drawImage(bag.frontCanvas, -bagW * 0.5, -bagH * 0.5, bagW, bagH);
      ctx.save();
      ctx.translate(-bagW * 0.5, -bagH * 0.5);
      drawPlasticBagZipper(ctx, bag, sliderProgress, openMouthFactor);
      ctx.restore();
      ctx.restore();
    }

    // Layer D: Free falling, bouncing, resting & sweeping pieces sorted by height z (higher = drawn on top)
    freePieces.sort((a, b) => a.z - b.z);
    for (let m = 0; m < freePieces.length; m++) {
      const fp = freePieces[m];
      const sp = sprites[fp.idx];
      const shadowOffX = 2.2 + fp.z * 0.20;
      const shadowOffY = 2.7 + fp.z * 0.24;
      const shadowAlpha = Math.max(0.14, 0.34 - fp.z * 0.0018);

      // Soft diffused 3200K airborne grounded shadow
      if (fp.z > 2) {
        const rx = sp.boxW * 0.44 * fp.scale;
        const ry = sp.boxH * 0.40 * fp.scale;
        ctx.save();
        ctx.translate(fp.x + shadowOffX, fp.y + shadowOffY);
        ctx.rotate((fp.rot * Math.PI) / 180);
        ctx.scale(1, ry / Math.max(1, rx));
        const g = ctx.createRadialGradient(0, 0, rx * 0.15, 0, 0, rx);
        g.addColorStop(0, `rgba(28, 15, 5, ${shadowAlpha.toFixed(3)})`);
        g.addColorStop(0.65, `rgba(28, 15, 5, ${(shadowAlpha * 0.45).toFixed(3)})`);
        g.addColorStop(1, 'rgba(28, 15, 5, 0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(0, 0, rx, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      ctx.save();
      ctx.translate(fp.x, fp.y - fp.z * 0.35);
      ctx.rotate((fp.rot * Math.PI) / 180);
      ctx.scale(fp.scale, fp.scale);
      ctx.drawImage(sp.canvas, -sp.originX, -sp.originY, sp.boxW, sp.boxH);
      ctx.restore();
    }
  }, [
    hookActive,
    nowSec,
    bagReadyVersion,
    sourceReadyVersion,
    hookPhysics,
    canvasW,
    canvasH,
    bagW,
    bagH,
    orientation,
  ]);

  // --- Classic Pixel Hand Cursor, In-Place Flip Piece & Optional Camera Tracking ---
  let activePieceState: {
    x: number;
    y: number;
    scale: number;
    rotateYDeg: number;
    rotateZDeg: number;
    lift: number;
  } | null = null;

  const entryStartX =
    orientation === 'vertical' ? canvasW * 0.56 : frameOuter.x + frameOuter.width * 0.42;
  const entryStartY = orientation === 'vertical' ? canvasH * 0.62 : canvasH * 0.66;

  let cursorX = entryStartX;
  let cursorY = entryStartY;
  let cursorPress = 0;
  let cursorClickRing = 0;
  let cursorLift = 0.45;
  let cursorOpacity = 1;

  // Steady camera by default (zero zoom/tracking unless user explicitly enables Zoom: On)
  let camZoom = 1.0;
  let camFocusX = canvasW * 0.5;
  let camFocusY = canvasH * 0.5;

  const t = durationInFrames > 1 ? frame / (durationInFrames - 1) : 0;
  const idleBreathe = cameraTracking ? 1.003 + Math.sin(t * Math.PI) * 0.004 : 1.0;

  if (!isStarted && pieces.length > 0) {
    const firstSlot = pickOrder[0] ?? 0;
    const fp = pieces[firstSlot];
    const targetX = pileRect.x + fp.cx + fp.col * effectiveGap;
    const targetY = pileRect.y + fp.cy + fp.row * effectiveGap;
    // Stay hidden during the bowl pour & frame assembly hook; enter smoothly right as frame seals!
    if (nowSec < PUZZLE_HOOK_TIMING.cursorLeadInStart) {
      cursorOpacity = 0;
      cursorX = entryStartX;
      cursorY = entryStartY;
    } else {
      const p = easeOutCubic(
        (nowSec - PUZZLE_HOOK_TIMING.cursorLeadInStart) /
          Math.max(0.01, PUZZLE_HOOK_TIMING.solveStartSec - PUZZLE_HOOK_TIMING.cursorLeadInStart)
      );
      cursorX = lerp(entryStartX, targetX + 18, p);
      cursorY = lerp(entryStartY, targetY + 20, p);
      cursorLift = 0.42;
      cursorPress = 0;
      cursorOpacity = Math.min(1, p * 1.45);
    }
  } else if (activeMove && activeTargetPiece && activeDestPiece) {
    const startX = pileRect.x + activeTargetPiece.cx + activeTargetPiece.col * effectiveGap;
    const startY = pileRect.y + activeTargetPiece.cy + activeTargetPiece.row * effectiveGap;
    const endX = frameInner.x + activeDestPiece.cx;
    const endY = frameInner.y + activeDestPiece.cy;

    const fromX = prevDestPiece ? frameInner.x + prevDestPiece.cx + 12 : startX + 18;
    const fromY = prevDestPiece ? frameInner.y + prevDestPiece.cy + 14 : startY + 20;

    // Rest cursor slightly to the bottom-right while piece sits flipped in place so number stays 100% readable!
    const restX = startX + activeDestPiece.cellW * 0.62 + 8;
    const restY = startY + activeDestPiece.cellH * 0.46 + 6;
    const maxTrackZoom = orientation === 'vertical' ? 1.42 : 1.54;
    const zoomThisPiece = cameraTracking && (moveIndex < 3 || activeMove.tier === 'final');

    if (nowSec < activeMove.clickStartSec) {
      // 1. Calm glide across wood tabletop to target left piece
      const k = easeInOutCubic(
        (nowSec - activeMove.startSec) / Math.max(0.001, activeMove.clickStartSec - activeMove.startSec)
      );
      const ctrlX = (fromX + startX) * 0.5 + 12;
      const ctrlY = Math.min(fromY, startY) - 22;
      cursorX = quadBezier(fromX, ctrlX, startX, k);
      cursorY = quadBezier(fromY, ctrlY, startY, k);
      cursorLift = lerp(0.45, 0.25, k);
      cursorPress = 0;
      cursorClickRing = 0;

      if (zoomThisPiece) {
        camZoom = lerp(1.0, maxTrackZoom, k);
        camFocusX = lerp(canvasW * 0.5, startX, k);
        camFocusY = lerp(canvasH * 0.5, startY, k);
      }
    } else if (nowSec < activeMove.clickEndSec) {
      // 2. Click! Pixel finger presses down cleanly + subtle ripple + sfx_click!
      const k =
        (nowSec - activeMove.clickStartSec) / Math.max(0.001, activeMove.clickEndSec - activeMove.clickStartSec);
      cursorX = startX;
      cursorY = startY;
      cursorPress = Math.sin(k * Math.PI);
      cursorClickRing = k;
      cursorLift = lerp(0.25, 0.0, Math.sin(k * Math.PI));

      if (zoomThisPiece) {
        camZoom = maxTrackZoom;
        camFocusX = startX;
        camFocusY = startY;
      }
    } else if (nowSec < activeMove.flipBackEndSec) {
      // 3. Piece FLIPS IN PLACE (zero upward lift, stays at exact startX/startY, scale = 1.0!)
      const k = easeInOutCubic(
        (nowSec - activeMove.clickEndSec) / Math.max(0.001, activeMove.flipBackEndSec - activeMove.clickEndSec)
      );
      activePieceState = {
        x: startX,
        y: startY,
        scale: 1.0,
        rotateYDeg: lerp(0, 180, k),
        rotateZDeg: 0,
        lift: 0.04,
      };
      cursorX = lerp(startX, restX, k);
      cursorY = lerp(startY, restY, k);
      cursorPress = 0;
      cursorLift = lerp(0.18, 0.36, k);

      if (zoomThisPiece) {
        camZoom = maxTrackZoom;
        camFocusX = startX;
        camFocusY = startY;
      }
    } else if (nowSec < activeMove.holdEndSec) {
      // 4. Crisp calm hold in place showing matte white circular-numbered back!
      activePieceState = {
        x: startX,
        y: startY,
        scale: 1.0,
        rotateYDeg: 180,
        rotateZDeg: 0,
        lift: 0.04,
      };
      cursorX = restX;
      cursorY = restY;
      cursorPress = 0;
      cursorLift = 0.36;

      if (zoomThisPiece) {
        camZoom = maxTrackZoom;
        camFocusX = startX;
        camFocusY = startY;
      }
    } else if (nowSec < activeMove.flipFrontEndSec) {
      // 5. Piece AUTOMATICALLY flips back upright (180° -> 0°) right in place!
      const k = easeInOutCubic(
        (nowSec - activeMove.holdEndSec) / Math.max(0.001, activeMove.flipFrontEndSec - activeMove.holdEndSec)
      );
      activePieceState = {
        x: startX,
        y: startY,
        scale: 1.0,
        rotateYDeg: lerp(180, 0, k),
        rotateZDeg: 0,
        lift: 0.04,
      };
      cursorX = lerp(restX, startX, k);
      cursorY = lerp(restY, startY, k);
      cursorPress = 0;
      cursorLift = lerp(0.36, 0.22, k);

      if (zoomThisPiece) {
        camZoom = lerp(maxTrackZoom, 1.0, easeInOutCubic(k));
        camFocusX = lerp(startX, canvasW * 0.5, k);
        camFocusY = lerp(startY, canvasH * 0.5, k);
      }
    } else if (nowSec < activeMove.pickEndSec) {
      // 6. Gentle pick press + sfx_pop
      const k =
        (nowSec - activeMove.flipFrontEndSec) / Math.max(0.001, activeMove.pickEndSec - activeMove.flipFrontEndSec);
      const pressCurve = easeOutCubic(Math.min(1, k * 1.4));
      activePieceState = {
        x: startX,
        y: startY,
        scale: lerp(1.0, 1.06, pressCurve),
        rotateYDeg: 0,
        rotateZDeg: 0,
        lift: lerp(0.04, 0.22, pressCurve),
      };
      cursorX = startX;
      cursorY = startY;
      cursorPress = pressCurve * 0.92;
      cursorClickRing = k < 0.7 ? k / 0.7 : 0;
      cursorLift = lerp(0.22, 0.06, pressCurve);
    } else if (nowSec < activeMove.carryEndSec) {
      // 7. Smooth calm glide carrying piece gently to its exact right-frame slot (no collision!)
      const k = easeInOutCubic(
        (nowSec - activeMove.pickEndSec) / Math.max(0.001, activeMove.carryEndSec - activeMove.pickEndSec)
      );
      const ctrlX = (startX + endX) * 0.5;
      const ctrlY = Math.min(startY, endY) - 34;
      const cx = quadBezier(startX, ctrlX, endX, k);
      const cy = quadBezier(startY, ctrlY, endY, k);
      const arcLift = Math.sin(k * Math.PI);
      activePieceState = {
        x: cx,
        y: cy,
        scale: 1.06 + arcLift * 0.07,
        rotateYDeg: 0,
        rotateZDeg: arcLift * -1.2,
        lift: 0.22 + arcLift * 0.24,
      };
      cursorX = cx;
      cursorY = cy;
      cursorPress = 0.88;
      cursorLift = 0.14 + arcLift * 0.18;
    } else {
      // 8. Soft placement flush into exact slot + sfx_lock!
      const k = easeOutCubic(
        (nowSec - activeMove.carryEndSec) / Math.max(0.001, activeMove.endSec - activeMove.carryEndSec)
      );
      const settling = k < 0.45;
      if (settling) {
        const sk = k / 0.45;
        activePieceState = {
          x: endX,
          y: endY,
          scale: lerp(1.06, 1.0, sk),
          rotateYDeg: 0,
          rotateZDeg: 0,
          lift: lerp(0.22, 0.0, sk),
        };
      }
      cursorX = endX + Math.max(0, k - 0.35) * 14;
      cursorY = endY + Math.max(0, k - 0.35) * 16;
      cursorPress = lerp(0.88, 0.0, Math.min(1, k * 1.4));
      cursorLift = lerp(0.12, 0.45, k);
    }
  } else if (moveIndex < pieces.length && prevDestPiece) {
    // Natural brief breathing pause between pieces: cursor hovers calmly over the last placed piece
    cursorX = frameInner.x + prevDestPiece.cx + 12;
    cursorY = frameInner.y + prevDestPiece.cy + 14;
    cursorPress = 0;
    cursorLift = 0.45;
  } else {
    // Final beauty hold once 100% of the puzzle is complete — cursor rests softly off the frame!
    const lastEnd = moves.length > 0 ? moves[moves.length - 1].endSec : schedule.leadInSec;
    const outK = easeOutCubic(Math.min(1, Math.max(0, (nowSec - lastEnd) / 0.85)));
    const fromX = prevDestPiece ? frameInner.x + prevDestPiece.cx + 14 : frameOuter.x + frameOuter.width * 0.5;
    const fromY = prevDestPiece ? frameInner.y + prevDestPiece.cy + 16 : frameOuter.y + frameOuter.height * 0.5;
    cursorX = lerp(fromX, frameOuter.x + frameOuter.width - 24, outK);
    cursorY = lerp(fromY, frameOuter.y + frameOuter.height + 16, outK);
    cursorPress = 0;
    cursorLift = 0.45;
    cursorOpacity = Math.max(0, 1 - outK);
  }

  // Safely clamp camera translation so oak tabletop ALWAYS fills 100% of the viewport with zero black edges!
  const effectiveZoom = camZoom * idleBreathe;
  const rawTx = canvasW * 0.5 - camFocusX * effectiveZoom;
  const rawTy = canvasH * 0.5 - camFocusY * effectiveZoom;
  const minTx = canvasW - canvasW * effectiveZoom;
  const minTy = canvasH - canvasH * effectiveZoom;
  const camTx = Math.max(minTx, Math.min(0, rawTx));
  const camTy = Math.max(minTy, Math.min(0, rawTy));

  const gentleLightPulse = 0.94 + Math.sin(t * Math.PI * 2) * 0.05;
  const fw = frameOuter.width;
  const fh = frameOuter.height;
  const cursorScale = orientation === 'vertical' ? 0.92 : 0.96;

  // --- RIGHT-SIDE FRAME ASSEMBLY PROGRESS (Exact sequence: Kraft UP -> Right UP -> Left UP -> Bottom UP -> Top DOWN) ---
  const segEase = (start: number, end: number) => {
    if (nowSec <= start) return 0;
    if (nowSec >= end) return 1;
    return easeOutCubic((nowSec - start) / Math.max(0.001, end - start));
  };
  const kraftK = segEase(PUZZLE_HOOK_TIMING.kraftStart, PUZZLE_HOOK_TIMING.kraftEnd);
  const rightRailK = segEase(PUZZLE_HOOK_TIMING.rightRailStart, PUZZLE_HOOK_TIMING.rightRailEnd);
  const leftRailK = segEase(PUZZLE_HOOK_TIMING.leftRailStart, PUZZLE_HOOK_TIMING.leftRailEnd);
  const bottomRailK = segEase(PUZZLE_HOOK_TIMING.bottomRailStart, PUZZLE_HOOK_TIMING.bottomRailEnd);
  const topRailK = segEase(PUZZLE_HOOK_TIMING.topRailStart, PUZZLE_HOOK_TIMING.topRailEnd);

  const slideBottomDist = canvasH - frameOuter.y + 80;
  const slideTopDist = frameOuter.y + border + 80;

  // --- ENDING CENTER-FRAME OUTRO: Completed frame smoothly glides to DEAD CENTER of the oak table! ---
  const lastMoveEnd = moves.length > 0 ? moves[moves.length - 1].endSec : schedule.leadInSec;
  const outroStart = lastMoveEnd + PUZZLE_HOOK_TIMING.outroPauseSec;
  const outroK =
    nowSec <= outroStart
      ? 0
      : easeInOutCubic(Math.min(1, (nowSec - outroStart) / PUZZLE_HOOK_TIMING.outroGlideSec));
  const frameCenterX = frameOuter.x + fw * 0.5;
  const frameCenterY = frameOuter.y + fh * 0.5;
  const outroShiftX = lerp(0, canvasW * 0.5 - frameCenterX, outroK);
  const outroShiftY = lerp(0, canvasH * 0.5 - frameCenterY, outroK);
  const outroScale = lerp(1.0, orientation === 'vertical' ? 1.07 : 1.08, outroK);
  const frameShadowAlpha =
    (rightRailK + leftRailK + bottomRailK + topRailK) * 0.25 * (0.86 + outroK * 0.14);
  const miterHighlightOpacity = topRailK;

  return (
    <AbsoluteFill
      style={{
        backgroundColor: '#6f4b2b',
        overflow: 'hidden',
        fontFamily: jakartaFamily,
      }}
    >
      <div
        style={{
          position: 'relative',
          width: canvasW,
          height: canvasH,
          transformOrigin: '0 0',
          transform: `translate3d(${camTx.toFixed(2)}px, ${camTy.toFixed(2)}px, 0) scale(${effectiveZoom.toFixed(4)})`,
          filter: lightPreset.cameraFilter,
        }}
      >
        {/* 1. User's Exact Warm Oak Wood Tabletop Background */}
        <Img
          src={woodBgSrc}
          style={{
            position: 'absolute',
            inset: 0,
            width: '100%',
            height: '100%',
            objectFit: 'cover',
            objectPosition: 'center center',
          }}
        />

        <div
          style={{
            position: 'absolute',
            inset: 0,
            background:
              'radial-gradient(ellipse 98% 90% at 50% 10%, rgba(255,232,194,0.14) 0%, rgba(255,222,174,0.03) 56%, rgba(38,20,6,0.16) 100%)',
            pointerEvents: 'none',
          }}
        />

        {/* 2. LEFT SIDE: Separated 300-Piece (15x20) Scrambled Puzzle Grid (visible once hook sweep finishes!) */}
        <div
          style={{
            position: 'absolute',
            left: pileRect.x,
            top: pileRect.y,
            width: pileRect.width,
            height: pileRect.height,
            opacity: hookActive ? 0 : 1,
          }}
        >
          <canvas
            ref={leftCanvasRef}
            width={Math.round(pileRect.width * PILE_DPR)}
            height={Math.round(pileRect.height * PILE_DPR)}
            style={{
              display: 'block',
              width: '100%',
              height: '100%',
              overflow: 'visible',
            }}
          />
        </div>

        {/* 2B. INTRO HOOK CANVAS: Transparent Slider Ziplock Bag + 300 Gravity-Pouring & Sweeping Pieces */}
        {hookActive && (
          <canvas
            ref={hookCanvasRef}
            width={Math.round(canvasW * 2)}
            height={Math.round(canvasH * 2)}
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

        {/* 3. RIGHT SIDE: Realistic Mitered Oak Frame (Assembles in sequence, then glides to DEAD CENTER on completion!) */}
        <div
          style={{
            position: 'absolute',
            left: frameOuter.x,
            top: frameOuter.y,
            width: fw,
            height: fh,
            transformOrigin: 'center center',
            transform: `translate3d(${outroShiftX.toFixed(2)}px, ${outroShiftY.toFixed(2)}px, 0) scale(${outroScale.toFixed(4)})`,
          }}
        >
          <div
            style={{
              position: 'absolute',
              inset: 0,
              borderRadius: 2,
              opacity: frameShadowAlpha,
              boxShadow:
                outroK > 0.01
                  ? `${(10 + outroK * 6).toFixed(1)}px ${(14 + outroK * 10).toFixed(1)}px ${(30 + outroK * 18).toFixed(1)}px ${lightPreset.shadowColor}, 3px 6px 16px rgba(34, 18, 6, 0.28)`
                  : `10px 14px 30px ${lightPreset.shadowColor}, 3px 5px 12px rgba(34, 18, 6, 0.24), 0 1px 3px rgba(28, 14, 4, 0.18)`,
              pointerEvents: 'none',
            }}
          />

          {/* Step 1: Empty Numbered Kraft Cardboard Interior slides UP from bottom */}
          <div
            style={{
              position: 'absolute',
              left: border,
              top: border,
              width: frameInner.width,
              height: frameInner.height,
              overflow: 'hidden',
              backgroundColor: '#c8a782',
              opacity: kraftK > 0.005 ? 1 : 0,
              transform: `translate3d(0, ${((1 - kraftK) * slideBottomDist).toFixed(2)}px, 0)`,
              boxShadow: kraftK < 1 ? '6px 10px 22px rgba(32, 16, 5, 0.34)' : 'none',
            }}
          >
            <canvas
              ref={gridCanvasRef}
              width={Math.round(frameInner.width * GRID_DPR)}
              height={Math.round(frameInner.height * GRID_DPR)}
              style={{ display: 'block', width: '100%', height: '100%' }}
            />

            <canvas
              ref={rightPlacedCanvasRef}
              width={Math.round(frameInner.width * PILE_DPR)}
              height={Math.round(frameInner.height * PILE_DPR)}
              style={{ position: 'absolute', inset: 0, display: 'block', width: '100%', height: '100%' }}
            />

            <div
              style={{
                position: 'absolute',
                inset: 0,
                opacity: Math.min(1, (rightRailK + leftRailK + bottomRailK + topRailK) * 0.25),
                boxShadow:
                  'inset 6px 8px 16px rgba(42, 24, 9, 0.30), inset 2px 2px 5px rgba(36, 18, 6, 0.22), inset -2px -3px 10px rgba(44, 24, 9, 0.14)',
                pointerEvents: 'none',
              }}
            />
          </div>

          {/* Step 5: TOP oak border slides DOWN from top & seals the mitered frame */}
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
            <Img src={oakRailHSrc} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
            <div
              style={{
                position: 'absolute',
                inset: 0,
                background:
                  'linear-gradient(180deg, rgba(255,240,214,0.18) 0%, rgba(255,236,204,0.03) 34%, rgba(62,36,14,0.06) 80%, rgba(44,24,8,0.22) 100%)',
              }}
            />
          </div>

          {/* Step 3: LEFT oak border slides UP from bottom */}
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
            <Img src={oakRailVSrc} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
            <div
              style={{
                position: 'absolute',
                inset: 0,
                background:
                  'linear-gradient(90deg, rgba(255,238,210,0.14) 0%, rgba(255,232,198,0.02) 38%, rgba(56,30,10,0.08) 84%, rgba(36,18,6,0.26) 100%)',
              }}
            />
          </div>

          {/* Step 2: RIGHT oak border slides UP from bottom */}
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
              src={oakRailVSrc}
              style={{ width: '100%', height: '100%', objectFit: 'cover', transform: 'scaleX(-1)' }}
            />
            <div
              style={{
                position: 'absolute',
                inset: 0,
                background:
                  'linear-gradient(90deg, rgba(46,24,8,0.24) 0%, rgba(62,34,12,0.08) 32%, rgba(56,30,10,0.14) 84%, rgba(32,16,4,0.28) 100%)',
              }}
            />
          </div>

          {/* Step 4: BOTTOM oak border slides UP from bottom */}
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
              src={oakRailHSrc}
              style={{ width: '100%', height: '100%', objectFit: 'cover', transform: 'scaleY(-1)' }}
            />
            <div
              style={{
                position: 'absolute',
                inset: 0,
                background:
                  'linear-gradient(180deg, rgba(255,228,186,0.08) 0%, rgba(52,28,10,0.12) 32%, rgba(54,28,10,0.18) 80%, rgba(30,14,4,0.34) 100%)',
              }}
            />
          </div>

          <svg
            width={fw}
            height={fh}
            viewBox={`0 0 ${fw} ${fh}`}
            style={{ position: 'absolute', inset: 0, pointerEvents: 'none', opacity: miterHighlightOpacity }}
          >
            <rect x={0.5} y={0.5} width={fw - 1} height={fh - 1} fill="none" stroke="rgba(48, 28, 12, 0.28)" strokeWidth={1} />
            <path d={`M 1 ${fh - 1} L 1 1 L ${fw - 1} 1`} fill="none" stroke="rgba(255, 242, 218, 0.36)" strokeWidth={1} />
            <rect x={border - 0.5} y={border - 0.5} width={frameInner.width + 1} height={frameInner.height + 1} fill="none" stroke="rgba(44, 24, 8, 0.36)" strokeWidth={1} />
            <line x1={0} y1={0} x2={border} y2={border} stroke="rgba(48, 28, 12, 0.32)" strokeWidth={0.9} />
            <line x1={fw} y1={0} x2={fw - border} y2={border} stroke="rgba(48, 28, 12, 0.34)" strokeWidth={0.9} />
            <line x1={0} y1={fh} x2={border} y2={fh - border} stroke="rgba(48, 28, 12, 0.34)" strokeWidth={0.9} />
            <line x1={fw} y1={fh} x2={fw - border} y2={fh - border} stroke="rgba(36, 18, 6, 0.38)" strokeWidth={0.95} />
          </svg>
        </div>

        {/* 4A. ACTIVE PUZZLE PIECE (zIndex: 65): Flips cleanly IN PLACE with white circle back! */}
        {activePieceState && activeDestPiece && (
          <ActiveFlipPiece
            sourceCanvas={sourceCanvasRef.current}
            piece={activeDestPiece}
            boardW={frameInner.width}
            boardH={frameInner.height}
            x={activePieceState.x}
            y={activePieceState.y}
            scale={activePieceState.scale}
            rotateYDeg={activePieceState.rotateYDeg}
            rotateZDeg={activePieceState.rotateZDeg}
            lift={activePieceState.lift}
            pieceNumber={activeDestPiece.index}
            grainPatternUrl={filmGrainUrl}
          />
        )}

        {/* 4B. CLASSIC PIXEL HAND CURSOR (zIndex: 80): Clicks, presses finger, rests, carries gently! */}
        {showPointerHand && (
          <PixelHandCursor
            x={cursorX}
            y={cursorY}
            press={cursorPress}
            clickRing={cursorClickRing}
            lift={cursorLift}
            scale={cursorScale}
            opacity={cursorOpacity}
          />
        )}

        {/* 5. Broad Diffused Overhead 3000K-3500K Honey-Golden ASMR Studio Lighting */}
        <div
          style={{
            position: 'absolute',
            inset: 0,
            background: `radial-gradient(ellipse 108% 92% at 50% 6%, ${lightPreset.upperKeyGlow} 0%, rgba(255,228,186,0.03) 58%, rgba(255,220,170,0) 88%)`,
            opacity: gentleLightPulse,
            pointerEvents: 'none',
          }}
        />
        <div
          style={{
            position: 'absolute',
            inset: 0,
            backgroundColor: lightPreset.diffusedTint,
            mixBlendMode: 'soft-light',
            pointerEvents: 'none',
          }}
        />
        <div
          style={{
            position: 'absolute',
            inset: 0,
            boxShadow: `inset 0 0 110px rgba(30, 16, 6, ${lightPreset.vignetteOpacity})`,
            pointerEvents: 'none',
          }}
        />
        {filmGrainUrl && (
          <div
            style={{
              position: 'absolute',
              inset: 0,
              backgroundImage: `url(${filmGrainUrl})`,
              backgroundRepeat: 'repeat',
              opacity: 0.22,
              mixBlendMode: 'overlay',
              pointerEvents: 'none',
            }}
          />
        )}
      </div>

      {/* ROOT AUDIO LAYER (Outside Camera Transform): Uploaded Piano BGM + Windowed Crisp SFX */}
      {bgmPurposeSrc && safeMusicVol > 0 && (
        <Audio
          src={bgmPurposeSrc}
          loop
          volume={bgmVolumeAtFrame}
        />
      )}
      {visibleAudioCues.map((cue) => (
        <Sequence
          key={cue.key}
          from={cue.from}
          durationInFrames={cue.dur}
          layout="none"
        >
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

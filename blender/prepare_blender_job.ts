import { execFile } from 'child_process';
import fs from 'fs';
import path from 'path';
import { promisify } from 'util';
import sharp from 'sharp';
import {
  RUBIK_ASSETS,
  RUBIK_COLORS,
  type RubikColorKey,
  type RubikMosaicConfig,
} from '../data/rubikMosaicTypes.ts';

const execFileAsync = promisify(execFile);

const RUBIK_BGM_DEFAULT =
  '/assets/aistudio/__Melodic_Lofi_Chill__Music_For_Videos__-_Alone_by_Alex_Productions____67abcecf.mp3';
const FALLBACK_BGM_DEFAULT = '/assets/puzzle/bgm_purpose.mp3';

interface CloudJobFile {
  jobId: string;
  title?: string;
  bgmUrl?: string;
  imageRepoPath?: string;
  config: RubikMosaicConfig;
}

export type BlenderMode = 'still' | 'test5s' | 'full';
export type BlenderAspect = '9:16' | '16:9';

function parseArgs(argv: string[]): Record<string, string> {
  const out: Record<string, string> = {};
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a.startsWith('--')) {
      const k = a.slice(2);
      const next = argv[i + 1];
      if (next !== undefined && !next.startsWith('--')) {
        out[k] = next;
        i++;
      } else {
        out[k] = 'true';
      }
    }
  }
  return out;
}

function seededRand(seed: number): () => number {
  let s = Math.imul(seed | 0, 1664525) + 1013904223;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) | 0;
    return ((s >>> 0) & 0xfffffff) / 0x10000000;
  };
}

function safeResolveUnder(baseDir: string, rel: string): string | null {
  const clean = rel.split('?')[0].replace(/^\/+/, '');
  if (!clean || clean.includes('..') || /^(https?:|data:|blob:)/i.test(clean)) return null;
  const resolved = path.resolve(baseDir, clean);
  if (!resolved.startsWith(path.resolve(baseDir) + path.sep)) return null;
  return resolved;
}

function nearestRubikHex(
  r: number,
  g: number,
  b: number,
  palette: RubikColorKey[]
): { key: RubikColorKey; rgb: [number, number, number]; hex: string } {
  let best = palette[0];
  let bestDist = Infinity;
  for (const key of palette) {
    const c = RUBIK_COLORS[key];
    // Weighted perceptual distance so skin tones & vivid jerseys match accurately
    const dr = r - c.rgb[0];
    const dg = g - c.rgb[1];
    const db = b - c.rgb[2];
    const dist = 2.0 * dr * dr + 4.0 * dg * dg + 3.0 * db * db;
    if (dist < bestDist) {
      bestDist = dist;
      best = key;
    }
  }
  return { key: best, rgb: RUBIK_COLORS[best].rgb, hex: RUBIK_COLORS[best].hex };
}

async function quantizeImageWithSharp(
  imgPath: string,
  cols: number,
  rows: number,
  cubeDim: number,
  cfg: RubikMosaicConfig
): Promise<string[][]> {
  const totalW = cols * cubeDim;
  const totalH = rows * cubeDim;
  const zoom = Math.max(1.0, Math.min(1.6, Number(cfg.imageZoom) || 1.0));
  const contrast = Math.max(0.75, Math.min(1.65, Number(cfg.contrast) || 1.14));

  const meta = await sharp(imgPath).metadata();
  const srcW = meta.width || totalW;
  const srcH = meta.height || totalH;

  // Match square/mosaic center crop with zoom
  const targetRatio = totalW / totalH;
  const srcRatio = srcW / srcH;
  let cropW = srcW;
  let cropH = srcH;
  if (srcRatio > targetRatio) {
    cropW = Math.round(srcH * targetRatio);
  } else {
    cropH = Math.round(srcW / targetRatio);
  }
  cropW = Math.max(1, Math.round(cropW / zoom));
  cropH = Math.max(1, Math.round(cropH / zoom));
  const left = Math.max(0, Math.round((srcW - cropW) / 2));
  const top = Math.max(0, Math.round((srcH - cropH) / 2));

  const raw = await sharp(imgPath)
    .extract({ left, top, width: cropW, height: cropH })
    .resize(totalW, totalH, { fit: 'fill', kernel: 'lanczos3' })
    .linear(contrast, -(128 * contrast - 128))
    .removeAlpha()
    .raw()
    .toBuffer();

  const palette: RubikColorKey[] =
    cfg.darkMapping === 'black'
      ? ['W', 'Y', 'R', 'O', 'B', 'G', 'K']
      : ['W', 'Y', 'R', 'O', 'B', 'G'];

  const buf = new Float32Array(totalW * totalH * 3);
  for (let i = 0; i < buf.length; i++) buf[i] = raw[i];

  const useDither = cfg.quantizeMode === 'dither';
  const gridHex: string[] = new Array(totalW * totalH);

  for (let y = 0; y < totalH; y++) {
    for (let x = 0; x < totalW; x++) {
      const idx = (y * totalW + x) * 3;
      const r = Math.max(0, Math.min(255, buf[idx]));
      const g = Math.max(0, Math.min(255, buf[idx + 1]));
      const b = Math.max(0, Math.min(255, buf[idx + 2]));
      const matched = nearestRubikHex(r, g, b, palette);
      gridHex[y * totalW + x] = matched.hex;

      if (useDither) {
        const er = r - matched.rgb[0];
        const eg = g - matched.rgb[1];
        const eb = b - matched.rgb[2];
        const push = (nx: number, ny: number, w: number) => {
          if (nx < 0 || nx >= totalW || ny < 0 || ny >= totalH) return;
          const ni = (ny * totalW + nx) * 3;
          buf[ni] += er * w;
          buf[ni + 1] += eg * w;
          buf[ni + 2] += eb * w;
        };
        push(x + 1, y, 7 / 16);
        push(x - 1, y + 1, 3 / 16);
        push(x, y + 1, 5 / 16);
        push(x + 1, y + 1, 1 / 16);
      }
    }
  }

  // Pack per cube (row-major: r * cols + c), stickers row-major inside each cube
  const cubeStickers: string[][] = [];
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const list: string[] = [];
      for (let sy = 0; sy < cubeDim; sy++) {
        for (let sx = 0; sx < cubeDim; sx++) {
          const py = r * cubeDim + sy;
          const px = c * cubeDim + sx;
          list.push(gridHex[py * totalW + px]);
        }
      }
      cubeStickers.push(list);
    }
  }
  return cubeStickers;
}

async function generateShortsOutroOverlayPng(
  outPath: string,
  width: number,
  height: number
): Promise<void> {
  // Bold dark charcoal + vivid red text tailored for the crisp white 9:16 Shorts squint-illusion backdrop!
  const topFontSize = Math.round(width * 0.088);
  const bottomFontSize = Math.round(width * 0.095);

  const svg = `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">
  <g font-family="DejaVu Sans, Liberation Sans, Arial, Helvetica, sans-serif" font-weight="900" text-anchor="middle" letter-spacing="3">
    <text x="${width / 2}" y="${Math.round(height * 0.068)}" font-size="${topFontSize}" fill="#14161A">CLOSE YOUR</text>
    <text x="${width / 2}" y="${Math.round(height * 0.962)}" font-size="${bottomFontSize}" fill="#14161A">EYES <tspan fill="#FF2436">90%</tspan></text>
  </g>
</svg>`;

  await sharp(Buffer.from(svg)).png().toFile(outPath);
}

async function generateShortsRefPhotoTexturePng(
  outPath: string,
  imgPath: string,
  cols: number,
  rows: number,
  zoomRaw: number
): Promise<void> {
  // Exact same center crop & aspect ratio as the mosaic frame inner area (for real 3D photo print in Blender!)
  const zoom = Math.max(1.0, Math.min(1.6, Number(zoomRaw) || 1.0));
  const meta = await sharp(imgPath).metadata();
  const srcW = meta.width || 800;
  const srcH = meta.height || 800;
  const targetRatio = cols / rows;
  const srcRatio = srcW / srcH;
  let cropW = srcW;
  let cropH = srcH;
  if (srcRatio > targetRatio) {
    cropW = Math.round(srcH * targetRatio);
  } else {
    cropH = Math.round(srcW / targetRatio);
  }
  cropW = Math.max(1, Math.round(cropW / zoom));
  cropH = Math.max(1, Math.round(cropH / zoom));
  const left = Math.max(0, Math.round((srcW - cropW) / 2));
  const top = Math.max(0, Math.round((srcH - cropH) / 2));

  const outW = 1024;
  const outH = Math.max(256, Math.round(outW / targetRatio));
  await sharp(imgPath)
    .extract({ left, top, width: cropW, height: cropH })
    .resize(outW, outH, { fit: 'fill', kernel: 'lanczos3' })
    .png()
    .toFile(outPath);
}

function buildSpiralRingOrder(cols: number, rows: number): number[] {
  // Exact clockwise outer border ring -> inner ring -> center cube(s) LAST!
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

function buildSolveOrder(cols: number, rows: number, seed: number, isLong = false): number[] {
  if (!isLong) {
    return buildSpiralRingOrder(cols, rows);
  }
  // 16:9 Long POV keeps bottom-to-top snake artist order untouched
  const order: number[] = [];
  for (let r = rows - 1; r >= 0; r--) {
    const rev = (rows - 1 - r) % 2 === 1;
    for (let i = 0; i < cols; i++) {
      const c = rev ? cols - 1 - i : i;
      order.push(r * cols + c);
    }
  }
  void seed;
  return order;
}

function resolvePublicFile(relRaw: string): string | null {
  const pubRoot = path.resolve(process.cwd(), 'public');
  const full = safeResolveUnder(pubRoot, relRaw);
  if (!full || !fs.existsSync(full)) return null;
  return path.relative(process.cwd(), full).replace(/\\/g, '/');
}

function resolveExistingAsset(assetPath: string | null | undefined): string | null {
  if (!assetPath) return null;
  if (path.isAbsolute(assetPath)) {
    return fs.existsSync(assetPath) ? assetPath : null;
  }
  const full = safeResolveUnder(process.cwd(), assetPath);
  return full && fs.existsSync(full) ? full : null;
}

async function buildSyncedAudio(opts: {
  scenePath: string;
  outPath: string;
}): Promise<void> {
  const scene = JSON.parse(fs.readFileSync(opts.scenePath, 'utf8')) as {
    totalDurationSec: number;
    musicVolume: number;
    bgmPath: string | null;
    sfxClickPath: string | null;
    sfxLockPath: string | null;
    cubes: Array<{ landSec: number; dropLandSec?: number }>;
  };

  const dur = Math.max(2, Number(scene.totalDurationSec) || 10);
  const vol = Math.max(0, Math.min(1, Number(scene.musicVolume) || 0.28));
  const bgmDisk = resolveExistingAsset(scene.bgmPath);

  // If BGM missing, generate clean silent stereo track as safe fallback
  if (!bgmDisk) {
    await execFileAsync('ffmpeg', [
      '-y', '-hide_banner', '-loglevel', 'error',
      '-f', 'lavfi', '-i', 'anullsrc=r=48000:cl=stereo',
      '-t', dur.toFixed(3),
      '-c:a', 'aac', '-b:a', '192k',
      opts.outPath,
    ]);
    return;
  }

  // Mix looped BGM + subtle fade-in/out
  const fadeStart = Math.max(0, dur - 2.0);
  const inputs: string[] = ['-stream_loop', '-1', '-i', bgmDisk];
  const filters: string[] = [
    `[0:a]atrim=0:${dur.toFixed(3)},asetpts=PTS-STARTPTS,volume=${(vol * 1.15).toFixed(3)},afade=t=in:st=0:d=0.6,afade=t=out:st=${fadeStart.toFixed(3)}:d=2.0[bgm]`,
  ];

  // Combine sampled drop clatter SFX (from hook) + placement click/lock SFX (up to 48 total)
  const rawTimes: number[] = [];
  for (const c of scene.cubes) {
    if (typeof c.dropLandSec === 'number' && c.dropLandSec >= 0 && c.dropLandSec < dur - 0.5) {
      rawTimes.push(c.dropLandSec);
    }
    if (c.landSec >= 0 && c.landSec < dur - 0.5) {
      rawTimes.push(c.landSec);
    }
  }
  rawTimes.sort((a, b) => a - b);

  const sfxSrc = resolveExistingAsset(scene.sfxLockPath) || resolveExistingAsset(scene.sfxClickPath);

  if (sfxSrc && rawTimes.length > 0) {
    const step = Math.max(1, Math.ceil(rawTimes.length / 48));
    const sampled = rawTimes.filter((_, i) => i % step === 0).slice(0, 48);
    inputs.push('-i', sfxSrc);
    const sfxLabels: string[] = [];
    for (let i = 0; i < sampled.length; i++) {
      const delayMs = Math.max(0, Math.round(sampled[i] * 1000));
      const lbl = `s${i}`;
      filters.push(`[1:a]asetpts=PTS-STARTPTS,volume=0.38,adelay=${delayMs}|${delayMs}[${lbl}]`);
      sfxLabels.push(`[${lbl}]`);
    }
    filters.push(`${sfxLabels.join('')}amix=inputs=${sfxLabels.length}:normalize=0:dropout_transition=0[sfx]`);
    filters.push(`[bgm][sfx]amix=inputs=2:duration=first:normalize=0:dropout_transition=0,alimiter=limit=0.95[out]`);
  } else {
    filters.push(`[bgm]alimiter=limit=0.95[out]`);
  }

  await execFileAsync('ffmpeg', [
    '-y', '-hide_banner', '-loglevel', 'error',
    ...inputs,
    '-filter_complex', filters.join(';'),
    '-map', '[out]',
    '-t', dur.toFixed(3),
    '-ar', '48000',
    '-ac', '2',
    '-c:a', 'aac',
    '-b:a', '192k',
    opts.outPath,
  ]);
}

async function main(): Promise<void> {
  const args = parseArgs(process.argv.slice(2));
  const mode = args.mode || 'prepare';

  if (mode === 'audio') {
    if (!args.scene || !args.out) throw new Error('Missing --scene or --out');
    await buildSyncedAudio({ scenePath: args.scene, outPath: args.out });
    console.log(`[BlenderPrep] Synced audio written -> ${args.out}`);
    return;
  }

  const configPath = args.config;
  const blenderMode = (args['blender-mode'] || 'still') as BlenderMode;
  const aspect: BlenderAspect = args.aspect === '16:9' ? '16:9' : '9:16';
  const isLong = aspect === '16:9';
  const outDir = path.resolve(process.cwd(), args.out || 'blender_out');
  if (!configPath) throw new Error('Missing --config');

  const absCfg = path.resolve(process.cwd(), configPath);
  if (!fs.existsSync(absCfg)) throw new Error(`Job config not found: ${configPath}`);
  const job = JSON.parse(fs.readFileSync(absCfg, 'utf8')) as CloudJobFile;
  const cfg = job.config;

  fs.mkdirSync(outDir, { recursive: true });

  // Resolve source image path
  let imgDiskPath: string | null = null;
  if (job.imageRepoPath) {
    imgDiskPath = safeResolveUnder(process.cwd(), job.imageRepoPath);
  }
  if (!imgDiskPath && cfg.imageUrl) {
    const relImg = resolvePublicFile(cfg.imageUrl);
    imgDiskPath = relImg ? path.resolve(process.cwd(), relImg) : null;
  }
  if (!imgDiskPath || !fs.existsSync(imgDiskPath)) {
    throw new Error(`Source image not found for Blender job: ${job.imageRepoPath || cfg.imageUrl}`);
  }

  const cols = Math.max(2, Math.min(14, Math.round(Number(cfg.cols) || 10)));
  const rows = Math.max(2, Math.min(14, Math.round(Number(cfg.rows) || 10)));
  const cubeDim = Number(cfg.cubeDim) === 3 ? 3 : 6;
  const isTest = blenderMode === 'test5s';
  const isStill = blenderMode === 'still';

  // Crisp dimensions tuned for fast GitHub Actions CPU Cycles rendering
  const width = isLong ? (isTest ? 960 : 1280) : isTest ? 540 : 720;
  const height = isLong ? (isTest ? 540 : 720) : isTest ? 960 : 1280;
  const fps = 24;
  const samples = isStill ? 44 : isTest ? 16 : 20;

  const cubeStickers = await quantizeImageWithSharp(imgDiskPath, cols, rows, cubeDim, cfg);
  const rand = seededRand(Number(cfg.scrambleSeed) || 583917);
  const solveOrder = buildSolveOrder(cols, rows, Number(cfg.scrambleSeed) || 583917, isLong);
  const nCubes = cols * rows;

  // Real chunky 3D Rubik's cube proportions (razor-sharp seamless speedcube look on Shorts!)
  const cubeSize = 0.91;
  const cubeGap = isLong ? 0.009 : 0.007;
  const cubeHeight = 0.86;
  const pitch = cubeSize + cubeGap;
  const boardW = cols * pitch + cubeGap;
  const boardH = rows * pitch + cubeGap;
  const frameThick = isLong ? 0.54 : 0.44;
  const frameH = Number((cubeHeight + (isLong ? 0.08 : 0.14)).toFixed(3));

  // Timing schedule
  let dropStartSec = 0;
  let dropEndSec = 0;
  let gatherStartSec = 0;
  let gatherEndSec = 0;
  let introEndSec: number;
  let solveDurationSec: number;
  let outroPullbackSec: number;
  let outroHoldSec: number;

  if (isLong) {
    if (isTest) {
      // Fast 6.0s Long POV demo showing: Hook drop -> Gather Left -> Male Hand places cubes -> Frame centers!
      dropStartSec = 0.08;
      dropEndSec = 1.35;
      gatherStartSec = 1.55;
      gatherEndSec = 2.45;
      introEndSec = 2.55;
      solveDurationSec = 1.85;
      outroPullbackSec = 0.65;
      outroHoldSec = 0.95;
    } else {
      // Full Long 16:9 POV video: dramatic drop hook -> gather left -> real male hands assemble -> center + FULL 10s hold!
      dropStartSec = 0.15;
      dropEndSec = 2.8;
      gatherStartSec = 3.2;
      gatherEndSec = 5.1;
      introEndSec = 5.35;
      // Snappy yet realistic human hand placement pacing (capped for cloud render speed)
      const perCube = Math.max(0.45, Math.min(1.15, 78 / Math.max(1, nCubes)));
      solveDurationSec = Math.max(24, Math.min(115, nCubes * perCube));
      outroPullbackSec = 2.2;
      outroHoldSec = 10.0; // User explicitly requested 10s steady centered end hold!
    }
  } else {
    if (isTest) {
      // Snappy 5.6s Shorts test showing center-emerge spiral ring -> final center cube 3D solve -> lock!
      introEndSec = 0.15;
      solveDurationSec = 3.9;
      outroPullbackSec = 0.25;
      outroHoldSec = 1.3;
    } else {
      // Viral ~28s Shorts total: center-emerge spiral -> 2.15s dramatic hero cube solve in dead center -> reveal hold!
      introEndSec = 0.25;
      solveDurationSec = 22.2;
      outroPullbackSec = 0.35;
      outroHoldSec = 5.2;
    }
  }

  const solveEndSec = introEndSec + solveDurationSec;
  const outroStartSec = solveEndSec + outroPullbackSec;
  const totalDurationSec = Number((outroStartSec + outroHoldSec).toFixed(2));
  const totalFrames = isStill ? 1 : Math.max(fps * 2, Math.round(totalDurationSec * fps));

  // For 16:9 Long POV: while assembling, frame sits slightly right (+boardOffsetX), left pile sits cleanly on left!
  const frameWorkOffsetX = isLong ? Number((boardW * 0.36 + 1.05).toFixed(3)) : 0;
  const pileCenterX = isLong ? Number(-(boardW * 0.48 + 1.45).toFixed(3)) : 0;
  const pileCols = Math.max(3, Math.ceil(Math.sqrt(nCubes * 0.72)));
  const pilePitch = cubeSize * 1.12;
  const maxPerLayer = Math.max(1, Math.ceil(nCubes / 2));

  // In test5s Long mode, animate a clean subset of cubes via the hero hand while the rest fill naturally
  // so you immediately see the real male hand pick up, carry, and seat multiple cubes cleanly in 6s!
  const handPickLimit = isLong && isTest ? Math.min(4, nCubes) : nCubes;
  const flightDur = isLong
    ? isTest
      ? 0.48
      : Math.max(0.42, Math.min(0.88, (solveDurationSec / Math.max(1, nCubes)) * 1.05))
    : isTest
      ? 0.34
      : Math.max(0.45, Math.min(0.75, (solveDurationSec / Math.max(1, nCubes)) * 2.4));

  // Precompute clean non-overlapping 3D sweeping helix/ribbon hook slots for Long 16:9
  const hookCols = Math.max(4, Math.ceil(Math.sqrt(nCubes * 1.9)));
  const hookRows = Math.max(1, Math.ceil(nCubes / hookCols));
  const hookSpacingX = cubeSize * 1.56;
  const hookSpacingY = cubeSize * 1.62;

  const cubes = solveOrder.map((slotIndex, orderIdx) => {
    const r = Math.floor(slotIndex / cols);
    const c = slotIndex % cols;

    if (isLong) {
      // Phase 1: Cinematic non-overlapping 3D Wave Ribbon Cascade (zero random collisions!)
      const hCol = orderIdx % hookCols;
      const hRow = Math.floor(orderIdx / hookCols);
      const u = hookCols > 1 ? hCol / (hookCols - 1) - 0.5 : 0; // -0.5..0.5
      const v = hookRows > 1 ? hRow / (hookRows - 1) - 0.5 : 0; // -0.5..0.5
      const spanX = (hookCols - 1) * hookSpacingX;
      const spanY = (hookRows - 1) * hookSpacingY;
      // Graceful curved ribbon sweep across the marble frame with clear depth separation
      const dropX = Number((u * spanX - 0.45 + Math.sin(v * 2.4) * 0.42).toFixed(3));
      const dropY = Number((v * spanY * 0.92 + Math.sin(u * Math.PI * 1.4) * 0.65).toFixed(3));
      // Dramatic elevated wave crest (keeps hero cubes crisp, floating & catching studio rim lights!)
      const waveCrest = Math.cos(u * Math.PI * 1.05) * 1.45 + Math.sin((u + v) * Math.PI * 1.3) * 0.85;
      const dropZ = Number((2.35 + (v + 0.5) * 1.45 + Math.max(-0.5, waveCrest)).toFixed(3));
      // Dynamic showcase angles so every cube exposes 3 multi-color 6x6 crystal faces to camera
      const dropRotX = Number((0.48 + Math.sin(u * 4.2 + hRow) * 0.34).toFixed(3));
      const dropRotY = Number((-0.44 + Math.cos(v * 3.8 + hCol) * 0.36).toFixed(3));
      const dropRotZ = Number((0.35 + u * 0.9 + (rand() - 0.5) * 0.28).toFixed(3));

      // Ripple wave landing timing left-to-right for crisp commercial snap + SFX clatter
      const dropSpan = Math.max(0.25, dropEndSec - dropStartSec - 0.56);
      const waveFrac = Math.max(0, Math.min(1, (u + 0.5) * 0.72 + (v + 0.5) * 0.28));
      const dropDelay = Number((dropStartSec + waveFrac * dropSpan).toFixed(3));
      const dropDur = isTest ? 0.42 : 0.62;
      const dropLandSec = Number(Math.min(dropEndSec, dropDelay + dropDur).toFixed(3));

      // Phase 2: Curved magnetic sweep into a razor-neat stacked Rubik's supply arsenal on the left
      const layer = Math.floor((nCubes - 1 - orderIdx) / maxPerLayer);
      const idxInLayer = (nCubes - 1 - orderIdx) % maxPerLayer;
      const pr = Math.floor(idxInLayer / pileCols);
      const pc = idxInLayer % pileCols;
      const pRows = Math.ceil(maxPerLayer / pileCols);
      const pileX = Number((pileCenterX + (pc - (pileCols - 1) / 2) * pilePitch + (rand() - 0.5) * 0.08).toFixed(3));
      const pileY = Number((((pRows - 1) / 2 - pr) * pilePitch * 1.04 + (rand() - 0.5) * 0.08).toFixed(3));
      const pileZ = Number((0.05 + cubeHeight / 2 + layer * (cubeHeight + 0.025)).toFixed(3));
      const pileRotZ = Number(((rand() - 0.5) * 0.22).toFixed(3));

      const gSpan = Math.max(0.15, gatherEndSec - gatherStartSec - 0.45);
      const gStart = Number((gatherStartSec + (orderIdx / Math.max(1, nCubes)) * gSpan * 0.65).toFixed(3));
      const gEnd = Number(Math.min(gatherEndSec, gStart + (isTest ? 0.45 : 0.72)).toFixed(3));

      // Phase 3: Hand picks cube sequentially from left pile and seats it flush inside the frame!
      const isHeroHandPick = isLong && (!isTest || orderIdx >= nCubes - handPickLimit);
      let startSec: number;
      let landSec: number;
      if (isLong && isTest && isHeroHandPick) {
        const hi = orderIdx - (nCubes - handPickLimit);
        const hStep = (solveDurationSec * 0.62) / Math.max(1, handPickLimit);
        startSec = Number((introEndSec + solveDurationSec * 0.35 + hi * hStep).toFixed(3));
        landSec = Number(Math.min(solveEndSec, startSec + hStep * 0.85).toFixed(3));
      } else if (isLong && isTest) {
        const bFrac = orderIdx / Math.max(1, nCubes - handPickLimit);
        startSec = Number((introEndSec + bFrac * solveDurationSec * 0.24).toFixed(3));
        landSec = Number(Math.min(introEndSec + solveDurationSec * 0.34, startSec + 0.22).toFixed(3));
      } else {
        const slotDur = solveDurationSec / Math.max(1, nCubes);
        startSec = Number((introEndSec + orderIdx * slotDur).toFixed(3));
        landSec = Number(Math.min(solveEndSec, startSec + slotDur * 0.88).toFixed(3));
      }

      return {
        slotIndex,
        orderIdx,
        r,
        c,
        stickers: cubeStickers[slotIndex],
        startSec,
        landSec,
        scatterX: dropX,
        scatterY: dropY,
        scatterRotZ: dropRotZ,
        dropZ,
        dropRotX,
        dropRotY,
        dropStartSec: dropDelay,
        dropLandSec,
        gatherStartSec: gStart,
        gatherEndSec: gEnd,
        pileX,
        pileY,
        pileZ,
        pileRotZ,
        isHandPick: isHeroHandPick,
        sideVariant: slotIndex % 4,
      };
    }

    // Shorts (9:16) — exact center-emerge spiral-in Outer->Inner + final center cube 3D solve & lock!
    const isFinalCube = orderIdx === nCubes - 1;
    const finalHeroDur = isTest ? 1.05 : 2.15;
    const spiralSpan = Math.max(0.5, solveDurationSec - finalHeroDur);
    let startSec: number;
    let landSec: number;
    if (isFinalCube) {
      startSec = Number((introEndSec + spiralSpan - 0.08).toFixed(3));
      landSec = Number(solveEndSec.toFixed(3));
    } else {
      const denom = Math.max(1, nCubes - 2);
      const frac = nCubes > 2 ? orderIdx / denom : 0;
      const cubeFlight = isTest ? 0.30 : 0.48;
      startSec = Number((introEndSec + frac * Math.max(0.15, spiralSpan - cubeFlight * 0.72)).toFixed(3));
      landSec = Number(Math.min(introEndSec + spiralSpan, startSec + cubeFlight).toFixed(3));
    }
    const angle = (orderIdx / Math.max(1, nCubes)) * Math.PI * 2;
    const dist = Math.max(boardW, boardH) * 0.82;
    const scatterX = Number((Math.cos(angle) * dist).toFixed(3));
    const scatterY = Number((Math.sin(angle) * dist).toFixed(3));
    const scatterRotZ = Number(((rand() - 0.5) * 0.42).toFixed(3));

    return {
      slotIndex,
      orderIdx,
      r,
      c,
      stickers: cubeStickers[slotIndex],
      startSec,
      landSec,
      scatterX,
      scatterY,
      scatterRotZ,
      isHandPick: false,
      isFinalHero: isFinalCube,
      sideVariant: slotIndex % 4,
    };
  });

  // Resolve real textures & audio paths (repo-relative for job portability)
  const marbleBgPath = resolvePublicFile(RUBIK_ASSETS.marbleBg);
  const woodBgPath = resolvePublicFile(RUBIK_ASSETS.woodBgVertical) || resolvePublicFile(RUBIK_ASSETS.woodBgLandscape);
  const oakRailPath = resolvePublicFile(RUBIK_ASSETS.oakRailH);
  const kraftBoardPath = resolvePublicFile(RUBIK_ASSETS.kraftBoard);
  const bgmPath =
    (job.bgmUrl ? resolvePublicFile(job.bgmUrl) : null) ||
    resolvePublicFile(RUBIK_BGM_DEFAULT) ||
    resolvePublicFile(FALLBACK_BGM_DEFAULT);
  const sfxClickPath = resolvePublicFile(RUBIK_ASSETS.sfxClick);
  const sfxLockPath = resolvePublicFile(RUBIK_ASSETS.sfxLock);

  let outroOverlayRel: string | null = null;
  let refPhotoTexRel: string | null = null;
  if (!isLong) {
    const outroOverlayPath = path.join(outDir, 'outro_overlay.png');
    await generateShortsOutroOverlayPng(outroOverlayPath, width, height);
    outroOverlayRel = path.relative(process.cwd(), outroOverlayPath).replace(/\\/g, '/');

    const refPhotoPath = path.join(outDir, 'ref_photo_crop.png');
    await generateShortsRefPhotoTexturePng(
      refPhotoPath,
      imgDiskPath,
      cols,
      rows,
      Number(cfg.imageZoom) || 1.0
    );
    refPhotoTexRel = path.relative(process.cwd(), refPhotoPath).replace(/\\/g, '/');
  }

  const sceneData = {
    jobId: job.jobId,
    title: job.title || (isLong ? `Rubik 3D Long ${cols}x${rows}` : `Rubik 3D Shorts ${cols}x${rows}`),
    blenderMode,
    aspect,
    enableHands: isLong,
    enableOutroOverlay: !isLong,
    shortsWhiteBg: !isLong,
    width,
    height,
    fps,
    samples,
    totalFrames,
    totalDurationSec,
    dropStartSec,
    dropEndSec,
    gatherStartSec,
    gatherEndSec,
    introEndSec,
    solveEndSec,
    outroStartSec,
    outroHoldSec,
    cols,
    rows,
    cubeDim,
    cubeSize,
    cubeGap,
    cubeHeight,
    frameThick,
    frameH,
    frameWorkOffsetX,
    pileCenterX,
    theme: cfg.theme || 'black-marble',
    lighting: cfg.lighting || 'warm-studio',
    musicVolume: Number(cfg.musicVolume ?? 0.25),
    marbleBgPath,
    woodBgPath,
    oakRailPath,
    kraftBoardPath,
    bgmPath,
    sfxClickPath,
    sfxLockPath,
    outroOverlayPath: outroOverlayRel,
    refPhotoTexPath: refPhotoTexRel,
    cubes,
  };

  const scenePath = path.join(outDir, 'blender_scene.json');
  fs.writeFileSync(scenePath, JSON.stringify(sceneData), 'utf8');

  console.log(
    JSON.stringify({
      scenePath,
      outroOverlayPath: outroOverlayRel,
      refPhotoTexPath: refPhotoTexRel,
      blenderMode,
      aspect,
      enableOutroOverlay: !isLong,
      shortsWhiteBg: !isLong,
      width,
      height,
      fps,
      samples,
      totalFrames,
      totalDurationSec,
      cols,
      rows,
      cubeDim,
    })
  );
}

main()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error('[BlenderPrep] FAILED:', err instanceof Error ? err.message : err);
    process.exit(1);
  });

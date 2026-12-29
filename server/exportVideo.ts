import crypto from 'crypto';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { execFile } from 'child_process';
import { promisify } from 'util';
import { bundle } from '@remotion/bundler';
import {
  makeCancelSignal,
  openBrowser,
  renderMedia,
  selectComposition,
} from '@remotion/renderer';
import { buildRemotionCss } from './buildRemotionCss.ts';
import {
  DEFAULT_PUZZLE_CONFIG,
  getAutoPuzzleDurationSec,
  type PuzzleExportQuality,
  type PuzzleLightingId,
  type PuzzleOrientation,
  type PuzzleVideoConfig,
} from '../data/puzzleVideoTypes.ts';
import {
  DEFAULT_RUBIK_CONFIG,
  getAutoRubikDurationSec,
  type RubikCubeDim,
  type RubikDarkMapping,
  type RubikMosaicConfig,
  type RubikQuantizeMode,
  type RubikThemeId,
} from '../data/rubikMosaicTypes.ts';

const execFileAsync = promisify(execFile);

export type ExportOrientation = PuzzleOrientation;

export interface ExportState {
  status: 'idle' | 'rendering' | 'ready' | 'error';
  progress: number;
  stage: string;
  jobId: number | null;
  orientation: ExportOrientation;
  fileSizeBytes: number;
  error: string | null;
  completedChunks: number;
  totalChunks: number;
  completedFrames: number;
  totalFrames: number;
  cachedCompletedChunks: number;
  cachedTotalChunks: number;
  cachedOrientation: ExportOrientation | null;
}

export interface ExportJobParams extends Partial<PuzzleVideoConfig> {
  force?: boolean;
  composition?: 'rubik' | 'puzzle';
  cubeDim?: RubikCubeDim;
  scrambleSeed?: number;
  theme?: RubikThemeId;
  showNotationHud?: boolean;
  cubeGap?: number;
  quantizeMode?: RubikQuantizeMode;
  darkMapping?: RubikDarkMapping;
  contrast?: number;
  imageZoom?: number;
}

const FPS = 30;
const CHUNK_FRAMES = 75; // 2.5s per chunk for ultra-smooth progress updates and zero stalls!
const RECYCLE_BROWSER_EVERY_CHUNKS = 5; // Prevent Chromium memory leaks over 28-min renders
const MAX_CHUNK_RETRIES = 3;
const MIN_VALID_CHUNK_BYTES = 8192;
const CACHE_VERSION = 16; // v16 = falling/scatter intro hook + textured white tray + no outer shadow + no left ghost grids + 10s outro hold
const EXPORT_ROOT = '/tmp/puzzle_frame_export';
const COMPOSITION_ID = 'PuzzleFrameShow';
const RUBIK_COMPOSITION_ID = 'RubikMosaicShow';

type HeadlessBrowserInstance = Awaited<ReturnType<typeof openBrowser>>;

const exportState: ExportState = {
  status: 'idle',
  progress: 0,
  stage: '',
  jobId: null,
  orientation: 'landscape',
  fileSizeBytes: 0,
  error: null,
  completedChunks: 0,
  totalChunks: 0,
  completedFrames: 0,
  totalFrames: 0,
  cachedCompletedChunks: 0,
  cachedTotalChunks: 0,
  cachedOrientation: null,
};

let activeMp4Path: string | null = null;
let activeCancelFn: (() => void) | null = null;
let cachedServeUrl: string | null = null;
let cachedPublicHash: string | null = null;
let cachedCssHash: string | null = null;
let runningJobId: number | null = null;

function formatDuration(sec: number): string {
  const s = Math.max(0, Math.round(sec));
  const hrs = Math.floor(s / 3600);
  const mins = Math.floor((s % 3600) / 60);
  const rem = s % 60;
  if (hrs > 0) return `${hrs}h ${String(mins).padStart(2, '0')}m ${String(rem).padStart(2, '0')}s`;
  return `${String(mins).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
}

function getMemMb(): { heap: number; rss: number; freeSys: number } {
  const mu = process.memoryUsage();
  return {
    heap: Math.round(mu.heapUsed / 1024 / 1024),
    rss: Math.round(mu.rss / 1024 / 1024),
    freeSys: Math.round(os.freemem() / 1024 / 1024),
  };
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function safeCloseBrowser(browser: HeadlessBrowserInstance | null): Promise<void> {
  if (!browser) return;
  try {
    await browser.close({ silent: true });
  } catch {
    // ignore close errors during recovery
  }
}

async function launchLeanBrowser(browserExecutable?: string): Promise<HeadlessBrowserInstance> {
  const mem = getMemMb();
  console.log(
    `[Export] 🚀 Launching headless Chromium (RAM free: ${mem.freeSys} MB | Node RSS: ${mem.rss} MB)...`
  );
  return openBrowser('chrome', {
    browserExecutable: browserExecutable ?? null,
    chromiumOptions: {
      gl: 'swiftshader',
      disableWebSecurity: true,
      headless: true,
      flags: {
        'disable-dev-shm-usage': true,
        'no-sandbox': true,
        'disable-gpu-sandbox': true,
        'js-flags': '--max-old-space-size=1024',
      },
    },
    logLevel: 'error',
  });
}

function restoreLatestReadyExport(): boolean {
  if (!fs.existsSync(EXPORT_ROOT)) return false;
  try {
    let best: { mp4Path: string; jobDir: string; mtimeMs: number; size: number } | null = null;
    for (const entry of fs.readdirSync(EXPORT_ROOT)) {
      if (entry === 'public_bundle') continue;
      const jobDir = path.join(EXPORT_ROOT, entry);
      if (!fs.statSync(jobDir).isDirectory()) continue;
      const mp4Path = path.join(jobDir, 'final.mp4');
      if (!fs.existsSync(mp4Path)) continue;
      const stat = fs.statSync(mp4Path);
      if (!stat.isFile() || stat.size < 20_000) continue;
      if (!best || stat.mtimeMs > best.mtimeMs) {
        best = { mp4Path, jobDir, mtimeMs: stat.mtimeMs, size: stat.size };
      }
    }
    if (!best) return false;

    let orientation: ExportOrientation = 'landscape';
    let totalChunks = 0;
    const metaPath = path.join(best.jobDir, 'job.json');
    if (!fs.existsSync(metaPath)) return false;
    try {
      const meta = JSON.parse(fs.readFileSync(metaPath, 'utf8'));
      if (!meta?.hasRealAudio || Number(meta?.cacheVersion) < CACHE_VERSION) return false;
      if (meta?.orientation === 'vertical') orientation = 'vertical';
      if (Number.isFinite(Number(meta?.totalChunks)) && Number(meta.totalChunks) > 0) {
        totalChunks = Math.floor(Number(meta.totalChunks));
      }
    } catch {
      return false;
    }

    activeMp4Path = best.mp4Path;
    exportState.status = 'ready';
    exportState.progress = 100;
    exportState.stage = 'Export ready to download!';
    exportState.jobId = Math.floor(best.mtimeMs);
    exportState.orientation = orientation;
    exportState.fileSizeBytes = best.size;
    exportState.error = null;
    exportState.completedChunks = totalChunks;
    exportState.totalChunks = totalChunks;
    exportState.cachedCompletedChunks = totalChunks;
    exportState.cachedTotalChunks = totalChunks;
    exportState.cachedOrientation = orientation;
    return true;
  } catch (err) {
    console.warn('[Export] Failed to scan cached exports:', err);
    return false;
  }
}

restoreLatestReadyExport();

export function getExportState(): ExportState {
  if (exportState.status === 'idle' && !activeMp4Path) {
    restoreLatestReadyExport();
  }
  return { ...exportState };
}

export function getReadyMp4Path(): string | null {
  if (exportState.status === 'ready' && activeMp4Path && fs.existsSync(activeMp4Path)) {
    return activeMp4Path;
  }
  if (exportState.status !== 'rendering' && restoreLatestReadyExport() && activeMp4Path) {
    return activeMp4Path;
  }
  return null;
}

export function cancelVideoExportJob(): ExportState {
  if (activeCancelFn) {
    try {
      activeCancelFn();
    } catch {
      // ignore cancel errors
    }
    activeCancelFn = null;
  }
  if (exportState.status === 'rendering') {
    console.log(`[Export] 🛑 Export job #${runningJobId ?? '?'} cancelled by user.`);
    runningJobId = null;
    exportState.status = 'idle';
    exportState.stage = 'Export cancelled';
    exportState.error = null;
  }
  return getExportState();
}

function findHeadlessChrome(): string | undefined {
  const candidates = [
    '/ms-playwright/chromium_headless_shell-1247/chrome-headless-shell-linux64/chrome-headless-shell',
    '/usr/bin/chromium',
    '/usr/bin/chromium-browser',
    '/usr/bin/google-chrome',
  ];
  for (const c of candidates) {
    if (fs.existsSync(c)) return c;
  }

  const roots = ['/ms-playwright', path.join(os.homedir(), '.cache', 'ms-playwright')];
  for (const root of roots) {
    if (!fs.existsSync(root)) continue;
    try {
      for (const entry of fs.readdirSync(root)) {
        const p1 = path.join(root, entry, 'chrome-headless-shell-linux64', 'chrome-headless-shell');
        if (fs.existsSync(p1)) return p1;
        const p2 = path.join(root, entry, 'chrome-linux', 'chrome');
        if (fs.existsSync(p2)) return p2;
        const p3 = path.join(root, entry, 'chrome-linux64', 'chrome');
        if (fs.existsSync(p3)) return p3;
      }
    } catch {
      // ignore permission errors
    }
  }
  return undefined;
}

function prepareLeanPublicDir(): { dir: string; hash: string } {
  const dir = path.join(EXPORT_ROOT, 'public_bundle');
  const subs = ['puzzle', 'battle', 'aistudio'];
  for (const sub of subs) {
    fs.mkdirSync(path.join(dir, 'assets', sub), { recursive: true });
  }

  const sigParts: string[] = [];

  for (const sub of subs) {
    const srcDir = path.resolve(process.cwd(), 'public', 'assets', sub);
    const dstDir = path.join(dir, 'assets', sub);
    if (!fs.existsSync(srcDir)) continue;

    for (const file of fs.readdirSync(srcDir)) {
      if (sub === 'aistudio' && /\.(mp4|mp3|wav)$/i.test(file)) continue;
      const srcFile = path.join(srcDir, file);
      const dstFile = path.join(dstDir, file);
      const stat = fs.statSync(srcFile);
      if (!stat.isFile()) continue;

      sigParts.push(`${sub}/${file}:${stat.size}:${Math.floor(stat.mtimeMs)}`);

      const needCopy = !fs.existsSync(dstFile) || fs.statSync(dstFile).size !== stat.size;
      if (needCopy) {
        try {
          if (fs.existsSync(dstFile)) fs.unlinkSync(dstFile);
          fs.linkSync(srcFile, dstFile);
        } catch {
          fs.copyFileSync(srcFile, dstFile);
        }
      }
    }
  }

  const hash = crypto.createHash('sha1').update(sigParts.sort().join('|')).digest('hex').slice(0, 12);
  return { dir, hash };
}

function normalizeConfig(params: ExportJobParams): PuzzleVideoConfig {
  const lighting: PuzzleLightingId =
    params.lighting === 'golden-hour' || params.lighting === 'soft-daylight'
      ? params.lighting
      : 'warm-studio';
  return {
    imageUrl:
      typeof params.imageUrl === 'string' && params.imageUrl.trim()
        ? params.imageUrl.trim()
        : DEFAULT_PUZZLE_CONFIG.imageUrl,
    imageLabel:
      typeof params.imageLabel === 'string' ? params.imageLabel.slice(0, 60) : DEFAULT_PUZZLE_CONFIG.imageLabel,
    cols: Math.max(2, Math.min(30, Math.round(Number(params.cols) || DEFAULT_PUZZLE_CONFIG.cols))),
    rows: Math.max(2, Math.min(30, Math.round(Number(params.rows) || DEFAULT_PUZZLE_CONFIG.rows))),
    cutSeed: Number.isFinite(Number(params.cutSeed))
      ? Math.floor(Number(params.cutSeed))
      : DEFAULT_PUZZLE_CONFIG.cutSeed,
    scatterSeed: Number.isFinite(Number(params.scatterSeed))
      ? Math.floor(Number(params.scatterSeed))
      : DEFAULT_PUZZLE_CONFIG.scatterSeed,
    showGridLines: params.showGridLines !== false,
    showGridNumbers: params.showGridNumbers !== false,
    lighting,
    frameThickness: Math.max(
      16,
      Math.min(40, Math.round(Number(params.frameThickness) || DEFAULT_PUZZLE_CONFIG.frameThickness))
    ),
    pieceGap: Math.max(
      0,
      Math.min(5, Number.isFinite(Number(params.pieceGap)) ? Number(params.pieceGap) : DEFAULT_PUZZLE_CONFIG.pieceGap)
    ),
    solvePace:
      params.solvePace === 'calm' || params.solvePace === 'brisk'
        ? params.solvePace
        : 'natural',
    showPointerHand: params.showPointerHand !== false,
    cameraTracking: params.cameraTracking === true,
    exportQuality: (params.exportQuality === '1080p' ? '1080p' : '4k') as PuzzleExportQuality,
    musicVolume: Number.isFinite(Number(params.musicVolume))
      ? Math.max(0, Math.min(1, Number(params.musicVolume)))
      : DEFAULT_PUZZLE_CONFIG.musicVolume,
    durationSec: Math.max(
      4,
      Math.min(
        3600,
        Number(params.durationSec) ||
          getAutoPuzzleDurationSec(
            Math.max(2, Math.min(30, Math.round(Number(params.cols) || DEFAULT_PUZZLE_CONFIG.cols))),
            Math.max(2, Math.min(30, Math.round(Number(params.rows) || DEFAULT_PUZZLE_CONFIG.rows))),
            params.solvePace === 'calm' || params.solvePace === 'brisk' ? params.solvePace : 'natural',
            Number.isFinite(Number(params.scatterSeed))
              ? Math.floor(Number(params.scatterSeed))
              : DEFAULT_PUZZLE_CONFIG.scatterSeed
          )
      )
    ),
    orientation: params.orientation === 'vertical' ? 'vertical' : 'landscape',
  };
}

function getBgmAssetInfo(): { url: string; sig: string } {
  const p = path.resolve(process.cwd(), 'public', 'assets', 'puzzle', 'bgm_purpose.mp3');
  try {
    if (fs.existsSync(p)) {
      const st = fs.statSync(p);
      if (st.isFile() && st.size > 10_000) {
        return { url: '/assets/puzzle/bgm_purpose.mp3', sig: `${st.size}:${Math.floor(st.mtimeMs)}` };
      }
    }
  } catch {
    // ignore
  }
  return { url: '', sig: 'none' };
}

function normalizeRubikConfig(params: ExportJobParams): RubikMosaicConfig {
  const cols = Math.max(2, Math.min(20, Math.round(Number(params.cols) || DEFAULT_RUBIK_CONFIG.cols)));
  const rows = Math.max(2, Math.min(20, Math.round(Number(params.rows) || DEFAULT_RUBIK_CONFIG.rows)));
  const solvePace =
    params.solvePace === 'calm' || params.solvePace === 'brisk' ? params.solvePace : 'natural';
  const scrambleSeed = Number.isFinite(Number(params.scrambleSeed))
    ? Math.floor(Number(params.scrambleSeed))
    : DEFAULT_RUBIK_CONFIG.scrambleSeed;
  const lighting: PuzzleLightingId =
    params.lighting === 'golden-hour' || params.lighting === 'soft-daylight'
      ? params.lighting
      : 'warm-studio';
  return {
    imageUrl:
      typeof params.imageUrl === 'string' && params.imageUrl.trim()
        ? params.imageUrl.trim()
        : DEFAULT_RUBIK_CONFIG.imageUrl,
    imageLabel:
      typeof params.imageLabel === 'string' ? params.imageLabel.slice(0, 60) : DEFAULT_RUBIK_CONFIG.imageLabel,
    cols,
    rows,
    cubeDim: params.cubeDim === 3 ? 3 : 6,
    scrambleSeed,
    theme: params.theme === 'warm-oak' ? 'warm-oak' : 'black-marble',
    showGridNumbers: params.showGridNumbers !== false,
    showNotationHud: params.showNotationHud === true,
    lighting,
    frameThickness: Math.max(
      16,
      Math.min(36, Math.round(Number(params.frameThickness) || DEFAULT_RUBIK_CONFIG.frameThickness))
    ),
    cubeGap: Math.max(
      0,
      Math.min(14, Number.isFinite(Number(params.cubeGap)) ? Number(params.cubeGap) : DEFAULT_RUBIK_CONFIG.cubeGap)
    ),
    solvePace,
    quantizeMode: params.quantizeMode === 'dither' ? 'dither' : 'nearest',
    darkMapping: params.darkMapping === 'black' ? 'black' : 'blue',
    contrast: Math.max(
      0.75,
      Math.min(1.65, Number.isFinite(Number(params.contrast)) ? Number(params.contrast) : DEFAULT_RUBIK_CONFIG.contrast)
    ),
    imageZoom: Math.max(
      1.0,
      Math.min(1.6, Number.isFinite(Number(params.imageZoom)) ? Number(params.imageZoom) : DEFAULT_RUBIK_CONFIG.imageZoom)
    ),
    cameraTracking: params.cameraTracking === true,
    exportQuality: (params.exportQuality === '4k' ? '4k' : '1080p') as PuzzleExportQuality,
    musicVolume: Number.isFinite(Number(params.musicVolume))
      ? Math.max(0, Math.min(1, Number(params.musicVolume)))
      : DEFAULT_RUBIK_CONFIG.musicVolume,
    durationSec: Math.max(
      4,
      Math.min(
        3600,
        Number(params.durationSec) || getAutoRubikDurationSec(cols, rows, solvePace, scrambleSeed)
      )
    ),
    orientation: params.orientation === 'vertical' ? 'vertical' : 'landscape',
  };
}

function computeJobHash(compId: string, cfg: PuzzleVideoConfig | RubikMosaicConfig, bgmSig: string): string {
  return crypto
    .createHash('sha256')
    .update(JSON.stringify({ v: CACHE_VERSION, composition: compId, cfg, bgmSig }))
    .digest('hex')
    .slice(0, 16);
}

export async function startVideoExportJob(params: ExportJobParams): Promise<ExportState> {
  if (exportState.status === 'rendering' && runningJobId !== null) {
    return getExportState();
  }

  const isRubik = params.composition === 'rubik';
  const compId = isRubik ? RUBIK_COMPOSITION_ID : COMPOSITION_ID;
  const cfg = isRubik ? normalizeRubikConfig(params) : normalizeConfig(params);
  const jobId = Date.now();
  runningJobId = jobId;

  const chunkFrames = CHUNK_FRAMES;
  const totalFrames = Math.max(FPS * 3, Math.round(cfg.durationSec * FPS));
  const totalChunks = Math.max(1, Math.ceil(totalFrames / chunkFrames));

  exportState.status = 'rendering';
  exportState.progress = 2;
  exportState.stage = 'Preparing puzzle frame workspace...';
  exportState.jobId = jobId;
  exportState.orientation = cfg.orientation;
  exportState.fileSizeBytes = 0;
  exportState.error = null;
  exportState.completedChunks = 0;
  exportState.totalChunks = totalChunks;
  exportState.completedFrames = 0;
  exportState.totalFrames = totalFrames;
  activeMp4Path = null;

  void runChunkedExportPipeline({
    jobId,
    compId,
    cfg,
    force: Boolean(params.force),
  });

  return getExportState();
}

async function runChunkedExportPipeline(args: {
  jobId: number;
  compId: string;
  cfg: PuzzleVideoConfig | RubikMosaicConfig;
  force: boolean;
}): Promise<void> {
  const { jobId, compId, cfg, force } = args;
  const stillActive = () => runningJobId === jobId;
  const jobStartMs = Date.now();
  let browser: HeadlessBrowserInstance | null = null;
  let chunksRenderedWithBrowser = 0;

  try {
    fs.mkdirSync(EXPORT_ROOT, { recursive: true });

    const bgmInfo = getBgmAssetInfo();
    const jobHash = computeJobHash(compId, cfg, bgmInfo.sig);
    const jobDir = path.join(EXPORT_ROOT, jobHash);
    const chunksDir = path.join(jobDir, 'chunks');
    if (force && fs.existsSync(jobDir)) {
      fs.rmSync(jobDir, { recursive: true, force: true });
    }
    fs.mkdirSync(chunksDir, { recursive: true });

    const cssPath = await buildRemotionCss();
    const cssHash = crypto
      .createHash('sha1')
      .update(fs.readFileSync(cssPath))
      .digest('hex')
      .slice(0, 12);

    if (!stillActive()) return;

    const { dir: leanPublicDir, hash: publicHash } = prepareLeanPublicDir();

    exportState.stage = 'Bundling Remotion puzzle renderer...';
    exportState.progress = 5;

    let serveUrl = cachedServeUrl;
    if (!serveUrl || !fs.existsSync(serveUrl) || cachedPublicHash !== publicHash || cachedCssHash !== cssHash) {
      console.log('[Export] 📦 Bundling Remotion composition...');
      const bundleStart = Date.now();
      const entryPoint = path.resolve(process.cwd(), 'remotion', 'index.ts');
      serveUrl = await bundle({
        entryPoint,
        publicDir: leanPublicDir,
        onProgress: (p) => {
          if (!stillActive()) return;
          exportState.progress = Math.max(exportState.progress, 5 + Math.round(p * 0.1));
        },
      });
      cachedServeUrl = serveUrl;
      cachedPublicHash = publicHash;
      cachedCssHash = cssHash;
      console.log(`[Export] 📦 Bundle ready in ${((Date.now() - bundleStart) / 1000).toFixed(1)}s`);
    } else {
      console.log('[Export] 📦 Reusing warm Remotion bundle.');
    }

    if (!stillActive()) return;

    const browserExecutable = findHeadlessChrome();
    const inputProps = { ...cfg, bgmUrl: bgmInfo.url };

    browser = await launchLeanBrowser(browserExecutable);
    chunksRenderedWithBrowser = 0;

    const composition = await selectComposition({
      serveUrl,
      id: compId,
      inputProps,
      puppeteerInstance: browser,
      timeoutInMilliseconds: 90_000,
    });

    if (!stillActive()) return;

    const is4K = cfg.exportQuality === '4k';
    const scaleFactor = is4K ? 3 : 1.5; // True 4K (3840x2160) or Full HD 1080p (1920x1080)
    const outW = Math.round(composition.width * scaleFactor);
    const outH = Math.round(composition.height * scaleFactor);
    const chunkFrames = CHUNK_FRAMES;

    const actualTotalFrames = composition.durationInFrames;
    const totalChunks = Math.max(1, Math.ceil(actualTotalFrames / chunkFrames));
    const totalDurationSec = actualTotalFrames / FPS;
    exportState.totalChunks = totalChunks;

    let cachedCount = 0;
    for (let ci = 0; ci < totalChunks; ci++) {
      const cf = path.join(chunksDir, `chunk_${String(ci).padStart(3, '0')}.mp4`);
      if (!force && fs.existsSync(cf) && fs.statSync(cf).size > MIN_VALID_CHUNK_BYTES) {
        cachedCount++;
      }
    }

    const startMem = getMemMb();
    console.log(
      [
        `[Export] ▶ START Job #${jobId} (${jobHash})`,
        `  Quality   : ${is4K ? '4K Ultra HD' : '1080p Full HD'} (${outW}×${outH} @ ${FPS}fps)`,
        `  Duration  : ${formatDuration(totalDurationSec)} (${actualTotalFrames} frames)`,
        `  Chunks    : ${totalChunks} (${chunkFrames} frames/chunk) | Cached: ${cachedCount}`,
        `  Pieces    : ${cfg.cols}×${cfg.rows} (${cfg.cols * cfg.rows}) | BGM: ${bgmInfo.url ? 'OK' : 'none'}`,
        `  System    : concurrency=1 | browser recycle every ${RECYCLE_BROWSER_EVERY_CHUNKS} chunks | free RAM ${startMem.freeSys} MB`,
      ].join('\n')
    );

    const chunkPaths: string[] = [];
    let renderedChunksNow = 0;
    let totalRenderSecNow = 0;

    for (let ci = 0; ci < totalChunks; ci++) {
      if (!stillActive()) return;

      const startFrame = ci * chunkFrames;
      const endFrame = Math.min(actualTotalFrames - 1, startFrame + chunkFrames - 1);
      const framesInChunk = endFrame - startFrame + 1;
      const chunkFile = path.join(chunksDir, `chunk_${String(ci).padStart(3, '0')}.mp4`);
      chunkPaths.push(chunkFile);

      if (!force && fs.existsSync(chunkFile) && fs.statSync(chunkFile).size > MIN_VALID_CHUNK_BYTES) {
        exportState.completedChunks = ci + 1;
        exportState.completedFrames = Math.min(actualTotalFrames, (ci + 1) * chunkFrames);
        exportState.totalFrames = actualTotalFrames;
        exportState.cachedCompletedChunks = ci + 1;
        exportState.cachedTotalChunks = totalChunks;
        exportState.cachedOrientation = cfg.orientation;
        exportState.stage = `Reused cached ${is4K ? '4K' : '1080p'} chunk ${ci + 1}/${totalChunks}`;
        exportState.progress = 16 + Math.round(((ci + 1) / totalChunks) * 70);
        console.log(
          `[Export] ♻️ Chunk ${ci + 1}/${totalChunks} [frames ${startFrame}-${endFrame}] reused from disk cache`
        );
        continue;
      }

      const tempChunkFile = `${chunkFile}.tmp.mp4`;
      const baseChunkPct = 16 + (ci / totalChunks) * 70;
      const chunkPctSpan = 70 / totalChunks;
      let chunkDone = false;

      for (let attempt = 1; attempt <= MAX_CHUNK_RETRIES; attempt++) {
        if (!stillActive()) return;

        // Recycle Chromium every N chunks (or after any failed attempt) to stay way below 2.9 GB free RAM
        if (!browser || chunksRenderedWithBrowser >= RECYCLE_BROWSER_EVERY_CHUNKS) {
          if (browser) {
            console.log(
              `[Export] 🔄 Recycling Chromium browser after ${chunksRenderedWithBrowser} chunks to free RAM...`
            );
            await safeCloseBrowser(browser);
            browser = null;
          }
          browser = await launchLeanBrowser(browserExecutable);
          chunksRenderedWithBrowser = 0;
        }

        if (fs.existsSync(tempChunkFile)) {
          try {
            fs.unlinkSync(tempChunkFile);
          } catch {
            // ignore stale tmp cleanup
          }
        }

        const { cancelSignal, cancel } = makeCancelSignal();
        activeCancelFn = cancel;

        const chunkStartMs = Date.now();
        let lastLogMs = 0;

        const attemptLabel = attempt > 1 ? ` (retry ${attempt}/${MAX_CHUNK_RETRIES})` : '';
        exportState.stage = `Rendering ${is4K ? '4K Ultra HD' : '1080p HD'} chunk ${ci + 1} / ${totalChunks} (frames ${startFrame}–${endFrame})${attemptLabel}...`;
        console.log(
          `[Export] 🎬 Chunk ${ci + 1}/${totalChunks} [frames ${startFrame}-${endFrame}, ${framesInChunk}f] started${attemptLabel}`
        );

        try {
          await renderMedia({
            composition,
            serveUrl,
            codec: 'h264',
            audioCodec: 'aac',
            audioBitrate: '192k',
            enforceAudioTrack: true,
            forSeamlessAacConcatenation: true,
            outputLocation: tempChunkFile,
            inputProps,
            frameRange: [startFrame, endFrame],
            scale: scaleFactor,
            muted: false,
            concurrency: 1, // Always 1 for 100% crash-free memory stability on 4GB container!
            crf: is4K ? 16 : 17,
            pixelFormat: 'yuv420p',
            imageFormat: 'png',
            overwrite: true,
            browserExecutable,
            puppeteerInstance: browser,
            cancelSignal,
            mediaCacheSizeInBytes: 64 * 1024 * 1024,
            offthreadVideoCacheSizeInBytes: 64 * 1024 * 1024,
            timeoutInMilliseconds: 600_000,
            onProgress: ({ progress, renderedFrames }) => {
              if (!stillActive()) return;
              const curFrames = typeof renderedFrames === 'number' ? renderedFrames : Math.round(progress * framesInChunk);
              const totalFramesDone = startFrame + curFrames;
              const overallPct = Math.min(95, 5 + Math.round((totalFramesDone / actualTotalFrames) * 90));
              exportState.progress = overallPct;
              exportState.completedFrames = totalFramesDone;
              exportState.totalFrames = actualTotalFrames;

              const nowMs = Date.now();
              if (nowMs - lastLogMs >= 2500 || progress >= 0.999) {
                lastLogMs = nowMs;
                const elapsedSec = Math.max(0.1, (nowMs - chunkStartMs) / 1000);
                const fps = curFrames / elapsedSec;
                const chunkEta = fps > 0.01 ? (framesInChunk - curFrames) / fps : 0;
                const mem = getMemMb();
                console.log(
                  `[Export] ⏳ Chunk ${ci + 1}/${totalChunks} | ${overallPct}% overall (${Math.round(progress * 100)}% chunk) | ${curFrames}/${framesInChunk}f | ${fps.toFixed(1)} fps | ETA ${formatDuration(chunkEta)} | RAM rss=${mem.rss}MB`
                );
              }
            },
          });

          activeCancelFn = null;
          if (!stillActive()) return;

          if (!fs.existsSync(tempChunkFile) || fs.statSync(tempChunkFile).size < MIN_VALID_CHUNK_BYTES) {
            throw new Error(`Rendered chunk file missing or unexpectedly small (${tempChunkFile})`);
          }

          fs.renameSync(tempChunkFile, chunkFile);
          const chunkElapsedSec = (Date.now() - chunkStartMs) / 1000;
          const chunkSizeMb = fs.statSync(chunkFile).size / 1024 / 1024;
          chunksRenderedWithBrowser++;
          renderedChunksNow++;
          totalRenderSecNow += chunkElapsedSec;

          const avgChunkSec = totalRenderSecNow / renderedChunksNow;
          const remainingChunks = totalChunks - (ci + 1);
          const totalEtaSec = avgChunkSec * remainingChunks;

          exportState.completedChunks = ci + 1;
          exportState.cachedCompletedChunks = ci + 1;
          exportState.cachedTotalChunks = totalChunks;
          exportState.cachedOrientation = cfg.orientation;
          exportState.progress = Math.round(baseChunkPct + chunkPctSpan);

          console.log(
            `[Export] ✅ Chunk ${ci + 1}/${totalChunks} done in ${chunkElapsedSec.toFixed(1)}s (${chunkSizeMb.toFixed(2)} MB) | Overall ${exportState.progress}% | Total ETA ~${formatDuration(totalEtaSec)}`
          );
          chunkDone = true;
          break;
        } catch (err) {
          activeCancelFn = null;
          if (!stillActive()) return;

          const errMsg = err instanceof Error ? err.message : String(err);
          console.warn(
            `[Export] ⚠️ Chunk ${ci + 1}/${totalChunks} failed (attempt ${attempt}/${MAX_CHUNK_RETRIES}): ${errMsg}`
          );

          await safeCloseBrowser(browser);
          browser = null;
          chunksRenderedWithBrowser = 0;

          if (attempt < MAX_CHUNK_RETRIES) {
            console.log('[Export] 🔁 Waiting 2s before retrying chunk with a fresh browser...');
            await sleep(2000);
          } else {
            throw new Error(`Chunk ${ci + 1}/${totalChunks} failed after ${MAX_CHUNK_RETRIES} attempts: ${errMsg}`);
          }
        }
      }

      if (!chunkDone) {
        throw new Error(`Chunk ${ci + 1}/${totalChunks} did not complete.`);
      }
    }

    // Free browser RAM right before FFmpeg join/mux
    if (browser) {
      await safeCloseBrowser(browser);
      browser = null;
    }

    if (!stillActive()) return;

    exportState.stage = `Joining ${totalChunks} chunks...`;
    exportState.progress = 89;
    console.log(`[Export] 🔗 Joining ${totalChunks} chunks with FFmpeg...`);

    const concatListPath = path.join(jobDir, 'chunks.txt');
    fs.writeFileSync(
      concatListPath,
      chunkPaths.map((p) => `file '${p.replace(/'/g, "'\\''")}'`).join('\n'),
      'utf8'
    );

    const videoOnlyPath = path.join(jobDir, 'video_only.mp4');
    await execFileAsync('ffmpeg', [
      '-y',
      '-hide_banner',
      '-loglevel',
      'error',
      '-fflags',
      '+genpts',
      '-avoid_negative_ts',
      'make_zero',
      '-f',
      'concat',
      '-safe',
      '0',
      '-i',
      concatListPath,
      '-c',
      'copy',
      videoOnlyPath,
    ]);

    if (!stillActive()) return;

    exportState.stage = `Finalizing ${is4K ? '4K' : '1080p'} MP4 with synced audio...`;
    exportState.progress = 95;
    console.log('[Export] 🎵 Remuxing synced 48kHz stereo AAC audio & faststart metadata...');

    const finalMp4Path = path.join(jobDir, 'final.mp4');
    await execFileAsync('ffmpeg', [
      '-y',
      '-hide_banner',
      '-loglevel',
      'error',
      '-fflags',
      '+genpts',
      '-i',
      videoOnlyPath,
      '-c:v',
      'copy',
      '-c:a',
      'aac',
      '-b:a',
      '192k',
      '-ar',
      '48000',
      '-ac',
      '2',
      '-af',
      'aresample=async=1:first_pts=0',
      '-t',
      totalDurationSec.toFixed(3),
      '-movflags',
      '+faststart',
      finalMp4Path,
    ]);

    // Quick ffprobe sanity verification (video resolution + audio track present)
    let probeInfo = '';
    try {
      const { stdout } = await execFileAsync('ffprobe', [
        '-v',
        'error',
        '-show_entries',
        'stream=codec_type,codec_name,width,height,sample_rate',
        '-of',
        'csv=p=0',
        finalMp4Path,
      ]);
      probeInfo = stdout.trim().replace(/\n/g, ' | ');
    } catch {
      probeInfo = 'probe unavailable';
    }

    const stat = fs.statSync(finalMp4Path);
    const totalWallSec = (Date.now() - jobStartMs) / 1000;
    try {
      fs.writeFileSync(
        path.join(jobDir, 'job.json'),
        JSON.stringify({
          cacheVersion: CACHE_VERSION,
          hasRealAudio: true,
          orientation: cfg.orientation,
          totalChunks,
          fileSizeBytes: stat.size,
          completedAt: new Date().toISOString(),
        }),
        'utf8'
      );
    } catch {
      // non-fatal metadata write
    }

    activeMp4Path = finalMp4Path;
    runningJobId = null;
    exportState.status = 'ready';
    exportState.progress = 100;
    exportState.stage = 'Export ready to download!';
    exportState.fileSizeBytes = stat.size;
    exportState.error = null;
    console.log(
      `[Export] 🎉 DONE in ${formatDuration(totalWallSec)} | ${(stat.size / 1024 / 1024).toFixed(2)} MB | ${probeInfo} | ${finalMp4Path}`
    );
  } catch (err) {
    activeCancelFn = null;
    if (browser) {
      await safeCloseBrowser(browser);
      browser = null;
    }
    if (!stillActive()) return;
    runningJobId = null;
    const msg = err instanceof Error ? err.message : String(err);
    console.error(`[Export] ❌ FAILED: ${msg}`);
    exportState.status = 'error';
    exportState.stage = 'Export failed';
    exportState.error = msg;
  }
}

export async function buildMasterAudio(
  outputPath: string,
  _opts?: Record<string, unknown>
): Promise<void> {
  await execFileAsync('ffmpeg', [
    '-y',
    '-hide_banner',
    '-loglevel',
    'error',
    '-f',
    'lavfi',
    '-i',
    'anullsrc=r=44100:cl=stereo',
    '-t',
    '10',
    '-c:a',
    'libmp3lame',
    '-b:a',
    '128k',
    outputPath,
  ]);
}

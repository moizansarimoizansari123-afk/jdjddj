import crypto from 'crypto';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { execFile, spawn, type ChildProcess } from 'child_process';
import { promisify } from 'util';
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
  RUBIK_ASSETS,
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
  remainingChunks: number;
  completedFrames: number;
  totalFrames: number;
  remainingFrames: number;
  currentChunkIndex: number;
  currentChunkFramesDone: number;
  currentChunkFramesTotal: number;
  currentChunkFramesRemaining: number;
  currentChunkEncodedFrames: number;
  fps: number;
  etaSec: number;
  elapsedSec: number;
  availRamMb: number;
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
  bgmUrl?: string;
}

const FPS = 30;
const CHUNK_FRAMES_1080P = 60; // 2.0s per chunk at 1080p
const CHUNK_FRAMES_4K = 30; // 1.0s per chunk at 4K
const MAX_CHUNK_RETRIES = 3;
const MIN_VALID_CHUNK_BYTES = 4096;
const CACHE_VERSION = 19; // v19 = isolated child-process bundle & per-chunk workers (zero HTTP 502 server OOM crashes!)
const EXPORT_ROOT = '/tmp/puzzle_frame_export';
const BUNDLE_CACHE_FILE = path.join(EXPORT_ROOT, 'bundle_cache.json');
const BUNDLE_OUT_DIR = path.join(EXPORT_ROOT, 'remotion_bundle');
const COMPOSITION_ID = 'PuzzleFrameShow';
const RUBIK_COMPOSITION_ID = 'RubikMosaicShow';

const RUBIK_PREFERRED_BGM_REL =
  '/assets/aistudio/__Melodic_Lofi_Chill__Music_For_Videos__-_Alone_by_Alex_Productions____67abcecf.mp3';
const DEFAULT_BGM_REL = '/assets/puzzle/bgm_purpose.mp3';
const MSG_PREFIX = '__EXPORT_MSG__';

// Production timeouts (milliseconds)
const BUNDLE_TIMEOUT_MS = 180_000;
const DELAY_RENDER_TIMEOUT_MS = 60_000;
const STALL_TIMEOUT_MS = 75_000; // Abort & retry if zero frame/encode progress for 75s
const CHUNK_TIMEOUT_MS = 300_000; // Hard 5-minute cap per chunk
const FFMPEG_CONCAT_TIMEOUT_MS = 180_000;
const FFMPEG_REMUX_TIMEOUT_MS = 240_000;
const FFPROBE_TIMEOUT_MS = 15_000;
const MIN_JOB_TIMEOUT_MS = 45 * 60_000;
const MAX_JOB_TIMEOUT_MS = 12 * 60 * 60_000;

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
  remainingChunks: 0,
  completedFrames: 0,
  totalFrames: 0,
  remainingFrames: 0,
  currentChunkIndex: 0,
  currentChunkFramesDone: 0,
  currentChunkFramesTotal: 0,
  currentChunkFramesRemaining: 0,
  currentChunkEncodedFrames: 0,
  fps: 0,
  etaSec: 0,
  elapsedSec: 0,
  availRamMb: 0,
  cachedCompletedChunks: 0,
  cachedTotalChunks: 0,
  cachedOrientation: null,
};

let activeMp4Path: string | null = null;
let activeChild: ChildProcess | null = null;
let runningJobId: number | null = null;

function formatDuration(sec: number): string {
  const s = Math.max(0, Math.round(sec));
  const hrs = Math.floor(s / 3600);
  const mins = Math.floor((s % 3600) / 60);
  const rem = s % 60;
  if (hrs > 0) return `${hrs}h ${String(mins).padStart(2, '0')}m ${String(rem).padStart(2, '0')}s`;
  return `${String(mins).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
}

function getMemMb(): { heap: number; rss: number; availSys: number } {
  const mu = process.memoryUsage();
  let availSys = Math.round(os.freemem() / 1024 / 1024);
  try {
    if (fs.existsSync('/proc/meminfo')) {
      const m = /MemAvailable:\s+(\d+)/.exec(fs.readFileSync('/proc/meminfo', 'utf8'));
      if (m) availSys = Math.round(Number(m[1]) / 1024);
    }
  } catch {
    // fallback
  }
  return {
    heap: Math.round(mu.heapUsed / 1024 / 1024),
    rss: Math.round(mu.rss / 1024 / 1024),
    availSys,
  };
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function killChildTree(child: ChildProcess | null): void {
  if (!child || child.exitCode !== null) return;
  try {
    if (child.pid) {
      // Negative PID kills the entire detached process group (worker + Chromium + FFmpeg)
      process.kill(-child.pid, 'SIGKILL');
      return;
    }
  } catch {
    // fall through
  }
  try {
    child.kill('SIGKILL');
  } catch {
    // ignore
  }
}

function spawnTsxWorker(workerRelPath: string, args: string[]): ChildProcess {
  const workerPath = path.resolve(process.cwd(), workerRelPath);
  const tsxPreflight = path.resolve(process.cwd(), 'node_modules', 'tsx', 'dist', 'preflight.cjs');
  const tsxLoader = path.resolve(process.cwd(), 'node_modules', 'tsx', 'dist', 'loader.mjs');

  const nodeArgs =
    fs.existsSync(tsxPreflight) && fs.existsSync(tsxLoader)
      ? ['--require', tsxPreflight, '--import', `file://${tsxLoader}`, workerPath, ...args]
      : [workerPath, ...args];

  return spawn(process.execPath, nodeArgs, {
    cwd: process.cwd(),
    detached: true,
    stdio: ['ignore', 'pipe', 'pipe'],
    env: {
      ...process.env,
      NODE_NO_WARNINGS: '1',
    },
  });
}

function attachLineReader(
  stream: NodeJS.ReadableStream | null,
  onLine: (line: string) => void
): void {
  if (!stream) return;
  let buf = '';
  stream.setEncoding('utf8');
  stream.on('data', (chunk: string) => {
    buf += chunk;
    let idx: number;
    while ((idx = buf.indexOf('\n')) >= 0) {
      const line = buf.slice(0, idx).trim();
      buf = buf.slice(idx + 1);
      if (line) onLine(line);
    }
  });
  stream.on('end', () => {
    const rest = buf.trim();
    if (rest) onLine(rest);
  });
}

function cleanupStaleRemotionTempDirs(): void {
  try {
    const tmpRoot = '/tmp';
    if (!fs.existsSync(tmpRoot)) return;
    const now = Date.now();
    for (const entry of fs.readdirSync(tmpRoot)) {
      if (
        !entry.startsWith('remotion-v4') &&
        !entry.startsWith('react-motion-render') &&
        !entry.startsWith('puppeteer_dev_chrome_profile')
      ) {
        continue;
      }
      const full = path.join(tmpRoot, entry);
      try {
        const st = fs.statSync(full);
        if (now - st.mtimeMs > 120_000) {
          fs.rmSync(full, { recursive: true, force: true });
        }
      } catch {
        // ignore busy temp files
      }
    }
  } catch {
    // non-fatal
  }
}

async function execFileWithTimeout(
  cmd: string,
  args: string[],
  timeoutMs: number,
  label: string
): Promise<{ stdout: string; stderr: string }> {
  try {
    return await execFileAsync(cmd, args, {
      timeout: timeoutMs,
      maxBuffer: 8 * 1024 * 1024,
    });
  } catch (err) {
    const e = err as Error & { killed?: boolean; stderr?: string };
    if (e?.killed) {
      throw new Error(`Timeout after ${Math.round(timeoutMs / 1000)}s running ${label}`);
    }
    const detail = e?.stderr?.trim() ? ` | stderr: ${e.stderr.trim().slice(0, 400)}` : '';
    throw new Error(`${label} failed: ${e?.message || String(err)}${detail}`);
  }
}

function restoreLatestReadyExport(): boolean {
  if (!fs.existsSync(EXPORT_ROOT)) return false;
  try {
    let best: { mp4Path: string; jobDir: string; mtimeMs: number; size: number } | null = null;
    for (const entry of fs.readdirSync(EXPORT_ROOT)) {
      if (entry === 'public_bundle' || entry === 'remotion_bundle' || entry === 'worker_cfg') continue;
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
    let totalFrames = 0;
    const metaPath = path.join(best.jobDir, 'job.json');
    if (!fs.existsSync(metaPath)) return false;
    try {
      const meta = JSON.parse(fs.readFileSync(metaPath, 'utf8'));
      if (!meta?.hasRealAudio || Number(meta?.cacheVersion) < CACHE_VERSION) return false;
      if (meta?.orientation === 'vertical') orientation = 'vertical';
      if (Number.isFinite(Number(meta?.totalChunks)) && Number(meta.totalChunks) > 0) {
        totalChunks = Math.floor(Number(meta.totalChunks));
      }
      if (Number.isFinite(Number(meta?.totalFrames)) && Number(meta.totalFrames) > 0) {
        totalFrames = Math.floor(Number(meta.totalFrames));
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
    exportState.remainingChunks = 0;
    exportState.completedFrames = totalFrames;
    exportState.totalFrames = totalFrames;
    exportState.remainingFrames = 0;
    exportState.currentChunkIndex = totalChunks;
    exportState.currentChunkFramesDone = 0;
    exportState.currentChunkFramesTotal = 0;
    exportState.currentChunkFramesRemaining = 0;
    exportState.currentChunkEncodedFrames = 0;
    exportState.etaSec = 0;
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
  if (exportState.status === 'rendering') {
    exportState.availRamMb = getMemMb().availSys;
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
  if (activeChild) {
    const c = activeChild;
    activeChild = null;
    killChildTree(c);
  }
  if (exportState.status === 'rendering') {
    console.log(`[Export] 🛑 Export job #${runningJobId ?? '?'} cancelled by user.`);
    runningJobId = null;
    exportState.status = 'idle';
    exportState.stage = 'Export cancelled';
    exportState.error = null;
    exportState.etaSec = 0;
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
      // ignore
    }
  }
  return undefined;
}

/**
 * Builds an ultra-lean public directory containing ONLY the assets actually required
 * by the active composition (~6 MB instead of 52+ MB of unused screenshots!), making
 * Remotion bundling dramatically faster and eliminating Webpack OOM crashes.
 */
function prepareLeanPublicDir(opts: {
  isRubik: boolean;
  imageUrl: string;
  activeBgmRel: string;
}): { dir: string; hash: string } {
  const dir = path.join(EXPORT_ROOT, 'public_bundle');
  const publicSrc = path.resolve(process.cwd(), 'public');

  // Start clean so stale unused assets never inflate bundle size
  if (fs.existsSync(dir)) {
    fs.rmSync(dir, { recursive: true, force: true });
  }
  fs.mkdirSync(dir, { recursive: true });

  const included = new Set<string>();
  const addRelFile = (relRaw: string) => {
    const clean = relRaw.split('?')[0].replace(/^\/+/, '');
    if (!clean || clean.includes('..') || /^(https?:|data:|blob:)/i.test(clean)) return;
    included.add(clean);
  };

  // Core assets used by Rubik composition
  if (opts.isRubik) {
    addRelFile(RUBIK_ASSETS.marbleBg);
    addRelFile(RUBIK_ASSETS.woodBgLandscape);
    addRelFile(RUBIK_ASSETS.woodBgVertical);
    addRelFile(RUBIK_ASSETS.oakRailH);
    addRelFile(RUBIK_ASSETS.oakRailV);
    addRelFile(RUBIK_ASSETS.kraftBoard);
    addRelFile(RUBIK_ASSETS.sfxClick);
    addRelFile(RUBIK_ASSETS.sfxWhoosh);
    addRelFile(RUBIK_ASSETS.sfxPop);
    addRelFile(RUBIK_ASSETS.sfxLock);
  } else {
    // Include puzzle static folder for PuzzleFrameShow
    const puzzleDir = path.join(publicSrc, 'assets', 'puzzle');
    if (fs.existsSync(puzzleDir)) {
      for (const f of fs.readdirSync(puzzleDir)) {
        if (f === 'bgm_purpose.mp3' && opts.activeBgmRel !== DEFAULT_BGM_REL) continue;
        addRelFile(`assets/puzzle/${f}`);
      }
    }
  }

  // Active source image & active background music
  addRelFile(opts.imageUrl);
  addRelFile(opts.activeBgmRel);

  const sigParts: string[] = [];
  for (const rel of Array.from(included).sort()) {
    const srcFile = path.join(publicSrc, rel);
    if (!fs.existsSync(srcFile)) continue;
    const stat = fs.statSync(srcFile);
    if (!stat.isFile()) continue;

    const dstFile = path.join(dir, rel);
    fs.mkdirSync(path.dirname(dstFile), { recursive: true });
    try {
      fs.linkSync(srcFile, dstFile);
    } catch {
      fs.copyFileSync(srcFile, dstFile);
    }
    sigParts.push(`${rel}:${stat.size}:${Math.floor(stat.mtimeMs)}`);
  }

  const hash = crypto.createHash('sha1').update(sigParts.join('|')).digest('hex').slice(0, 12);
  return { dir, hash };
}

function getFolderSizeMb(dirPath: string): number {
  let bytes = 0;
  const walk = (p: string) => {
    if (!fs.existsSync(p)) return;
    for (const entry of fs.readdirSync(p, { withFileTypes: true })) {
      const full = path.join(p, entry.name);
      if (entry.isDirectory()) walk(full);
      else if (entry.isFile()) {
        try {
          bytes += fs.statSync(full).size;
        } catch {
          // ignore
        }
      }
    }
  };
  walk(dirPath);
  return Number((bytes / 1024 / 1024).toFixed(2));
}

function getSourceCssHash(): string {
  try {
    const cssPath = path.resolve(process.cwd(), 'remotion-tailwind.css');
    if (fs.existsSync(cssPath)) {
      return crypto.createHash('sha1').update(fs.readFileSync(cssPath)).digest('hex').slice(0, 12);
    }
  } catch {
    // ignore
  }
  return 'none';
}

function getRemotionSourceHash(): string {
  const hash = crypto.createHash('sha1');
  const roots = ['remotion', 'data'];
  for (const r of roots) {
    const abs = path.resolve(process.cwd(), r);
    if (!fs.existsSync(abs)) continue;
    for (const f of fs.readdirSync(abs).sort()) {
      const full = path.join(abs, f);
      try {
        const st = fs.statSync(full);
        if (st.isFile() && /\.(ts|tsx|css)$/.test(f)) {
          hash.update(`${r}/${f}:${st.size}:${Math.floor(st.mtimeMs)}|`);
        }
      } catch {
        // ignore
      }
    }
  }
  return hash.digest('hex').slice(0, 12);
}

function loadCachedBundle(publicHash: string, sourceHash: string): string | null {
  try {
    if (!fs.existsSync(BUNDLE_CACHE_FILE)) return null;
    const meta = JSON.parse(fs.readFileSync(BUNDLE_CACHE_FILE, 'utf8')) as {
      serveUrl?: string;
      publicHash?: string;
      sourceHash?: string;
      cssHash?: string;
    };
    if (
      meta.serveUrl &&
      meta.publicHash === publicHash &&
      meta.sourceHash === sourceHash &&
      meta.cssHash === getSourceCssHash() &&
      fs.existsSync(path.join(meta.serveUrl, 'index.html'))
    ) {
      return meta.serveUrl;
    }
  } catch {
    // ignore corrupt cache metadata
  }
  return null;
}

function saveCachedBundle(serveUrl: string, publicHash: string, sourceHash: string, cssHash: string): void {
  try {
    fs.writeFileSync(
      BUNDLE_CACHE_FILE,
      JSON.stringify({ serveUrl, publicHash, sourceHash, cssHash, updatedAt: new Date().toISOString() }),
      'utf8'
    );
  } catch {
    // non-fatal
  }
}

async function runIsolatedBundle(args: {
  publicDir: string;
  publicHash: string;
  sourceHash: string;
  stillActive: () => boolean;
}): Promise<string> {
  const { publicDir, publicHash, sourceHash, stillActive } = args;
  const cfgDir = path.join(EXPORT_ROOT, 'worker_cfg');
  fs.mkdirSync(cfgDir, { recursive: true });
  const cfgPath = path.join(cfgDir, `bundle_${Date.now()}.json`);
  const entryPoint = path.resolve(process.cwd(), 'remotion', 'index.ts');

  if (fs.existsSync(BUNDLE_OUT_DIR)) {
    fs.rmSync(BUNDLE_OUT_DIR, { recursive: true, force: true });
  }

  fs.writeFileSync(
    cfgPath,
    JSON.stringify({ entryPoint, publicDir, outDir: BUNDLE_OUT_DIR }),
    'utf8'
  );

  const memBefore = getMemMb();
  const bundleStart = Date.now();
  console.log(
    `[Export] 📦 Bundling Remotion composition in isolated worker (public=${getFolderSizeMb(publicDir)} MB | availRAM=${memBefore.availSys} MB)...`
  );

  return new Promise<string>((resolve, reject) => {
    const child = spawnTsxWorker('server/bundleWorker.ts', [cfgPath]);
    activeChild = child;

    let donePayload: { serveUrl: string; cssHash: string } | null = null;
    let workerError: string | null = null;
    const stderrLines: string[] = [];
    let settled = false;

    const finish = (err?: Error, serveUrl?: string) => {
      if (settled) return;
      settled = true;
      clearTimeout(timeoutTimer);
      if (activeChild === child) activeChild = null;
      try {
        if (fs.existsSync(cfgPath)) fs.unlinkSync(cfgPath);
      } catch {
        // ignore
      }
      if (err) reject(err);
      else resolve(serveUrl!);
    };

    const timeoutTimer = setTimeout(() => {
      const msg = `Bundle worker timed out after ${Math.round(BUNDLE_TIMEOUT_MS / 1000)}s`;
      console.error(`[Export] ⏱️ ${msg} — killing bundle worker...`);
      killChildTree(child);
      finish(new Error(msg));
    }, BUNDLE_TIMEOUT_MS);

    attachLineReader(child.stdout, (line) => {
      if (!stillActive()) return;
      if (line.startsWith(MSG_PREFIX)) {
        try {
          const msg = JSON.parse(line.slice(MSG_PREFIX.length)) as {
            type: string;
            p?: number;
            stage?: string;
            serveUrl?: string;
            cssHash?: string;
            message?: string;
          };
          if (msg.type === 'stage' && msg.stage) {
            exportState.stage = msg.stage;
          } else if (msg.type === 'progress' && typeof msg.p === 'number') {
            exportState.progress = Math.max(exportState.progress, 4 + Math.round(msg.p * 0.09));
          } else if (msg.type === 'done' && msg.serveUrl) {
            donePayload = { serveUrl: msg.serveUrl, cssHash: msg.cssHash ?? '' };
          } else if (msg.type === 'error' && msg.message) {
            workerError = msg.message;
          }
        } catch {
          // ignore malformed line
        }
      } else {
        console.log(`[Export Bundle] ${line}`);
      }
    });

    attachLineReader(child.stderr, (line) => {
      stderrLines.push(line);
      if (stderrLines.length > 20) stderrLines.shift();
      console.warn(`[Export Bundle:stderr] ${line}`);
    });

    child.on('error', (err) => finish(err));
    child.on('close', (code, signal) => {
      if (!stillActive()) {
        finish(new Error('Export cancelled'));
        return;
      }
      if (donePayload && code === 0) {
        saveCachedBundle(donePayload.serveUrl, publicHash, sourceHash, donePayload.cssHash);
        const elapsed = ((Date.now() - bundleStart) / 1000).toFixed(1);
        console.log(
          `[Export] 📦 Bundle ready in ${elapsed}s -> ${donePayload.serveUrl} (availRAM=${getMemMb().availSys} MB)`
        );
        finish(undefined, donePayload.serveUrl);
        return;
      }
      const oomHint =
        code === 137 || signal === 'SIGKILL'
          ? ' (worker killed — likely out of memory)'
          : signal
            ? ` (signal: ${signal})`
            : '';
      const tail = stderrLines.slice(-4).join(' | ');
      const detail = workerError || tail || `exit code ${code}`;
      finish(new Error(`Bundle worker failed${oomHint}: ${detail}`));
    });
  });
}

async function runIsolatedChunkRender(args: {
  serveUrl: string;
  compId: string;
  inputProps: Record<string, unknown>;
  browserExecutable: string | null;
  chunkIdx: number;
  totalChunks: number;
  startFrame: number;
  endFrame: number;
  framesInChunk: number;
  scale: number;
  crf: number;
  outputLocation: string;
  stillActive: () => boolean;
  onProgress: (renderedFrames: number, encodedFrames: number) => void;
}): Promise<void> {
  const {
    serveUrl,
    compId,
    inputProps,
    browserExecutable,
    chunkIdx,
    totalChunks,
    startFrame,
    endFrame,
    framesInChunk,
    scale,
    crf,
    outputLocation,
    stillActive,
    onProgress,
  } = args;

  const cfgDir = path.join(EXPORT_ROOT, 'worker_cfg');
  fs.mkdirSync(cfgDir, { recursive: true });
  const cfgPath = path.join(cfgDir, `chunk_${chunkIdx}_${Date.now()}.json`);
  fs.writeFileSync(
    cfgPath,
    JSON.stringify({
      mode: 'render',
      serveUrl,
      compId,
      inputProps,
      browserExecutable,
      startFrame,
      endFrame,
      scale,
      crf,
      outputLocation,
      delayRenderTimeoutMs: DELAY_RENDER_TIMEOUT_MS,
    }),
    'utf8'
  );

  return new Promise<void>((resolve, reject) => {
    const child = spawnTsxWorker('server/renderChunkWorker.ts', [cfgPath]);
    activeChild = child;

    const chunkStartMs = Date.now();
    let lastProgressAt = chunkStartMs;
    let lastRendered = -1;
    let lastEncoded = -1;
    let workerDone = false;
    let workerError: string | null = null;
    let abortReason: string | null = null;
    const stderrLines: string[] = [];
    let settled = false;

    const finish = (err?: Error) => {
      if (settled) return;
      settled = true;
      clearInterval(watchdog);
      if (activeChild === child) activeChild = null;
      try {
        if (fs.existsSync(cfgPath)) fs.unlinkSync(cfgPath);
      } catch {
        // ignore
      }
      if (err) reject(err);
      else resolve();
    };

    const watchdog = setInterval(() => {
      const now = Date.now();
      if (now - chunkStartMs > CHUNK_TIMEOUT_MS) {
        abortReason = `Chunk ${chunkIdx + 1}/${totalChunks} exceeded max timeout (${Math.round(CHUNK_TIMEOUT_MS / 1000)}s)`;
        console.error(`[Export] ⏱️ ${abortReason} — force-killing chunk worker...`);
        killChildTree(child);
        setTimeout(() => finish(new Error(abortReason!)), 2500);
      } else if (now - lastProgressAt > STALL_TIMEOUT_MS) {
        abortReason = `Chunk ${chunkIdx + 1}/${totalChunks} stalled with zero frame/encode progress for ${Math.round(STALL_TIMEOUT_MS / 1000)}s`;
        console.error(`[Export] ⏱️ ${abortReason} — force-killing chunk worker...`);
        killChildTree(child);
        setTimeout(() => finish(new Error(abortReason!)), 2500);
      }
    }, 2500);

    attachLineReader(child.stdout, (line) => {
      if (!stillActive()) return;
      if (line.startsWith(MSG_PREFIX)) {
        try {
          const msg = JSON.parse(line.slice(MSG_PREFIX.length)) as {
            type: string;
            level?: string;
            text?: string;
            renderedFrames?: number;
            encodedFrames?: number;
            message?: string;
          };
          if (msg.type === 'progress') {
            const rf = Math.min(framesInChunk, Math.max(0, Number(msg.renderedFrames) || 0));
            const ef = Math.min(framesInChunk, Math.max(0, Number(msg.encodedFrames) || 0));
            if (rf !== lastRendered || ef !== lastEncoded) {
              lastRendered = rf;
              lastEncoded = ef;
              lastProgressAt = Date.now();
            }
            onProgress(rf, ef);
          } else if (msg.type === 'browserLog' && msg.text) {
            if (msg.level === 'error') console.error(`[Export Browser:error] ${msg.text}`);
            else console.warn(`[Export Browser:warn] ${msg.text}`);
          } else if (msg.type === 'done') {
            workerDone = true;
          } else if (msg.type === 'error' && msg.message) {
            workerError = msg.message;
          }
        } catch {
          // ignore malformed line
        }
      } else if (line.trim()) {
        console.log(`[Export Worker] ${line}`);
      }
    });

    attachLineReader(child.stderr, (line) => {
      stderrLines.push(line);
      if (stderrLines.length > 20) stderrLines.shift();
      console.warn(`[Export Worker:stderr] ${line}`);
    });

    child.on('error', (err) => finish(err));
    child.on('close', (code, signal) => {
      if (!stillActive()) {
        finish(new Error('Export cancelled'));
        return;
      }
      if (workerDone && code === 0 && !abortReason) {
        finish();
        return;
      }
      const oomHint =
        code === 137 || signal === 'SIGKILL'
          ? ' (worker killed — likely out of memory)'
          : signal
            ? ` (signal: ${signal})`
            : '';
      const tail = stderrLines.slice(-4).join(' | ');
      const detail = abortReason || workerError || tail || `exit code ${code}`;
      finish(new Error(`Chunk worker failed${oomHint}: ${detail}`));
    });
  });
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

function getBgmAssetInfo(isRubik: boolean, requestedUrl?: string): { url: string; sig: string; source: string } {
  const candidates: Array<{ url: string; source: string }> = [];

  if (
    requestedUrl &&
    /^\/assets\/[a-zA-Z0-9._\-\/]+\.(mp3|wav|m4a|ogg)$/i.test(requestedUrl) &&
    !requestedUrl.includes('..')
  ) {
    candidates.push({ url: requestedUrl, source: 'requested' });
  }
  if (isRubik) {
    candidates.push({ url: RUBIK_PREFERRED_BGM_REL, source: 'rubik-alone-lofi' });
  }
  candidates.push({ url: DEFAULT_BGM_REL, source: 'default-bgm' });

  for (const cand of candidates) {
    const diskPath = path.resolve(process.cwd(), 'public', cand.url.slice(1));
    try {
      if (fs.existsSync(diskPath)) {
        const st = fs.statSync(diskPath);
        if (st.isFile() && st.size > 10_000) {
          return {
            url: cand.url,
            sig: `${cand.url}:${st.size}:${Math.floor(st.mtimeMs)}`,
            source: cand.source,
          };
        }
      }
    } catch {
      // try next candidate
    }
  }
  return { url: '', sig: 'none', source: 'none' };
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
    durationSec: (() => {
      const orient = params.orientation === 'vertical' ? 'vertical' : 'landscape';
      return Math.max(
        4,
        Math.min(
          3600,
          Number(params.durationSec) || getAutoRubikDurationSec(cols, rows, solvePace, scrambleSeed, orient)
        )
      );
    })(),
    orientation: params.orientation === 'vertical' ? 'vertical' : 'landscape',
  };
}

function computeJobHash(
  compId: string,
  cfg: PuzzleVideoConfig | RubikMosaicConfig,
  bgmSig: string,
  chunkFrames: number
): string {
  return crypto
    .createHash('sha256')
    .update(JSON.stringify({ v: CACHE_VERSION, composition: compId, chunkFrames, cfg, bgmSig }))
    .digest('hex')
    .slice(0, 16);
}

async function isChunkFileValid(filePath: string): Promise<boolean> {
  try {
    if (!fs.existsSync(filePath)) return false;
    const st = fs.statSync(filePath);
    if (!st.isFile() || st.size < MIN_VALID_CHUNK_BYTES) return false;
    const { stdout } = await execFileWithTimeout(
      'ffprobe',
      ['-v', 'error', '-show_entries', 'stream=codec_type', '-of', 'csv=p=0', filePath],
      FFPROBE_TIMEOUT_MS,
      `ffprobe chunk ${path.basename(filePath)}`
    );
    return stdout.includes('video') && stdout.includes('audio');
  } catch {
    return false;
  }
}

export async function startVideoExportJob(params: ExportJobParams): Promise<ExportState> {
  if (exportState.status === 'rendering' && runningJobId !== null) {
    console.log(`[Export] ℹ️ Job #${runningJobId} is already running; returning active status.`);
    return getExportState();
  }

  const isRubik = params.composition === 'rubik';
  const compId = isRubik ? RUBIK_COMPOSITION_ID : COMPOSITION_ID;
  const cfg = isRubik ? normalizeRubikConfig(params) : normalizeConfig(params);
  const chunkFrames = cfg.exportQuality === '4k' ? CHUNK_FRAMES_4K : CHUNK_FRAMES_1080P;
  const jobId = Date.now();
  runningJobId = jobId;

  const totalFrames = Math.max(FPS * 3, Math.round(cfg.durationSec * FPS));
  const totalChunks = Math.max(1, Math.ceil(totalFrames / chunkFrames));

  exportState.status = 'rendering';
  exportState.progress = 2;
  exportState.stage = 'Running preflight checks...';
  exportState.jobId = jobId;
  exportState.orientation = cfg.orientation;
  exportState.fileSizeBytes = 0;
  exportState.error = null;
  exportState.completedChunks = 0;
  exportState.totalChunks = totalChunks;
  exportState.remainingChunks = totalChunks;
  exportState.completedFrames = 0;
  exportState.totalFrames = totalFrames;
  exportState.remainingFrames = totalFrames;
  exportState.currentChunkIndex = 0;
  exportState.currentChunkFramesDone = 0;
  exportState.currentChunkFramesTotal = Math.min(chunkFrames, totalFrames);
  exportState.currentChunkFramesRemaining = Math.min(chunkFrames, totalFrames);
  exportState.currentChunkEncodedFrames = 0;
  exportState.fps = 0;
  exportState.etaSec = 0;
  exportState.elapsedSec = 0;
  exportState.availRamMb = getMemMb().availSys;
  activeMp4Path = null;

  void runChunkedExportPipeline({
    jobId,
    compId,
    isRubik,
    cfg,
    chunkFrames,
    requestedBgmUrl: params.bgmUrl,
    force: Boolean(params.force),
  });

  return getExportState();
}

async function runChunkedExportPipeline(args: {
  jobId: number;
  compId: string;
  isRubik: boolean;
  cfg: PuzzleVideoConfig | RubikMosaicConfig;
  chunkFrames: number;
  requestedBgmUrl?: string;
  force: boolean;
}): Promise<void> {
  const { jobId, compId, isRubik, cfg, chunkFrames, requestedBgmUrl, force } = args;
  const stillActive = () => runningJobId === jobId;
  const jobStartMs = Date.now();
  let jobDeadlineMs = jobStartMs + MIN_JOB_TIMEOUT_MS;

  const assertJobWithinDeadline = () => {
    if (Date.now() > jobDeadlineMs) {
      const mins = Math.round((jobDeadlineMs - jobStartMs) / 60_000);
      throw new Error(`Overall export timeout exceeded (${mins} min). Export stopped safely.`);
    }
  };

  try {
    fs.mkdirSync(EXPORT_ROOT, { recursive: true });
    cleanupStaleRemotionTempDirs();

    exportState.stage = 'Checking FFmpeg & Chromium tools...';
    await execFileWithTimeout('ffmpeg', ['-version'], 10_000, 'ffmpeg preflight');
    await execFileWithTimeout('ffprobe', ['-version'], 10_000, 'ffprobe preflight');

    const bgmInfo = getBgmAssetInfo(isRubik, requestedBgmUrl);
    console.log(
      `[Export] 🎵 Audio track: ${bgmInfo.url ? `${bgmInfo.url} (${bgmInfo.source})` : 'NONE (missing on disk)'}`
    );
    if (isRubik && requestedBgmUrl && bgmInfo.url !== requestedBgmUrl) {
      console.warn(
        `[Export] ⚠️ Requested BGM missing on disk (${requestedBgmUrl}); using fallback: ${bgmInfo.url || 'none'}`
      );
    }

    const jobHash = computeJobHash(compId, cfg, bgmInfo.sig, chunkFrames);
    const jobDir = path.join(EXPORT_ROOT, jobHash);
    const chunksDir = path.join(jobDir, 'chunks');
    if (force && fs.existsSync(jobDir)) {
      fs.rmSync(jobDir, { recursive: true, force: true });
    }
    fs.mkdirSync(chunksDir, { recursive: true });

    const { dir: leanPublicDir, hash: publicHash } = prepareLeanPublicDir({
      isRubik,
      imageUrl: cfg.imageUrl,
      activeBgmRel: bgmInfo.url,
    });

    if (bgmInfo.url) {
      const bundledBgmPath = path.join(leanPublicDir, bgmInfo.url.slice(1));
      if (!fs.existsSync(bundledBgmPath)) {
        throw new Error(`Background audio file missing in render bundle: ${bgmInfo.url}`);
      }
    }

    const sourceHash = getRemotionSourceHash();
    let serveUrl = loadCachedBundle(publicHash, sourceHash);
    if (!serveUrl) {
      exportState.stage = 'Bundling Remotion video renderer (isolated worker)...';
      exportState.progress = 4;
      serveUrl = await runIsolatedBundle({
        publicDir: leanPublicDir,
        publicHash,
        sourceHash,
        stillActive,
      });
    } else {
      console.log(`[Export] 📦 Reusing disk-cached Remotion bundle -> ${serveUrl}`);
      exportState.progress = 13;
    }

    if (!stillActive()) return;

    const browserExecutable = findHeadlessChrome() ?? null;
    const inputProps = { ...cfg, bgmUrl: bgmInfo.url } as unknown as Record<string, unknown>;

    const is4K = cfg.exportQuality === '4k';
    const scaleFactor = is4K ? 3 : 1.5;
    const baseW = cfg.orientation === 'vertical' ? 720 : 1280;
    const baseH = cfg.orientation === 'vertical' ? 1280 : 720;
    const outW = Math.round(baseW * scaleFactor);
    const outH = Math.round(baseH * scaleFactor);

    const actualTotalFrames = Math.max(FPS * 3, Math.round(cfg.durationSec * FPS));
    const totalChunks = Math.max(1, Math.ceil(actualTotalFrames / chunkFrames));
    const totalDurationSec = actualTotalFrames / FPS;

    const dynamicJobTimeoutMs = Math.min(
      MAX_JOB_TIMEOUT_MS,
      Math.max(MIN_JOB_TIMEOUT_MS, actualTotalFrames * 4_500)
    );
    jobDeadlineMs = jobStartMs + dynamicJobTimeoutMs;

    exportState.totalChunks = totalChunks;
    exportState.remainingChunks = totalChunks;
    exportState.totalFrames = actualTotalFrames;
    exportState.remainingFrames = actualTotalFrames;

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
        `  Comp      : ${compId} (isolated worker-per-chunk, server stays 100% crash-proof!)`,
        `  Quality   : ${is4K ? '4K Ultra HD' : '1080p Full HD'} (${outW}×${outH} @ ${FPS}fps)`,
        `  Duration  : ${formatDuration(totalDurationSec)} (${actualTotalFrames} frames total)`,
        `  Chunks    : ${totalChunks} (${chunkFrames} frames/chunk) | Cached: ${cachedCount} | Left: ${totalChunks - cachedCount}`,
        `  Encoding  : h264 yuv420p | x264Preset=veryfast | jpeg q92 | sequential | aac 192k`,
        `  Grid/BGM  : ${cfg.cols}×${cfg.rows} (${cfg.cols * cfg.rows}) | ${bgmInfo.url || 'none'}`,
        `  Timeouts  : stall=${STALL_TIMEOUT_MS / 1000}s | chunk=${CHUNK_TIMEOUT_MS / 1000}s | job=${Math.round(dynamicJobTimeoutMs / 60_000)}m`,
        `  System    : availRAM=${startMem.availSys} MB | Server RSS=${startMem.rss} MB`,
      ].join('\n')
    );

    const chunkPaths: string[] = [];
    let renderedFramesNow = 0;
    let renderedElapsedSecNow = 0;
    let completedFramesCumulative = 0;
    const basePct = 14;
    const renderPctSpan = 74;

    for (let ci = 0; ci < totalChunks; ci++) {
      if (!stillActive()) return;
      assertJobWithinDeadline();

      const startFrame = ci * chunkFrames;
      const endFrame = Math.min(actualTotalFrames - 1, startFrame + chunkFrames - 1);
      const framesInChunk = endFrame - startFrame + 1;
      const chunkFile = path.join(chunksDir, `chunk_${String(ci).padStart(3, '0')}.mp4`);
      chunkPaths.push(chunkFile);

      exportState.currentChunkIndex = ci + 1;
      exportState.currentChunkFramesTotal = framesInChunk;
      exportState.elapsedSec = Math.round((Date.now() - jobStartMs) / 1000);

      if (!force && fs.existsSync(chunkFile)) {
        const valid = await isChunkFileValid(chunkFile);
        if (valid) {
          completedFramesCumulative += framesInChunk;
          exportState.completedChunks = ci + 1;
          exportState.remainingChunks = totalChunks - (ci + 1);
          exportState.completedFrames = completedFramesCumulative;
          exportState.remainingFrames = Math.max(0, actualTotalFrames - completedFramesCumulative);
          exportState.currentChunkFramesDone = framesInChunk;
          exportState.currentChunkFramesRemaining = 0;
          exportState.currentChunkEncodedFrames = framesInChunk;
          exportState.cachedCompletedChunks = ci + 1;
          exportState.cachedTotalChunks = totalChunks;
          exportState.cachedOrientation = cfg.orientation;
          exportState.progress = Math.max(
            exportState.progress,
            basePct + Math.round((completedFramesCumulative / actualTotalFrames) * renderPctSpan)
          );
          exportState.stage = `Reused cached chunk ${ci + 1}/${totalChunks} (${completedFramesCumulative}/${actualTotalFrames} frames done)`;
          console.log(
            `[Export] ♻️ Chunk ${ci + 1}/${totalChunks} (${totalChunks - (ci + 1)} left) | Frames ${completedFramesCumulative}/${actualTotalFrames} (${exportState.remainingFrames} left) reused from cache`
          );
          continue;
        }
        console.warn(`[Export] ⚠️ Cached chunk ${ci + 1}/${totalChunks} was invalid — re-rendering.`);
        try {
          fs.unlinkSync(chunkFile);
        } catch {
          // ignore
        }
      }

      const tempChunkFile = `${chunkFile}.tmp.mp4`;
      let chunkDone = false;

      for (let attempt = 1; attempt <= MAX_CHUNK_RETRIES; attempt++) {
        if (!stillActive()) return;
        assertJobWithinDeadline();

        if (fs.existsSync(tempChunkFile)) {
          try {
            fs.unlinkSync(tempChunkFile);
          } catch {
            // ignore
          }
        }

        const chunkStartMs = Date.now();
        let lastLogMs = 0;
        exportState.currentChunkFramesDone = 0;
        exportState.currentChunkFramesRemaining = framesInChunk;
        exportState.currentChunkEncodedFrames = 0;

        const attemptLabel = attempt > 1 ? ` (retry ${attempt}/${MAX_CHUNK_RETRIES})` : '';
        exportState.stage = `Chunk ${ci + 1}/${totalChunks} (${totalChunks - ci} left) · Frame ${completedFramesCumulative}/${actualTotalFrames}${attemptLabel}`;
        console.log(
          `[Export] 🎬 Chunk ${ci + 1}/${totalChunks} (${totalChunks - (ci + 1)} left after this) [frames ${startFrame}–${endFrame}, ${framesInChunk}f] started${attemptLabel}`
        );

        try {
          await runIsolatedChunkRender({
            serveUrl,
            compId,
            inputProps,
            browserExecutable,
            chunkIdx: ci,
            totalChunks,
            startFrame,
            endFrame,
            framesInChunk,
            scale: scaleFactor,
            crf: is4K ? 17 : 18,
            outputLocation: tempChunkFile,
            stillActive,
            onProgress: (curFrames, encFrames) => {
              const totalDoneNow = Math.min(actualTotalFrames, completedFramesCumulative + curFrames);
              const totalRemainingNow = Math.max(0, actualTotalFrames - totalDoneNow);
              const chunkRemainingNow = Math.max(0, framesInChunk - curFrames);
              const elapsedChunkSec = Math.max(0.1, (Date.now() - chunkStartMs) / 1000);
              const blendedFps =
                renderedFramesNow + curFrames > 0
                  ? (renderedFramesNow + curFrames) / Math.max(0.1, renderedElapsedSecNow + elapsedChunkSec)
                  : curFrames / elapsedChunkSec;
              const etaSec = blendedFps > 0.02 ? totalRemainingNow / blendedFps : 0;
              const mem = getMemMb();
              const overallPct = Math.min(
                88,
                Math.max(
                  exportState.progress,
                  basePct + Math.round((totalDoneNow / actualTotalFrames) * renderPctSpan)
                )
              );

              exportState.progress = overallPct;
              exportState.completedFrames = totalDoneNow;
              exportState.remainingFrames = totalRemainingNow;
              exportState.currentChunkFramesDone = curFrames;
              exportState.currentChunkFramesRemaining = chunkRemainingNow;
              exportState.currentChunkEncodedFrames = encFrames;
              exportState.fps = Number(blendedFps.toFixed(2));
              exportState.etaSec = Math.round(etaSec);
              exportState.elapsedSec = Math.round((Date.now() - jobStartMs) / 1000);
              exportState.availRamMb = mem.availSys;
              exportState.stage = `Chunk ${ci + 1}/${totalChunks} (${curFrames}/${framesInChunk}f, ${chunkRemainingNow} left) · Total ${totalDoneNow}/${actualTotalFrames} (${totalRemainingNow} left)${attemptLabel}`;

              const nowMs = Date.now();
              if (nowMs - lastLogMs >= 3000 || (curFrames >= framesInChunk && encFrames >= framesInChunk)) {
                lastLogMs = nowMs;
                console.log(
                  `[Export] ⏳ Chunk ${ci + 1}/${totalChunks} (${totalChunks - (ci + 1)} left) | Chunk frames: ${curFrames}/${framesInChunk} (${chunkRemainingNow} left, enc=${encFrames}) | Total frames: ${totalDoneNow}/${actualTotalFrames} (${totalRemainingNow} left) | ${overallPct}% | ${blendedFps.toFixed(2)} fps | ETA ${formatDuration(etaSec)} | availRAM=${mem.availSys}MB`
                );
              }
            },
          });

          if (!stillActive()) return;

          const chunkValid = await isChunkFileValid(tempChunkFile);
          if (!chunkValid) {
            throw new Error(`Rendered chunk failed integrity check (missing video/audio): ${path.basename(tempChunkFile)}`);
          }

          fs.renameSync(tempChunkFile, chunkFile);
          const chunkElapsedSec = (Date.now() - chunkStartMs) / 1000;
          const chunkSizeMb = fs.statSync(chunkFile).size / 1024 / 1024;
          completedFramesCumulative += framesInChunk;
          renderedFramesNow += framesInChunk;
          renderedElapsedSecNow += chunkElapsedSec;

          const avgFps = renderedFramesNow / Math.max(0.1, renderedElapsedSecNow);
          const remainingFramesNow = Math.max(0, actualTotalFrames - completedFramesCumulative);
          const totalEtaSec = avgFps > 0.02 ? remainingFramesNow / avgFps : 0;

          exportState.completedChunks = ci + 1;
          exportState.remainingChunks = totalChunks - (ci + 1);
          exportState.completedFrames = completedFramesCumulative;
          exportState.remainingFrames = remainingFramesNow;
          exportState.currentChunkFramesDone = framesInChunk;
          exportState.currentChunkFramesRemaining = 0;
          exportState.currentChunkEncodedFrames = framesInChunk;
          exportState.cachedCompletedChunks = ci + 1;
          exportState.cachedTotalChunks = totalChunks;
          exportState.cachedOrientation = cfg.orientation;
          exportState.fps = Number(avgFps.toFixed(2));
          exportState.etaSec = Math.round(totalEtaSec);
          exportState.elapsedSec = Math.round((Date.now() - jobStartMs) / 1000);
          exportState.progress = Math.max(
            exportState.progress,
            basePct + Math.round((completedFramesCumulative / actualTotalFrames) * renderPctSpan)
          );

          console.log(
            `[Export] ✅ Chunk ${ci + 1}/${totalChunks} DONE in ${chunkElapsedSec.toFixed(1)}s (${chunkSizeMb.toFixed(2)} MB) | Chunks left: ${exportState.remainingChunks} | Frames: ${completedFramesCumulative}/${actualTotalFrames} (${remainingFramesNow} left) | ${avgFps.toFixed(2)} fps | ETA ~${formatDuration(totalEtaSec)} | availRAM=${getMemMb().availSys}MB`
          );

          chunkDone = true;
          break;
        } catch (err) {
          if (!stillActive()) return;
          const errMsg = err instanceof Error ? err.message : String(err);
          console.warn(
            `[Export] ⚠️ Chunk ${ci + 1}/${totalChunks} failed (attempt ${attempt}/${MAX_CHUNK_RETRIES}): ${errMsg}`
          );

          if (fs.existsSync(tempChunkFile)) {
            try {
              fs.unlinkSync(tempChunkFile);
            } catch {
              // ignore
            }
          }

          if (attempt < MAX_CHUNK_RETRIES) {
            console.log('[Export] 🔁 Waiting 2.5s before retrying chunk with a fresh isolated worker...');
            await sleep(2500);
          } else {
            throw new Error(`Chunk ${ci + 1}/${totalChunks} failed after ${MAX_CHUNK_RETRIES} attempts: ${errMsg}`);
          }
        }
      }

      if (!chunkDone) {
        throw new Error(`Chunk ${ci + 1}/${totalChunks} did not complete.`);
      }
    }

    if (!stillActive()) return;
    assertJobWithinDeadline();

    exportState.stage = `Joining ${totalChunks} chunks with FFmpeg...`;
    exportState.progress = 90;
    console.log(`[Export] 🔗 Joining ${totalChunks} chunks (${actualTotalFrames} frames) with FFmpeg...`);

    const concatListPath = path.join(jobDir, 'chunks.txt');
    fs.writeFileSync(
      concatListPath,
      chunkPaths.map((p) => `file '${p.replace(/'/g, "'\\''")}'`).join('\n'),
      'utf8'
    );

    const videoOnlyTmp = path.join(jobDir, 'video_only.tmp.mp4');
    const videoOnlyPath = path.join(jobDir, 'video_only.mp4');
    await execFileWithTimeout(
      'ffmpeg',
      [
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
        videoOnlyTmp,
      ],
      FFMPEG_CONCAT_TIMEOUT_MS,
      'FFmpeg chunk concat'
    );
    fs.renameSync(videoOnlyTmp, videoOnlyPath);

    if (!stillActive()) return;

    exportState.stage = `Finalizing ${is4K ? '4K' : '1080p'} MP4 with synced audio...`;
    exportState.progress = 95;
    console.log('[Export] 🎵 Remuxing synced 48kHz stereo AAC audio & faststart metadata...');

    const finalTmpPath = path.join(jobDir, 'final.tmp.mp4');
    const finalMp4Path = path.join(jobDir, 'final.mp4');
    await execFileWithTimeout(
      'ffmpeg',
      [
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
        finalTmpPath,
      ],
      FFMPEG_REMUX_TIMEOUT_MS,
      'FFmpeg audio remux'
    );

    const { stdout: probeOut } = await execFileWithTimeout(
      'ffprobe',
      [
        '-v',
        'error',
        '-show_entries',
        'stream=codec_type,codec_name,width,height,sample_rate,duration',
        '-of',
        'csv=p=0',
        finalTmpPath,
      ],
      FFPROBE_TIMEOUT_MS,
      'ffprobe final verification'
    );
    if (!probeOut.includes('video') || !probeOut.includes('audio')) {
      throw new Error(`Final MP4 missing video or audio stream (probe: ${probeOut.trim()})`);
    }
    const probeInfo = probeOut.trim().replace(/\n/g, ' | ');

    const tmpStat = fs.statSync(finalTmpPath);
    if (tmpStat.size < 20_000) {
      throw new Error(`Final MP4 is unexpectedly small (${tmpStat.size} bytes).`);
    }
    fs.renameSync(finalTmpPath, finalMp4Path);

    const totalWallSec = (Date.now() - jobStartMs) / 1000;
    try {
      fs.writeFileSync(
        path.join(jobDir, 'job.json'),
        JSON.stringify({
          cacheVersion: CACHE_VERSION,
          hasRealAudio: true,
          orientation: cfg.orientation,
          totalChunks,
          totalFrames: actualTotalFrames,
          fileSizeBytes: tmpStat.size,
          bgmUrl: bgmInfo.url,
          completedAt: new Date().toISOString(),
        }),
        'utf8'
      );
    } catch {
      // non-fatal
    }

    activeMp4Path = finalMp4Path;
    runningJobId = null;
    exportState.status = 'ready';
    exportState.progress = 100;
    exportState.stage = 'Export ready to download!';
    exportState.completedChunks = totalChunks;
    exportState.remainingChunks = 0;
    exportState.completedFrames = actualTotalFrames;
    exportState.remainingFrames = 0;
    exportState.currentChunkFramesRemaining = 0;
    exportState.etaSec = 0;
    exportState.elapsedSec = Math.round(totalWallSec);
    exportState.fileSizeBytes = tmpStat.size;
    exportState.error = null;
    console.log(
      `[Export] 🎉 DONE in ${formatDuration(totalWallSec)} | ${(tmpStat.size / 1024 / 1024).toFixed(2)} MB | ${probeInfo} | ${finalMp4Path}`
    );
  } catch (err) {
    if (activeChild) {
      const c = activeChild;
      activeChild = null;
      killChildTree(c);
    }
    if (!stillActive()) return;
    runningJobId = null;
    const msg = err instanceof Error ? err.message : String(err);
    console.error(`[Export] ❌ JOB #${jobId} FAILED: ${msg}`);
    if (err instanceof Error && err.stack) {
      console.error(err.stack);
    }
    exportState.status = 'error';
    exportState.stage = 'Export failed';
    exportState.error = msg;
    exportState.etaSec = 0;
  } finally {
    cleanupStaleRemotionTempDirs();
  }
}

export async function buildMasterAudio(
  outputPath: string,
  _opts?: Record<string, unknown>
): Promise<void> {
  await execFileWithTimeout(
    'ffmpeg',
    [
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
    ],
    30_000,
    'buildMasterAudio'
  );
}

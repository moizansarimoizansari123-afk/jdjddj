import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Player, type PlayerRef } from '@remotion/player';
import {
  Box,
  Cloud,
  Download,
  ExternalLink,
  Grid3X3,
  ImagePlus,
  Monitor,
  Palette,
  RefreshCw,
  RotateCcw,
  Shuffle,
  Smartphone,
  Sun,
  Volume2,
  X,
} from 'lucide-react';
import {
  RubikMosaicComposition,
  type RubikMosaicCompositionProps,
} from '../remotion/RubikMosaicComposition';
import {
  DEFAULT_RUBIK_CONFIG,
  RUBIK_COLORS,
  RUBIK_GRID_OPTIONS,
  RUBIK_LIGHTING_OPTIONS,
  RUBIK_PACE_OPTIONS,
  RUBIK_SAMPLE_IMAGES,
  getAutoRubikDurationSec,
  quantizeImageToRubikMosaic,
  type RubikColorKey,
  type RubikCubeDim,
  type RubikDarkMapping,
  type RubikExportQuality,
  type RubikLightingId,
  type RubikMosaicConfig,
  type RubikOrientation,
  type RubikQuantizeMode,
  type RubikSolvePace,
  type RubikThemeId,
} from '../data/rubikMosaicTypes';
import { drawSeatedRubikCubeFlat } from '../remotion/rubikRenderer3D';

type StudioTab = 'studio' | 'blueprint';

interface ExportStatus {
  status: 'idle' | 'rendering' | 'ready' | 'error';
  progress: number;
  stage: string;
  jobId: number | null;
  orientation: RubikOrientation;
  fileSizeBytes: number;
  error: string | null;
  completedChunks: number;
  totalChunks: number;
  remainingChunks?: number;
  completedFrames?: number;
  totalFrames?: number;
  remainingFrames?: number;
  currentChunkIndex?: number;
  currentChunkFramesDone?: number;
  currentChunkFramesTotal?: number;
  currentChunkFramesRemaining?: number;
  currentChunkEncodedFrames?: number;
  fps?: number;
  etaSec?: number;
  elapsedSec?: number;
  availRamMb?: number;
}

const FPS = 30;
const STORAGE_KEY = 'rubik_mosaic_video_studio_v4';
const PLAYER_COMPONENT = RubikMosaicComposition as unknown as React.FC<Record<string, unknown>>;
const PLAYER_STYLE: React.CSSProperties = { width: '100%', height: '100%', borderRadius: 8 };

function makeRandomSeed(): number {
  return Math.floor(Math.random() * 900_000_000) + 10_000;
}

function formatClock(sec: number): string {
  const safe = Math.max(0, Math.round(sec));
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 MB';
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function loadSavedConfig(): RubikMosaicConfig {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { ...DEFAULT_RUBIK_CONFIG };
    const parsed = JSON.parse(raw) as Partial<RubikMosaicConfig>;
    const cols =
      typeof parsed.cols === 'number' && parsed.cols >= 2 && parsed.cols <= 20
        ? Math.round(parsed.cols)
        : DEFAULT_RUBIK_CONFIG.cols;
    const rows =
      typeof parsed.rows === 'number' && parsed.rows >= 2 && parsed.rows <= 20
        ? Math.round(parsed.rows)
        : DEFAULT_RUBIK_CONFIG.rows;
    const solvePace: RubikSolvePace =
      parsed.solvePace === 'calm' || parsed.solvePace === 'brisk' ? parsed.solvePace : 'natural';
    const scrambleSeed =
      typeof parsed.scrambleSeed === 'number' && Number.isFinite(parsed.scrambleSeed)
        ? Math.floor(parsed.scrambleSeed)
        : DEFAULT_RUBIK_CONFIG.scrambleSeed;
    return {
      imageUrl:
        typeof parsed.imageUrl === 'string' && parsed.imageUrl.trim()
          ? parsed.imageUrl
          : DEFAULT_RUBIK_CONFIG.imageUrl,
      imageLabel:
        typeof parsed.imageLabel === 'string' && parsed.imageLabel.trim()
          ? parsed.imageLabel
          : DEFAULT_RUBIK_CONFIG.imageLabel,
      cols,
      rows,
      cubeDim: parsed.cubeDim === 3 ? 3 : 6,
      scrambleSeed,
      theme: parsed.theme === 'warm-oak' ? 'warm-oak' : 'black-marble',
      showGridNumbers: parsed.showGridNumbers !== false,
      showNotationHud: parsed.showNotationHud === true,
      lighting:
        parsed.lighting === 'golden-hour' || parsed.lighting === 'soft-daylight'
          ? parsed.lighting
          : 'warm-studio',
      frameThickness:
        typeof parsed.frameThickness === 'number'
          ? Math.max(16, Math.min(36, Math.round(parsed.frameThickness)))
          : DEFAULT_RUBIK_CONFIG.frameThickness,
      cubeGap:
        typeof parsed.cubeGap === 'number' && Number.isFinite(parsed.cubeGap)
          ? Math.max(0, Math.min(14, parsed.cubeGap))
          : DEFAULT_RUBIK_CONFIG.cubeGap,
      solvePace,
      quantizeMode: parsed.quantizeMode === 'dither' ? 'dither' : 'nearest',
      darkMapping: parsed.darkMapping === 'black' ? 'black' : 'blue',
      contrast:
        typeof parsed.contrast === 'number' && Number.isFinite(parsed.contrast)
          ? Math.max(0.75, Math.min(1.65, parsed.contrast))
          : DEFAULT_RUBIK_CONFIG.contrast,
      imageZoom:
        typeof parsed.imageZoom === 'number' && Number.isFinite(parsed.imageZoom)
          ? Math.max(1.0, Math.min(1.6, parsed.imageZoom))
          : DEFAULT_RUBIK_CONFIG.imageZoom,
      cameraTracking: parsed.cameraTracking === true,
      exportQuality: parsed.exportQuality === '4k' ? '4k' : '1080p',
      musicVolume:
        typeof parsed.musicVolume === 'number' && Number.isFinite(parsed.musicVolume)
          ? Math.max(0, Math.min(1, parsed.musicVolume))
          : DEFAULT_RUBIK_CONFIG.musicVolume,
      durationSec: getAutoRubikDurationSec(
        cols,
        rows,
        solvePace,
        scrambleSeed,
        parsed.orientation === 'vertical' ? 'vertical' : 'landscape'
      ),
      orientation: parsed.orientation === 'vertical' ? 'vertical' : 'landscape',
    };
  } catch {
    return { ...DEFAULT_RUBIK_CONFIG };
  }
}

async function compressUploadedImage(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read image file'));
    reader.onload = () => {
      const src = typeof reader.result === 'string' ? reader.result : '';
      if (!src) {
        reject(new Error('Invalid image data'));
        return;
      }
      const img = new Image();
      img.onerror = () => reject(new Error('Could not decode uploaded image'));
      img.onload = () => {
        const maxSide = 1400;
        const scale = Math.min(1, maxSide / Math.max(img.width, img.height));
        const w = Math.max(1, Math.round(img.width * scale));
        const h = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(src);
          return;
        }
        ctx.drawImage(img, 0, 0, w, h);
        resolve(canvas.toDataURL('image/jpeg', 0.92));
      };
      img.src = src;
    };
    reader.readAsDataURL(file);
  });
}

const MosaicBlueprintPreview: React.FC<{
  imageUrl: string;
  cols: number;
  rows: number;
  cubeDim: RubikCubeDim;
  quantizeMode: RubikQuantizeMode;
  darkMapping: RubikDarkMapping;
  contrast: number;
  imageZoom: number;
  onCounts?: (counts: Record<RubikColorKey, number>) => void;
}> = ({ imageUrl, cols, rows, cubeDim, quantizeMode, darkMapping, contrast, imageZoom, onCounts }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    let active = true;
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      if (!active) return;
      const canvas = canvasRef.current;
      if (!canvas) return;
      const cell = Math.max(30, Math.min(54, Math.floor(460 / Math.max(cols, rows))));
      const W = cols * cell;
      const H = rows * cell;
      canvas.width = W;
      canvas.height = H;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      const { cubeStickers, colorCounts } = quantizeImageToRubikMosaic(img, cols, rows, {
        cubeDim,
        quantizeMode,
        darkMapping,
        contrast,
        imageZoom,
      });
      onCounts?.(colorCounts);

      ctx.fillStyle = '#121417';
      ctx.fillRect(0, 0, W, H);
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          const stickers = cubeStickers[r * cols + c];
          drawSeatedRubikCubeFlat(ctx, c * cell, r * cell, cell, stickers, 0.85, cubeDim);
        }
      }
    };
    img.src = imageUrl;
    return () => {
      active = false;
    };
  }, [imageUrl, cols, rows, cubeDim, quantizeMode, darkMapping, contrast, imageZoom, onCounts]);

  return (
    <canvas
      ref={canvasRef}
      className="max-w-full max-h-[520px] rounded-md shadow-2xl border border-[#8f663c]/50"
    />
  );
};

export const RubikMosaicStudio: React.FC = () => {
  const [tab, setTab] = useState<StudioTab>('studio');
  const [config, setConfig] = useState<RubikMosaicConfig>(loadSavedConfig);
  const [bgmUrl, setBgmUrl] = useState<string>('/assets/puzzle/bgm_purpose.mp3');
  const [bgmBusy, setBgmBusy] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [exportStatus, setExportStatus] = useState<ExportStatus>({
    status: 'idle',
    progress: 0,
    stage: '',
    jobId: null,
    orientation: 'landscape',
    fileSizeBytes: 0,
    error: null,
    completedChunks: 0,
    totalChunks: 0,
  });
  const [blueprintCounts, setBlueprintCounts] = useState<Record<RubikColorKey, number> | null>(null);
  const [cloudOpen, setCloudOpen] = useState(false);
  const autoOpenedActiveRef = useRef(false);
  const [cloudBusy, setCloudBusy] = useState(false);
  const [cloudError, setCloudError] = useState<string | null>(null);
  const [cloudNotice, setCloudNotice] = useState<string | null>(null);
  const [cloudParts] = useState<number>(10);
  const [cloudStatus, setCloudStatus] = useState<{
    configured: boolean;
    repo: string;
    branch: string;
    isPrivate?: boolean;
    missing: string[];
    tokenValid?: boolean;
    message?: string;
    runs: Array<{
      id: number;
      displayTitle: string;
      status: string;
      conclusion: string | null;
      createdAt: string;
      elapsedSec?: number;
      queuedSec?: number;
      htmlUrl: string;
      completedJobs: number;
      inProgressJobs?: number;
      queuedJobs?: number;
      failedJobs?: number;
      totalJobs: number;
      progressPct: number;
      framesDone?: number;
      framesTotal?: number;
      framesRemaining?: number;
      combinedFps?: number;
      etaSec?: number;
      stage?: string;
      stallWarning?: string | null;
      shards?: Array<{
        jobId: number;
        name: string;
        partIndex: number | null;
        status: string;
        conclusion: string | null;
        currentStep: string;
        elapsedSec: number;
        queuedSec: number;
        framesDone: number;
        framesTotal: number;
        framesRemaining: number;
        fps: number;
        etaSec: number;
        errorMessage: string | null;
      }>;
      downloadUrl: string | null;
      fileSizeBytes: number;
      engine?: 'remotion' | 'blender-shorts' | 'blender-long';
      blenderMode?: 'still' | 'test5s' | 'full';
      assetType?: 'mp4' | 'png';
      previewAssets?: Array<{ name: string; label: string; url: string; size: number }>;
    }>;
  } | null>(null);

  const playerRef = useRef<PlayerRef | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const musicInputRef = useRef<HTMLInputElement | null>(null);
  const pollTimerRef = useRef<number | null>(null);
  const pollFailCountRef = useRef<number>(0);
  const sseRef = useRef<EventSource | null>(null);
  const sseFailCountRef = useRef<number>(0);
  const mountedRef = useRef<boolean>(true);
  const activeRenderingRef = useRef<boolean>(false);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(config));
    } catch {
      // ignore storage quota
    }
  }, [config]);

  const updateConfig = useCallback((patch: Partial<RubikMosaicConfig>) => {
    setConfig((prev) => ({ ...prev, ...patch }));
  }, []);

  const totalCubes = config.cols * config.rows;
  const totalStickers = totalCubes * config.cubeDim * config.cubeDim;
  const activePace =
    RUBIK_PACE_OPTIONS.find((p) => p.id === config.solvePace) ?? RUBIK_PACE_OPTIONS[1];

  const isVertical = config.orientation === 'vertical';
  const compWidth = isVertical ? 720 : 1280;
  const compHeight = isVertical ? 1280 : 720;
  const durationInFrames = Math.max(FPS * 4, Math.round(config.durationSec * FPS));

  const playerInputProps = useMemo<RubikMosaicCompositionProps>(
    () => ({
      imageUrl: config.imageUrl,
      imageLabel: config.imageLabel,
      cols: config.cols,
      rows: config.rows,
      cubeDim: config.cubeDim,
      scrambleSeed: config.scrambleSeed,
      theme: config.theme,
      showGridNumbers: config.showGridNumbers,
      showNotationHud: config.showNotationHud,
      lighting: config.lighting,
      frameThickness: config.frameThickness,
      cubeGap: config.cubeGap,
      solvePace: config.solvePace,
      quantizeMode: config.quantizeMode,
      darkMapping: config.darkMapping,
      contrast: config.contrast,
      imageZoom: config.imageZoom,
      cameraTracking: config.cameraTracking,
      musicVolume: config.musicVolume,
      bgmUrl,
      durationSec: config.durationSec,
      orientation: config.orientation,
    }),
    [config, bgmUrl]
  );

  // Poll BGM status on mount (Rubik mode uses the uploaded Alone melodic lofi track)
  useEffect(() => {
    let alive = true;
    fetch('/api/puzzle/bgm-status?mode=rubik')
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (alive && d?.available && d?.url) setBgmUrl(d.url);
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, []);

  const stopLiveUpdates = useCallback(() => {
    if (pollTimerRef.current !== null) {
      window.clearTimeout(pollTimerRef.current);
      pollTimerRef.current = null;
    }
    if (sseRef.current) {
      sseRef.current.close();
      sseRef.current = null;
    }
  }, []);

  const parseJsonSafe = useCallback(async <T,>(res: Response, fallbackError: string): Promise<T> => {
    const rawText = await res.text();
    let parsed: unknown = null;
    if (rawText) {
      try {
        parsed = JSON.parse(rawText);
      } catch {
        parsed = null;
      }
    }
    if (!res.ok) {
      if (res.status === 429) {
        const err = new Error(
          'Server is temporarily rate-limited. Wait 30 seconds and click Retry Export (cached chunks are saved).'
        ) as Error & { status?: number; retryAfterSec?: number };
        err.status = 429;
        const retryAfter = Number(res.headers.get('Retry-After'));
        if (Number.isFinite(retryAfter) && retryAfter > 0) {
          err.retryAfterSec = Math.min(120, Math.round(retryAfter));
        }
        throw err;
      }
      const apiErr =
        parsed && typeof parsed === 'object' && 'error' in parsed && typeof (parsed as { error?: unknown }).error === 'string'
          ? (parsed as { error: string }).error
          : '';
      const plain = rawText && rawText.length < 180 ? rawText.trim() : '';
      const err = new Error(apiErr || plain || `${fallbackError} (HTTP ${res.status})`) as Error & {
        status?: number;
      };
      err.status = res.status;
      throw err;
    }
    if (parsed === null) {
      throw new Error(fallbackError);
    }
    return parsed as T;
  }, []);

  const applyExportStatus = useCallback((data: ExportStatus) => {
    activeRenderingRef.current = data.status === 'rendering';
    setExportStatus(data);
    if (data.status === 'error' && data.error) {
      console.error('[Export UI] Render failed:', data.error);
    } else if (data.status === 'ready') {
      console.info('[Export UI] Render complete!', {
        sizeBytes: data.fileSizeBytes,
        chunks: data.totalChunks,
      });
    }
  }, []);

  const scheduleFallbackPollRef = useRef<(delayMs?: number) => void>(() => {});
  const connectProgressStreamRef = useRef<() => void>(() => {});

  const scheduleFallbackPoll = useCallback(
    (delayMs = 10_000) => {
      if (!mountedRef.current) return;
      if (pollTimerRef.current !== null) {
        window.clearTimeout(pollTimerRef.current);
        pollTimerRef.current = null;
      }
      pollTimerRef.current = window.setTimeout(async () => {
        pollTimerRef.current = null;
        if (!mountedRef.current) return;
        try {
          const res = await fetch('/api/export/status', { cache: 'no-store' });
          const data = await parseJsonSafe<ExportStatus>(res, 'Could not read export status');
          if (!mountedRef.current) return;
          pollFailCountRef.current = 0;
          setUploadError(null);
          applyExportStatus(data);
          if (data.status === 'rendering') {
            // Try upgrading back to single-connection SSE after a successful poll
            if (typeof EventSource !== 'undefined' && sseFailCountRef.current < 3) {
              connectProgressStreamRef.current();
            } else {
              // Calm 10s interval (only 6 req/min) stays well below proxy rate limits
              scheduleFallbackPollRef.current(10_000);
            }
          }
        } catch (err) {
          if (!mountedRef.current) return;
          const status = (err as { status?: number })?.status;
          const retryAfterSec = (err as { retryAfterSec?: number })?.retryAfterSec;
          pollFailCountRef.current += 1;

          // Never abort an active render due to proxy HTTP 429 rate limits!
          if (status === 429) {
            const waitSec = retryAfterSec ?? Math.min(60, 15 + pollFailCountRef.current * 10);
            console.warn(
              `[Export UI] Proxy rate limit (HTTP 429). Render continues in background; retrying in ${waitSec}s.`
            );
            setExportStatus((prev) =>
              prev.status === 'rendering'
                ? {
                    ...prev,
                    stage: `Live updates paused (rate limit) — render continues in background, checking in ${waitSec}s...`,
                  }
                : prev
            );
            if (activeRenderingRef.current) {
              scheduleFallbackPollRef.current(waitSec * 1000);
            }
            return;
          }

          console.warn(`[Export UI] Status check failed (${pollFailCountRef.current}/15):`, err);
          if (pollFailCountRef.current < 15 && activeRenderingRef.current) {
            const waitSec = Math.min(30, 5 * pollFailCountRef.current);
            setExportStatus((prev) =>
              prev.status === 'rendering'
                ? { ...prev, stage: `Reconnecting to render server (${pollFailCountRef.current}/15)...` }
                : prev
            );
            scheduleFallbackPollRef.current(waitSec * 1000);
          } else if (activeRenderingRef.current) {
            const msg = 'Lost connection while checking export status. Cached chunks are saved — wait a moment and click Retry Export.';
            setUploadError(msg);
            activeRenderingRef.current = false;
            setExportStatus((prev) => ({
              ...prev,
              status: 'error',
              stage: 'Connection lost',
              error: msg,
            }));
          }
        }
      }, delayMs);
    },
    [applyExportStatus, parseJsonSafe]
  );

  const connectProgressStream = useCallback(() => {
    if (!mountedRef.current || typeof EventSource === 'undefined') {
      scheduleFallbackPollRef.current(10_000);
      return;
    }
    stopLiveUpdates();
    try {
      const es = new EventSource('/api/export/events');
      sseRef.current = es;

      es.onmessage = (event) => {
        if (!mountedRef.current) return;
        try {
          const data = JSON.parse(event.data) as ExportStatus;
          sseFailCountRef.current = 0;
          pollFailCountRef.current = 0;
          setUploadError(null);
          applyExportStatus(data);
          if (data.status !== 'rendering') {
            es.close();
            if (sseRef.current === es) sseRef.current = null;
          }
        } catch {
          // ignore malformed event chunk
        }
      };

      es.onerror = () => {
        if (!mountedRef.current) return;
        es.close();
        if (sseRef.current === es) sseRef.current = null;
        if (!activeRenderingRef.current) return;
        sseFailCountRef.current += 1;
        // Wait calmly before falling back so we never spam the proxy
        const delayMs = sseFailCountRef.current <= 2 ? 8_000 : 12_000;
        setExportStatus((prev) =>
          prev.status === 'rendering'
            ? { ...prev, stage: prev.stage.startsWith('Live updates paused') ? prev.stage : 'Reconnecting live progress stream...' }
            : prev
        );
        scheduleFallbackPollRef.current(delayMs);
      };
    } catch {
      scheduleFallbackPollRef.current(10_000);
    }
  }, [applyExportStatus, stopLiveUpdates]);

  scheduleFallbackPollRef.current = scheduleFallbackPoll;
  connectProgressStreamRef.current = connectProgressStream;

  // Check export status once on mount; only subscribe if a render is active
  useEffect(() => {
    mountedRef.current = true;
    scheduleFallbackPoll(50);
    return () => {
      mountedRef.current = false;
      stopLiveUpdates();
    };
  }, [scheduleFallbackPoll, stopLiveUpdates]);

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setUploadError(null);
    try {
      const dataUrl = await compressUploadedImage(file);
      const label = file.name.replace(/\.[^/.]+$/, '').slice(0, 32) || 'Custom Photo';
      updateConfig({ imageUrl: dataUrl, imageLabel: label });
      playerRef.current?.seekTo(0);
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : 'Failed to load image');
    }
  };

  const handleMusicUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setBgmBusy(true);
    setUploadError(null);
    try {
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const r = new FileReader();
        r.onerror = () => reject(new Error('Could not read audio file'));
        r.onload = () => resolve(String(r.result || ''));
        r.readAsDataURL(file);
      });
      const resp = await fetch('/api/puzzle/upload-bgm', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ dataUrl }),
      });
      const json = await parseJsonSafe<{ url?: string; error?: string }>(resp, 'Audio upload failed');
      if (json?.url) setBgmUrl(json.url);
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : 'Music upload failed');
    } finally {
      setBgmBusy(false);
    }
  };

  const startExport = async () => {
    setUploadError(null);
    pollFailCountRef.current = 0;
    sseFailCountRef.current = 0;
    stopLiveUpdates();
    try {
      const res = await fetch('/api/export/start', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          composition: 'rubik',
          bgmUrl,
          ...config,
        }),
      });
      const data = await parseJsonSafe<ExportStatus>(res, 'Could not start export');
      applyExportStatus(data);
      console.info('[Export UI] Export started:', data);
      if (data.status === 'rendering') {
        connectProgressStream();
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Export start failed';
      console.error('[Export UI] Failed to start export:', msg);
      setUploadError(msg);
    }
  };

  const cancelExport = async () => {
    stopLiveUpdates();
    activeRenderingRef.current = false;
    try {
      const res = await fetch('/api/export/cancel', { method: 'POST' });
      const data = await parseJsonSafe<ExportStatus>(res, 'Could not cancel export');
      applyExportStatus(data);
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : 'Could not cancel export');
    }
  };

  const refreshCloudStatus = useCallback(
    async (force = false) => {
      try {
        const res = await fetch(`/api/cloud-export/status${force ? '?force=1' : ''}`, {
          cache: 'no-store',
        });
        const data = await parseJsonSafe<NonNullable<typeof cloudStatus>>(
          res,
          'Could not check GitHub Cloud Render status'
        );
        if (mountedRef.current) {
          setCloudStatus(data);
          if (force && !data.message) setCloudError(null);
        }
      } catch (err) {
        if (mountedRef.current) {
          setCloudError(err instanceof Error ? err.message : 'Could not check cloud status');
        }
      }
    },
    [parseJsonSafe]
  );

  const isActiveRunStatus = (s?: string | null) => {
    const v = String(s || '').toLowerCase();
    return v === 'queued' || v === 'in_progress' || v === 'waiting' || v === 'pending' || v === 'requested';
  };

  const activeCloudRun = cloudStatus?.runs?.find((r) => isActiveRunStatus(r.status)) || null;
  const hasActiveCloudRun = Boolean(activeCloudRun);
  const cloudStatusChecking = cloudStatus === null;
  const startButtonsLocked = cloudBusy || hasActiveCloudRun || cloudStatusChecking;

  // Always check GitHub on app load (even after laptop restart/power cut!) so live renders show immediately!
  useEffect(() => {
    void refreshCloudStatus(false);
  }, [refreshCloudStatus]);

  // Auto-open the Cloud Render drawer once when an in-progress/queued render is found on GitHub
  useEffect(() => {
    if (hasActiveCloudRun && !autoOpenedActiveRef.current) {
      autoOpenedActiveRef.current = true;
      setCloudOpen(true);
    }
    if (!hasActiveCloudRun) {
      autoOpenedActiveRef.current = false;
    }
  }, [hasActiveCloudRun]);

  // Keep polling faster while panel is open or a render is active in the background
  useEffect(() => {
    if (!cloudOpen && !hasActiveCloudRun) return;
    const ms = hasActiveCloudRun ? 20_000 : 30_000;
    const id = window.setInterval(() => {
      void refreshCloudStatus(false);
    }, ms);
    return () => window.clearInterval(id);
  }, [cloudOpen, hasActiveCloudRun, refreshCloudStatus]);

  const startCloudRender = async () => {
    if (cloudStatusChecking) {
      setCloudOpen(true);
      setCloudError('Checking GitHub for an active render — please wait a second.');
      return;
    }
    if (hasActiveCloudRun) {
      setCloudOpen(true);
      setCloudError('A cloud render is already running. Wait for it to finish or click Cancel first.');
      return;
    }
    setCloudOpen(true);
    setCloudError(null);
    setCloudNotice(null);
    setCloudBusy(true);
    try {
      const res = await fetch('/api/cloud-export/start', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          bgmUrl,
          parts: cloudParts,
          ...config,
        }),
      });
      const data = await parseJsonSafe<{
        jobId: string;
        repo: string;
        parts: number;
        actionsUrl: string;
      }>(res, 'Could not start GitHub cloud render');
      setCloudNotice(
        `Queued on GitHub (${data.parts} parallel runners). You can close your laptop now!`
      );
      window.setTimeout(() => {
        if (mountedRef.current) void refreshCloudStatus(true);
      }, 3500);
    } catch (err) {
      setCloudError(err instanceof Error ? err.message : 'Could not start cloud render');
      void refreshCloudStatus(true);
    } finally {
      setCloudBusy(false);
    }
  };

  const startBlenderShorts = async (blenderMode: 'still' | 'test5s' | 'full') => {
    if (cloudStatusChecking) {
      setCloudOpen(true);
      setCloudError('Checking GitHub for an active render — please wait a second.');
      return;
    }
    if (hasActiveCloudRun) {
      setCloudOpen(true);
      setCloudError('A cloud render is already running. Wait for it to finish or click Cancel first.');
      return;
    }
    setCloudOpen(true);
    setCloudError(null);
    setCloudNotice(null);
    setCloudBusy(true);
    try {
      const res = await fetch('/api/cloud-export/start', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          engine: 'blender-shorts',
          blenderMode,
          bgmUrl,
          parts: blenderMode === 'still' ? 1 : cloudParts,
          ...config,
          orientation: 'vertical',
        }),
      });
      const data = await parseJsonSafe<{
        jobId: string;
        repo: string;
        parts: number;
        actionsUrl: string;
      }>(res, 'Could not start Blender 3D Shorts render');
      const modeLabel =
        blenderMode === 'still'
          ? '3D Still preview (1 runner)'
          : blenderMode === 'test5s'
            ? `5s 3D Test (${data.parts}× runners)`
            : `Full 3D Shorts (${data.parts}× runners)`;
      setCloudNotice(`Blender Cycles ${modeLabel} queued on GitHub. You can close your laptop now!`);
      window.setTimeout(() => {
        if (mountedRef.current) void refreshCloudStatus(true);
      }, 3500);
    } catch (err) {
      setCloudError(err instanceof Error ? err.message : 'Could not start Blender 3D Shorts render');
      void refreshCloudStatus(true);
    } finally {
      setCloudBusy(false);
    }
  };

  const startBlenderLong = async (blenderMode: 'still' | 'test5s' | 'full') => {
    if (cloudStatusChecking) {
      setCloudOpen(true);
      setCloudError('Checking GitHub for an active render — please wait a second.');
      return;
    }
    if (hasActiveCloudRun) {
      setCloudOpen(true);
      setCloudError('A cloud render is already running. Wait for it to finish or click Cancel first.');
      return;
    }
    setCloudOpen(true);
    setCloudError(null);
    setCloudNotice(null);
    setCloudBusy(true);
    try {
      const res = await fetch('/api/cloud-export/start', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          engine: 'blender-long',
          blenderMode,
          bgmUrl,
          parts: blenderMode === 'still' ? 1 : cloudParts,
          ...config,
          orientation: 'landscape',
        }),
      });
      const data = await parseJsonSafe<{
        jobId: string;
        repo: string;
        parts: number;
        actionsUrl: string;
      }>(res, 'Could not start Blender 3D Long render');
      const modeLabel =
        blenderMode === 'still'
          ? '16:9 POV 3D Still (1 runner)'
          : blenderMode === 'test5s'
            ? `16:9 POV 3D Test (${data.parts}× runners)`
            : `Full 16:9 POV 3D Long (${data.parts}× runners)`;
      setCloudNotice(`Blender Cycles ${modeLabel} queued on GitHub. You can close your laptop now!`);
      window.setTimeout(() => {
        if (mountedRef.current) void refreshCloudStatus(true);
      }, 3500);
    } catch (err) {
      setCloudError(err instanceof Error ? err.message : 'Could not start Blender 3D Long render');
      void refreshCloudStatus(true);
    } finally {
      setCloudBusy(false);
    }
  };

  const clearOldCloudRuns = async () => {
    setCloudError(null);
    setCloudBusy(true);
    try {
      const res = await fetch('/api/cloud-export/cleanup', { method: 'POST' });
      const data = await parseJsonSafe<{ deletedRuns: number; deletedReleases: number }>(
        res,
        'Could not clear old cloud renders'
      );
      setCloudNotice(`Cleaned up ${data.deletedRuns} old run(s) & ${data.deletedReleases} release(s).`);
      void refreshCloudStatus(true);
    } catch (err) {
      setCloudError(err instanceof Error ? err.message : 'Could not clear old renders');
    } finally {
      setCloudBusy(false);
    }
  };

  const cancelCloudRun = async (runId: number) => {
    setCloudError(null);
    try {
      const res = await fetch('/api/cloud-export/cancel', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ runId }),
      });
      await parseJsonSafe<{ ok: boolean }>(res, 'Could not cancel cloud run');
      window.setTimeout(() => {
        if (mountedRef.current) void refreshCloudStatus(true);
      }, 1500);
    } catch (err) {
      setCloudError(err instanceof Error ? err.message : 'Could not cancel cloud run');
    }
  };

  const isSafeHttpsUrl = (url: string | null | undefined): boolean =>
    Boolean(url && /^https:\/\//i.test(url));

  const applyGrid = (cols: number, rows: number) => {
    const durationSec = getAutoRubikDurationSec(
      cols,
      rows,
      config.solvePace,
      config.scrambleSeed,
      config.orientation
    );
    updateConfig({ cols, rows, durationSec });
    playerRef.current?.seekTo(0);
  };

  const applyPace = (solvePace: RubikSolvePace) => {
    const durationSec = getAutoRubikDurationSec(
      config.cols,
      config.rows,
      solvePace,
      config.scrambleSeed,
      config.orientation
    );
    updateConfig({ solvePace, durationSec });
  };

  const applyOrientation = (orientation: RubikOrientation) => {
    const durationSec = getAutoRubikDurationSec(
      config.cols,
      config.rows,
      config.solvePace,
      config.scrambleSeed,
      orientation
    );
    updateConfig({ orientation, durationSec });
    playerRef.current?.seekTo(0);
  };

  return (
    <div className="min-h-screen bg-[#0b0c0e] text-zinc-100 flex flex-col">
      <input
        ref={fileInputRef}
        type="file"
        accept="image/png,image/jpeg,image/webp"
        className="hidden"
        onChange={handleImageUpload}
      />
      <input
        ref={musicInputRef}
        type="file"
        accept="audio/*"
        className="hidden"
        onChange={handleMusicUpload}
      />

      {/* TOP HEADER */}
      <header className="sticky top-0 z-40 h-14 px-4 lg:px-6 bg-[#0d0f13]/95 backdrop-blur border-b border-white/10 flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-8 h-8 rounded-lg bg-[#d9924c] grid grid-cols-3 grid-rows-3 gap-[1.5px] p-[3px] shrink-0 shadow">
            {['#C91D26', '#FFD300', '#0047AB', '#009B4D', '#F2F1EC', '#F76408', '#0047AB', '#C91D26', '#FFD300'].map(
              (c, i) => (
                <span key={i} className="rounded-[1px]" style={{ backgroundColor: c }} />
              )
            )}
          </div>
          <div className="min-w-0">
            <div className="text-sm font-bold tracking-tight text-white truncate">
              Rubik&apos;s Mosaic Video Studio
            </div>
            <div className="text-[10.5px] text-zinc-400 font-mono truncate tabular-nums">
              {totalCubes} Cubes · {totalStickers} Stickers ·{' '}
              {isVertical ? 'Spiral Snap-In' : `~${activePace.targetCubeSec.toFixed(1)}s/cube`} ·{' '}
              {formatClock(config.durationSec)}
            </div>
          </div>
        </div>

        <nav className="hidden sm:flex items-center gap-1 p-1 rounded-lg bg-[#14171d] border border-white/10">
          <button
            type="button"
            onClick={() => setTab('studio')}
            className={`px-3 py-1 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
              tab === 'studio' ? 'bg-white text-zinc-950' : 'text-zinc-400 hover:text-white'
            }`}
          >
            Video Studio
          </button>
          <button
            type="button"
            onClick={() => setTab('blueprint')}
            className={`px-3 py-1 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
              tab === 'blueprint' ? 'bg-white text-zinc-950' : 'text-zinc-400 hover:text-white'
            }`}
          >
            Mosaic Blueprint
          </button>
        </nav>

        <div className="flex items-center gap-2 shrink-0">
          <div className="flex items-center rounded-lg bg-[#14171d] border border-white/10 p-0.5">
            <button
              type="button"
              title="Landscape 16:9"
              onClick={() => applyOrientation('landscape')}
              className={`px-2 py-1 rounded-md flex items-center gap-1 text-[11px] font-medium cursor-pointer ${
                !isVertical ? 'bg-[#d9924c] text-zinc-950' : 'text-zinc-400 hover:text-white'
              }`}
            >
              <Monitor className="w-3.5 h-3.5" />
              <span className="hidden md:inline">16:9</span>
            </button>
            <button
              type="button"
              title="Shorts 9:16"
              onClick={() => applyOrientation('vertical')}
              className={`px-2 py-1 rounded-md flex items-center gap-1 text-[11px] font-medium cursor-pointer ${
                isVertical ? 'bg-[#d9924c] text-zinc-950' : 'text-zinc-400 hover:text-white'
              }`}
            >
              <Smartphone className="w-3.5 h-3.5" />
              <span className="hidden md:inline">9:16</span>
            </button>
          </div>

          <button
            type="button"
            onClick={() => {
              setCloudOpen((prev) => !prev);
              setCloudError(null);
            }}
            title="Fast parallel cloud render on GitHub Actions (keeps running even if laptop closes)"
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-semibold cursor-pointer transition-colors ${
              hasActiveCloudRun
                ? 'bg-emerald-500/20 border-emerald-400/70 text-emerald-200 animate-pulse'
                : cloudOpen
                  ? 'bg-sky-500/20 border-sky-400/60 text-sky-200'
                  : 'bg-[#14171d] border-white/15 hover:border-sky-400/50 text-zinc-200'
            }`}
          >
            <Cloud className={`w-3.5 h-3.5 ${hasActiveCloudRun ? 'text-emerald-300' : 'text-sky-300'}`} />
            <span className="hidden sm:inline">
              {hasActiveCloudRun
                ? `Rendering ${Math.round(activeCloudRun?.progressPct ?? 0)}%`
                : 'Cloud Render'}
            </span>
          </button>

          {exportStatus.status === 'rendering' ? (
            <button
              type="button"
              onClick={cancelExport}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-red-600/90 hover:bg-red-500 text-white text-xs font-semibold cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
              Cancel ({exportStatus.progress}%)
            </button>
          ) : (
            <button
              type="button"
              onClick={startExport}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[#d9924c] hover:bg-[#e3a05d] text-zinc-950 text-xs font-bold cursor-pointer transition-colors"
            >
              <Download className="w-3.5 h-3.5" />
              Export MP4
            </button>
          )}
        </div>
      </header>

      {/* GITHUB CLOUD RENDER PANEL */}
      {cloudOpen && (
        <div className="px-4 lg:px-6 py-3 bg-[#101620] border-b border-sky-400/20 flex flex-col gap-2.5 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2 min-w-0">
              <Cloud className="w-4 h-4 text-sky-300 shrink-0" />
              <span className="font-semibold text-white">
                GitHub Actions Fast Cloud Render
              </span>
              {cloudStatus?.configured && cloudStatus.isPrivate === true && (
                <span className="px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-200 font-mono text-[10px] font-bold uppercase">
                  PRIVATE · 5-job cap
                </span>
              )}
              {cloudStatus?.configured && cloudStatus.isPrivate === false && (
                <span className="px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-300 font-mono text-[10px] font-bold uppercase">
                  Public · Free
                </span>
              )}
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <span className="px-2 py-0.5 rounded bg-sky-500/15 border border-sky-400/30 text-sky-200 font-mono text-[10.5px] font-bold">
                10× Auto
              </span>
              <button
                type="button"
                disabled={cloudBusy}
                onClick={() => void clearOldCloudRuns()}
                title="Delete completed old cloud runs & releases to keep GitHub and UI clean"
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-white/5 hover:bg-white/15 disabled:opacity-50 text-zinc-200 cursor-pointer"
              >
                <X className="w-3 h-3" />
                Clear Old
              </button>
              <button
                type="button"
                onClick={() => void refreshCloudStatus(true)}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-white/5 hover:bg-white/10 text-zinc-200 cursor-pointer"
              >
                <RefreshCw className="w-3 h-3" />
                Refresh
              </button>
              <button
                type="button"
                disabled={startButtonsLocked}
                onClick={() => void startCloudRender()}
                title={
                  cloudStatusChecking
                    ? 'Checking GitHub for an active render...'
                    : hasActiveCloudRun
                      ? 'A cloud render is already running — wait for it to finish or cancel it first'
                      : 'Start a new cloud render at full 10× parallel speed on GitHub Actions'
                }
                className="inline-flex items-center gap-1.5 px-3 py-1 rounded-md bg-sky-500 hover:bg-sky-400 disabled:opacity-50 disabled:cursor-not-allowed text-zinc-950 font-bold cursor-pointer"
              >
                <Cloud className="w-3.5 h-3.5" />
                {cloudBusy
                  ? 'Starting...'
                  : cloudStatusChecking
                    ? 'Checking...'
                    : hasActiveCloudRun
                      ? 'Render in progress...'
                      : 'Start Cloud Render'}
              </button>
              <button
                type="button"
                onClick={() => setCloudOpen(false)}
                className="p-1 rounded-md text-zinc-400 hover:text-white cursor-pointer"
                aria-label="Close cloud panel"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {/* Blender Cycles 3D Shorts (9:16 vertical only) */}
          <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-lg bg-amber-500/10 border border-amber-400/25">
            <div className="flex flex-wrap items-center gap-2 min-w-0">
              <Box className="w-3.5 h-3.5 text-amber-300 shrink-0" />
              <span className="font-semibold text-amber-100">Blender 3D Shorts (9:16)</span>
              <span className="text-[10.5px] text-amber-200/80">
                Real Cycles plastic, marble reflections &amp; studio lighting
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-1.5 shrink-0">
              <button
                type="button"
                disabled={startButtonsLocked}
                onClick={() => void startBlenderShorts('still')}
                title="Render 3 storyboard 3D hero preview frames (~1–2 min)"
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-amber-400 hover:bg-amber-300 disabled:opacity-50 disabled:cursor-not-allowed text-zinc-950 font-bold text-[11px] cursor-pointer"
              >
                <Box className="w-3 h-3" />
                3D Still
              </button>
              <button
                type="button"
                disabled={startButtonsLocked}
                onClick={() => void startBlenderShorts('test5s')}
                title="Render a fast 5-second animated Blender 3D Shorts test clip"
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-white/10 hover:bg-white/20 disabled:opacity-50 disabled:cursor-not-allowed text-amber-100 border border-amber-400/35 font-semibold text-[11px] cursor-pointer"
              >
                5s 3D Test
              </button>
              <button
                type="button"
                disabled={startButtonsLocked}
                onClick={() => void startBlenderShorts('full')}
                title="Render full 9:16 Blender 3D Shorts MP4 with Alone BGM & SFX"
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-white/10 hover:bg-white/20 disabled:opacity-50 disabled:cursor-not-allowed text-amber-100 border border-amber-400/35 font-semibold text-[11px] cursor-pointer"
              >
                Full 3D Shorts
              </button>
            </div>
          </div>

          {/* Blender Cycles 3D Long Video (16:9 POV with realistic male hands) */}
          <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-lg bg-emerald-500/10 border border-emerald-400/25">
            <div className="flex flex-wrap items-center gap-2 min-w-0">
              <Monitor className="w-3.5 h-3.5 text-emerald-300 shrink-0" />
              <span className="font-semibold text-emerald-100">Blender 3D Long (16:9 POV)</span>
              <span className="text-[10.5px] text-emerald-200/80">
                Drop hook, left pile, real male hands, tight seamless frame &amp; 10s hold
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-1.5 shrink-0">
              <button
                type="button"
                disabled={startButtonsLocked}
                onClick={() => void startBlenderLong('still')}
                title="Render 5 ultra-realistic 16:9 POV storyboard previews (~1–2 min)"
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-emerald-400 hover:bg-emerald-300 disabled:opacity-50 disabled:cursor-not-allowed text-zinc-950 font-bold text-[11px] cursor-pointer"
              >
                <Monitor className="w-3 h-3" />
                3D Still
              </button>
              <button
                type="button"
                disabled={startButtonsLocked}
                onClick={() => void startBlenderLong('test5s')}
                title="Render a fast 6s 16:9 POV test: drop hook, gather left, male hand & centered reveal"
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-white/10 hover:bg-white/20 disabled:opacity-50 disabled:cursor-not-allowed text-emerald-100 border border-emerald-400/35 font-semibold text-[11px] cursor-pointer"
              >
                6s 3D Test
              </button>
              <button
                type="button"
                disabled={startButtonsLocked}
                onClick={() => void startBlenderLong('full')}
                title="Render full 16:9 POV Blender 3D Long MP4 with real male hands & 10s end hold"
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-white/10 hover:bg-white/20 disabled:opacity-50 disabled:cursor-not-allowed text-emerald-100 border border-emerald-400/35 font-semibold text-[11px] cursor-pointer"
              >
                Full 3D Long
              </button>
            </div>
          </div>

          {cloudNotice && (
            <div className="text-emerald-300 text-[11.5px] font-medium">{cloudNotice}</div>
          )}
          {(cloudError || cloudStatus?.message) && (
            <div className="px-3 py-2 rounded-lg bg-amber-500/10 border border-amber-400/30 text-amber-200 text-[11.5px] break-words">
              {cloudError || cloudStatus?.message}
            </div>
          )}

          {cloudStatus?.configured && cloudStatus.runs.length > 0 && (
            <div className="flex flex-col gap-2 pt-1 border-t border-white/10">
              {cloudStatus.runs.map((run) => {
                const isRunning = run.status === 'queued' || run.status === 'in_progress';
                const isDoneOk = run.status === 'completed' && run.conclusion === 'success';
                return (
                  <div
                    key={run.id}
                    className="flex flex-col gap-2 px-3 py-2.5 rounded-lg bg-white/5 border border-white/10"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2.5 min-w-0 flex-1">
                        <span
                          className={`text-[10.5px] font-mono font-bold uppercase px-1.5 py-0.5 rounded shrink-0 ${
                            isDoneOk
                              ? 'bg-emerald-500/20 text-emerald-300'
                              : isRunning
                                ? 'bg-sky-500/20 text-sky-300'
                                : 'bg-red-500/20 text-red-300'
                          }`}
                        >
                          {isDoneOk
                            ? 'ready'
                            : isRunning
                              ? (run.inProgressJobs ?? 0) > 0
                                ? 'rendering'
                                : 'queued'
                              : run.conclusion || run.status}
                        </span>
                        {(run.engine === 'blender-shorts' || run.engine === 'blender-long') && (
                          <span
                            className={`text-[10px] font-mono font-bold uppercase px-1.5 py-0.5 rounded shrink-0 ${
                              run.engine === 'blender-long'
                                ? 'bg-emerald-500/20 text-emerald-200'
                                : 'bg-amber-500/20 text-amber-200'
                            }`}
                          >
                            {run.engine === 'blender-long' ? 'Blender 3D Long' : 'Blender 3D'}
                          </span>
                        )}
                        <span className="text-zinc-100 truncate font-semibold">{run.displayTitle}</span>
                        <span className="font-mono text-sky-300 font-bold tabular-nums shrink-0">
                          {run.progressPct}%
                        </span>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        {isRunning && (
                          <button
                            type="button"
                            onClick={() => void cancelCloudRun(run.id)}
                            className="px-2 py-1 rounded bg-red-600/80 hover:bg-red-500 text-white text-[11px] font-semibold cursor-pointer"
                          >
                            Cancel
                          </button>
                        )}
                        {isSafeHttpsUrl(run.htmlUrl) && (
                          <a
                            href={run.htmlUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 px-2 py-1 rounded bg-white/10 hover:bg-white/15 text-zinc-200 text-[11px]"
                          >
                            <ExternalLink className="w-3 h-3" />
                            GitHub
                          </a>
                        )}
                        {isDoneOk && isSafeHttpsUrl(run.downloadUrl) && (
                          <a
                            href={run.downloadUrl!}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-emerald-500 hover:bg-emerald-400 text-zinc-950 font-bold text-[11px]"
                          >
                            {run.assetType === 'png' ? (
                              <>
                                <ExternalLink className="w-3 h-3" />
                                View 3D Preview
                                {run.fileSizeBytes > 0 ? ` (${formatBytes(run.fileSizeBytes)})` : ''}
                              </>
                            ) : (
                              <>
                                <Download className="w-3 h-3" />
                                Download MP4
                                {run.fileSizeBytes > 0 ? ` (${formatBytes(run.fileSizeBytes)})` : ''}
                              </>
                            )}
                          </a>
                        )}
                      </div>
                    </div>

                    {/* Progress bar + summary counters (frames, fps, eta, elapsed, jobs) */}
                    <div className="w-full h-1.5 rounded-full bg-white/10 overflow-hidden">
                      <div
                        className={`h-full transition-all duration-300 ${
                          isDoneOk ? 'bg-emerald-400' : isRunning ? 'bg-sky-400' : 'bg-red-400'
                        }`}
                        style={{ width: `${Math.max(4, run.progressPct)}%` }}
                      />
                    </div>
                    <div className="flex flex-wrap items-center gap-x-4 gap-y-0.5 text-[11px] font-mono text-zinc-300 tabular-nums">
                      {run.stage && <span className="text-zinc-200 font-sans">{run.stage}</span>}
                      <span>
                        Jobs: <strong>{run.completedJobs}/{run.totalJobs}</strong>
                        {Boolean(run.inProgressJobs) ? ` (${run.inProgressJobs} active)` : ''}
                        {Boolean(run.queuedJobs) ? ` (${run.queuedJobs} queued)` : ''}
                        {Boolean(run.failedJobs) ? ` (${run.failedJobs} failed)` : ''}
                      </span>
                      {Boolean(run.framesTotal && run.framesTotal > 0) && (
                        <span>
                          Frames: <strong>{run.framesDone ?? 0}/{run.framesTotal}</strong> ({run.framesRemaining ?? 0} left)
                        </span>
                      )}
                      {Boolean(run.combinedFps && run.combinedFps > 0) && (
                        <span>{run.combinedFps?.toFixed(2)} fps total</span>
                      )}
                      {Boolean(run.etaSec && run.etaSec > 0) && (
                        <span>ETA {formatClock(run.etaSec ?? 0)}</span>
                      )}
                      {Boolean(run.elapsedSec && run.elapsedSec > 0) && (
                        <span>Elapsed {formatClock(run.elapsedSec ?? 0)}</span>
                      )}
                    </div>

                    {run.previewAssets && run.previewAssets.length > 0 && (
                      <div className="flex flex-wrap items-center gap-1.5 pt-1">
                        <span className="text-[10.5px] font-semibold text-zinc-300 mr-1">
                          Storyboard Previews:
                        </span>
                        {run.previewAssets.map((pa) =>
                          isSafeHttpsUrl(pa.url) ? (
                            <a
                              key={pa.name}
                              href={pa.url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-emerald-500/15 hover:bg-emerald-500/30 border border-emerald-400/35 text-emerald-200 text-[11px] font-semibold"
                            >
                              <ExternalLink className="w-3 h-3" />
                              {pa.label}
                              {pa.size > 0 ? ` (${formatBytes(pa.size)})` : ''}
                            </a>
                          ) : null
                        )}
                      </div>
                    )}

                    {run.stallWarning && (
                      <div className="px-2.5 py-1.5 rounded bg-amber-500/15 border border-amber-400/35 text-amber-200 text-[11px] leading-relaxed">
                        {run.stallWarning}
                      </div>
                    )}

                    {/* Per-shard live status grid */}
                    {run.shards && run.shards.length > 0 && (
                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-1.5 pt-1">
                        {run.shards.map((sh) => {
                          const shOk = sh.status === 'completed' && sh.conclusion === 'success';
                          const shFail =
                            sh.status === 'completed' &&
                            sh.conclusion !== null &&
                            sh.conclusion !== 'success' &&
                            sh.conclusion !== 'skipped';
                          const shActive = sh.status === 'in_progress';
                          return (
                            <div
                              key={sh.jobId}
                              className={`px-2 py-1.5 rounded border text-[10.5px] font-mono flex flex-col gap-0.5 ${
                                shOk
                                  ? 'bg-emerald-500/10 border-emerald-400/25 text-emerald-200'
                                  : shFail
                                    ? 'bg-red-500/10 border-red-400/30 text-red-200'
                                    : shActive
                                      ? 'bg-sky-500/10 border-sky-400/30 text-sky-100'
                                      : 'bg-white/[0.03] border-white/10 text-zinc-400'
                              }`}
                            >
                              <div className="flex items-center justify-between gap-1">
                                <span className="font-bold truncate">{sh.name}</span>
                                <span className="shrink-0 uppercase text-[9.5px]">
                                  {shOk ? 'done' : shFail ? sh.conclusion : shActive ? 'running' : 'queued'}
                                </span>
                              </div>
                              <div className="truncate font-sans text-[10px] opacity-90">
                                {sh.framesTotal > 0
                                  ? `${sh.framesDone}/${sh.framesTotal}f (${sh.framesRemaining} left)${sh.fps > 0 ? ` · ${sh.fps.toFixed(1)}fps` : ''}`
                                  : sh.errorMessage || sh.currentStep}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          {cloudStatus?.configured && cloudStatus.runs.length === 0 && !cloudStatus.message && (
            <div className="text-[11px] text-zinc-400">
              Connected to <strong className="text-zinc-200">{cloudStatus.repo}</strong> ({cloudStatus.branch}).
              Click <strong className="text-sky-300">Start Cloud Render</strong> or pick a Blender 3D mode to run at full <strong>10× Auto</strong> speed.
              (Note: Public repo jobs are publicly visible — avoid private personal photos.)
            </div>
          )}
        </div>
      )}

      {/* EXPORT PROGRESS / READY BANNER */}
      {(exportStatus.status === 'rendering' ||
        exportStatus.status === 'ready' ||
        exportStatus.status === 'error' ||
        uploadError) && (
        <div className="px-4 lg:px-6 py-2.5 bg-[#14171d] border-b border-white/10 flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex flex-col gap-1 min-w-0 flex-1">
            {exportStatus.status === 'rendering' && (
              <>
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-40 h-1.5 rounded-full bg-white/10 overflow-hidden shrink-0">
                    <div
                      className="h-full bg-[#d9924c] transition-all duration-300"
                      style={{ width: `${Math.max(4, exportStatus.progress)}%` }}
                    />
                  </div>
                  <span className="font-mono text-[#e3a05d] font-semibold tabular-nums shrink-0">
                    {exportStatus.progress}%
                  </span>
                  <span className="text-zinc-200 truncate">{exportStatus.stage}</span>
                </div>
                <div className="flex flex-wrap items-center gap-x-4 gap-y-0.5 text-[11px] font-mono text-zinc-400 tabular-nums">
                  <span>
                    Chunks:{' '}
                    <strong className="text-zinc-200">
                      {exportStatus.completedChunks}/{exportStatus.totalChunks}
                    </strong>{' '}
                    ({exportStatus.remainingChunks ?? Math.max(0, exportStatus.totalChunks - exportStatus.completedChunks)} left)
                  </span>
                  {Boolean(exportStatus.currentChunkFramesTotal) && (
                    <span>
                      Chunk #{exportStatus.currentChunkIndex || exportStatus.completedChunks + 1} frames:{' '}
                      <strong className="text-zinc-200">
                        {exportStatus.currentChunkFramesDone ?? 0}/{exportStatus.currentChunkFramesTotal}
                      </strong>{' '}
                      ({exportStatus.currentChunkFramesRemaining ?? Math.max(0, (exportStatus.currentChunkFramesTotal ?? 0) - (exportStatus.currentChunkFramesDone ?? 0))} left)
                    </span>
                  )}
                  {Boolean(exportStatus.totalFrames) && (
                    <span>
                      Total frames:{' '}
                      <strong className="text-zinc-200">
                        {exportStatus.completedFrames ?? 0}/{exportStatus.totalFrames}
                      </strong>{' '}
                      ({exportStatus.remainingFrames ?? Math.max(0, (exportStatus.totalFrames ?? 0) - (exportStatus.completedFrames ?? 0))} left)
                    </span>
                  )}
                  {Boolean(exportStatus.fps && exportStatus.fps > 0) && (
                    <span>{exportStatus.fps?.toFixed(2)} fps</span>
                  )}
                  {Boolean(exportStatus.etaSec && exportStatus.etaSec > 0) && (
                    <span>ETA {formatClock(exportStatus.etaSec ?? 0)}</span>
                  )}
                </div>
              </>
            )}
            {exportStatus.status === 'ready' && (
              <span className="text-emerald-400 font-medium">
                MP4 ready ({formatBytes(exportStatus.fileSizeBytes)}) — {exportStatus.orientation === 'vertical' ? '9:16 Shorts' : '16:9 Landscape'}
                {exportStatus.totalFrames ? ` · ${exportStatus.totalFrames} frames · ${exportStatus.totalChunks} chunks` : ''}
              </span>
            )}
            {(exportStatus.status === 'error' || uploadError) && (
              <span className="text-red-400 font-medium break-words">
                {uploadError || exportStatus.error}
              </span>
            )}
          </div>
          {exportStatus.status === 'error' && (
            <button
              type="button"
              onClick={startExport}
              className="inline-flex items-center gap-1.5 px-3 py-1 rounded-md bg-[#d9924c] hover:bg-[#e3a05d] text-zinc-950 font-bold cursor-pointer shrink-0"
            >
              Retry Export
            </button>
          )}
          {exportStatus.status === 'ready' && (
            <a
              href="/api/export/download"
              download
              className="inline-flex items-center gap-1.5 px-3 py-1 rounded-md bg-emerald-500 hover:bg-emerald-400 text-zinc-950 font-bold shrink-0"
            >
              <Download className="w-3.5 h-3.5" />
              Download MP4
            </a>
          )}
        </div>
      )}

      {/* MAIN STUDIO VIEW */}
      {tab === 'studio' && (
        <main className="flex-1 flex flex-col lg:flex-row min-h-0">
          {/* LIVE PREVIEW CANVAS */}
          <section className="flex-1 p-4 lg:p-6 flex flex-col items-center justify-center gap-4 min-w-0 bg-[radial-gradient(circle_at_50%_20%,rgba(217,146,76,0.08),transparent_55%)]">
            <div
              className={`w-full flex items-center justify-center ${
                isVertical ? 'max-w-[390px]' : 'max-w-[960px]'
              }`}
            >
              <div
                className="w-full rounded-xl overflow-hidden border border-white/15 bg-[#120e0a] shadow-[0_24px_60px_rgba(0,0,0,0.65)]"
                style={{ aspectRatio: isVertical ? '9 / 16' : '16 / 9' }}
              >
                <Player
                  ref={playerRef}
                  component={PLAYER_COMPONENT}
                  inputProps={playerInputProps as unknown as Record<string, unknown>}
                  durationInFrames={durationInFrames}
                  compositionWidth={compWidth}
                  compositionHeight={compHeight}
                  fps={FPS}
                  controls
                  autoPlay={false}
                  loop
                  clickToPlay
                  style={PLAYER_STYLE}
                  acknowledgeRemotionLicense
                />
              </div>
            </div>

            <div className="w-full max-w-[960px] flex flex-wrap items-center justify-between gap-2 text-[11px] text-zinc-400 px-1">
              <div className="flex items-center gap-3">
                <span className="inline-flex items-center gap-1.5 text-zinc-300">
                  <Box className="w-3.5 h-3.5 text-[#d9924c]" />
                  {config.cols}×{config.rows} ({totalCubes} × {config.cubeDim}×{config.cubeDim} = {totalStickers.toLocaleString()} Stickers)
                </span>
                <span>•</span>
                <span>Straight 3D Solve</span>
                <span>•</span>
                <span>Marble Shadowbox</span>
              </div>
              <div className="font-mono text-zinc-400 tabular-nums">
                Auto-Solve: ~{activePace.targetCubeSec.toFixed(1)}s/cube · Face-Last Order
              </div>
            </div>
          </section>

          {/* CONTROLS SIDEBAR */}
          <aside className="w-full lg:w-[348px] shrink-0 bg-[#111318] border-t lg:border-t-0 lg:border-l border-white/10 p-4 lg:p-5 space-y-5 overflow-y-auto max-h-none lg:max-h-[calc(100vh-56px)]">
            {/* ARTWORK PICKER */}
            <div className="space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-white flex items-center gap-1.5">
                  <ImagePlus className="w-3.5 h-3.5 text-[#d9924c]" />
                  Mosaic Photo
                </span>
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="text-[11px] font-semibold text-[#e3a05d] hover:text-[#f0b476] cursor-pointer"
                >
                  Upload Image
                </button>
              </div>
              <div className="grid grid-cols-5 gap-1.5">
                {RUBIK_SAMPLE_IMAGES.map((sample) => {
                  const active = config.imageUrl === sample.src;
                  return (
                    <button
                      key={sample.id}
                      type="button"
                      title={sample.label}
                      onClick={() => {
                        updateConfig({ imageUrl: sample.src, imageLabel: sample.label });
                        playerRef.current?.seekTo(0);
                      }}
                      className={`relative aspect-square rounded-md overflow-hidden border transition-all cursor-pointer ${
                        active
                          ? 'border-[#d9924c] ring-2 ring-[#d9924c]/40'
                          : 'border-white/10 hover:border-white/30'
                      }`}
                    >
                      <img
                        src={sample.src}
                        alt={sample.label}
                        className="w-full h-full object-cover"
                      />
                    </button>
                  );
                })}
              </div>
            </div>

            {/* CUBE COUNT / GRID */}
            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-white flex items-center gap-1.5">
                  <Grid3X3 className="w-3.5 h-3.5 text-[#d9924c]" />
                  Rubik&apos;s Cube Grid
                </span>
                <span className="font-mono text-[#e3a05d] tabular-nums">
                  {totalCubes} cubes
                </span>
              </div>
              <div className="grid grid-cols-3 gap-1.5">
                {RUBIK_GRID_OPTIONS.map((g) => {
                  const active = config.cols === g.cols && config.rows === g.rows;
                  return (
                    <button
                      key={g.id}
                      type="button"
                      onClick={() => applyGrid(g.cols, g.rows)}
                      className={`px-2 py-1.5 rounded-lg border text-[11px] font-semibold transition-colors cursor-pointer ${
                        active
                          ? 'bg-white text-zinc-950 border-white'
                          : 'bg-[#0d1015] text-zinc-400 border-white/10 hover:text-white'
                      }`}
                    >
                      {g.shortLabel}
                    </button>
                  );
                })}
              </div>
              <div className="grid grid-cols-2 gap-1.5 pt-1">
                {([6, 3] as RubikCubeDim[]).map((d) => (
                  <button
                    key={d}
                    type="button"
                    onClick={() => updateConfig({ cubeDim: d })}
                    className={`px-2.5 py-1.5 rounded-lg border text-[11px] font-semibold cursor-pointer ${
                      config.cubeDim === d
                        ? 'bg-[#d9924c] text-zinc-950 border-[#d9924c]'
                        : 'bg-[#0d1015] text-zinc-400 border-white/10 hover:text-white'
                    }`}
                  >
                    {d === 6 ? '6×6 Cube (Pro Detail)' : '3×3 Cube (Classic)'}
                  </button>
                ))}
              </div>
            </div>

            {/* COLOR QUANTIZATION */}
            <div className="space-y-3 pt-3 border-t border-white/10">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-white flex items-center gap-1.5">
                  <Palette className="w-3.5 h-3.5 text-[#d9924c]" />
                  Mosaic Color Engine
                </span>
              </div>

              <div className="grid grid-cols-2 gap-1.5">
                {(['nearest', 'dither'] as RubikQuantizeMode[]).map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => updateConfig({ quantizeMode: m })}
                    className={`px-2.5 py-1.5 rounded-lg border text-[11px] font-semibold cursor-pointer ${
                      config.quantizeMode === m
                        ? 'bg-[#d9924c] text-zinc-950 border-[#d9924c]'
                        : 'bg-[#0d1015] text-zinc-400 border-white/10 hover:text-white'
                    }`}
                  >
                    {m === 'nearest' ? 'Pop-Art Crisp' : 'Photo Dither'}
                  </button>
                ))}
              </div>

              <div className="grid grid-cols-2 gap-1.5">
                {(['blue', 'black'] as RubikDarkMapping[]).map((dm) => (
                  <button
                    key={dm}
                    type="button"
                    onClick={() => updateConfig({ darkMapping: dm })}
                    className={`px-2.5 py-1.5 rounded-lg border text-[11px] font-semibold cursor-pointer ${
                      config.darkMapping === dm
                        ? 'bg-white text-zinc-950 border-white'
                        : 'bg-[#0d1015] text-zinc-400 border-white/10 hover:text-white'
                    }`}
                  >
                    {dm === 'blue' ? '6-Color (Blue Dark)' : '7-Color (Black Line)'}
                  </button>
                ))}
              </div>

              <div>
                <div className="flex items-center justify-between text-xs mb-1">
                  <span className="text-zinc-300">Color Contrast</span>
                  <span className="font-mono text-zinc-400 tabular-nums">
                    {config.contrast.toFixed(2)}×
                  </span>
                </div>
                <input
                  type="range"
                  min={0.8}
                  max={1.6}
                  step={0.04}
                  value={config.contrast}
                  onChange={(e) => updateConfig({ contrast: Number(e.target.value) })}
                  className="w-full accent-[#d9924c]"
                />
              </div>

              <div>
                <div className="flex items-center justify-between text-xs mb-1">
                  <span className="text-zinc-300">Portrait Crop Zoom</span>
                  <span className="font-mono text-zinc-400 tabular-nums">
                    {config.imageZoom.toFixed(2)}×
                  </span>
                </div>
                <input
                  type="range"
                  min={1.0}
                  max={1.55}
                  step={0.05}
                  value={config.imageZoom}
                  onChange={(e) => updateConfig({ imageZoom: Number(e.target.value) })}
                  className="w-full accent-[#d9924c]"
                />
              </div>
            </div>

            {/* ALGORITHMIC SOLVE PACE / SHORTS SPIRAL INFO */}
            <div className="space-y-2.5 pt-3 border-t border-white/10">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-white">
                  {isVertical ? 'Shorts Spiral Reveal' : 'Auto-Solve Pace'}
                </span>
                <span className="font-mono text-zinc-400 tabular-nums">
                  {formatClock(config.durationSec)} total
                </span>
              </div>
              {isVertical ? (
                <div className="px-2.5 py-2 rounded-lg bg-[#0d1015] border border-white/10 text-[11px] text-zinc-300 leading-relaxed">
                  Fast solved-cube snap-in · Outer Ring → Inner Ring → Center Face Cube last (matches 3D Shorts).
                </div>
              ) : (
                <div className="grid grid-cols-3 gap-1.5">
                  {RUBIK_PACE_OPTIONS.map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => applyPace(p.id)}
                      className={`px-2 py-1.5 rounded-lg border text-[11px] font-semibold cursor-pointer ${
                        config.solvePace === p.id
                          ? 'bg-white text-zinc-950 border-white'
                          : 'bg-[#0d1015] text-zinc-400 border-white/10 hover:text-white'
                      }`}
                    >
                      {p.shortLabel}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* THEME, LIGHTING & DEEP FRAME */}
            <div className="space-y-3 pt-3 border-t border-white/10">
              <span className="text-xs font-semibold text-white flex items-center gap-1.5">
                <Sun className="w-3.5 h-3.5 text-[#d9924c]" />
                Table Theme &amp; Deep Frame
              </span>
              <div className="grid grid-cols-2 gap-1.5">
                {(['black-marble', 'warm-oak'] as RubikThemeId[]).map((t) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => updateConfig({ theme: t })}
                    className={`px-2 py-1.5 rounded-lg border text-[11px] font-semibold cursor-pointer ${
                      config.theme === t
                        ? 'bg-white text-zinc-950 border-white'
                        : 'bg-[#0d1015] text-zinc-400 border-white/10 hover:text-white'
                    }`}
                  >
                    {t === 'black-marble' ? 'Black Marble' : 'Warm Oak Wood'}
                  </button>
                ))}
              </div>
              <div className="grid grid-cols-3 gap-1.5">
                {RUBIK_LIGHTING_OPTIONS.map((l) => (
                  <button
                    key={l.id}
                    type="button"
                    onClick={() => updateConfig({ lighting: l.id as RubikLightingId })}
                    className={`px-2 py-1.5 rounded-lg border text-[10.5px] font-semibold cursor-pointer ${
                      config.lighting === l.id
                        ? 'bg-[#d9924c] text-zinc-950 border-[#d9924c]'
                        : 'bg-[#0d1015] text-zinc-400 border-white/10 hover:text-white'
                    }`}
                  >
                    {l.id === 'warm-studio' ? 'Warm' : l.id === 'golden-hour' ? 'Golden' : 'Daylight'}
                  </button>
                ))}
              </div>

              <div>
                <div className="flex items-center justify-between text-xs mb-1">
                  <span className="text-zinc-300">Raised Frame Width</span>
                  <span className="font-mono text-zinc-400 tabular-nums">{config.frameThickness}px</span>
                </div>
                <input
                  type="range"
                  min={18}
                  max={36}
                  step={1}
                  value={config.frameThickness}
                  onChange={(e) => updateConfig({ frameThickness: Number(e.target.value) })}
                  className="w-full accent-[#d9924c]"
                />
              </div>

              <div>
                <div className="flex items-center justify-between text-xs mb-1">
                  <span className="text-zinc-300">Left Cube Gap</span>
                  <span className="font-mono text-zinc-400 tabular-nums">{config.cubeGap}px</span>
                </div>
                <input
                  type="range"
                  min={2}
                  max={12}
                  step={1}
                  value={config.cubeGap}
                  onChange={(e) => updateConfig({ cubeGap: Number(e.target.value) })}
                  className="w-full accent-[#d9924c]"
                />
              </div>

              <div className="grid grid-cols-2 gap-2 pt-1 text-[11px]">
                <label className="flex items-center gap-2 text-zinc-300 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={config.showGridNumbers}
                    onChange={(e) => updateConfig({ showGridNumbers: e.target.checked })}
                    className="accent-[#d9924c]"
                  />
                  Slot Numbers
                </label>
                <label className="flex items-center gap-2 text-zinc-300 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={config.showNotationHud}
                    onChange={(e) => updateConfig({ showNotationHud: e.target.checked })}
                    className="accent-[#d9924c]"
                  />
                  Move Notation
                </label>
                <label className="flex items-center gap-2 text-zinc-300 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={config.cameraTracking}
                    onChange={(e) => updateConfig({ cameraTracking: e.target.checked })}
                    className="accent-[#d9924c]"
                  />
                  Camera Follow
                </label>
              </div>
            </div>

            {/* AUDIO & EXPORT QUALITY */}
            <div className="space-y-3 pt-3 border-t border-white/10">
              <div>
                <div className="flex items-center justify-between text-xs mb-1.5">
                  <span className="flex items-center gap-1.5 text-zinc-300">
                    <Volume2 className="w-3.5 h-3.5 text-[#d9924c]" />
                    Piano Music
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={bgmBusy}
                      onClick={() => musicInputRef.current?.click()}
                      className="text-[11px] font-medium text-[#e3a05d] hover:text-[#f0b476] cursor-pointer disabled:opacity-50"
                    >
                      {bgmBusy ? 'Uploading...' : 'Change MP3'}
                    </button>
                    <span className="font-mono text-zinc-400 tabular-nums">
                      {Math.round(config.musicVolume * 100)}%
                    </span>
                  </div>
                </div>
                <input
                  type="range"
                  min={0}
                  max={0.6}
                  step={0.02}
                  value={config.musicVolume}
                  onChange={(e) => updateConfig({ musicVolume: Number(e.target.value) })}
                  className="w-full accent-[#d9924c]"
                />
              </div>

              <div className="grid grid-cols-2 gap-1.5">
                {(['1080p', '4k'] as RubikExportQuality[]).map((q) => (
                  <button
                    key={q}
                    type="button"
                    onClick={() => updateConfig({ exportQuality: q })}
                    className={`px-2 py-1.5 rounded-lg border text-[11px] font-semibold cursor-pointer ${
                      config.exportQuality === q
                        ? 'bg-white text-zinc-950 border-white'
                        : 'bg-[#0d1015] text-zinc-400 border-white/10 hover:text-white'
                    }`}
                  >
                    {q === '4k' ? '4K Ultra HD' : '1080p Full HD'}
                  </button>
                ))}
              </div>

              <div className="flex gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    const nextSeed = makeRandomSeed();
                    updateConfig({
                      scrambleSeed: nextSeed,
                      durationSec: getAutoRubikDurationSec(
                        config.cols,
                        config.rows,
                        config.solvePace,
                        nextSeed,
                        config.orientation
                      ),
                    });
                    playerRef.current?.seekTo(0);
                  }}
                  className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-white/10 hover:bg-white/15 text-xs font-medium text-white cursor-pointer"
                >
                  <Shuffle className="w-3.5 h-3.5" />
                  New Scramble
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setConfig({ ...DEFAULT_RUBIK_CONFIG });
                    playerRef.current?.seekTo(0);
                  }}
                  className="inline-flex items-center justify-center gap-1 px-3 py-2 rounded-lg border border-white/10 text-xs font-medium text-zinc-400 hover:text-white cursor-pointer"
                  title="Reset Defaults"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </aside>
        </main>
      )}

      {/* MOSAIC BLUEPRINT TAB */}
      {tab === 'blueprint' && (
        <main className="max-w-[1160px] w-full mx-auto px-6 py-8 space-y-6">
          <div className="flex flex-wrap items-end justify-between gap-4 border-b border-white/10 pb-4">
            <div>
              <h1 className="text-2xl font-bold text-white">
                {totalCubes}-Cube Rubik&apos;s Mosaic Blueprint
              </h1>
              <p className="text-sm text-zinc-400 mt-1">
                Side-by-side comparison of your source photo and exact {config.cols * 3}×{config.rows * 3} sticker quantization.
              </p>
            </div>
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#d9924c] hover:bg-[#e3a05d] text-zinc-950 font-semibold text-sm cursor-pointer"
            >
              <ImagePlus className="w-4 h-4" />
              Upload Custom Photo
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 items-start">
            <section className="rounded-xl border border-white/10 bg-[#14171d] p-5 space-y-3">
              <h2 className="text-sm font-semibold text-white">Source Artwork</h2>
              <div className="flex items-center justify-center bg-[#0d1015] rounded-lg p-4 min-h-[340px]">
                <img
                  src={config.imageUrl}
                  alt={config.imageLabel}
                  className="max-w-full max-h-[520px] rounded-md object-contain"
                />
              </div>
              <div className="text-xs text-zinc-400 flex justify-between">
                <span>{config.imageLabel}</span>
                <span>Zoom: {config.imageZoom.toFixed(2)}×</span>
              </div>
            </section>

            <section className="rounded-xl border border-white/10 bg-[#14171d] p-5 space-y-3">
              <h2 className="text-sm font-semibold text-white">
                Solved {config.cols}×{config.rows} Mosaic ({totalCubes} Cubes)
              </h2>
              <div className="flex items-center justify-center bg-[#0d1015] rounded-lg p-4 min-h-[340px]">
                <MosaicBlueprintPreview
                  imageUrl={config.imageUrl}
                  cols={config.cols}
                  rows={config.rows}
                  cubeDim={config.cubeDim}
                  quantizeMode={config.quantizeMode}
                  darkMapping={config.darkMapping}
                  contrast={config.contrast}
                  imageZoom={config.imageZoom}
                  onCounts={setBlueprintCounts}
                />
              </div>
              {blueprintCounts && (
                <div className="flex flex-wrap gap-2 pt-2">
                  {(Object.keys(RUBIK_COLORS) as RubikColorKey[])
                    .filter((k) => blueprintCounts[k] > 0)
                    .map((k) => (
                      <div
                        key={k}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-[#0d1015] border border-white/10 text-[11px] font-mono text-zinc-200"
                      >
                        <span
                          className="w-3 h-3 rounded-[2px] border border-white/20"
                          style={{ backgroundColor: RUBIK_COLORS[k].hex }}
                        />
                        {RUBIK_COLORS[k].label}: {blueprintCounts[k]}
                      </div>
                    ))}
                </div>
              )}
            </section>
          </div>
        </main>
      )}
    </div>
  );
};

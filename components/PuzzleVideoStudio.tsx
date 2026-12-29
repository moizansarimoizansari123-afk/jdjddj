import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Player, type PlayerRef } from '@remotion/player';
import {
  Download,
  Grid3X3,
  ImagePlus,
  Monitor,
  RotateCcw,
  Scissors,
  Shuffle,
  Smartphone,
  Sun,
  Volume2,
  X,
} from 'lucide-react';
import {
  PuzzleVideoComposition,
  type PuzzleVideoCompositionProps,
} from '../remotion/PuzzleVideoComposition';
import {
  DEFAULT_PUZZLE_CONFIG,
  PUZZLE_GRID_OPTIONS,
  PUZZLE_LIGHTING_OPTIONS,
  PUZZLE_PACE_OPTIONS,
  PUZZLE_SAMPLE_IMAGES,
  getAutoPuzzleDurationSec,
  type PuzzleExportQuality,
  type PuzzleLightingId,
  type PuzzleOrientation,
  type PuzzleSolvePace,
  type PuzzleVideoConfig,
} from '../data/puzzleVideoTypes';

type StudioTab = 'studio' | 'frame';

interface ExportStatus {
  status: 'idle' | 'rendering' | 'ready' | 'error';
  progress: number;
  stage: string;
  jobId: number | null;
  orientation: PuzzleOrientation;
  fileSizeBytes: number;
  error: string | null;
  completedChunks: number;
  totalChunks: number;
  completedFrames?: number;
  totalFrames?: number;
}

const FPS = 30;
const STORAGE_KEY = 'puzzle_frame_video_studio_v9';
const PLAYER_COMPONENT = PuzzleVideoComposition as unknown as React.FC<Record<string, unknown>>;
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

function loadSavedConfig(): PuzzleVideoConfig {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { ...DEFAULT_PUZZLE_CONFIG };
    const parsed = JSON.parse(raw) as Partial<PuzzleVideoConfig>;
    return {
      imageUrl:
        typeof parsed.imageUrl === 'string' && parsed.imageUrl.trim()
          ? parsed.imageUrl
          : DEFAULT_PUZZLE_CONFIG.imageUrl,
      imageLabel:
        typeof parsed.imageLabel === 'string' && parsed.imageLabel.trim()
          ? parsed.imageLabel
          : DEFAULT_PUZZLE_CONFIG.imageLabel,
      cols:
        typeof parsed.cols === 'number' && parsed.cols >= 2 && parsed.cols <= 30
          ? Math.round(parsed.cols)
          : DEFAULT_PUZZLE_CONFIG.cols,
      rows:
        typeof parsed.rows === 'number' && parsed.rows >= 2 && parsed.rows <= 30
          ? Math.round(parsed.rows)
          : DEFAULT_PUZZLE_CONFIG.rows,
      cutSeed:
        typeof parsed.cutSeed === 'number' && Number.isFinite(parsed.cutSeed)
          ? Math.floor(parsed.cutSeed)
          : DEFAULT_PUZZLE_CONFIG.cutSeed,
      scatterSeed:
        typeof parsed.scatterSeed === 'number' && Number.isFinite(parsed.scatterSeed)
          ? Math.floor(parsed.scatterSeed)
          : DEFAULT_PUZZLE_CONFIG.scatterSeed,
      showGridLines: parsed.showGridLines !== false,
      showGridNumbers: parsed.showGridNumbers !== false,
      lighting:
        parsed.lighting === 'golden-hour' || parsed.lighting === 'soft-daylight'
          ? parsed.lighting
          : 'warm-studio',
      frameThickness:
        typeof parsed.frameThickness === 'number'
          ? Math.max(16, Math.min(40, Math.round(parsed.frameThickness)))
          : DEFAULT_PUZZLE_CONFIG.frameThickness,
      pieceGap:
        typeof parsed.pieceGap === 'number' && Number.isFinite(parsed.pieceGap)
          ? Math.max(0, Math.min(5, parsed.pieceGap))
          : DEFAULT_PUZZLE_CONFIG.pieceGap,
      solvePace:
        parsed.solvePace === 'calm' || parsed.solvePace === 'brisk'
          ? parsed.solvePace
          : 'natural',
      showPointerHand: parsed.showPointerHand !== false,
      cameraTracking: parsed.cameraTracking === true,
      exportQuality: parsed.exportQuality === '1080p' ? '1080p' : '4k',
      musicVolume:
        typeof parsed.musicVolume === 'number' && Number.isFinite(parsed.musicVolume)
          ? Math.max(0, Math.min(1, parsed.musicVolume))
          : DEFAULT_PUZZLE_CONFIG.musicVolume,
      durationSec: (() => {
        const autoCols = typeof parsed.cols === 'number' ? Math.round(parsed.cols) : DEFAULT_PUZZLE_CONFIG.cols;
        const autoRows = typeof parsed.rows === 'number' ? Math.round(parsed.rows) : DEFAULT_PUZZLE_CONFIG.rows;
        const autoPace: PuzzleSolvePace =
          parsed.solvePace === 'calm' || parsed.solvePace === 'brisk' ? parsed.solvePace : 'natural';
        const autoSeed =
          typeof parsed.scatterSeed === 'number' && Number.isFinite(parsed.scatterSeed)
            ? Math.floor(parsed.scatterSeed)
            : DEFAULT_PUZZLE_CONFIG.scatterSeed;
        const autoDur = getAutoPuzzleDurationSec(autoCols, autoRows, autoPace, autoSeed);
        if (typeof parsed.durationSec === 'number' && Number.isFinite(parsed.durationSec)) {
          return Math.max(autoDur, Math.min(3600, parsed.durationSec));
        }
        return autoDur;
      })(),
      orientation: parsed.orientation === 'vertical' ? 'vertical' : 'landscape',
    };
  } catch {
    return { ...DEFAULT_PUZZLE_CONFIG };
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
      img.onerror = () => reject(new Error('Unsupported image format'));
      img.onload = () => {
        const maxSide = 1280;
        const scale = Math.min(1, maxSide / Math.max(img.width || 1, img.height || 1));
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
        resolve(canvas.toDataURL('image/jpeg', 0.9));
      };
      img.src = src;
    };
    reader.readAsDataURL(file);
  });
}

export const PuzzleVideoStudio: React.FC = () => {
  const [config, setConfig] = useState<PuzzleVideoConfig>(() => loadSavedConfig());
  const [tab, setTab] = useState<StudioTab>('studio');
  const [currentFrame, setCurrentFrame] = useState(0);
  const [uploadError, setUploadError] = useState<string | null>(null);

  const [exportStatus, setExportStatus] = useState<ExportStatus | null>(null);
  const [exportNote, setExportNote] = useState<string | null>(null);
  const [bgmUrl, setBgmUrl] = useState<string>('/assets/puzzle/bgm_purpose.mp3');
  const [bgmBusy, setBgmBusy] = useState(false);
  const [downloadState, setDownloadState] = useState<{
    phase: 'idle' | 'downloading' | 'ready' | 'error';
    receivedBytes: number;
    totalBytes: number;
    blobUrl: string | null;
    fileName: string;
    error: string | null;
  }>({
    phase: 'idle',
    receivedBytes: 0,
    totalBytes: 0,
    blobUrl: null,
    fileName: 'Puzzle_Frame_Landscape_16x9.mp4',
    error: null,
  });

  const playerRef = useRef<PlayerRef | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const musicInputRef = useRef<HTMLInputElement | null>(null);
  const downloadAbortRef = useRef<AbortController | null>(null);

  const updateConfig = useCallback((patch: Partial<PuzzleVideoConfig>) => {
    setConfig((prev) => ({ ...prev, ...patch }));
  }, []);

  // Persist user settings locally (safely ignore quota if a huge photo is uploaded)
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(config));
    } catch {
      // ignore storage quota errors
    }
  }, [config]);

  const pollExportStatus = useCallback(async () => {
    try {
      const res = await fetch('/api/export/status');
      if (!res.ok) return;
      const text = await res.text();
      if (text.trim().startsWith('<')) return;
      const data = JSON.parse(text) as ExportStatus;
      setExportStatus((prev) => {
        if (
          prev &&
          prev.status === data.status &&
          prev.progress === data.progress &&
          prev.stage === data.stage &&
          prev.jobId === data.jobId &&
          prev.orientation === data.orientation &&
          prev.fileSizeBytes === data.fileSizeBytes &&
          prev.error === data.error &&
          prev.completedChunks === data.completedChunks &&
          prev.totalChunks === data.totalChunks
        ) {
          return prev;
        }
        return data;
      });
    } catch {
      // ignore transient network errors
    }
  }, []);

  useEffect(() => {
    void pollExportStatus();
    fetch('/api/puzzle/bgm-status')
      .then((r) => r.text())
      .then((text) => {
        if (text.trim().startsWith('<')) return;
        const d = JSON.parse(text);
        if (d?.available && typeof d.url === 'string') setBgmUrl(d.url);
        else if (d && d.available === false) setBgmUrl('');
      })
      .catch(() => {
        // ignore
      });
  }, [pollExportStatus]);

  const isRendering = exportStatus?.status === 'rendering';
  useEffect(() => {
    if (!isRendering) return;
    const id = window.setInterval(() => {
      void pollExportStatus();
    }, 1200);
    return () => window.clearInterval(id);
  }, [isRendering, pollExportStatus]);

  // Attach frameupdate cleanly only while Studio tab is mounted
  useEffect(() => {
    if (tab !== 'studio') return;
    const player = playerRef.current;
    if (!player) return;
    const onFrameUpdate = (ev: { detail: { frame: number } }) => {
      const f = ev.detail.frame;
      setCurrentFrame((prev) => (Math.round(prev / FPS) === Math.round(f / FPS) ? prev : f));
    };
    player.addEventListener('frameupdate', onFrameUpdate);
    return () => {
      player.removeEventListener('frameupdate', onFrameUpdate);
    };
  }, [tab]);

  useEffect(() => {
    return () => {
      downloadAbortRef.current?.abort();
    };
  }, []);

  const totalFrames = Math.max(FPS * 3, Math.round(config.durationSec * FPS));
  const pieceCount = config.cols * config.rows;
  const isVertical = config.orientation === 'vertical';

  const inputProps = useMemo<PuzzleVideoCompositionProps>(
    () => ({
      imageUrl: config.imageUrl,
      imageLabel: config.imageLabel,
      cols: config.cols,
      rows: config.rows,
      cutSeed: config.cutSeed,
      scatterSeed: config.scatterSeed,
      showGridLines: config.showGridLines,
      showGridNumbers: config.showGridNumbers,
      lighting: config.lighting,
      frameThickness: config.frameThickness,
      pieceGap: config.pieceGap,
      solvePace: config.solvePace,
      showPointerHand: config.showPointerHand,
      cameraTracking: config.cameraTracking,
      musicVolume: config.musicVolume,
      bgmUrl,
      durationSec: config.durationSec,
      orientation: config.orientation,
    }),
    [config, bgmUrl]
  );

  const handleMusicUpload = async (file: File | undefined) => {
    if (!file) return;
    setUploadError(null);
    setBgmBusy(true);
    try {
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onerror = () => reject(new Error('Could not read audio file'));
        reader.onload = () =>
          typeof reader.result === 'string'
            ? resolve(reader.result)
            : reject(new Error('Invalid audio file'));
        reader.readAsDataURL(file);
      });
      const res = await fetch('/api/puzzle/upload-bgm', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ dataUrl }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error ?? 'Failed to upload music');
      if (data?.available && typeof data.url === 'string') setBgmUrl(data.url);
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : 'Failed to upload music');
    } finally {
      setBgmBusy(false);
    }
  };

  const handleImageUpload = async (file: File | undefined) => {
    if (!file) return;
    setUploadError(null);
    try {
      const dataUrl = await compressUploadedImage(file);
      const label = file.name.replace(/\.[^.]+$/, '').slice(0, 32) || 'Uploaded Photo';
      updateConfig({ imageUrl: dataUrl, imageLabel: label });
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : 'Failed to load image');
    }
  };

  const handleStartExport = async (force = false) => {
    setExportNote(null);
    const qTag = config.exportQuality === '4k' ? '4K' : '1080p';
    setDownloadState((prev) => {
      if (prev.blobUrl) URL.revokeObjectURL(prev.blobUrl);
      return {
        phase: 'idle',
        receivedBytes: 0,
        totalBytes: 0,
        blobUrl: null,
        fileName:
          config.orientation === 'vertical'
            ? `Puzzle_Frame_Shorts_9x16_${qTag}.mp4`
            : `Puzzle_Frame_Landscape_16x9_${qTag}.mp4`,
        error: null,
      };
    });

    try {
      const res = await fetch('/api/export/start', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...config,
          force,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setExportNote(data?.error ?? 'Failed to start MP4 export');
        return;
      }
      setExportStatus(data as ExportStatus);
    } catch (err) {
      setExportNote(err instanceof Error ? err.message : 'Failed to start export');
    }
  };

  const handleCancelExport = async () => {
    try {
      const res = await fetch('/api/export/cancel', { method: 'POST' });
      const data = (await res.json()) as ExportStatus;
      setExportStatus(data);
    } catch {
      // ignore
    }
  };

  const handleDownloadExport = async () => {
    if (!exportStatus || exportStatus.status !== 'ready') return;
    downloadAbortRef.current?.abort();
    const controller = new AbortController();
    downloadAbortRef.current = controller;

    const totalExpected = exportStatus.fileSizeBytes || 0;
    const fileName =
      exportStatus.orientation === 'vertical'
        ? 'Puzzle_Frame_Shorts_9x16.mp4'
        : 'Puzzle_Frame_Landscape_16x9.mp4';

    setDownloadState((prev) => {
      if (prev.blobUrl) URL.revokeObjectURL(prev.blobUrl);
      return {
        phase: 'downloading',
        receivedBytes: 0,
        totalBytes: totalExpected,
        blobUrl: null,
        fileName,
        error: null,
      };
    });

    try {
      const CHUNK = 4 * 1024 * 1024;
      const parts: Uint8Array<ArrayBuffer>[] = [];
      let offset = 0;
      let total = totalExpected;

      while (true) {
        const end = total > 0 ? Math.min(total - 1, offset + CHUNK - 1) : offset + CHUNK - 1;
        const res = await fetch(`/api/export/chunk?start=${offset}&end=${end}`, {
          signal: controller.signal,
        });
        if (!res.ok) {
          throw new Error('Failed to download video chunk');
        }
        const headerTotal = Number(res.headers.get('X-Total-Size'));
        if (Number.isFinite(headerTotal) && headerTotal > 0) total = headerTotal;
        const buf = new Uint8Array(await res.arrayBuffer());
        if (buf.byteLength === 0) break;
        parts.push(buf);
        offset += buf.byteLength;
        setDownloadState((prev) => ({
          ...prev,
          receivedBytes: offset,
          totalBytes: total || offset,
        }));
        if (total > 0 && offset >= total) break;
      }

      const blob = new Blob(parts, { type: 'video/mp4' });
      const blobUrl = URL.createObjectURL(blob);
      setDownloadState({
        phase: 'ready',
        receivedBytes: blob.size,
        totalBytes: blob.size,
        blobUrl,
        fileName,
        error: null,
      });

      const a = document.createElement('a');
      a.href = blobUrl;
      a.download = fileName;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
    } catch (err) {
      if ((err as Error).name === 'AbortError') return;
      setDownloadState((prev) => ({
        ...prev,
        phase: 'error',
        error: err instanceof Error ? err.message : 'Download failed',
      }));
    }
  };

  const activeGridId = `${config.cols}x${config.rows}`;

  return (
    <div className="min-h-screen w-full bg-[#0e1013] text-zinc-100 flex flex-col">
      {/* Hidden File Input for custom puzzle photo upload */}
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => {
          void handleImageUpload(e.target.files?.[0]);
          e.target.value = '';
        }}
      />
      {/* Hidden File Input for custom piano background music */}
      <input
        ref={musicInputRef}
        type="file"
        accept="audio/*"
        className="hidden"
        onChange={(e) => {
          void handleMusicUpload(e.target.files?.[0]);
          e.target.value = '';
        }}
      />

      {/* 3-Zone Top Bar Contract */}
      <header className="sticky top-0 z-50 h-16 border-b border-white/10 bg-[#101318]/95 backdrop-blur-md">
        <div className="max-w-[1440px] mx-auto h-full px-6 flex items-center justify-between gap-8">
          <div
            className="text-lg font-bold tracking-tight text-white whitespace-nowrap shrink-0"
            style={{ fontFamily: 'Plus Jakarta Sans, sans-serif' }}
          >
            Puzzle Video Studio
          </div>

          <nav className="flex items-center gap-6 text-sm font-medium">
            <button
              type="button"
              onClick={() => setTab('studio')}
              className={`py-1.5 border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                tab === 'studio'
                  ? 'border-[#d9924c] text-white'
                  : 'border-transparent text-zinc-400 hover:text-white'
              }`}
            >
              Studio
            </button>
            <button
              type="button"
              onClick={() => setTab('frame')}
              className={`py-1.5 border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                tab === 'frame'
                  ? 'border-[#d9924c] text-white'
                  : 'border-transparent text-zinc-400 hover:text-white'
              }`}
            >
              Frame &amp; Grid
            </button>
          </nav>

          <button
            type="button"
            disabled={isRendering}
            onClick={() => void handleStartExport(false)}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#d9924c] hover:bg-[#e3a05d] disabled:opacity-60 text-zinc-950 text-xs font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>
              {isRendering
                ? `Rendering ${exportStatus?.progress ?? 0}%`
                : config.exportQuality === '4k'
                  ? 'Export 4K MP4'
                  : 'Export 1080p MP4'}
            </span>
          </button>
        </div>
      </header>

      {/* Export Progress Bar */}
      {exportStatus && exportStatus.status === 'rendering' && (
        <div className="border-b border-white/10 bg-[#15181e]">
          <div className="max-w-[1440px] mx-auto px-6 py-3 flex flex-col gap-2">
            <div className="flex items-center justify-between gap-4 text-xs">
              <div className="flex items-center gap-3 min-w-0">
                <span className="font-mono font-bold text-[#e3a05d] tabular-nums">
                  {exportStatus.progress}%
                </span>
                <span className="text-zinc-200 truncate">{exportStatus.stage}</span>
                {typeof exportStatus.completedFrames === 'number' && typeof exportStatus.totalFrames === 'number' && exportStatus.totalFrames > 0 && (
                  <span className="text-[#e3a05d] font-mono tabular-nums whitespace-nowrap shrink-0">
                    Frames {(exportStatus.completedFrames).toLocaleString()} / {(exportStatus.totalFrames).toLocaleString()}
                  </span>
                )}
                {exportStatus.totalChunks > 0 && (
                  <span className="text-zinc-400 tabular-nums whitespace-nowrap shrink-0">
                    Chunks {exportStatus.completedChunks}/{exportStatus.totalChunks}
                  </span>
                )}
              </div>
              <button
                type="button"
                onClick={() => void handleCancelExport()}
                className="text-zinc-400 hover:text-white whitespace-nowrap shrink-0 cursor-pointer"
              >
                Cancel
              </button>
            </div>
            <div className="h-1.5 w-full rounded-full bg-white/10 overflow-hidden">
              <div
                className="h-full bg-[#d9924c] transition-all duration-300"
                style={{ width: `${Math.min(100, Math.max(2, exportStatus.progress))}%` }}
              />
            </div>
          </div>
        </div>
      )}

      {/* Ready Download Banner */}
      {exportStatus && exportStatus.status === 'ready' && (
        <div className="border-b border-white/10 bg-[#161c17]">
          <div className="max-w-[1440px] mx-auto px-6 py-2.5 flex flex-wrap items-center justify-between gap-3 text-xs">
            <span className="text-emerald-200 tabular-nums">
              MP4 ready ({(exportStatus.fileSizeBytes / 1024 / 1024).toFixed(1)} MB ·{' '}
              {exportStatus.orientation === 'vertical' ? '9:16 Shorts' : '16:9 Landscape'})
            </span>
            <div className="flex items-center gap-3">
              {downloadState.phase === 'downloading' ? (
                <span className="text-zinc-200 tabular-nums">
                  Downloading {Math.round((downloadState.receivedBytes / Math.max(1, downloadState.totalBytes)) * 100)}%
                </span>
              ) : (
                <button
                  type="button"
                  onClick={() => void handleDownloadExport()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-emerald-500 hover:bg-emerald-400 text-zinc-950 font-semibold cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  Download MP4
                </button>
              )}
              <a
                href="/api/export/download"
                className="text-zinc-300 hover:text-white underline underline-offset-4"
              >
                Direct Link
              </a>
              <button
                type="button"
                onClick={() => void handleStartExport(true)}
                className="text-zinc-400 hover:text-white cursor-pointer"
              >
                Re-render
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Error Notice */}
      {(exportNote || uploadError || exportStatus?.status === 'error') && (
        <div className="border-b border-red-500/20 bg-red-950/40">
          <div className="max-w-[1440px] mx-auto px-6 py-2.5 flex items-center justify-between gap-4 text-xs text-red-200">
            <span>{uploadError ?? exportNote ?? exportStatus?.error ?? 'Something went wrong'}</span>
            <button
              type="button"
              onClick={() => {
                setUploadError(null);
                setExportNote(null);
                setExportStatus((s) => (s ? { ...s, status: 'idle', error: null } : null));
              }}
              aria-label="Dismiss error"
              className="text-red-300 hover:text-white cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* STUDIO TAB */}
      {tab === 'studio' && (
        <main className="max-w-[1440px] w-full mx-auto px-6 py-6 grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left 8 Columns: Live Remotion Tabletop Preview */}
          <div className="lg:col-span-8 flex flex-col gap-4 min-w-0">
            {/* Compact Toolbar */}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-1 bg-[#161920] p-1 rounded-lg border border-white/10">
                <button
                  type="button"
                  onClick={() => updateConfig({ orientation: 'landscape' })}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium cursor-pointer whitespace-nowrap shrink-0 ${
                    !isVertical ? 'bg-white text-zinc-950' : 'text-zinc-400 hover:text-white'
                  }`}
                >
                  <Monitor className="w-3.5 h-3.5" />
                  16:9
                </button>
                <button
                  type="button"
                  onClick={() => updateConfig({ orientation: 'vertical' })}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-medium cursor-pointer whitespace-nowrap shrink-0 ${
                    isVertical ? 'bg-white text-zinc-950' : 'text-zinc-400 hover:text-white'
                  }`}
                >
                  <Smartphone className="w-3.5 h-3.5" />
                  9:16
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-2 text-xs">
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#1c2028] hover:bg-[#242934] border border-white/10 text-white font-medium cursor-pointer whitespace-nowrap shrink-0"
                >
                  <ImagePlus className="w-3.5 h-3.5 text-[#d9924c]" />
                  Upload Image
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const nextSeed = makeRandomSeed();
                    updateConfig({
                      scatterSeed: nextSeed,
                      durationSec: getAutoPuzzleDurationSec(
                        config.cols,
                        config.rows,
                        config.solvePace,
                        nextSeed
                      ),
                    });
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#161920] hover:bg-[#20242d] border border-white/10 text-zinc-200 hover:text-white cursor-pointer whitespace-nowrap shrink-0"
                >
                  <Shuffle className="w-3.5 h-3.5 text-[#d9924c]" />
                  Scramble Pieces
                </button>
                <button
                  type="button"
                  onClick={() => updateConfig({ cutSeed: makeRandomSeed() })}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#161920] hover:bg-[#20242d] border border-white/10 text-zinc-200 hover:text-white cursor-pointer whitespace-nowrap shrink-0"
                >
                  <Scissors className="w-3.5 h-3.5 text-zinc-300" />
                  Re-cut
                </button>
              </div>
            </div>

            {/* Overhead Tabletop Remotion Player */}
            <div className="w-full rounded-xl border border-white/10 bg-[#08090c] p-2 flex items-center justify-center overflow-hidden shadow-[0_24px_60px_-20px_rgba(0,0,0,0.85)]">
              <div
                className={
                  isVertical
                    ? 'w-full max-w-[380px] mx-auto aspect-[9/16]'
                    : 'w-full aspect-video'
                }
              >
                <Player
                  ref={playerRef}
                  component={PLAYER_COMPONENT}
                  inputProps={inputProps as unknown as Record<string, unknown>}
                  durationInFrames={totalFrames}
                  compositionWidth={isVertical ? 720 : 1280}
                  compositionHeight={isVertical ? 1280 : 720}
                  fps={FPS}
                  controls
                  loop
                  clickToPlay
                  initiallyMuted={false}
                  style={PLAYER_STYLE}
                />
              </div>
            </div>

            {/* Quiet Unboxed Timeline Metadata Line */}
            <div className="flex items-center justify-between text-xs text-zinc-400 tabular-nums">
              <span>
                {formatClock(currentFrame / FPS)} / {formatClock(config.durationSec)}
                {' · '}
                {pieceCount} pieces
                {' · '}
                {config.cols}×{config.rows} grid
                {' · '}
                {config.imageLabel}
              </span>
              <button
                type="button"
                onClick={() => {
                  setCurrentFrame(0);
                  playerRef.current?.seekTo(0);
                }}
                className="inline-flex items-center gap-1 text-zinc-400 hover:text-white cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Restart
              </button>
            </div>
          </div>

          {/* Right 4 Columns: Clean Scene Controls Inspector */}
          <aside className="lg:col-span-4 rounded-xl border border-white/10 bg-[#14171d] p-5 flex flex-col gap-5">
            <div className="border-b border-white/10 pb-3">
              <h2 className="text-sm font-semibold text-white">Puzzle Setup</h2>
              <p className="text-xs text-zinc-400 mt-1">
                Starts with the transparent ziplock bag unzip &amp; pour hook (~17s) &amp; frame assembly, solves sequentially (~5.5s avg, face last), then centers the finished frame.
              </p>
            </div>

            {/* Puzzle Artwork Selection */}
            <div className="space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-zinc-300">Puzzle Image</span>
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="text-xs font-medium text-[#e3a05d] hover:text-[#f0b476] cursor-pointer"
                >
                  Choose file
                </button>
              </div>
              <div className="grid grid-cols-2 gap-2">
                {PUZZLE_SAMPLE_IMAGES.map((sample) => {
                  const selected = config.imageUrl === sample.src;
                  return (
                    <button
                      key={sample.id}
                      type="button"
                      onClick={() =>
                        updateConfig({ imageUrl: sample.src, imageLabel: sample.label })
                      }
                      className={`group rounded-lg overflow-hidden border text-left transition-colors cursor-pointer ${
                        selected
                          ? 'border-[#d9924c] bg-[#1e232c]'
                          : 'border-white/10 bg-[#0f1217] hover:border-white/25'
                      }`}
                    >
                      <div className="aspect-[16/10] w-full overflow-hidden bg-zinc-900">
                        <img
                          src={sample.src}
                          alt={sample.label}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform"
                        />
                      </div>
                      <div className="px-2 py-1.5 text-[11px] font-medium text-zinc-200 truncate">
                        {sample.label}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Piece Grid Size */}
            <div className="space-y-1.5">
              <label htmlFor="puzzle-grid-select" className="block text-xs font-medium text-zinc-300">
                Piece Count &amp; Grid
              </label>
              <select
                id="puzzle-grid-select"
                value={activeGridId}
                onChange={(e) => {
                  const opt = PUZZLE_GRID_OPTIONS.find((g) => g.id === e.target.value);
                  if (opt) {
                    updateConfig({
                      cols: opt.cols,
                      rows: opt.rows,
                      durationSec: getAutoPuzzleDurationSec(
                        opt.cols,
                        opt.rows,
                        config.solvePace,
                        config.scatterSeed
                      ),
                    });
                  }
                }}
                className="w-full px-3 py-2 rounded-lg bg-[#0d1015] border border-white/10 text-sm text-white focus:outline-none focus-visible:border-[#d9924c]"
              >
                {PUZZLE_GRID_OPTIONS.map((opt) => (
                  <option key={opt.id} value={opt.id}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>

            {/* Frame Grid Visibility Toggles */}
            <div className="space-y-2.5">
              <span className="block text-xs font-medium text-zinc-300">Wooden Frame Interior</span>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => updateConfig({ showGridLines: !config.showGridLines })}
                  className={`flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg border text-xs font-medium transition-colors cursor-pointer ${
                    config.showGridLines
                      ? 'bg-[#d9924c]/15 border-[#d9924c] text-[#f3c28d]'
                      : 'bg-[#0d1015] border-white/10 text-zinc-400 hover:text-white'
                  }`}
                >
                  <Grid3X3 className="w-3.5 h-3.5" />
                  Grid Lines
                </button>
                <button
                  type="button"
                  onClick={() => updateConfig({ showGridNumbers: !config.showGridNumbers })}
                  className={`flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg border text-xs font-medium transition-colors cursor-pointer ${
                    config.showGridNumbers
                      ? 'bg-[#d9924c]/15 border-[#d9924c] text-[#f3c28d]'
                      : 'bg-[#0d1015] border-white/10 text-zinc-400 hover:text-white'
                  }`}
                >
                  Numbers (1–{pieceCount})
                </button>
              </div>
            </div>

            {/* Realistic Studio Lighting */}
            <div className="space-y-2">
              <span className="flex items-center gap-1.5 text-xs font-medium text-zinc-300">
                <Sun className="w-3.5 h-3.5 text-[#d9924c]" />
                Table Lighting
              </span>
              <div className="grid grid-cols-3 gap-1.5">
                {PUZZLE_LIGHTING_OPTIONS.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => updateConfig({ lighting: opt.id as PuzzleLightingId })}
                    className={`px-2 py-2 rounded-lg border text-[11px] font-medium transition-colors cursor-pointer whitespace-nowrap truncate ${
                      config.lighting === opt.id
                        ? 'bg-white text-zinc-950 border-white'
                        : 'bg-[#0d1015] text-zinc-400 border-white/10 hover:text-white'
                    }`}
                  >
                    {opt.id === 'warm-studio' ? '3200K Warm' : opt.id === 'golden-hour' ? '3000K Honey' : '3500K Soft'}
                  </button>
                ))}
              </div>
            </div>

            {/* Pointer Hand Pace, Camera Zoom, Gap, Frame Thickness & Duration */}
            <div className="space-y-3 pt-2 border-t border-white/10">
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs gap-2">
                  <span className="text-zinc-300">Cursor Pace</span>
                  <div className="flex items-center gap-3">
                    <button
                      type="button"
                      onClick={() => updateConfig({ cameraTracking: !config.cameraTracking })}
                      className={`text-[11px] font-medium cursor-pointer ${
                        config.cameraTracking ? 'text-[#e3a05d]' : 'text-zinc-500 hover:text-zinc-300'
                      }`}
                    >
                      {config.cameraTracking ? 'Zoom: On' : 'Zoom: Off'}
                    </button>
                    <button
                      type="button"
                      onClick={() => updateConfig({ showPointerHand: !config.showPointerHand })}
                      className={`text-[11px] font-medium cursor-pointer ${
                        config.showPointerHand ? 'text-[#e3a05d]' : 'text-zinc-500 hover:text-zinc-300'
                      }`}
                    >
                      {config.showPointerHand ? 'Cursor: On' : 'Cursor: Off'}
                    </button>
                  </div>
                </div>
                <div className="grid grid-cols-3 gap-1.5">
                  {PUZZLE_PACE_OPTIONS.map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => {
                        const pace = p.id as PuzzleSolvePace;
                        updateConfig({
                          solvePace: pace,
                          durationSec: getAutoPuzzleDurationSec(
                            config.cols,
                            config.rows,
                            pace,
                            config.scatterSeed
                          ),
                        });
                      }}
                      className={`px-2 py-1.5 rounded-lg border text-[11px] font-medium transition-colors cursor-pointer whitespace-nowrap truncate ${
                        config.solvePace === p.id
                          ? 'bg-[#d9924c]/18 border-[#d9924c] text-[#f3c28d]'
                          : 'bg-[#0d1015] text-zinc-400 border-white/10 hover:text-white'
                      }`}
                    >
                      {p.id === 'calm' ? 'Calm' : p.id === 'natural' ? 'Natural' : 'Brisk'}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between text-xs mb-1.5">
                  <span className="text-zinc-300">Left Piece Gap</span>
                  <span className="font-mono text-zinc-400 tabular-nums">{config.pieceGap.toFixed(1)}px</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={4.5}
                  step={0.2}
                  value={config.pieceGap}
                  onChange={(e) => updateConfig({ pieceGap: Number(e.target.value) })}
                  className="w-full accent-[#d9924c]"
                />
              </div>

              <div>
                <div className="flex items-center justify-between text-xs mb-1.5">
                  <span className="text-zinc-300">Oak Frame Width</span>
                  <span className="font-mono text-zinc-400 tabular-nums">{config.frameThickness}px</span>
                </div>
                <input
                  type="range"
                  min={18}
                  max={38}
                  step={1}
                  value={config.frameThickness}
                  onChange={(e) => updateConfig({ frameThickness: Number(e.target.value) })}
                  className="w-full accent-[#d9924c]"
                />
              </div>

              <div>
                <div className="flex items-center justify-between text-xs mb-1.5">
                  <span className="text-zinc-300">Export Quality</span>
                  <span className="font-mono text-[#e3a05d] tabular-nums">
                    {config.exportQuality === '4k' ? '3840×2160 · PNG' : '1920×1080 · PNG'}
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  {(['4k', '1080p'] as PuzzleExportQuality[]).map((q) => (
                    <button
                      key={q}
                      type="button"
                      onClick={() => updateConfig({ exportQuality: q })}
                      className={`px-2 py-1.5 rounded-lg border text-[11px] font-semibold transition-colors cursor-pointer ${
                        config.exportQuality === q
                          ? 'bg-white text-zinc-950 border-white'
                          : 'bg-[#0d1015] text-zinc-400 border-white/10 hover:text-white'
                      }`}
                    >
                      {q === '4k' ? '4K Ultra HD' : '1080p Full HD'}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between text-xs mb-1.5 gap-2">
                  <span className="flex items-center gap-1.5 text-zinc-300">
                    <Volume2 className="w-3.5 h-3.5 text-[#d9924c]" />
                    Piano Music
                  </span>
                  <div className="flex items-center gap-2.5">
                    <button
                      type="button"
                      disabled={bgmBusy}
                      onClick={() => musicInputRef.current?.click()}
                      className="text-[11px] font-medium text-[#e3a05d] hover:text-[#f0b476] cursor-pointer disabled:opacity-50"
                    >
                      {bgmBusy ? 'Loading...' : bgmUrl ? 'Change MP3' : 'Upload MP3'}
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

              <div>
                <div className="flex items-center justify-between text-xs mb-1.5">
                  <span className="text-zinc-300">Full Puzzle Length (Auto)</span>
                  <span className="font-mono text-zinc-400 tabular-nums">
                    {formatClock(config.durationSec)} ({config.durationSec}s)
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    updateConfig({
                      durationSec: getAutoPuzzleDurationSec(
                        config.cols,
                        config.rows,
                        config.solvePace,
                        config.scatterSeed
                      ),
                    })
                  }
                  className="w-full px-3 py-1.5 rounded-lg bg-[#0d1015] border border-white/10 text-[11px] text-zinc-300 hover:text-white hover:border-[#d9924c] transition-colors cursor-pointer"
                >
                  Auto-Fit All {pieceCount} Pieces (5s+ Each · Face Last)
                </button>
              </div>
            </div>
          </aside>
        </main>
      )}

      {/* FRAME & GRID TAB */}
      {tab === 'frame' && (
        <main className="max-w-[1160px] w-full mx-auto px-6 py-8 space-y-8">
          <div className="flex flex-wrap items-end justify-between gap-4 border-b border-white/10 pb-5">
            <div>
              <h1
                className="text-2xl font-bold text-white"
                style={{ fontFamily: 'Plus Jakarta Sans, sans-serif' }}
              >
                Frame, Grid &amp; Lighting Details
              </h1>
              <p className="text-sm text-zinc-400 mt-1">
                Fine-tune the mitered oak frame, kraft cardboard grid, and uploaded puzzle artwork.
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

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <section className="rounded-xl border border-white/10 bg-[#14171d] p-6 space-y-4">
              <h2 className="text-base font-semibold text-white">Active Puzzle Artwork</h2>
              <div className="aspect-[4/3] w-full rounded-lg overflow-hidden border border-white/10 bg-zinc-900">
                <img
                  src={config.imageUrl}
                  alt={config.imageLabel}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              </div>
              <div className="flex items-center justify-between text-xs text-zinc-400 tabular-nums">
                <span>{config.imageLabel}</span>
                <span>
                  {config.cols} × {config.rows} = {pieceCount} interlocking pieces
                </span>
              </div>
            </section>

            <section className="rounded-xl border border-white/10 bg-[#14171d] p-6 space-y-5">
              <h2 className="text-base font-semibold text-white">Lighting Presets</h2>
              <div className="space-y-2.5">
                {PUZZLE_LIGHTING_OPTIONS.map((opt) => {
                  const active = config.lighting === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => updateConfig({ lighting: opt.id })}
                      className={`w-full flex items-center justify-between px-4 py-3 rounded-lg border text-left transition-colors cursor-pointer ${
                        active
                          ? 'border-[#d9924c] bg-[#d9924c]/12 text-white'
                          : 'border-white/10 bg-[#0d1015] text-zinc-300 hover:border-white/25'
                      }`}
                    >
                      <span className="text-sm font-medium">{opt.label}</span>
                      <span
                        className="w-6 h-6 rounded border border-white/20"
                        style={{ backgroundColor: opt.upperKeyGlow }}
                      />
                    </button>
                  );
                })}
              </div>

              <div className="pt-4 border-t border-white/10 flex flex-wrap gap-3">
                <button
                  type="button"
                  onClick={() => {
                    const nextSeed = makeRandomSeed();
                    updateConfig({
                      scatterSeed: nextSeed,
                      durationSec: getAutoPuzzleDurationSec(
                        config.cols,
                        config.rows,
                        config.solvePace,
                        nextSeed
                      ),
                    });
                  }}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-white/10 hover:bg-white/15 text-xs font-medium text-white cursor-pointer"
                >
                  <Shuffle className="w-3.5 h-3.5" />
                  New Scramble Order
                </button>
                <button
                  type="button"
                  onClick={() => updateConfig({ cutSeed: makeRandomSeed() })}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-white/10 hover:bg-white/15 text-xs font-medium text-white cursor-pointer"
                >
                  <Scissors className="w-3.5 h-3.5" />
                  New Die-Cut Shapes
                </button>
                <button
                  type="button"
                  onClick={() => setConfig({ ...DEFAULT_PUZZLE_CONFIG })}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-white/10 text-xs font-medium text-zinc-400 hover:text-white cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  Reset Defaults
                </button>
              </div>
            </section>
          </div>
        </main>
      )}
    </div>
  );
};

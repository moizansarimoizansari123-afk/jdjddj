import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Player, type PlayerRef } from '@remotion/player';
import {
  ArrowDown,
  ArrowUp,
  Copy,
  Download,
  ImagePlus,
  Monitor,
  Plus,
  RotateCcw,
  Shuffle,
  Smartphone,
  Trash2,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import {
  BattleSpinnerComposition,
  type BattleSpinnerCompositionProps,
} from '../remotion/BattleSpinnerComposition';
import {
  BATTLE_COLOR_SWATCHES,
  BATTLE_SLICE_OPTIONS,
  BATTLE_VIDEO_PRESETS,
  computeBattleScores,
  computeWheelSceneAngles,
  getBattleSceneStarts,
  getTotalBattleFrames,
  resolveRaceToTargetScenes,
  type BattleCompetitor,
  type BattleSceneKind,
  type BattleSide,
  type BattleVideoPreset,
  type BattleVideoScene,
} from '../data/battleVideoTypes';

type StudioTab = 'preview' | 'scenes' | 'competitors';

interface ExportStatus {
  status: 'idle' | 'rendering' | 'ready' | 'error';
  progress: number;
  stage: string;
  jobId: number | null;
  orientation: 'landscape' | 'vertical';
  fileSizeBytes: number;
  error: string | null;
  completedChunks: number;
  totalChunks: number;
}

const FPS = 30;
const STORAGE_KEY = 'battle_spinner_video_studio_v5';
const PLAYER_COMPONENT = BattleSpinnerComposition as unknown as React.FC<Record<string, unknown>>;
const PLAYER_STYLE: React.CSSProperties = { width: '100%', height: '100%', borderRadius: 8 };

function makeRandomSpinSeed(): number {
  return Math.floor(Math.random() * 1_000_000_000) + 1;
}

function formatClock(sec: number): string {
  const safe = Math.max(0, Math.round(sec));
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

interface SavedVideoProject {
  presetId: string;
  competitorA: BattleCompetitor;
  competitorB: BattleCompetitor;
  scenes: BattleVideoScene[];
  sliceCount: number;
  spinSeed: number;
  spinMode: 'natural' | 'manual';
}

function loadSavedProject(): SavedVideoProject {
  const fallback = BATTLE_VIDEO_PRESETS[0];
  const makeFallback = (): SavedVideoProject => ({
    presetId: fallback.id,
    competitorA: { ...fallback.competitorA },
    competitorB: { ...fallback.competitorB },
    scenes: fallback.scenes.map((s) => ({ ...s })),
    sliceCount: fallback.sliceCount,
    spinSeed: makeRandomSpinSeed(),
    spinMode: 'natural',
  });
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return makeFallback();
    const parsed = JSON.parse(raw) as Partial<SavedVideoProject>;
    if (!parsed.competitorA || !parsed.competitorB || !Array.isArray(parsed.scenes) || parsed.scenes.length === 0) {
      return makeFallback();
    }
    return {
      presetId: parsed.presetId ?? fallback.id,
      competitorA: parsed.competitorA,
      competitorB: parsed.competitorB,
      scenes: parsed.scenes,
      sliceCount: typeof parsed.sliceCount === 'number' ? parsed.sliceCount : fallback.sliceCount,
      spinSeed: typeof parsed.spinSeed === 'number' && Number.isFinite(parsed.spinSeed) ? Math.floor(parsed.spinSeed) : makeRandomSpinSeed(),
      spinMode: parsed.spinMode === 'manual' ? 'manual' : 'natural',
    };
  } catch {
    return makeFallback();
  }
}

export const BattleVideoStudio: React.FC = () => {
  const [initial] = useState<SavedVideoProject>(() => loadSavedProject());

  const [tab, setTab] = useState<StudioTab>('preview');
  const [presetId, setPresetId] = useState(initial.presetId);
  const [competitorA, setCompetitorA] = useState<BattleCompetitor>(initial.competitorA);
  const [competitorB, setCompetitorB] = useState<BattleCompetitor>(initial.competitorB);
  const [scenes, setScenes] = useState<BattleVideoScene[]>(initial.scenes);
  const [sliceCount, setSliceCount] = useState<number>(initial.sliceCount);
  const [spinSeed, setSpinSeed] = useState<number>(initial.spinSeed);
  const [spinMode, setSpinMode] = useState<'natural' | 'manual'>(initial.spinMode);

  const [orientation, setOrientation] = useState<'landscape' | 'vertical'>('landscape');
  const [muteAudio, setMuteAudio] = useState(false);
  const [activeSceneIndex, setActiveSceneIndex] = useState(0);
  const [currentFrame, setCurrentFrame] = useState(0);

  const [exportStatus, setExportStatus] = useState<ExportStatus | null>(null);
  const [exportNote, setExportNote] = useState<string | null>(null);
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
    fileName: 'Battle_Spinner_Landscape_16x9.mp4',
    error: null,
  });

  const playerRef = useRef<PlayerRef | null>(null);
  const sceneStartsRef = useRef<number[]>([]);
  const downloadAbortRef = useRef<AbortController | null>(null);
  const fileARef = useRef<HTMLInputElement | null>(null);
  const fileBRef = useRef<HTMLInputElement | null>(null);

  // Persist project edits locally
  useEffect(() => {
    try {
      const data: SavedVideoProject = {
        presetId,
        competitorA,
        competitorB,
        scenes,
        sliceCount,
        spinSeed,
        spinMode,
      };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
    } catch {
      // ignore storage quota errors
    }
  }, [presetId, competitorA, competitorB, scenes, sliceCount, spinSeed, spinMode]);

  // Poll server export status if rendering or ready
  const pollExportStatus = useCallback(async () => {
    try {
      const res = await fetch('/api/export/status');
      if (!res.ok) return;
      const data = (await res.json()) as ExportStatus;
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
  }, [pollExportStatus]);

  const isRendering = exportStatus?.status === 'rendering';
  useEffect(() => {
    if (!isRendering) return;
    const id = window.setInterval(() => {
      void pollExportStatus();
    }, 1200);
    return () => window.clearInterval(id);
  }, [isRendering, pollExportStatus]);

  // Automatically trim the race timeline the instant either player hits 1000 points
  const raceScenes = useMemo(
    () => resolveRaceToTargetScenes(scenes, sliceCount, spinSeed, spinMode),
    [scenes, sliceCount, spinSeed, spinMode]
  );

  // Track Remotion player frame to sync active scene inspector
  const sceneStarts = useMemo(() => getBattleSceneStarts(raceScenes, FPS), [raceScenes]);
  const totalFrames = useMemo(() => getTotalBattleFrames(raceScenes, FPS), [raceScenes]);
  const totalDurationSec = totalFrames / FPS;
  sceneStartsRef.current = sceneStarts;

  useEffect(() => {
    if (tab !== 'preview') return;
    const player = playerRef.current;
    if (!player) return;
    const onFrameUpdate = (ev: { detail: { frame: number } }) => {
      const f = ev.detail.frame;
      setCurrentFrame((prev) => (Math.round(prev / FPS) === Math.round(f / FPS) ? prev : f));
      const starts = sceneStartsRef.current;
      let idx = 0;
      for (let i = 0; i < starts.length; i++) {
        if (f >= starts[i]) idx = i;
      }
      setActiveSceneIndex((prev) => (prev === idx ? prev : idx));
    };
    player.addEventListener('frameupdate', onFrameUpdate);
    return () => {
      player.removeEventListener('frameupdate', onFrameUpdate);
    };
  }, [tab]);

  const jumpToScene = (index: number) => {
    const safeIdx = Math.max(0, Math.min(raceScenes.length - 1, index));
    setActiveSceneIndex(safeIdx);
    const frame = sceneStarts[safeIdx] ?? 0;
    setCurrentFrame(frame);
    playerRef.current?.seekTo(frame);
  };

  const loadPreset = (preset: BattleVideoPreset) => {
    setPresetId(preset.id);
    setCompetitorA({ ...preset.competitorA });
    setCompetitorB({ ...preset.competitorB });
    setScenes(preset.scenes.map((s) => ({ ...s })));
    setSliceCount(preset.sliceCount);
    setActiveSceneIndex(0);
    setCurrentFrame(0);
    playerRef.current?.seekTo(0);
  };

  const updateScene = (id: string, patch: Partial<BattleVideoScene>) => {
    setScenes((prev) => prev.map((s) => (s.id === id ? { ...s, ...patch } : s)));
  };

  const handleShuffleSpin = () => {
    setSpinSeed(makeRandomSpinSeed());
    setActiveSceneIndex(0);
    setCurrentFrame(0);
    playerRef.current?.seekTo(0);
  };

  const addRoundScene = () => {
    const roundCount = scenes.filter((s) => s.kind === 'round').length + 1;
    const newScene: BattleVideoScene = {
      id: `round-${Date.now()}`,
      kind: 'round',
      question: `ROUND ${roundCount} BATTLE`,
      answerA: `${competitorA.shortLabel} stat`,
      answerB: `${competitorB.shortLabel} stat`,
      winner: roundCount % 2 === 1 ? 'a' : 'b',
      durationSec: 12.0,
      sliceSeed: roundCount + 1,
    };
    setScenes((prev) => {
      const outroIdx = prev.findIndex((s) => s.kind === 'outro');
      if (outroIdx === -1) return [...prev, newScene];
      const next = [...prev];
      next.splice(outroIdx, 0, newScene);
      return next;
    });
  };

  const duplicateScene = (scene: BattleVideoScene) => {
    const clone: BattleVideoScene = {
      ...scene,
      id: `${scene.kind}-${Date.now()}`,
      sliceSeed: (scene.sliceSeed ?? 1) + 1,
    };
    setScenes((prev) => {
      const idx = prev.findIndex((s) => s.id === scene.id);
      if (idx === -1) return [...prev, clone];
      const next = [...prev];
      next.splice(idx + 1, 0, clone);
      return next;
    });
  };

  const deleteScene = (id: string) => {
    if (scenes.length <= 1) return;
    const nextLength = scenes.filter((s) => s.id !== id).length;
    setScenes((prev) => prev.filter((s) => s.id !== id));
    if (activeSceneIndex >= nextLength) {
      setActiveSceneIndex(Math.max(0, nextLength - 1));
    }
  };

  const moveScene = (index: number, dir: -1 | 1) => {
    const target = index + dir;
    if (target < 0 || target >= scenes.length) return;
    setScenes((prev) => {
      const next = [...prev];
      const [item] = next.splice(index, 1);
      next.splice(target, 0, item);
      return next;
    });
    if (activeSceneIndex === index) setActiveSceneIndex(target);
    else if (activeSceneIndex === target) setActiveSceneIndex(index);
  };

  const handleAvatarUpload = (side: BattleSide, file: File | undefined) => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result !== 'string') return;
      if (side === 'a') setCompetitorA((p) => ({ ...p, avatarUrl: reader.result as string }));
      else setCompetitorB((p) => ({ ...p, avatarUrl: reader.result as string }));
    };
    reader.readAsDataURL(file);
  };

  const handleStartExport = async (force = false) => {
    setExportNote(null);
    setDownloadState((prev) => {
      if (prev.blobUrl) URL.revokeObjectURL(prev.blobUrl);
      return {
        phase: 'idle',
        receivedBytes: 0,
        totalBytes: 0,
        blobUrl: null,
        fileName:
          orientation === 'vertical'
            ? 'Battle_Spinner_Shorts_9x16.mp4'
            : 'Battle_Spinner_Landscape_16x9.mp4',
        error: null,
      };
    });

    try {
      const res = await fetch('/api/export/start', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          competitorA,
          competitorB,
          scenes: raceScenes,
          sliceCount,
          spinSeed,
          spinMode,
          orientation,
          muteAudio,
          volume: 1,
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
    if (downloadAbortRef.current) downloadAbortRef.current.abort();
    const controller = new AbortController();
    downloadAbortRef.current = controller;

    const totalExpected = exportStatus.fileSizeBytes || 0;
    const fileName =
      exportStatus.orientation === 'vertical'
        ? 'Battle_Spinner_Shorts_9x16.mp4'
        : 'Battle_Spinner_Landscape_16x9.mp4';

    setDownloadState({
      phase: 'downloading',
      receivedBytes: 0,
      totalBytes: totalExpected,
      blobUrl: null,
      fileName,
      error: null,
    });

    try {
      const CHUNK = 4 * 1024 * 1024;
      const parts: BlobPart[] = [];
      let offset = 0;
      let total = totalExpected;

      while (total === 0 || offset < total) {
        const end = total > 0 ? Math.min(total - 1, offset + CHUNK - 1) : offset + CHUNK - 1;
        const res = await fetch(`/api/export/chunk?start=${offset}&end=${end}`, {
          signal: controller.signal,
          cache: 'no-store',
        });
        if (!res.ok) throw new Error(`Chunk download failed (${res.status})`);
        const headerTotal = Number(res.headers.get('X-Total-Size') ?? 0);
        if (headerTotal > 0) total = headerTotal;
        const buf = await res.arrayBuffer();
        if (buf.byteLength === 0) break;
        parts.push(buf);
        offset += buf.byteLength;
        setDownloadState((prev) => ({
          ...prev,
          receivedBytes: offset,
          totalBytes: total || offset,
        }));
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

  const activeScene = raceScenes[Math.min(activeSceneIndex, raceScenes.length - 1)] ?? raceScenes[0];
  const isVertical = orientation === 'vertical';
  const wheelAngles = useMemo(
    () => computeWheelSceneAngles(raceScenes, sliceCount, spinSeed, spinMode),
    [raceScenes, sliceCount, spinSeed, spinMode]
  );
  const resolvedWinners = useMemo(
    () => wheelAngles.map((a) => a.resolvedWinner),
    [wheelAngles]
  );
  const finalScores = useMemo(
    () => computeBattleScores(raceScenes, raceScenes.length - 1, true, resolvedWinners),
    [raceScenes, resolvedWinners]
  );

  const inputProps = useMemo<BattleSpinnerCompositionProps>(
    () => ({
      competitorA,
      competitorB,
      scenes: raceScenes,
      sliceCount,
      spinSeed,
      spinMode,
      orientation,
      muteAudio,
    }),
    [competitorA, competitorB, raceScenes, sliceCount, spinSeed, spinMode, orientation, muteAudio]
  );

  return (
    <div className="min-h-screen w-full bg-[#0b0d11] text-zinc-100 flex flex-col">
      {/* 3-Zone Studio Header */}
      <header className="sticky top-0 z-50 h-16 border-b border-white/10 bg-[#0d1016]/95 backdrop-blur-md">
        <div className="max-w-[1440px] mx-auto h-full px-6 flex items-center justify-between gap-8">
          <button
            type="button"
            onClick={() => setTab('preview')}
            className="text-lg font-bold tracking-wider text-white whitespace-nowrap shrink-0 cursor-pointer"
            style={{ fontFamily: 'Chakra Petch, sans-serif' }}
          >
            Battle Spinner Studio
          </button>

          <nav aria-label="Studio navigation" className="flex items-center gap-6">
            {([
              { id: 'preview', label: 'Preview' },
              { id: 'scenes', label: 'Scenes' },
              { id: 'competitors', label: 'Competitors' },
            ] as const).map((item) => {
              const active = tab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setTab(item.id)}
                  className={`relative py-1 text-sm font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                    active ? 'text-white' : 'text-zinc-400 hover:text-white'
                  }`}
                >
                  {item.label}
                  {active && (
                    <span
                      aria-hidden="true"
                      className="absolute left-0 right-0 -bottom-[21px] h-[2px] bg-amber-400"
                    />
                  )}
                </button>
              );
            })}
          </nav>

          <button
            type="button"
            disabled={exportStatus?.status === 'rendering'}
            onClick={() => void handleStartExport(false)}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-amber-400 hover:bg-amber-300 text-zinc-950 font-semibold text-xs sm:text-sm whitespace-nowrap shrink-0 transition-colors disabled:opacity-60 cursor-pointer"
          >
            <Download className="w-4 h-4" />
            <span>
              {exportStatus?.status === 'rendering'
                ? `Rendering ${exportStatus.progress}%`
                : 'Export MP4'}
            </span>
          </button>
        </div>
      </header>

      {/* Export Progress Banner */}
      {exportStatus && exportStatus.status === 'rendering' && (
        <div className="border-b border-amber-400/25 bg-[#12161f] px-6 py-3 text-xs">
          <div className="max-w-[1440px] mx-auto flex flex-col gap-2">
            <div className="flex items-center justify-between gap-4">
              <div className="flex items-center gap-3 min-w-0">
                <span className="font-semibold text-amber-300 tabular-nums">
                  {exportStatus.progress}%
                </span>
                <span className="text-zinc-200 truncate">{exportStatus.stage}</span>
                {exportStatus.totalChunks > 0 && (
                  <span className="text-zinc-400 tabular-nums shrink-0">
                    Chunks {exportStatus.completedChunks}/{exportStatus.totalChunks}
                  </span>
                )}
              </div>
              <button
                type="button"
                onClick={() => void handleCancelExport()}
                className="px-2.5 py-1 rounded border border-white/15 text-zinc-300 hover:text-white cursor-pointer shrink-0"
              >
                Cancel
              </button>
            </div>
            <div className="w-full h-1.5 rounded-full bg-white/10 overflow-hidden">
              <div
                className="h-full bg-amber-400 transition-all duration-300"
                style={{ width: `${Math.min(100, Math.max(2, exportStatus.progress))}%` }}
              />
            </div>
          </div>
        </div>
      )}

      {/* Export Ready Banner */}
      {exportStatus && exportStatus.status === 'ready' && (
        <div className="border-b border-emerald-500/35 bg-emerald-950/45 px-6 py-2.5 text-xs text-emerald-100">
          <div className="max-w-[1440px] mx-auto flex flex-wrap items-center justify-between gap-3">
            <span>
              MP4 ready ({(exportStatus.fileSizeBytes / 1024 / 1024).toFixed(1)} MB ·{' '}
              {exportStatus.orientation === 'vertical' ? '9:16 Shorts' : '16:9 Landscape'} with spinner ticks &amp; SFX)
            </span>
            <div className="flex items-center gap-2">
              {downloadState.phase === 'ready' && downloadState.blobUrl ? (
                <a
                  href={downloadState.blobUrl}
                  download={downloadState.fileName}
                  className="inline-flex items-center gap-1.5 rounded-md bg-emerald-400 text-[#052e16] hover:bg-emerald-300 px-3 py-1.5 font-semibold"
                >
                  <Download className="w-3.5 h-3.5" />
                  Save MP4
                </a>
              ) : (
                <button
                  type="button"
                  onClick={() => void handleDownloadExport()}
                  disabled={downloadState.phase === 'downloading'}
                  className="inline-flex items-center gap-1.5 rounded-md bg-emerald-400 text-[#052e16] hover:bg-emerald-300 px-3 py-1.5 font-semibold cursor-pointer disabled:opacity-60"
                >
                  <Download className="w-3.5 h-3.5" />
                  {downloadState.phase === 'downloading'
                    ? `Downloading ${downloadState.totalBytes > 0 ? Math.round((downloadState.receivedBytes / downloadState.totalBytes) * 100) : 0}%`
                    : 'Download MP4'}
                </button>
              )}
              <a
                href="/api/export/download"
                className="text-xs text-emerald-200 hover:text-white border border-emerald-400/30 rounded-md px-2.5 py-1.5"
              >
                Direct Link
              </a>
              <button
                type="button"
                onClick={() => void handleStartExport(true)}
                className="text-xs text-emerald-200 hover:text-white border border-emerald-400/30 rounded-md px-2.5 py-1.5 cursor-pointer"
              >
                Re-render
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Export Error Banner */}
      {(exportNote || exportStatus?.status === 'error') && (
        <div className="border-b border-red-500/30 bg-red-950/40 px-6 py-2.5 text-xs text-red-200">
          <div className="max-w-[1440px] mx-auto flex items-center justify-between gap-4">
            <span>{exportNote ?? exportStatus?.error ?? 'Export failed'}</span>
            <button
              type="button"
              onClick={() => {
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

      {/* PREVIEW TAB */}
      {tab === 'preview' && (
        <main className="max-w-[1440px] w-full mx-auto px-6 py-6 grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left 8 Columns: Remotion Live Video Player + Scene Strip */}
          <div className="lg:col-span-8 flex flex-col gap-4 min-w-0">
            {/* Toolbar */}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-1.5">
                {BATTLE_VIDEO_PRESETS.map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => loadPreset(preset)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                      presetId === preset.id
                        ? 'bg-[#1f242d] text-white border border-white/15'
                        : 'text-zinc-400 hover:text-white border border-transparent'
                    }`}
                  >
                    {preset.title}
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-2 text-xs">
                <div className="flex items-center gap-1 bg-[#15181e] p-1 rounded-lg border border-white/10">
                  <button
                    type="button"
                    onClick={() => setOrientation('landscape')}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium cursor-pointer ${
                      !isVertical ? 'bg-white text-zinc-950' : 'text-zinc-400 hover:text-white'
                    }`}
                  >
                    <Monitor className="w-3.5 h-3.5" />
                    16:9
                  </button>
                  <button
                    type="button"
                    onClick={() => setOrientation('vertical')}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium cursor-pointer ${
                      isVertical ? 'bg-white text-zinc-950' : 'text-zinc-400 hover:text-white'
                    }`}
                  >
                    <Smartphone className="w-3.5 h-3.5" />
                    9:16
                  </button>
                </div>

                <button
                  type="button"
                  onClick={handleShuffleSpin}
                  title="Generate a fresh random unbiased spin"
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[#15181e] border border-white/10 text-zinc-200 hover:text-white hover:border-amber-400/50 cursor-pointer"
                >
                  <Shuffle className="w-3.5 h-3.5 text-amber-400" />
                  <span>New Spin</span>
                </button>

                <select
                  aria-label="Spin outcome mode"
                  value={spinMode}
                  onChange={(e) => setSpinMode(e.target.value === 'manual' ? 'manual' : 'natural')}
                  className="px-2.5 py-1.5 rounded-lg bg-[#15181e] border border-white/10 text-zinc-200"
                >
                  <option value="natural">Natural Spin</option>
                  <option value="manual">Manual Winner</option>
                </select>

                <select
                  aria-label="Spinner slices"
                  value={sliceCount}
                  onChange={(e) => setSliceCount(Number(e.target.value))}
                  className="px-2.5 py-1.5 rounded-lg bg-[#15181e] border border-white/10 text-zinc-200"
                >
                  {BATTLE_SLICE_OPTIONS.map((n) => (
                    <option key={n} value={n}>
                      {n} Slices
                    </option>
                  ))}
                </select>

                <button
                  type="button"
                  onClick={() => setMuteAudio((m) => !m)}
                  aria-label={muteAudio ? 'Unmute preview audio' : 'Mute preview audio'}
                  className="p-2 rounded-lg bg-[#15181e] border border-white/10 text-zinc-300 hover:text-white cursor-pointer"
                >
                  {muteAudio ? <VolumeX className="w-4 h-4 text-zinc-500" /> : <Volume2 className="w-4 h-4 text-amber-400" />}
                </button>
              </div>
            </div>

            {/* Live Remotion Video Player Frame */}
            <div className="w-full rounded-xl border border-white/10 bg-[#07090d] p-2 flex items-center justify-center overflow-hidden shadow-[0_24px_56px_-18px_rgba(0,0,0,0.85)]">
              <div
                className={
                  isVertical
                    ? 'w-full max-w-[360px] mx-auto aspect-[9/16]'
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
                  numberOfSharedAudioTags={8}
                  style={PLAYER_STYLE}
                />
              </div>
            </div>

            {/* Quiet Timeline Metadata Line */}
            <div className="flex items-center justify-between text-xs text-zinc-400 tabular-nums">
              <span>
                {formatClock(currentFrame / FPS)} / {formatClock(totalDurationSec)}
                {' · '}
                {raceScenes.length} scenes
                {' · '}
                Final Score: {competitorA.shortLabel} {finalScores.scoreA} — {finalScores.scoreB}{' '}
                {competitorB.shortLabel}
              </span>
              <button
                type="button"
                onClick={() => jumpToScene(0)}
                className="inline-flex items-center gap-1 text-zinc-400 hover:text-white cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Restart
              </button>
            </div>

            {/* Scene Strip */}
            <div className="flex gap-2 overflow-x-auto pb-2">
              {raceScenes.map((scene, idx) => {
                const isActive = idx === activeSceneIndex;
                const effectiveWinner = resolvedWinners[idx] ?? scene.winner;
                const winColor = effectiveWinner === 'a' ? competitorA.color : competitorB.color;
                const winLabel =
                  scene.kind === 'round'
                    ? effectiveWinner === 'a'
                      ? competitorA.shortLabel
                      : competitorB.shortLabel
                    : scene.kind === 'hook'
                      ? 'HOOK'
                      : 'OUTRO';
                return (
                  <button
                    key={scene.id}
                    type="button"
                    onClick={() => jumpToScene(idx)}
                    className={`shrink-0 w-[144px] rounded-lg border p-2.5 text-left transition-colors cursor-pointer ${
                      isActive
                        ? 'bg-[#1e2530] border-amber-400/75'
                        : 'bg-[#12161d] border-white/10 hover:bg-[#191f29]'
                    }`}
                  >
                    <div className="flex items-center justify-between text-[10px] font-semibold text-zinc-400 tabular-nums">
                      <span>{scene.durationSec.toFixed(1)}s</span>
                      <span
                        className="truncate max-w-[76px]"
                        style={{ color: scene.kind === 'round' ? winColor : '#fde047' }}
                      >
                        {winLabel}
                      </span>
                    </div>
                    <div className="mt-1 text-xs font-semibold text-white truncate">
                      {scene.question}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Right 4 Columns: Active Scene Inspector */}
          <aside className="lg:col-span-4 rounded-xl border border-white/10 bg-[#12161d] p-5 flex flex-col gap-4">
            <div className="flex items-center justify-between border-b border-white/10 pb-3">
              <div>
                <h2 className="text-sm font-semibold text-white">Active Scene Editor</h2>
                <p className="text-xs text-zinc-400 mt-0.5 tabular-nums">
                  Scene {Math.min(activeSceneIndex + 1, raceScenes.length)} of {raceScenes.length} · {activeScene.kind.toUpperCase()}
                </p>
              </div>
              <button
                type="button"
                onClick={addRoundScene}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md bg-white/10 hover:bg-white/15 text-xs font-medium text-white cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                Add Round
              </button>
            </div>

            {activeScene && (
              <div className="space-y-4">
                <div>
                  <label className="block text-xs text-zinc-400 mb-1">Scene Topic / Question</label>
                  <input
                    type="text"
                    value={activeScene.question}
                    onChange={(e) => updateScene(activeScene.id, { question: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg bg-[#0a0d12] border border-white/10 text-sm text-white focus:outline-none focus-visible:border-amber-400"
                  />
                </div>

                {(activeScene.kind === 'hook' || activeScene.kind === 'outro') && (
                  <div>
                    <label className="block text-xs text-zinc-400 mb-1">Subtitle</label>
                    <input
                      type="text"
                      value={activeScene.subtitle ?? ''}
                      onChange={(e) => updateScene(activeScene.id, { subtitle: e.target.value })}
                      className="w-full px-3 py-2 rounded-lg bg-[#0a0d12] border border-white/10 text-sm text-white focus:outline-none focus-visible:border-amber-400"
                    />
                  </div>
                )}

                <div>
                  <label className="block text-xs text-zinc-400 mb-1">
                    {competitorA.shortLabel} Answer (Left Portrait Box)
                  </label>
                  <input
                    type="text"
                    value={activeScene.answerA}
                    onChange={(e) => updateScene(activeScene.id, { answerA: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg bg-[#0a0d12] border border-white/10 text-sm text-white focus:outline-none focus-visible:border-amber-400"
                  />
                </div>

                <div>
                  <label className="block text-xs text-zinc-400 mb-1">
                    {competitorB.shortLabel} Answer (Right Portrait Box)
                  </label>
                  <input
                    type="text"
                    value={activeScene.answerB}
                    onChange={(e) => updateScene(activeScene.id, { answerB: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg bg-[#0a0d12] border border-white/10 text-sm text-white focus:outline-none focus-visible:border-amber-400"
                  />
                </div>

                {activeScene.kind === 'round' && (
                  <div>
                    <div className="flex items-center justify-between gap-2 mb-1.5">
                      <span className="text-xs text-zinc-400">
                        {spinMode === 'natural'
                          ? 'Natural Result (Unbiased)'
                          : 'Spinner Lands On (Winner +1)'}
                      </span>
                      {spinMode === 'natural' && (
                        <button
                          type="button"
                          onClick={handleShuffleSpin}
                          className="inline-flex items-center gap-1 text-[11px] text-amber-400 hover:text-amber-300 cursor-pointer"
                        >
                          <Shuffle className="w-3 h-3" />
                          Re-spin
                        </button>
                      )}
                    </div>
                    {spinMode === 'natural' ? (
                      <div className="flex items-center justify-between px-3 py-2.5 rounded-lg border border-white/10 bg-[#0a0d12] text-xs">
                        <span className="text-zinc-400">Needle stops on</span>
                        <span
                          className="font-bold"
                          style={{
                            color:
                              (resolvedWinners[activeSceneIndex] ?? activeScene.winner) === 'a'
                                ? competitorA.color
                                : competitorB.color,
                          }}
                        >
                          {(resolvedWinners[activeSceneIndex] ?? activeScene.winner) === 'a'
                            ? competitorA.shortLabel
                            : competitorB.shortLabel}
                        </span>
                      </div>
                    ) : (
                      <div className="grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          onClick={() => updateScene(activeScene.id, { winner: 'a' })}
                          className={`px-3 py-2.5 rounded-lg border text-xs font-bold transition-colors cursor-pointer ${
                            activeScene.winner === 'a'
                              ? 'text-white border-amber-400'
                              : 'bg-[#0a0d12] text-zinc-400 border-white/10 hover:text-white'
                          }`}
                          style={
                            activeScene.winner === 'a'
                              ? { backgroundColor: competitorA.color }
                              : undefined
                          }
                        >
                          {competitorA.shortLabel}
                        </button>
                        <button
                          type="button"
                          onClick={() => updateScene(activeScene.id, { winner: 'b' })}
                          className={`px-3 py-2.5 rounded-lg border text-xs font-bold transition-colors cursor-pointer ${
                            activeScene.winner === 'b'
                              ? 'text-white border-amber-400'
                              : 'bg-[#0a0d12] text-zinc-400 border-white/10 hover:text-white'
                          }`}
                          style={
                            activeScene.winner === 'b'
                              ? { backgroundColor: competitorB.color }
                              : undefined
                          }
                        >
                          {competitorB.shortLabel}
                        </button>
                      </div>
                    )}
                  </div>
                )}

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs text-zinc-400 mb-1">Duration (sec)</label>
                    <input
                      type="number"
                      min={1.5}
                      max={20}
                      step={0.5}
                      value={activeScene.durationSec}
                      onChange={(e) =>
                        updateScene(activeScene.id, {
                          durationSec: Math.max(1.5, Math.min(20, Number(e.target.value) || 5)),
                        })
                      }
                      className="w-full px-3 py-2 rounded-lg bg-[#0a0d12] border border-white/10 text-sm text-white font-mono tabular-nums focus:outline-none focus-visible:border-amber-400"
                    />
                  </div>
                  {activeScene.kind === 'round' && (
                    <div>
                      <label className="block text-xs text-zinc-400 mb-1">Spin Variation</label>
                      <input
                        type="number"
                        min={1}
                        max={20}
                        step={1}
                        value={activeScene.sliceSeed ?? 1}
                        onChange={(e) =>
                          updateScene(activeScene.id, {
                            sliceSeed: Math.max(1, parseInt(e.target.value, 10) || 1),
                          })
                        }
                        className="w-full px-3 py-2 rounded-lg bg-[#0a0d12] border border-white/10 text-sm text-white font-mono tabular-nums focus:outline-none focus-visible:border-amber-400"
                      />
                    </div>
                  )}
                </div>

                <div className="pt-3 border-t border-white/10 text-xs text-zinc-400 space-y-1">
                  <p>Press Play on the video to watch the wheel spin automatically and award points.</p>
                  <p>Click <strong className="text-zinc-200">Export MP4</strong> in the top bar when ready to render.</p>
                </div>
              </div>
            )}
          </aside>
        </main>
      )}

      {/* SCENES TAB */}
      {tab === 'scenes' && (
        <main className="max-w-[1160px] w-full mx-auto px-6 py-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <h1 className="text-2xl font-bold text-white" style={{ fontFamily: 'Chakra Petch, sans-serif' }}>
                Spinner Video Scenes
              </h1>
              <p className="text-sm text-zinc-400 mt-1">
                Control every round&apos;s question, answers, duration, and which side the wheel lands on.
              </p>
            </div>
            <button
              type="button"
              onClick={addRoundScene}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-amber-400 hover:bg-amber-300 text-zinc-950 font-semibold text-sm cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              Add Spin Round
            </button>
          </div>

          <div className="space-y-3">
            {scenes.map((scene, idx) => (
              <div
                key={scene.id}
                className="rounded-xl border border-white/10 bg-[#12161d] p-4 space-y-3"
              >
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <span className="text-xs font-mono font-semibold text-zinc-300 tabular-nums">
                      #{idx + 1}
                    </span>
                    <select
                      value={scene.kind}
                      onChange={(e) =>
                        updateScene(scene.id, { kind: e.target.value as BattleSceneKind })
                      }
                      className="px-2.5 py-1 rounded bg-[#0a0d12] border border-white/10 text-xs text-zinc-200"
                    >
                      <option value="hook">Hook Intro</option>
                      <option value="round">Spin Round</option>
                      <option value="outro">Champion Outro</option>
                    </select>
                    <span className="text-xs text-zinc-500 tabular-nums">
                      {scene.durationSec.toFixed(1)}s
                    </span>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        setTab('preview');
                        setTimeout(() => jumpToScene(idx), 50);
                      }}
                      className="px-2.5 py-1 rounded bg-white/10 hover:bg-white/15 text-xs text-white cursor-pointer"
                    >
                      Preview
                    </button>
                    <button
                      type="button"
                      onClick={() => duplicateScene(scene)}
                      aria-label="Duplicate scene"
                      className="p-1.5 rounded bg-white/5 hover:bg-white/10 text-zinc-300 cursor-pointer"
                    >
                      <Copy className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={idx === 0}
                      onClick={() => moveScene(idx, -1)}
                      aria-label="Move up"
                      className="p-1.5 rounded bg-white/5 hover:bg-white/10 text-zinc-300 disabled:opacity-30 cursor-pointer"
                    >
                      <ArrowUp className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={idx === scenes.length - 1}
                      onClick={() => moveScene(idx, 1)}
                      aria-label="Move down"
                      className="p-1.5 rounded bg-white/5 hover:bg-white/10 text-zinc-300 disabled:opacity-30 cursor-pointer"
                    >
                      <ArrowDown className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={scenes.length <= 1}
                      onClick={() => deleteScene(scene.id)}
                      aria-label="Delete scene"
                      className="p-1.5 rounded bg-white/5 hover:bg-red-900/60 text-zinc-300 hover:text-red-200 disabled:opacity-30 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
                  <div className="md:col-span-3">
                    <label className="block text-[11px] text-zinc-400 mb-1">Question / Title</label>
                    <input
                      type="text"
                      value={scene.question}
                      onChange={(e) => updateScene(scene.id, { question: e.target.value })}
                      className="w-full px-3 py-1.5 rounded bg-[#0a0d12] border border-white/10 text-sm text-white"
                    />
                  </div>
                  <div className="md:col-span-3">
                    <label className="block text-[11px] text-zinc-400 mb-1">
                      {competitorA.shortLabel} Answer
                    </label>
                    <input
                      type="text"
                      value={scene.answerA}
                      onChange={(e) => updateScene(scene.id, { answerA: e.target.value })}
                      className="w-full px-3 py-1.5 rounded bg-[#0a0d12] border border-white/10 text-sm text-white"
                    />
                  </div>
                  <div className="md:col-span-3">
                    <label className="block text-[11px] text-zinc-400 mb-1">
                      {competitorB.shortLabel} Answer
                    </label>
                    <input
                      type="text"
                      value={scene.answerB}
                      onChange={(e) => updateScene(scene.id, { answerB: e.target.value })}
                      className="w-full px-3 py-1.5 rounded bg-[#0a0d12] border border-white/10 text-sm text-white"
                    />
                  </div>
                  <div className="md:col-span-2">
                    <label className="block text-[11px] text-zinc-400 mb-1">
                      {spinMode === 'natural' ? 'Natural Winner' : 'Wheel Winner'}
                    </label>
                    {spinMode === 'natural' ? (
                      <div
                        className="w-full px-2.5 py-1.5 rounded bg-[#0a0d12] border border-white/10 text-sm font-semibold truncate"
                        style={{
                          color:
                            scene.kind !== 'round'
                              ? '#71717a'
                              : (resolvedWinners[idx] ?? scene.winner) === 'a'
                                ? competitorA.color
                                : competitorB.color,
                        }}
                      >
                        {scene.kind !== 'round'
                          ? '—'
                          : (resolvedWinners[idx] ?? scene.winner) === 'a'
                            ? competitorA.shortLabel
                            : competitorB.shortLabel}
                      </div>
                    ) : (
                      <select
                        value={scene.winner}
                        disabled={scene.kind !== 'round'}
                        onChange={(e) =>
                          updateScene(scene.id, { winner: e.target.value as BattleSide })
                        }
                        className="w-full px-2.5 py-1.5 rounded bg-[#0a0d12] border border-white/10 text-sm text-white disabled:opacity-40"
                      >
                        <option value="a">{competitorA.shortLabel}</option>
                        <option value="b">{competitorB.shortLabel}</option>
                      </select>
                    )}
                  </div>
                  <div className="md:col-span-1">
                    <label className="block text-[11px] text-zinc-400 mb-1">Sec</label>
                    <input
                      type="number"
                      min={1.5}
                      max={20}
                      step={0.5}
                      value={scene.durationSec}
                      onChange={(e) =>
                        updateScene(scene.id, {
                          durationSec: Math.max(1.5, Math.min(20, Number(e.target.value) || 5)),
                        })
                      }
                      className="w-full px-2 py-1.5 rounded bg-[#0a0d12] border border-white/10 text-sm text-white font-mono tabular-nums"
                    />
                  </div>
                </div>
              </div>
            ))}
          </div>
        </main>
      )}

      {/* COMPETITORS TAB */}
      {tab === 'competitors' && (
        <main className="max-w-[1160px] w-full mx-auto px-6 py-6 space-y-6">
          <div>
            <h1 className="text-2xl font-bold text-white" style={{ fontFamily: 'Chakra Petch, sans-serif' }}>
              Competitors &amp; Wheel Colors
            </h1>
            <p className="text-sm text-zinc-400 mt-1">
              Customize both personalities shown in the top boxes and on the spinner wheel slices.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {[
              { comp: competitorA, setter: setCompetitorA, label: 'Personality A (Left Portrait Box)', ref: fileARef, side: 'a' as const },
              { comp: competitorB, setter: setCompetitorB, label: 'Personality B (Right Portrait Box)', ref: fileBRef, side: 'b' as const },
            ].map(({ comp, setter, label, ref, side }) => (
              <div
                key={side}
                className="rounded-xl border border-white/10 bg-[#12161d] p-6 space-y-4"
              >
                <div className="flex items-center justify-between gap-3">
                  <h2 className="text-base font-semibold text-white">{label}</h2>
                  <button
                    type="button"
                    onClick={() => ref.current?.click()}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/15 text-xs font-medium text-white cursor-pointer"
                  >
                    <ImagePlus className="w-3.5 h-3.5" />
                    Upload Photo
                  </button>
                  <input
                    ref={ref}
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => handleAvatarUpload(side, e.target.files?.[0])}
                  />
                </div>

                <div className="flex items-center gap-4">
                  <div
                    className="w-16 h-16 rounded-xl overflow-hidden border-2 flex items-center justify-center shrink-0"
                    style={{
                      borderColor: comp.color,
                      background: `linear-gradient(135deg, ${comp.color} 0%, #0f172a 100%)`,
                    }}
                  >
                    {comp.avatarUrl ? (
                      <img
                        src={comp.avatarUrl}
                        alt={comp.name}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover object-top"
                      />
                    ) : (
                      <span className="text-xl font-bold text-white" style={{ fontFamily: 'Chakra Petch, sans-serif' }}>
                        {comp.initials}
                      </span>
                    )}
                  </div>
                  <div className="flex-1 grid grid-cols-1 gap-2">
                    <input
                      type="text"
                      value={comp.name}
                      placeholder="Full Name"
                      onChange={(e) => {
                        const val = e.target.value;
                        const parts = val.trim().split(/\s+/);
                        const initials =
                          parts.length >= 2
                            ? (parts[0][0] + parts[parts.length - 1][0]).toUpperCase()
                            : val.slice(0, 2).toUpperCase() || 'VS';
                        setter((p) => ({ ...p, name: val, initials }));
                      }}
                      className="w-full px-3 py-2 rounded-lg bg-[#0a0d12] border border-white/10 text-sm text-white"
                    />
                    <input
                      type="text"
                      maxLength={10}
                      value={comp.shortLabel}
                      placeholder="Wheel Label"
                      onChange={(e) =>
                        setter((p) => ({ ...p, shortLabel: e.target.value.toUpperCase() }))
                      }
                      className="w-full px-3 py-2 rounded-lg bg-[#0a0d12] border border-white/10 text-sm text-white uppercase"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs text-zinc-400 mb-1">Tagline</label>
                  <input
                    type="text"
                    value={comp.tagline}
                    onChange={(e) => setter((p) => ({ ...p, tagline: e.target.value }))}
                    className="w-full px-3 py-2 rounded-lg bg-[#0a0d12] border border-white/10 text-sm text-white"
                  />
                </div>

                <div>
                  <span className="block text-xs text-zinc-400 mb-2">Wheel Slice Color</span>
                  <div className="flex flex-wrap gap-2">
                    {BATTLE_COLOR_SWATCHES.map((sw) => (
                      <button
                        key={sw.hex}
                        type="button"
                        aria-label={`Use ${sw.label}`}
                        onClick={() =>
                          setter((p) => ({ ...p, color: sw.hex, accentLight: sw.light }))
                        }
                        className={`w-8 h-8 rounded-lg border-2 cursor-pointer ${
                          comp.color === sw.hex ? 'border-white scale-105' : 'border-transparent'
                        }`}
                        style={{ backgroundColor: sw.hex }}
                      />
                    ))}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </main>
      )}
    </div>
  );
};

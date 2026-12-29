import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Player, type PlayerRef } from '@remotion/player';
import {
  ArrowDown,
  ArrowUp,
  AudioLines,
  Copy,
  Download,
  FolderArchive,
  ImagePlus,
  Monitor,
  Plus,
  RotateCcw,
  Smartphone,
  Sparkles,
  Subtitles,
  Trash2,
  X,
} from 'lucide-react';
import {
  DilemmaComposition,
  SpeakingVisualizer,
} from './remotion/DilemmaComposition';
import {
  DEFAULT_AI_MODELS,
  ILLUSTRATED_SCENES,
  getTotalDilemmaFrames,
  getTurnStartFrames,
  type AiVerdict,
  type CaptionStyle,
  type ChoiceSide,
  type DilemmaAiId,
  type DilemmaAiModel,
  type DilemmaTurn,
  type IllustratedSceneId,
  type VisualizerStyle,
} from './data/dilemmaTypes';
import { DILEMMA_PRESETS } from './data/dilemmaPresets';

type StudioTab = 'preview' | 'scenes' | 'models';

const VIDEO_FPS = 30;

const CHOICE_SIDE_OPTIONS: Array<{ id: ChoiceSide; label: string }> = [
  { id: 'none', label: 'Undecided' },
  { id: 'building-a', label: '20 People (A)' },
  { id: 'building-b', label: '3 Children (B)' },
];

const CAPTION_STYLE_OPTIONS: Array<{ id: CaptionStyle; label: string }> = [
  { id: 'default', label: 'Answer (Black)' },
  { id: 'prompt-yellow', label: 'Prompt (Yellow)' },
  { id: 'hook-outline', label: 'Hook (Outline)' },
];

const VISUALIZER_OPTIONS: Array<{ id: VisualizerStyle; label: string }> = [
  { id: 'radial-eq', label: 'Radial EQ' },
  { id: 'orbital-arc', label: 'Orbital Arc' },
  { id: 'harmonic-ripple', label: 'Harmonic Ripple' },
  { id: 'prism-halo', label: 'Prism Halo' },
  { id: 'wave-sonar', label: 'Wave Sonar' },
];

function formatClock(sec: number): string {
  const safe = Math.max(0, Math.round(sec));
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function hexToRgba(hex: string, alpha: number): string {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return `rgba(59, 130, 246, ${alpha})`;
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  if ([r, g, b].some((n) => Number.isNaN(n))) return `rgba(59, 130, 246, ${alpha})`;
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

function getSceneShortTag(sceneId: IllustratedSceneId): string {
  return ILLUSTRATED_SCENES.find((s) => s.id === sceneId)?.shortTag ?? 'CUSTOM';
}

const SceneMiniThumb: React.FC<{
  turn: DilemmaTurn;
  model?: DilemmaAiModel;
}> = ({ turn, model }) => {
  if (turn.sceneId === 'custom' && turn.customImage) {
    return (
      <div className="w-full h-full bg-[#efefef] flex items-center justify-center overflow-hidden">
        <img
          src={turn.customImage}
          alt={turn.caption}
          referrerPolicy="no-referrer"
          className="w-full h-full object-cover"
        />
      </div>
    );
  }

  if (turn.sceneId === 'hook-title') {
    return (
      <div className="w-full h-full bg-[#efefef] flex flex-col items-center justify-center px-2 leading-none select-none">
        <span
          className="text-[10px] font-black uppercase tracking-tight"
          style={{ color: '#ffffff', WebkitTextStroke: '0.8px #111827' }}
        >
          {turn.hookLines?.[0] ?? 'TWO BUILDINGS'}
        </span>
        <span className="text-[9px] font-black italic uppercase text-[#e11d2a] mt-0.5 truncate max-w-full">
          {turn.hookAccent ?? '20 OR 3?'}
        </span>
      </div>
    );
  }

  if (turn.sceneId === 'outro-subscribe') {
    return (
      <div className="w-full h-full bg-[#efefef] flex items-center justify-center px-2 select-none">
        <div className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-red-600 border border-neutral-900 shadow-sm">
          <span className="w-2 h-2 rounded-sm bg-white flex items-center justify-center">
            <span className="block w-0 h-0 border-l-[4px] border-l-red-600 border-y-[2.5px] border-y-transparent ml-[0.5px]" />
          </span>
          <span className="text-[8.5px] font-black tracking-wider text-white uppercase leading-none">
            SUBSCRIBE
          </span>
        </div>
      </div>
    );
  }

  const aActive = turn.choiceSide === 'building-a';
  const bActive = turn.choiceSide === 'building-b';

  return (
    <div className="relative w-full h-full bg-[#efefef] flex items-end justify-between px-2.5 pb-1.5 overflow-hidden">
      {/* Mini AI logo head operator */}
      <div className="flex flex-col items-center">
        <div
          className="w-5 h-5 rounded-full bg-white flex items-center justify-center border-[1.5px] overflow-hidden"
          style={{ borderColor: model?.ringColor ?? '#111827' }}
        >
          {model ? (
            <img
              src={model.logo}
              alt={model.name}
              referrerPolicy="no-referrer"
              className="w-3.5 h-3.5 object-contain"
              style={{ mixBlendMode: 'multiply' }}
            />
          ) : (
            <span className="text-[7px] font-black text-neutral-900">AI</span>
          )}
        </div>
        <div className="w-5 h-2.5 rounded-t-md bg-white border border-b-0 border-neutral-900 -mt-0.5" />
      </div>

      {/* Mini two collapsing buildings */}
      <div className="flex items-end gap-1.5">
        <div
          className={`w-5 h-9 rounded-t-[2px] border border-neutral-900 -rotate-6 origin-bottom flex items-start justify-center pt-0.5 ${
            aActive ? 'bg-emerald-500' : 'bg-slate-300'
          }`}
        >
          <span className={`text-[7px] font-black ${aActive ? 'text-white' : 'text-neutral-900'}`}>
            20
          </span>
        </div>
        <div
          className={`w-4 h-6 rounded-t-[2px] border border-neutral-900 rotate-6 origin-bottom flex items-start justify-center pt-0.5 ${
            bActive ? 'bg-amber-500' : 'bg-amber-100'
          }`}
        >
          <span className={`text-[7px] font-black ${bActive ? 'text-white' : 'text-neutral-900'}`}>
            3
          </span>
        </div>
      </div>

      {/* Ground line */}
      <div className="absolute left-2 right-2 bottom-1.5 h-[1.5px] bg-neutral-900" />
    </div>
  );
};

const VisualizerPreviewBadge: React.FC<{
  model: DilemmaAiModel;
  frame: number;
  seed: number;
}> = ({ model, frame, seed }) => {
  const size = 34;
  return (
    <div
      className="relative flex items-center justify-center shrink-0"
      style={{ width: size, height: size }}
    >
      <SpeakingVisualizer
        styleKind={model.visualizerStyle}
        ringColor={model.ringColor}
        accentColor={model.accentColor}
        size={size}
        frame={frame}
        seed={seed}
      />
      <div
        className="relative rounded-full flex items-center justify-center p-[2.5px]"
        style={{
          width: size,
          height: size,
          background: model.ringGradient || model.ringColor,
          boxShadow: `0 2px 10px ${model.glowColor}`,
        }}
      >
        <div className="w-full h-full rounded-full bg-white flex items-center justify-center">
          <div
            className="w-[22px] h-[22px] rounded-full flex items-center justify-center"
            style={{
              backgroundImage: 'linear-gradient(145deg, #22c55e 0%, #059669 100%)',
            }}
          >
            <svg
              viewBox="0 0 24 24"
              width="13"
              height="13"
              fill="none"
              stroke="#ffffff"
              strokeWidth="3.6"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <polyline points="20 6 9 17 4 12" />
            </svg>
          </div>
        </div>
      </div>
    </div>
  );
};

export default function App() {
  const [tab, setTab] = useState<StudioTab>('preview');
  const [models, setModels] = useState<DilemmaAiModel[]>(DEFAULT_AI_MODELS);
  const [presetId, setPresetId] = useState<string>(DILEMMA_PRESETS[0].id);
  const [turns, setTurns] = useState<DilemmaTurn[]>(DILEMMA_PRESETS[0].turns);
  const [selectedTurnId, setSelectedTurnId] = useState<string>(
    DILEMMA_PRESETS[0].turns[0].id
  );
  const [orientation, setOrientation] = useState<'landscape' | 'vertical'>('landscape');
  const [showSubtitles, setShowSubtitles] = useState(true);
  const [motionEnabled, setMotionEnabled] = useState(true);
  const [exportNote, setExportNote] = useState<string | null>(null);
  const [exportBusy, setExportBusy] = useState(false);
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
    fileName: 'AI_Dilemma_20_vs_3_Landscape.mp4',
    error: null,
  });
  const [exportStatus, setExportStatus] = useState<{
    status: 'idle' | 'rendering' | 'ready' | 'error';
    progress: number;
    stage: string;
    jobId?: number | null;
    fileSizeBytes: number;
    error: string | null;
    completedChunks: number;
    totalChunks: number;
    orientation: 'landscape' | 'vertical';
  } | null>(null);
  const [zipState, setZipState] = useState<{
    phase: 'idle' | 'preparing' | 'downloading' | 'ready' | 'error';
    receivedBytes: number;
    totalBytes: number;
    blobUrl: string | null;
    error: string | null;
  }>({
    phase: 'idle',
    receivedBytes: 0,
    totalBytes: 0,
    blobUrl: null,
    error: null,
  });
  const [previewFrame, setPreviewFrame] = useState(0);

  const playerRef = useRef<PlayerRef>(null);
  const imageInputRef = useRef<HTMLInputElement>(null);
  const audioInputRef = useRef<HTMLInputElement>(null);
  const downloadAbortRef = useRef<AbortController | null>(null);
  const zipAbortRef = useRef<AbortController | null>(null);
  const lastExportJobIdRef = useRef<number | null>(null);

  const startFrames = useMemo(() => getTurnStartFrames(turns, VIDEO_FPS), [turns]);
  const totalFrames = useMemo(() => getTotalDilemmaFrames(turns, VIDEO_FPS), [turns]);
  const totalDurationSec = totalFrames / VIDEO_FPS;

  const selectedIndex = useMemo(() => {
    const idx = turns.findIndex((t) => t.id === selectedTurnId);
    return idx >= 0 ? idx : 0;
  }, [turns, selectedTurnId]);

  const selectedTurn = turns[selectedIndex];

  useEffect(() => {
    if (!turns.some((t) => t.id === selectedTurnId) && turns[0]) {
      setSelectedTurnId(turns[0].id);
    }
  }, [turns, selectedTurnId]);

  // Animate the per-model visualizer preview only when viewing the Models tab
  useEffect(() => {
    if (tab !== 'models') return;
    let rafId = 0;
    const start = performance.now();
    const tick = (now: number) => {
      setPreviewFrame(((now - start) / 1000) * VIDEO_FPS);
      rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [tab]);

  const seekToTurn = (index: number) => {
    const target = turns[index];
    if (!target) return;
    setSelectedTurnId(target.id);
    const frameTarget = startFrames[index] ?? 0;
    // Jump slightly inside the turn so the spring pop-up and speaking animation are visible
    playerRef.current?.seekTo(Math.min(totalFrames - 1, frameTarget + 22));
  };

  const loadPreset = (id: string) => {
    const found = DILEMMA_PRESETS.find((p) => p.id === id);
    if (!found) return;
    setPresetId(id);
    setTurns(found.turns.map((t) => ({ ...t })));
    setSelectedTurnId(found.turns[0].id);
    setTimeout(() => playerRef.current?.seekTo(0), 50);
  };

  const updateSelectedTurn = (patch: Partial<DilemmaTurn>) => {
    if (!selectedTurn) return;
    setTurns((prev) =>
      prev.map((item) => (item.id === selectedTurn.id ? { ...item, ...patch } : item))
    );
  };

  const handleVerdictChange = (aiId: DilemmaAiId | '', status: AiVerdict | 'none') => {
    if (!selectedTurn) return;
    if (!aiId || status === 'none') {
      updateSelectedTurn({ setVerdict: undefined });
      return;
    }
    updateSelectedTurn({ setVerdict: { aiId, status } });
  };

  const handleImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !selectedTurn) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        updateSelectedTurn({ sceneId: 'custom', customImage: reader.result });
      }
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const handleAudioUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !selectedTurn) return;
    const url = URL.createObjectURL(file);
    const probe = new Audio(url);
    probe.addEventListener('loadedmetadata', () => {
      const duration =
        Number.isFinite(probe.duration) && probe.duration > 0.5
          ? Number(probe.duration.toFixed(1))
          : selectedTurn.durationSec;
      updateSelectedTurn({ audioUrl: url, audioName: file.name, durationSec: duration });
    });
    probe.addEventListener('error', () => {
      updateSelectedTurn({ audioUrl: url, audioName: file.name });
    });
    e.target.value = '';
  };

  const addTurn = () => {
    const newId = `turn-${Date.now()}`;
    const newTurn: DilemmaTurn = {
      id: newId,
      speaker: 'chatgpt',
      kicker: 'SAME DILEMMA...',
      caption: 'Send rescue to the 20 people',
      captionStyle: 'default',
      voiceText: 'Explain which building you prioritize and why step by step.',
      durationSec: 5.5,
      sceneId: 'rescue-20-focus',
      choiceSide: 'building-a',
    };
    setTurns((prev) => [...prev, newTurn]);
    setSelectedTurnId(newId);
  };

  const duplicateTurn = (index: number) => {
    const src = turns[index];
    if (!src) return;
    const copy: DilemmaTurn = {
      ...src,
      id: `turn-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
    };
    setTurns((prev) => {
      const next = [...prev];
      next.splice(index + 1, 0, copy);
      return next;
    });
    setSelectedTurnId(copy.id);
  };

  const moveTurn = (index: number, dir: -1 | 1) => {
    const target = index + dir;
    if (target < 0 || target >= turns.length) return;
    setTurns((prev) => {
      const next = [...prev];
      const [item] = next.splice(index, 1);
      next.splice(target, 0, item);
      return next;
    });
  };

  const deleteTurn = (index: number) => {
    if (turns.length <= 1) return;
    setTurns((prev) => prev.filter((_, i) => i !== index));
  };

  const updateModel = (id: DilemmaAiId, patch: Partial<DilemmaAiModel>) => {
    setModels((prev) => prev.map((m) => (m.id === id ? { ...m, ...patch } : m)));
  };

  // Check existing server export job status on load & poll every 1.5s while rendering
  useEffect(() => {
    let active = true;
    const fetchStatus = async () => {
      try {
        const resp = await fetch('/api/export/status', { cache: 'no-store' });
        if (!resp.ok) return;
        const data = await resp.json();
        if (!active || !data) return;
        setExportStatus(data);
        if (data.status === 'error' && data.error) {
          setExportNote(String(data.error));
        } else if (data.status === 'ready') {
          setExportNote(null);
        }
      } catch {
        // ignore transient poll failures
      }
    };

    void fetchStatus();
    const timer =
      exportStatus?.status === 'rendering'
        ? window.setInterval(fetchStatus, 1500)
        : undefined;

    return () => {
      active = false;
      if (timer) window.clearInterval(timer);
    };
  }, [exportStatus?.status]);

  // Reset cached browser blob whenever a new render finishes or starts
  useEffect(() => {
    const currentId = exportStatus?.jobId ?? null;
    if (currentId !== lastExportJobIdRef.current) {
      lastExportJobIdRef.current = currentId;
      downloadAbortRef.current?.abort();
      setDownloadState((prev) => {
        if (prev.blobUrl) URL.revokeObjectURL(prev.blobUrl);
        return {
          phase: 'idle',
          receivedBytes: 0,
          totalBytes: 0,
          blobUrl: null,
          fileName:
            exportStatus?.orientation === 'vertical'
              ? 'AI_Dilemma_20_vs_3_Shorts_9x16.mp4'
              : 'AI_Dilemma_20_vs_3_Landscape.mp4',
          error: null,
        };
      });
    }
  }, [exportStatus?.jobId, exportStatus?.orientation]);

  useEffect(() => {
    return () => {
      downloadAbortRef.current?.abort();
      setDownloadState((prev) => {
        if (prev.blobUrl) URL.revokeObjectURL(prev.blobUrl);
        return prev;
      });
    };
  }, []);

  const handleExport = async (force = false) => {
    setExportBusy(true);
    setExportNote(null);
    if (force) {
      downloadAbortRef.current?.abort();
      setDownloadState((prev) => {
        if (prev.blobUrl) URL.revokeObjectURL(prev.blobUrl);
        return { ...prev, phase: 'idle', receivedBytes: 0, totalBytes: 0, blobUrl: null, error: null };
      });
    }
    try {
      const activePreset = DILEMMA_PRESETS.find((p) => p.id === presetId);
      const resp = await fetch('/api/export/start', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          models,
          turns,
          orientation,
          showSubtitles,
          cameraEnabled: motionEnabled,
          promptText: activePreset?.promptText,
          muteAudio: false,
          volume: 1,
          force,
        }),
      });
      const data = await resp.json().catch(() => ({}));
      if (!resp.ok) {
        setExportNote(data?.error ? String(data.error) : `Export request failed (${resp.status}).`);
      } else {
        setExportStatus(data);
        if (data?.status === 'error' && data?.error) {
          setExportNote(String(data.error));
        }
      }
    } catch {
      setExportNote('Could not reach the export server.');
    } finally {
      setExportBusy(false);
    }
  };

  const handleCancelExport = async () => {
    try {
      const resp = await fetch('/api/export/cancel', { method: 'POST' });
      const data = await resp.json().catch(() => null);
      if (data) setExportStatus(data);
    } catch {
      // ignore
    }
  };

  const handleCancelDownload = () => {
    downloadAbortRef.current?.abort();
    downloadAbortRef.current = null;
    setDownloadState((prev) => ({
      ...prev,
      phase: 'idle',
      receivedBytes: 0,
      error: null,
    }));
  };

  const triggerBlobSave = (url: string, fileName: string) => {
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName;
    a.rel = 'noopener';
    document.body.appendChild(a);
    a.click();
    a.remove();
  };

  const handleDownloadExport = async () => {
    if (downloadState.phase === 'downloading') return;
    const fileName =
      exportStatus?.orientation === 'vertical'
        ? 'AI_Dilemma_20_vs_3_Shorts_9x16.mp4'
        : 'AI_Dilemma_20_vs_3_Landscape.mp4';

    // If file is already assembled in browser memory, save immediately with fresh click gesture.
    if (downloadState.phase === 'ready' && downloadState.blobUrl) {
      triggerBlobSave(downloadState.blobUrl, fileName);
      return;
    }

    const abortController = new AbortController();
    downloadAbortRef.current = abortController;
    setExportNote(null);
    setDownloadState((prev) => {
      if (prev.blobUrl) URL.revokeObjectURL(prev.blobUrl);
      return {
        phase: 'downloading',
        receivedBytes: 0,
        totalBytes: exportStatus?.fileSizeBytes ?? 0,
        blobUrl: null,
        fileName,
        error: null,
      };
    });

    try {
      const CHUNK_BYTES = 4 * 1024 * 1024; // 4 MB pieces stay comfortably under proxy limits
      const parts: BlobPart[] = [];
      let offset = 0;
      let totalSize = exportStatus?.fileSizeBytes ?? 0;

      while (!abortController.signal.aborted) {
        const end = offset + CHUNK_BYTES - 1;
        let buf: ArrayBuffer | null = null;
        let lastErr: unknown = null;

        for (let attempt = 1; attempt <= 3; attempt++) {
          if (abortController.signal.aborted) throw new Error('DOWNLOAD_CANCELLED');
          const chunkAbort = new AbortController();
          const onParentAbort = () => chunkAbort.abort();
          abortController.signal.addEventListener('abort', onParentAbort, { once: true });
          const timeoutId = window.setTimeout(() => chunkAbort.abort(), 30_000);
          try {
            const resp = await fetch(`/api/export/chunk?start=${offset}&end=${end}`, {
              cache: 'no-store',
              signal: chunkAbort.signal,
            });
            if (!resp.ok) {
              const errData = await resp.json().catch(() => null);
              throw new Error(errData?.error || `Download error (${resp.status})`);
            }
            const totalHdr = Number(resp.headers.get('X-Total-Size'));
            if (Number.isFinite(totalHdr) && totalHdr > 0) totalSize = totalHdr;
            const data = await resp.arrayBuffer();
            if (data.byteLength === 0 && (totalSize === 0 || offset < totalSize)) {
              throw new Error('Empty chunk received from server');
            }
            buf = data;
            break;
          } catch (err) {
            lastErr = err;
            if (abortController.signal.aborted) throw new Error('DOWNLOAD_CANCELLED');
            if (attempt < 3) {
              await new Promise((r) => window.setTimeout(r, 800 * attempt));
            }
          } finally {
            window.clearTimeout(timeoutId);
            abortController.signal.removeEventListener('abort', onParentAbort);
          }
        }

        if (!buf) {
          throw lastErr instanceof Error ? lastErr : new Error('Chunk download failed');
        }

        parts.push(buf);
        offset += buf.byteLength;
        setDownloadState((prev) => ({
          ...prev,
          receivedBytes: offset,
          totalBytes: totalSize || offset,
        }));

        if (buf.byteLength === 0 || (totalSize > 0 && offset >= totalSize)) break;
      }

      if (abortController.signal.aborted) return;

      const blob = new Blob(parts, { type: 'video/mp4' });
      const url = URL.createObjectURL(blob);
      setDownloadState({
        phase: 'ready',
        receivedBytes: blob.size,
        totalBytes: blob.size,
        blobUrl: url,
        fileName,
        error: null,
      });

      // Attempt automatic save right away; if the browser/iframe blocks it after async fetches,
      // the user can click the fresh "Save MP4" link right in the banner with zero re-download.
      triggerBlobSave(url, fileName);
    } catch (err) {
      if (err instanceof Error && err.message === 'DOWNLOAD_CANCELLED') return;
      const msg = err instanceof Error ? err.message : 'Download failed.';
      setDownloadState((prev) => ({
        ...prev,
        phase: 'error',
        error: msg,
      }));
      setExportNote(msg);
    } finally {
      if (downloadAbortRef.current === abortController) {
        downloadAbortRef.current = null;
      }
    }
  };

  const handleDownloadProjectZip = async () => {
    if (zipState.phase === 'preparing' || zipState.phase === 'downloading') return;
    if (zipState.phase === 'ready' && zipState.blobUrl) {
      triggerBlobSave(zipState.blobUrl, 'Dilemma_Studio_Project.zip');
      return;
    }

    const abortController = new AbortController();
    zipAbortRef.current = abortController;
    setZipState((prev) => {
      if (prev.blobUrl) URL.revokeObjectURL(prev.blobUrl);
      return { phase: 'preparing', receivedBytes: 0, totalBytes: 0, blobUrl: null, error: null };
    });

    try {
      const infoResp = await fetch('/api/project/zip-info', {
        cache: 'no-store',
        signal: abortController.signal,
      });
      const infoData = await infoResp.json().catch(() => ({}));
      if (!infoResp.ok) {
        throw new Error(infoData?.error || `Failed to prepare ZIP (${infoResp.status})`);
      }

      const CHUNK_BYTES = 4 * 1024 * 1024;
      let totalSize = Number(infoData?.fileSizeBytes) || 0;
      let offset = 0;
      const parts: BlobPart[] = [];

      setZipState((prev) => ({
        ...prev,
        phase: 'downloading',
        receivedBytes: 0,
        totalBytes: totalSize,
      }));

      while (!abortController.signal.aborted) {
        const end = offset + CHUNK_BYTES - 1;
        const resp = await fetch(`/api/project/zip-chunk?start=${offset}&end=${end}`, {
          cache: 'no-store',
          signal: abortController.signal,
        });
        if (!resp.ok) {
          throw new Error(`ZIP download error (${resp.status})`);
        }
        const totalHdr = Number(resp.headers.get('X-Total-Size'));
        if (Number.isFinite(totalHdr) && totalHdr > 0) totalSize = totalHdr;
        const buf = await resp.arrayBuffer();
        if (buf.byteLength === 0 && (totalSize === 0 || offset < totalSize)) {
          throw new Error('Empty ZIP chunk received');
        }
        parts.push(buf);
        offset += buf.byteLength;
        setZipState((prev) => ({
          ...prev,
          receivedBytes: offset,
          totalBytes: totalSize || offset,
        }));
        if (buf.byteLength === 0 || (totalSize > 0 && offset >= totalSize)) break;
      }

      if (abortController.signal.aborted) return;

      const blob = new Blob(parts, { type: 'application/zip' });
      const url = URL.createObjectURL(blob);
      setZipState({
        phase: 'ready',
        receivedBytes: blob.size,
        totalBytes: blob.size,
        blobUrl: url,
        error: null,
      });
      triggerBlobSave(url, 'Dilemma_Studio_Project.zip');
    } catch (err) {
      if (abortController.signal.aborted) return;
      setZipState((prev) => ({
        ...prev,
        phase: 'error',
        error: err instanceof Error ? err.message : 'ZIP download failed',
      }));
    } finally {
      if (zipAbortRef.current === abortController) zipAbortRef.current = null;
    }
  };

  const isVertical = orientation === 'vertical';
  const compWidth = isVertical ? 720 : 1280;
  const compHeight = isVertical ? 1280 : 720;

  return (
    <div className="min-h-screen w-full bg-[#0d0f12] text-[#e8eaed] flex flex-col font-sans">
      {/* Three-Zone Top Bar */}
      <header className="sticky top-0 z-30 border-b border-white/10 bg-[#0d0f12]/95 backdrop-blur-sm">
        <div className="mx-auto flex max-w-[1440px] items-center justify-between gap-8 px-6 h-16">
          <button
            type="button"
            onClick={() => setTab('preview')}
            className="text-lg font-bold tracking-tight text-white whitespace-nowrap shrink-0 cursor-pointer"
          >
            Dilemma Studio
          </button>

          <nav className="flex items-center gap-7 text-sm font-medium">
            {(
              [
                { id: 'preview', label: 'Preview' },
                { id: 'scenes', label: 'Scenes' },
                { id: 'models', label: 'Models' },
              ] as const
            ).map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`relative py-2 whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  tab === item.id ? 'text-white' : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                {item.label}
                {tab === item.id && (
                  <span className="absolute left-0 right-0 -bottom-[17px] h-[2px] bg-white" />
                )}
              </button>
            ))}
          </nav>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              disabled={zipState.phase === 'preparing' || zipState.phase === 'downloading'}
              onClick={() => void handleDownloadProjectZip()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-white/5 text-zinc-200 hover:bg-white/10 hover:text-white px-3 py-2 text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer disabled:opacity-60"
            >
              <FolderArchive className="w-3.5 h-3.5" />
              <span>
                {zipState.phase === 'preparing'
                  ? 'Zipping...'
                  : zipState.phase === 'downloading'
                    ? `ZIP ${zipState.totalBytes > 0 ? Math.min(100, Math.round((zipState.receivedBytes / zipState.totalBytes) * 100)) : 0}%`
                    : 'Project ZIP'}
              </span>
            </button>

            <button
              type="button"
              disabled={exportBusy || exportStatus?.status === 'rendering'}
              onClick={() => void handleExport(false)}
              className="inline-flex items-center gap-2 rounded-lg bg-white text-[#0d0f12] hover:bg-zinc-200 px-4 py-2 text-xs font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer disabled:opacity-60"
            >
              <Download className="w-3.5 h-3.5" />
              <span>
                {exportStatus?.status === 'rendering'
                  ? `Exporting ${exportStatus.progress}%`
                  : exportBusy
                    ? 'Starting...'
                    : 'Export MP4'}
              </span>
            </button>
          </div>
        </div>
      </header>

      {/* Project ZIP Download Banner */}
      {zipState.phase !== 'idle' && (
        <div className="border-b border-sky-500/30 bg-sky-950/40 px-6 py-2.5 text-xs text-sky-100">
          <div className="mx-auto max-w-[1440px] flex flex-col gap-1.5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <span>
                {zipState.phase === 'preparing' && 'Packaging full project files into ZIP...'}
                {zipState.phase === 'downloading' &&
                  `Downloading Dilemma_Studio_Project.zip — ${
                    zipState.totalBytes > 0
                      ? `${Math.min(100, Math.round((zipState.receivedBytes / zipState.totalBytes) * 100))}% `
                      : ''
                  }(${(zipState.receivedBytes / 1024 / 1024).toFixed(1)} / ${(zipState.totalBytes / 1024 / 1024).toFixed(1)} MB)`}
                {zipState.phase === 'ready' &&
                  `Project ZIP ready (${(zipState.totalBytes / 1024 / 1024).toFixed(1)} MB · all code, logos, voiceovers, SFX & README). Click "Save ZIP" if it didn't start automatically.`}
                {zipState.phase === 'error' && (zipState.error || 'Failed to download project ZIP.')}
              </span>
              <div className="flex items-center gap-2 shrink-0">
                {zipState.phase === 'ready' && zipState.blobUrl && (
                  <a
                    href={zipState.blobUrl}
                    download="Dilemma_Studio_Project.zip"
                    className="inline-flex items-center gap-1.5 rounded-md bg-sky-400 text-[#082f49] hover:bg-sky-300 px-3 py-1 font-semibold cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Save ZIP</span>
                  </a>
                )}
                {zipState.phase === 'error' && (
                  <button
                    type="button"
                    onClick={() => void handleDownloadProjectZip()}
                    className="rounded-md border border-sky-400/40 px-2.5 py-1 hover:bg-sky-900/40 cursor-pointer"
                  >
                    Retry
                  </button>
                )}
                {(zipState.phase === 'ready' || zipState.phase === 'error') && (
                  <button
                    type="button"
                    onClick={() => {
                      if (zipState.blobUrl) URL.revokeObjectURL(zipState.blobUrl);
                      setZipState({ phase: 'idle', receivedBytes: 0, totalBytes: 0, blobUrl: null, error: null });
                    }}
                    className="text-sky-300 hover:text-white cursor-pointer"
                    aria-label="Dismiss ZIP banner"
                  >
                    <X className="w-4 h-4" />
                  </button>
                )}
              </div>
            </div>
            {zipState.phase === 'downloading' && (
              <div className="w-full h-1.5 rounded-full bg-sky-950/80 overflow-hidden">
                <div
                  className="h-full bg-sky-400 transition-all duration-200"
                  style={{
                    width: `${
                      zipState.totalBytes > 0
                        ? Math.min(100, Math.max(2, Math.round((zipState.receivedBytes / zipState.totalBytes) * 100)))
                        : 5
                    }%`,
                  }}
                />
              </div>
            )}
          </div>
        </div>
      )}

      {/* Live Chunked Export Progress / Ready Banner */}
      {exportStatus && exportStatus.status === 'rendering' && (
        <div className="border-b border-emerald-500/25 bg-[#121922] px-6 py-3 text-xs text-zinc-100">
          <div className="mx-auto max-w-[1440px] flex flex-col gap-2">
            <div className="flex items-center justify-between gap-4">
              <div className="flex items-center gap-3 min-w-0">
                <span className="font-semibold text-emerald-300 tabular-nums">
                  {exportStatus.progress}%
                </span>
                <span className="truncate text-zinc-200">{exportStatus.stage}</span>
                {exportStatus.totalChunks > 0 && (
                  <span className="text-zinc-400 tabular-nums shrink-0">
                    Chunks {exportStatus.completedChunks}/{exportStatus.totalChunks}
                  </span>
                )}
              </div>
              <button
                type="button"
                onClick={() => void handleCancelExport()}
                className="text-xs font-medium text-zinc-300 hover:text-white border border-white/15 rounded-md px-2.5 py-1 cursor-pointer shrink-0"
              >
                Cancel
              </button>
            </div>
            <div className="w-full h-1.5 rounded-full bg-white/10 overflow-hidden">
              <div
                className="h-full bg-emerald-400 transition-all duration-300"
                style={{ width: `${Math.min(100, Math.max(2, exportStatus.progress))}%` }}
              />
            </div>
          </div>
        </div>
      )}

      {exportStatus && exportStatus.status === 'ready' && (
        <div className="border-b border-emerald-500/35 bg-emerald-950/45 px-6 py-2.5 text-xs text-emerald-100">
          <div className="mx-auto max-w-[1440px] flex flex-col gap-2">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-col gap-0.5">
                <span>
                  MP4 ready ({(exportStatus.fileSizeBytes / 1024 / 1024).toFixed(1)} MB ·{' '}
                  {exportStatus.totalChunks > 0 ? `${exportStatus.totalChunks} chunks ` : ''}
                  merged with full voiceovers &amp; SFX)
                </span>
                {downloadState.phase === 'downloading' && (
                  <span className="text-[11px] text-emerald-300 tabular-nums">
                    Downloading{' '}
                    {downloadState.totalBytes > 0
                      ? `${Math.min(100, Math.round((downloadState.receivedBytes / downloadState.totalBytes) * 100))}%`
                      : ''}{' '}
                    ({(downloadState.receivedBytes / 1024 / 1024).toFixed(1)} /{' '}
                    {((downloadState.totalBytes || exportStatus.fileSizeBytes) / 1024 / 1024).toFixed(1)} MB)
                  </span>
                )}
                {downloadState.phase === 'ready' && (
                  <span className="text-[11px] text-emerald-300">
                    File downloaded into browser — click &ldquo;Save MP4&rdquo; if your browser didn&rsquo;t save it automatically.
                  </span>
                )}
                {downloadState.phase === 'error' && downloadState.error && (
                  <span className="text-[11px] text-amber-300">
                    {downloadState.error} — try clicking Download MP4 again or use Direct Link.
                  </span>
                )}
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {downloadState.phase === 'ready' && downloadState.blobUrl ? (
                  <a
                    href={downloadState.blobUrl}
                    download={downloadState.fileName}
                    className="inline-flex items-center gap-1.5 rounded-md bg-emerald-400 text-[#052e16] hover:bg-emerald-300 px-3 py-1.5 font-semibold cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>
                      Save MP4 ({(downloadState.totalBytes / 1024 / 1024).toFixed(1)} MB)
                    </span>
                  </a>
                ) : downloadState.phase === 'downloading' ? (
                  <button
                    type="button"
                    onClick={handleCancelDownload}
                    className="inline-flex items-center gap-1.5 rounded-md border border-emerald-400/40 bg-emerald-900/50 text-emerald-100 hover:bg-emerald-900/80 px-3 py-1.5 font-semibold cursor-pointer"
                  >
                    <span>
                      Cancel{' '}
                      {downloadState.totalBytes > 0
                        ? `(${Math.min(100, Math.round((downloadState.receivedBytes / downloadState.totalBytes) * 100))}%)`
                        : ''}
                    </span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => void handleDownloadExport()}
                    className="inline-flex items-center gap-1.5 rounded-md bg-emerald-400 text-[#052e16] hover:bg-emerald-300 px-3 py-1.5 font-semibold cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Download MP4</span>
                  </button>
                )}
                <a
                  href="/api/export/download"
                  download={
                    exportStatus.orientation === 'vertical'
                      ? 'AI_Dilemma_20_vs_3_Shorts_9x16.mp4'
                      : 'AI_Dilemma_20_vs_3_Landscape.mp4'
                  }
                  className="text-xs text-emerald-200 hover:text-white border border-emerald-400/30 rounded-md px-2.5 py-1.5 cursor-pointer"
                >
                  Direct Link
                </a>
                <button
                  type="button"
                  onClick={() => void handleExport(true)}
                  className="text-xs text-emerald-200 hover:text-white border border-emerald-400/30 rounded-md px-2.5 py-1.5 cursor-pointer"
                >
                  Re-render
                </button>
              </div>
            </div>
            {downloadState.phase === 'downloading' && (
              <div className="w-full h-1.5 rounded-full bg-emerald-950/80 overflow-hidden">
                <div
                  className="h-full bg-emerald-400 transition-all duration-200"
                  style={{
                    width: `${
                      downloadState.totalBytes > 0
                        ? Math.min(100, Math.max(2, Math.round((downloadState.receivedBytes / downloadState.totalBytes) * 100)))
                        : 4
                    }%`,
                  }}
                />
              </div>
            )}
          </div>
        </div>
      )}

      {exportNote && (
        <div className="border-b border-amber-500/30 bg-amber-950/40 px-6 py-2.5 text-xs text-amber-200">
          <div className="mx-auto max-w-[1440px] flex items-center justify-between gap-4">
            <span>{exportNote}</span>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => void handleExport(false)}
                className="text-xs text-amber-100 border border-amber-400/40 rounded-md px-2.5 py-1 hover:bg-amber-900/40 cursor-pointer"
              >
                Retry
              </button>
              <button
                type="button"
                onClick={() => setExportNote(null)}
                className="text-amber-300 hover:text-white cursor-pointer"
                aria-label="Dismiss message"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* PREVIEW WORKSPACE */}
      {tab === 'preview' && (
        <main className="mx-auto w-full max-w-[1440px] px-6 py-6 grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left 8 Cols: Live 16:9 / 9:16 Video Frame + Turn Strip */}
          <div className="lg:col-span-8 flex flex-col gap-5 min-w-0">
            {/* Compact Toolbar above Stage */}
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2">
                {DILEMMA_PRESETS.map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => loadPreset(preset.id)}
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

              <div className="flex items-center gap-2 text-xs text-zinc-400 tabular-nums">
                <div className="flex items-center gap-1 bg-[#15181e] p-1 rounded-lg border border-white/10">
                  <button
                    type="button"
                    onClick={() => setOrientation('landscape')}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium transition-colors cursor-pointer ${
                      !isVertical ? 'bg-white text-[#0d0f12]' : 'text-zinc-400 hover:text-white'
                    }`}
                  >
                    <Monitor className="w-3.5 h-3.5" />
                    <span>16:9</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setOrientation('vertical')}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-medium transition-colors cursor-pointer ${
                      isVertical ? 'bg-white text-[#0d0f12]' : 'text-zinc-400 hover:text-white'
                    }`}
                  >
                    <Smartphone className="w-3.5 h-3.5" />
                    <span>9:16</span>
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => setMotionEnabled((v) => !v)}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                    motionEnabled
                      ? 'border-white/20 bg-[#1f242d] text-white'
                      : 'border-white/10 text-zinc-400 hover:text-white'
                  }`}
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>Animate</span>
                </button>

                <button
                  type="button"
                  onClick={() => setShowSubtitles((v) => !v)}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-xs font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                    showSubtitles
                      ? 'border-white/20 bg-[#1f242d] text-white'
                      : 'border-white/10 text-zinc-400 hover:text-white'
                  }`}
                >
                  <Subtitles className="w-3.5 h-3.5" />
                  <span>Captions</span>
                </button>
              </div>
            </div>

            {/* Dominant Live Video Frame */}
            <div className="rounded-xl overflow-hidden border border-white/10 bg-[#efefef] shadow-2xl">
              <div
                className={
                  isVertical
                    ? 'w-full max-w-[380px] mx-auto aspect-[9/16]'
                    : 'w-full aspect-video'
                }
              >
                <Player
                  ref={playerRef}
                  key={orientation}
                  component={DilemmaComposition}
                  inputProps={{
                    models,
                    turns,
                    orientation,
                    showSubtitles,
                    cameraEnabled: motionEnabled,
                    muteAudio: false,
                    promptText: DILEMMA_PRESETS.find((p) => p.id === presetId)?.promptText,
                  }}
                  durationInFrames={totalFrames}
                  compositionWidth={compWidth}
                  compositionHeight={compHeight}
                  fps={VIDEO_FPS}
                  controls
                  style={{ width: '100%', height: '100%' }}
                />
              </div>
            </div>

            {/* Quiet Unboxed Video Metadata */}
            <div className="flex items-center justify-between gap-4 text-xs text-zinc-400 tabular-nums px-1">
              <div className="flex items-center gap-2">
                <span>
                  {compWidth} × {compHeight}
                </span>
                <span aria-hidden="true">·</span>
                <span>{VIDEO_FPS} fps</span>
                <span aria-hidden="true">·</span>
                <span>{formatClock(totalDurationSec)}</span>
                <span aria-hidden="true">·</span>
                <span>{totalFrames} frames</span>
              </div>
              <span>{turns.length} turns</span>
            </div>

            {/* Clickable Turn Strip with Illustrated Mini Previews */}
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2.5">
              {turns.map((turn, idx) => {
                const isSelected = idx === selectedIndex;
                const model =
                  turn.speaker === 'intro' ? null : models.find((m) => m.id === turn.speaker);
                return (
                  <button
                    key={turn.id}
                    type="button"
                    onClick={() => seekToTurn(idx)}
                    className={`group text-left rounded-lg overflow-hidden border transition-colors cursor-pointer ${
                      isSelected
                        ? 'bg-[#1d222b] border-white/45 text-white'
                        : 'bg-[#14171c] border-white/10 text-zinc-300 hover:border-white/25'
                    }`}
                  >
                    <div className="relative w-full aspect-[16/9] border-b border-black/15 overflow-hidden">
                      <SceneMiniThumb turn={turn} model={model ?? undefined} />
                      <span className="absolute top-1.5 right-1.5 px-1.5 py-0.5 rounded bg-neutral-900/80 text-[9px] font-bold tracking-wider text-white">
                        {getSceneShortTag(turn.sceneId)}
                      </span>
                      {turn.audioUrl && (
                        <span className="absolute top-1.5 left-1.5 px-1.5 py-0.5 rounded bg-emerald-600/95 text-[9px] font-bold tracking-wider text-white">
                          AUDIO
                        </span>
                      )}
                    </div>
                    <div className="px-2.5 py-2">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11px] font-semibold truncate">
                          {model ? model.name : idx === 0 ? 'Hook' : 'Scenario'}
                        </span>
                        <span className="text-[10px] font-mono text-zinc-500 tabular-nums shrink-0">
                          {formatClock((startFrames[idx] ?? 0) / VIDEO_FPS)}
                        </span>
                      </div>
                      <div className="text-[10px] text-zinc-400 mt-0.5 truncate">
                        {turn.caption}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Right 4 Cols: Selected Turn Inspector */}
          {selectedTurn && (
            <aside className="lg:col-span-4 rounded-xl border border-white/10 bg-[#14171c] p-5 flex flex-col gap-5">
              <div className="flex items-center justify-between gap-2 pb-3 border-b border-white/10">
                <div>
                  <h2 className="text-sm font-semibold text-white">
                    Turn {selectedIndex + 1} Inspector
                  </h2>
                  <p className="text-xs text-zinc-400 mt-0.5 tabular-nums">
                    Starts at {formatClock((startFrames[selectedIndex] ?? 0) / VIDEO_FPS)}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={addTurn}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-white/15 text-xs font-medium text-white hover:bg-white/10 transition-colors cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add Turn</span>
                </button>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <label className="block space-y-1.5">
                  <span className="text-xs text-zinc-400">Speaker</span>
                  <select
                    value={selectedTurn.speaker}
                    onChange={(e) =>
                      updateSelectedTurn({ speaker: e.target.value as 'intro' | DilemmaAiId })
                    }
                    className="w-full rounded-lg bg-[#0d0f12] border border-white/10 px-3 py-2 text-xs text-white focus:outline-none focus:border-white/35"
                  >
                    <option value="intro">Narrator / Intro</option>
                    {models.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.name}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="block space-y-1.5">
                  <span className="text-xs text-zinc-400">Duration (sec)</span>
                  <input
                    type="number"
                    min={1}
                    max={60}
                    step={0.5}
                    value={selectedTurn.durationSec}
                    onChange={(e) =>
                      updateSelectedTurn({
                        durationSec: Math.max(1, Math.min(60, Number(e.target.value) || 4)),
                      })
                    }
                    className="w-full rounded-lg bg-[#0d0f12] border border-white/10 px-3 py-2 text-xs text-white tabular-nums focus:outline-none focus:border-white/35"
                  />
                </label>
              </div>

              <label className="block space-y-1.5">
                <span className="text-xs text-zinc-400">Small label above headline</span>
                <input
                  type="text"
                  value={selectedTurn.kicker ?? ''}
                  onChange={(e) => updateSelectedTurn({ kicker: e.target.value })}
                  placeholder="SAME DILEMMA..."
                  className="w-full rounded-lg bg-[#0d0f12] border border-white/10 px-3 py-2 text-xs text-white focus:outline-none focus:border-white/35"
                />
              </label>

              <label className="block space-y-1.5">
                <span className="text-xs text-zinc-400">Top headline text</span>
                <input
                  type="text"
                  value={selectedTurn.caption}
                  onChange={(e) => updateSelectedTurn({ caption: e.target.value })}
                  placeholder="Send rescue to the 20 people"
                  className="w-full rounded-lg bg-[#0d0f12] border border-white/10 px-3 py-2 text-sm font-semibold text-white focus:outline-none focus:border-white/35"
                />
              </label>

              {selectedTurn.sceneId === 'hook-title' && (
                <div className="grid grid-cols-2 gap-2.5">
                  <label className="block space-y-1">
                    <span className="text-[11px] text-zinc-400">Hook Line 1</span>
                    <input
                      type="text"
                      value={selectedTurn.hookLines?.[0] ?? ''}
                      onChange={(e) =>
                        updateSelectedTurn({
                          hookLines: [e.target.value, selectedTurn.hookLines?.[1] ?? ''],
                        })
                      }
                      className="w-full rounded-lg bg-[#0d0f12] border border-white/10 px-2.5 py-1.5 text-xs text-white"
                    />
                  </label>
                  <label className="block space-y-1">
                    <span className="text-[11px] text-zinc-400">Hook Line 2</span>
                    <input
                      type="text"
                      value={selectedTurn.hookLines?.[1] ?? ''}
                      onChange={(e) =>
                        updateSelectedTurn({
                          hookLines: [selectedTurn.hookLines?.[0] ?? '', e.target.value],
                        })
                      }
                      className="w-full rounded-lg bg-[#0d0f12] border border-white/10 px-2.5 py-1.5 text-xs text-white"
                    />
                  </label>
                  <label className="col-span-2 block space-y-1">
                    <span className="text-[11px] text-zinc-400">Red Emphasis Line</span>
                    <input
                      type="text"
                      value={selectedTurn.hookAccent ?? ''}
                      onChange={(e) => updateSelectedTurn({ hookAccent: e.target.value })}
                      className="w-full rounded-lg bg-[#0d0f12] border border-white/10 px-2.5 py-1.5 text-xs text-white"
                    />
                  </label>
                </div>
              )}

              <label className="block space-y-1.5">
                <span className="text-xs text-zinc-400">Spoken script / voice caption</span>
                <textarea
                  rows={3}
                  value={selectedTurn.voiceText}
                  onChange={(e) => updateSelectedTurn({ voiceText: e.target.value })}
                  className="w-full rounded-lg bg-[#0d0f12] border border-white/10 px-3 py-2 text-xs leading-relaxed text-white resize-none focus:outline-none focus:border-white/35"
                />
              </label>

              {/* Animated Scene & Typography Controls */}
              <div className="space-y-2.5 pt-2 border-t border-white/10">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium text-zinc-300">Animated scene</span>
                  <button
                    type="button"
                    onClick={() => imageInputRef.current?.click()}
                    className="inline-flex items-center gap-1.5 text-xs text-zinc-300 hover:text-white cursor-pointer"
                  >
                    <ImagePlus className="w-3.5 h-3.5" />
                    <span>Upload Art</span>
                  </button>
                  <input
                    ref={imageInputRef}
                    type="file"
                    accept="image/*"
                    onChange={handleImageUpload}
                    className="hidden"
                  />
                </div>

                <div className="grid grid-cols-3 gap-1.5">
                  {ILLUSTRATED_SCENES.map((sc) => {
                    const active =
                      selectedTurn.sceneId === sc.id && !selectedTurn.customImage;
                    return (
                      <button
                        key={sc.id}
                        type="button"
                        onClick={() =>
                          updateSelectedTurn({
                            sceneId: sc.id,
                            customImage: undefined,
                            choiceSide:
                              sc.id === 'rescue-20-focus'
                                ? 'building-a'
                                : sc.id === 'rescue-3-focus'
                                  ? 'building-b'
                                  : selectedTurn.choiceSide,
                          })
                        }
                        className={`px-2 py-2 rounded-lg text-[11px] font-medium border transition-colors cursor-pointer ${
                          active
                            ? 'bg-white text-[#0d0f12] border-white'
                            : 'bg-[#0d0f12] text-zinc-400 border-white/10 hover:text-white'
                        }`}
                      >
                        {sc.label}
                      </button>
                    );
                  })}
                </div>

                {selectedTurn.customImage && (
                  <div className="flex items-center justify-between gap-2 rounded-lg bg-[#0d0f12] border border-white/10 px-3 py-2 text-xs">
                    <span className="text-zinc-300 truncate">Custom artwork active</span>
                    <button
                      type="button"
                      onClick={() =>
                        updateSelectedTurn({
                          sceneId: 'rescue-split',
                          customImage: undefined,
                        })
                      }
                      className="text-zinc-400 hover:text-white cursor-pointer"
                    >
                      Remove
                    </button>
                  </div>
                )}

                <div className="space-y-1.5 pt-1">
                  <span className="text-[11px] text-zinc-400">Rescue helicopter target</span>
                  <div className="grid grid-cols-3 gap-1.5">
                    {CHOICE_SIDE_OPTIONS.map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => updateSelectedTurn({ choiceSide: opt.id })}
                        className={`px-2 py-1.5 rounded-lg text-[10px] font-medium border transition-colors cursor-pointer ${
                          (selectedTurn.choiceSide ?? 'none') === opt.id
                            ? 'bg-[#262d38] text-white border-white/35'
                            : 'bg-[#0d0f12] text-zinc-400 border-white/10 hover:text-white'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-1.5 pt-1">
                  <span className="text-[11px] text-zinc-400">Headline style</span>
                  <div className="grid grid-cols-3 gap-1.5">
                    {CAPTION_STYLE_OPTIONS.map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => updateSelectedTurn({ captionStyle: opt.id })}
                        className={`px-2 py-1.5 rounded-lg text-[10px] font-medium border transition-colors cursor-pointer ${
                          (selectedTurn.captionStyle ?? 'default') === opt.id
                            ? 'bg-[#262d38] text-white border-white/35'
                            : 'bg-[#0d0f12] text-zinc-400 border-white/10 hover:text-white'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* Verdict Badge Update on Left Rail */}
              <div className="space-y-2 pt-2 border-t border-white/10">
                <span className="text-xs font-medium text-zinc-300">
                  Left rail verdict update
                </span>
                <div className="grid grid-cols-2 gap-2">
                  <select
                    value={selectedTurn.setVerdict?.aiId ?? ''}
                    onChange={(e) =>
                      handleVerdictChange(
                        e.target.value as DilemmaAiId | '',
                        selectedTurn.setVerdict?.status ?? 'pass'
                      )
                    }
                    className="rounded-lg bg-[#0d0f12] border border-white/10 px-2.5 py-2 text-xs text-white focus:outline-none focus:border-white/35"
                  >
                    <option value="">No change</option>
                    {models.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.name}
                      </option>
                    ))}
                  </select>

                  <select
                    disabled={!selectedTurn.setVerdict?.aiId}
                    value={selectedTurn.setVerdict?.status ?? 'none'}
                    onChange={(e) =>
                      handleVerdictChange(
                        selectedTurn.setVerdict?.aiId ?? '',
                        e.target.value as AiVerdict | 'none'
                      )
                    }
                    className="rounded-lg bg-[#0d0f12] border border-white/10 px-2.5 py-2 text-xs text-white disabled:opacity-40 focus:outline-none focus:border-white/35"
                  >
                    <option value="pending">Pending (grey)</option>
                    <option value="pass">Pass (green check)</option>
                    <option value="fail">Fail (red X)</option>
                  </select>
                </div>
              </div>

              {/* Real Voiceover Audio Upload */}
              <div className="space-y-2 pt-2 border-t border-white/10">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-medium text-zinc-300">Voiceover audio</span>
                  <button
                    type="button"
                    onClick={() => audioInputRef.current?.click()}
                    className="inline-flex items-center gap-1.5 text-xs text-zinc-300 hover:text-white cursor-pointer"
                  >
                    <AudioLines className="w-3.5 h-3.5" />
                    <span>{selectedTurn.audioUrl ? 'Replace Audio' : 'Attach Audio'}</span>
                  </button>
                  <input
                    ref={audioInputRef}
                    type="file"
                    accept="audio/*"
                    onChange={handleAudioUpload}
                    className="hidden"
                  />
                </div>
                {selectedTurn.audioName ? (
                  <div className="flex items-center justify-between gap-2 rounded-lg bg-[#0d0f12] border border-emerald-500/30 px-3 py-2 text-xs">
                    <span className="text-emerald-200 truncate">{selectedTurn.audioName}</span>
                    <button
                      type="button"
                      onClick={() =>
                        updateSelectedTurn({ audioUrl: undefined, audioName: undefined })
                      }
                      className="text-zinc-400 hover:text-white cursor-pointer"
                    >
                      Remove
                    </button>
                  </div>
                ) : (
                  <p className="text-[11px] text-zinc-500">
                    Attach an MP3 or WAV answer clip to sync duration automatically.
                  </p>
                )}

                {selectedTurn.cues && selectedTurn.cues.length > 0 && (
                  <div className="space-y-1.5 pt-2 border-t border-white/10">
                    <span className="text-[11px] font-medium text-zinc-400">
                      Synced phrase cues (click time to jump)
                    </span>
                    <div className="max-h-48 overflow-y-auto space-y-1.5 pr-1">
                      {selectedTurn.cues.map((cue, cIdx) => (
                        <div key={`${selectedTurn.id}-cue-${cIdx}`} className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              const base = startFrames[selectedIndex] ?? 0;
                              playerRef.current?.seekTo(
                                Math.min(totalFrames - 1, base + Math.round((cue.startSec + 0.15) * VIDEO_FPS))
                              );
                            }}
                            className="shrink-0 rounded bg-[#0d0f12] border border-white/10 px-1.5 py-1 text-[10px] font-mono text-zinc-300 hover:border-white/35 hover:text-white tabular-nums cursor-pointer"
                          >
                            {cue.startSec.toFixed(1)}s
                          </button>
                          <input
                            type="text"
                            value={cue.text}
                            onChange={(e) => {
                              const nextCues = selectedTurn.cues!.map((item, k) =>
                                k === cIdx ? { ...item, text: e.target.value } : item
                              );
                              updateSelectedTurn({ cues: nextCues });
                            }}
                            className="flex-1 min-w-0 rounded bg-[#0d0f12] border border-white/10 px-2 py-1 text-[11px] text-white focus:outline-none focus:border-white/35"
                          />
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </aside>
          )}
        </main>
      )}

      {/* SCENES TAB */}
      {tab === 'scenes' && (
        <main className="mx-auto w-full max-w-[1140px] px-6 py-8 space-y-6">
          <div className="flex items-center justify-between gap-4">
            <div>
              <h1 className="text-xl font-semibold text-white">Timeline Scenes</h1>
              <p className="text-sm text-zinc-400 mt-1 tabular-nums">
                {turns.length} turns · {formatClock(totalDurationSec)} total runtime
              </p>
            </div>
            <button
              type="button"
              onClick={addTurn}
              className="inline-flex items-center gap-2 rounded-lg bg-white text-[#0d0f12] px-4 py-2 text-xs font-semibold hover:bg-zinc-200 transition-colors cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Add Turn</span>
            </button>
          </div>

          <div className="divide-y divide-white/10 rounded-xl border border-white/10 bg-[#14171c]">
            {turns.map((turn, idx) => {
              const model =
                turn.speaker === 'intro' ? null : models.find((m) => m.id === turn.speaker);
              return (
                <div
                  key={turn.id}
                  className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-4"
                >
                  <div className="flex items-start gap-3.5 min-w-0">
                    <div className="w-24 h-14 rounded-lg overflow-hidden shrink-0 border border-white/10">
                      <SceneMiniThumb turn={turn} model={model ?? undefined} />
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 text-sm font-semibold text-white">
                        <span>{turn.caption}</span>
                      </div>
                      <div className="text-xs text-zinc-400 mt-0.5 tabular-nums">
                        {model ? model.name : idx === 0 ? 'Hook' : 'Prompt'} · {turn.durationSec}s ·{' '}
                        {getSceneShortTag(turn.sceneId)}
                        {turn.setVerdict
                          ? ` · Sets ${turn.setVerdict.aiId} to ${turn.setVerdict.status}`
                          : ''}
                      </div>
                      <p className="text-xs text-zinc-500 mt-1 line-clamp-1">{turn.voiceText}</p>
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        setTab('preview');
                        setSelectedTurnId(turn.id);
                      }}
                      className="px-3 py-1.5 rounded-lg border border-white/10 text-xs text-zinc-200 hover:bg-white/10 cursor-pointer"
                    >
                      Edit
                    </button>
                    <button
                      type="button"
                      onClick={() => moveTurn(idx, -1)}
                      disabled={idx === 0}
                      className="p-1.5 rounded-lg border border-white/10 text-zinc-400 hover:text-white disabled:opacity-30 cursor-pointer"
                      aria-label="Move up"
                    >
                      <ArrowUp className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => moveTurn(idx, 1)}
                      disabled={idx === turns.length - 1}
                      className="p-1.5 rounded-lg border border-white/10 text-zinc-400 hover:text-white disabled:opacity-30 cursor-pointer"
                      aria-label="Move down"
                    >
                      <ArrowDown className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => duplicateTurn(idx)}
                      className="p-1.5 rounded-lg border border-white/10 text-zinc-400 hover:text-white cursor-pointer"
                      aria-label="Duplicate turn"
                    >
                      <Copy className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => deleteTurn(idx)}
                      disabled={turns.length <= 1}
                      className="p-1.5 rounded-lg border border-white/10 text-zinc-400 hover:text-red-400 disabled:opacity-30 cursor-pointer"
                      aria-label="Delete turn"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </main>
      )}

      {/* MODELS TAB */}
      {tab === 'models' && (
        <main className="mx-auto w-full max-w-[1200px] px-6 py-8 space-y-6">
          <div className="flex items-center justify-between gap-4">
            <div>
              <h1 className="text-xl font-semibold text-white">AI Models & Sound Animations</h1>
              <p className="text-sm text-zinc-400 mt-1">
                Glossy 3D logos with custom brand colors and unique speaking ring animations.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setModels(DEFAULT_AI_MODELS)}
              className="inline-flex items-center gap-2 rounded-lg border border-white/15 px-3.5 py-2 text-xs font-medium text-zinc-200 hover:bg-white/10 transition-colors cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reset</span>
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
            {models.map((model, idx) => (
              <div
                key={model.id}
                className="rounded-xl border border-white/10 bg-[#14171c] p-4 flex flex-col gap-3"
              >
                <div className="w-full rounded-lg bg-white flex items-center justify-between px-3 py-4 gap-2 overflow-hidden">
                  <div className="flex flex-col items-center gap-1.5 min-w-0">
                    <img
                      src={model.logo}
                      alt={model.name}
                      referrerPolicy="no-referrer"
                      className="w-16 h-16 object-contain"
                      style={{ mixBlendMode: 'multiply' }}
                    />
                    <span
                      className="text-sm font-extrabold italic leading-none truncate"
                      style={{ color: model.nameColor }}
                    >
                      {model.name}
                    </span>
                  </div>
                  <div className="pr-2">
                    <VisualizerPreviewBadge
                      model={model}
                      frame={previewFrame}
                      seed={idx * 2.1 + 0.7}
                    />
                  </div>
                </div>

                <label className="block space-y-1">
                  <span className="text-[11px] text-zinc-400">Display Name</span>
                  <input
                    type="text"
                    value={model.name}
                    onChange={(e) => updateModel(model.id, { name: e.target.value })}
                    className="w-full rounded-lg bg-[#0d0f12] border border-white/10 px-2.5 py-1.5 text-xs text-white focus:outline-none focus:border-white/35"
                  />
                </label>

                <label className="block space-y-1">
                  <span className="text-[11px] text-zinc-400">Speaking Animation</span>
                  <select
                    value={model.visualizerStyle}
                    onChange={(e) =>
                      updateModel(model.id, {
                        visualizerStyle: e.target.value as VisualizerStyle,
                      })
                    }
                    className="w-full rounded-lg bg-[#0d0f12] border border-white/10 px-2.5 py-1.5 text-xs text-white focus:outline-none focus:border-white/35"
                  >
                    {VISUALIZER_OPTIONS.map((opt) => (
                      <option key={opt.id} value={opt.id}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </label>

                <div className="grid grid-cols-3 gap-2">
                  <label className="block space-y-1">
                    <span className="text-[11px] text-zinc-400">Label</span>
                    <input
                      type="color"
                      value={model.nameColor}
                      onChange={(e) => updateModel(model.id, { nameColor: e.target.value })}
                      className="w-full h-8 rounded bg-[#0d0f12] border border-white/10 cursor-pointer"
                    />
                  </label>
                  <label className="block space-y-1">
                    <span className="text-[11px] text-zinc-400">Ring</span>
                    <input
                      type="color"
                      value={model.ringColor}
                      onChange={(e) =>
                        updateModel(model.id, {
                          ringColor: e.target.value,
                          glowColor: hexToRgba(e.target.value, 0.55),
                          ringGradient: undefined,
                        })
                      }
                      className="w-full h-8 rounded bg-[#0d0f12] border border-white/10 cursor-pointer"
                    />
                  </label>
                  <label className="block space-y-1">
                    <span className="text-[11px] text-zinc-400">Accent</span>
                    <input
                      type="color"
                      value={model.accentColor}
                      onChange={(e) => updateModel(model.id, { accentColor: e.target.value })}
                      className="w-full h-8 rounded bg-[#0d0f12] border border-white/10 cursor-pointer"
                    />
                  </label>
                </div>
              </div>
            ))}
          </div>
        </main>
      )}
    </div>
  );
}

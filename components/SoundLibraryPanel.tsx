import React, { useMemo, useRef, useState } from 'react';
import { Music, Pause, Play, Volume2 } from 'lucide-react';
import { SOUND_LIBRARY, type SoundAsset, type SoundCategory } from '../data/soundLibrary';

const CATEGORIES: Array<{ id: 'all' | SoundCategory; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'shock', label: 'Shock' },
  { id: 'comedy', label: 'Comedy' },
  { id: 'chat', label: 'Chat' },
  { id: 'bgm', label: 'BGM' },
];

export const SoundLibraryPanel: React.FC = () => {
  const [category, setCategory] = useState<'all' | SoundCategory>('all');
  const [playingId, setPlayingId] = useState<string | null>(null);
  const [missingNote, setMissingNote] = useState<string | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  const filtered = useMemo(
    () =>
      category === 'all'
        ? SOUND_LIBRARY
        : SOUND_LIBRARY.filter((item) => item.category === category),
    [category]
  );

  const togglePreview = (asset: SoundAsset) => {
    setMissingNote(null);
    if (playingId === asset.id) {
      audioRef.current?.pause();
      setPlayingId(null);
      return;
    }

    if (audioRef.current) {
      audioRef.current.pause();
    }
    const audio = new Audio(`/${asset.file}`);
    audio.volume = asset.defaultVolume;
    audio.onended = () => setPlayingId(null);
    audio.onerror = () => {
      setPlayingId(null);
      setMissingNote(`Audio file not found in public/${asset.file}`);
    };
    audioRef.current = audio;
    setPlayingId(asset.id);
    audio.play().catch(() => {
      setPlayingId(null);
      setMissingNote(`Could not play public/${asset.file} (file missing).`);
    });
  };

  return (
    <div className="bg-[#121418] border border-zinc-800 rounded-xl p-5 space-y-3">
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-sm font-semibold text-white uppercase tracking-wider flex items-center gap-2">
          <Music className="w-4 h-4 text-emerald-400" /> Sound Library ({filtered.length})
        </h3>
        <Volume2 className="w-3.5 h-3.5 text-zinc-500" />
      </div>

      <div className="flex flex-wrap gap-1.5">
        {CATEGORIES.map((cat) => (
          <button
            key={cat.id}
            type="button"
            onClick={() => setCategory(cat.id)}
            className={`px-2.5 py-1 rounded-md text-[11px] font-mono border transition cursor-pointer ${
              category === cat.id
                ? 'bg-emerald-950/70 border-emerald-500/50 text-emerald-300'
                : 'bg-[#0b141a] border-zinc-800 text-zinc-400 hover:text-white'
            }`}
          >
            {cat.label}
          </button>
        ))}
      </div>

      {missingNote && (
        <div className="rounded-lg border border-amber-500/40 bg-amber-950/40 px-2.5 py-1.5 text-[11px] font-mono text-amber-200">
          {missingNote}
        </div>
      )}

      <div className="max-h-64 overflow-y-auto space-y-1.5 pr-1">
        {filtered.map((asset) => {
          const isPlaying = playingId === asset.id;
          return (
            <div
              key={asset.id}
              className="flex items-center justify-between gap-2 rounded-lg border border-zinc-800/80 bg-[#0b141a] px-2.5 py-2 text-xs"
            >
              <div className="min-w-0">
                <div className="font-semibold text-zinc-100 truncate">{asset.name}</div>
                <div className="text-[10px] text-zinc-400 truncate">
                  {asset.hint} · {asset.durationSec}s
                </div>
              </div>
              <button
                type="button"
                onClick={() => togglePreview(asset)}
                className="w-7 h-7 rounded-md border border-zinc-700 bg-zinc-900 hover:border-emerald-500/50 text-emerald-300 flex items-center justify-center shrink-0 cursor-pointer transition"
                aria-label={`${isPlaying ? 'Stop' : 'Play'} ${asset.name}`}
              >
                {isPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
};

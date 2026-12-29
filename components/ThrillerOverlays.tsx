import React from 'react';
import { Img, spring, staticFile } from 'remotion';
import { Trophy } from 'lucide-react';
import type { AiContestant } from '../data/chatPresets';

type AiAvatarCfg = {
  logo: string;
  color: string;
  bg?: string;
  fit?: 'cover' | 'contain';
  pad?: string;
};

interface ThrillerIntroOverlayProps {
  currentSec: number;
  frame: number;
  fps: number;
  isVertical: boolean;
  canvasStyle: React.CSSProperties;
  aiList: AiContestant[];
  aiConfig: Record<string, AiAvatarCfg>;
}

export const ThrillerIntroOverlay: React.FC<ThrillerIntroOverlayProps> = ({
  frame,
  fps,
  isVertical,
  canvasStyle,
  aiList,
  aiConfig,
}) => {
  const titleSpring = spring({ frame, fps, config: { damping: 14, stiffness: 150 } });
  return (
    <div
      className="absolute inset-0 z-50 flex flex-col items-center justify-center text-center px-8 gap-6"
      style={canvasStyle}
    >
      <div
        className="space-y-2"
        style={{
          opacity: Math.min(1, titleSpring),
          transform: `scale(${(0.9 + titleSpring * 0.1).toFixed(4)})`,
        }}
      >
        <div className="text-xs font-extrabold tracking-[0.18em] uppercase text-[#00a884]">
          AI Backbenchers Challenge
        </div>
        <h2
          className={`font-extrabold text-[#111b21] tracking-tight ${
            isVertical ? 'text-3xl' : 'text-5xl'
          }`}
        >
          8 AIs. 1 Winner.
        </h2>
      </div>
      <div className={`grid ${isVertical ? 'grid-cols-4 gap-3' : 'grid-cols-8 gap-3'}`}>
        {aiList.map((name, i) => {
          const cfg = aiConfig[name];
          const itemSpring = spring({
            frame: Math.max(0, frame - i * 3),
            fps,
            config: { damping: 14, stiffness: 180 },
          });
          return (
            <div
              key={name}
              className="flex flex-col items-center gap-1"
              style={{
                opacity: Math.min(1, itemSpring),
                transform: `translateY(${((1 - itemSpring) * 14).toFixed(1)}px)`,
              }}
            >
              <div
                className={`${
                  isVertical ? 'w-12 h-12' : 'w-12 h-12'
                } rounded-full overflow-hidden border-2 border-white shadow-md flex items-center justify-center`}
                style={{ backgroundColor: cfg?.bg || '#e8e0d2' }}
              >
                {cfg?.logo ? (
                  <Img
                    src={staticFile(cfg.logo)}
                    alt={name}
                    className={`w-full h-full ${cfg.fit === 'contain' ? 'object-contain' : 'object-cover'} ${cfg.pad || ''}`}
                  />
                ) : (
                  <span className="text-xs font-bold text-[#111b21]">{name.slice(0, 2)}</span>
                )}
              </div>
              <span className="text-[10px] font-bold text-[#111b21]">{name}</span>
            </div>
          );
        })}
      </div>
    </div>
  );
};

interface ThrillerOutroOverlayProps {
  elapsedFrames: number;
  fps: number;
  isVertical: boolean;
  canvasStyle: React.CSSProperties;
}

export const ThrillerOutroOverlay: React.FC<ThrillerOutroOverlayProps> = ({
  elapsedFrames,
  fps,
  isVertical,
  canvasStyle,
}) => {
  const s = spring({ frame: elapsedFrames, fps, config: { damping: 15, stiffness: 140 } });
  return (
    <div
      className="absolute inset-0 z-50 flex flex-col items-center justify-center text-center px-8 gap-3"
      style={{ ...canvasStyle, opacity: Math.min(1, s) }}
    >
      <Trophy className="w-12 h-12 text-amber-500" />
      <h2
        className={`font-extrabold text-[#111b21] tracking-tight ${
          isVertical ? 'text-3xl' : 'text-5xl'
        }`}
      >
        Thanks for Watching!
      </h2>
      <p className="text-sm font-semibold text-[#54656f]">
        Subscribe for more AI Backbenchers battles.
      </p>
    </div>
  );
};

interface CountdownRingOverlayProps {
  remainingFloat: number;
  totalSec: number;
  frame: number;
  fps: number;
  isVertical: boolean;
}

export const CountdownRingOverlay: React.FC<CountdownRingOverlayProps> = ({
  remainingFloat,
  totalSec,
  isVertical,
}) => {
  const displayNum = Math.max(0, Math.ceil(remainingFloat));
  const progress = Math.max(0, Math.min(1, remainingFloat / Math.max(1, totalSec)));
  const radius = isVertical ? 34 : 38;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference * (1 - progress);
  const urgent = remainingFloat <= 2;

  return (
    <div className="pointer-events-none absolute top-4 right-4 z-40">
      <div className="relative flex items-center justify-center rounded-full bg-black/75 p-1.5 shadow-xl border border-white/15">
        <svg
          width={(radius + 8) * 2}
          height={(radius + 8) * 2}
          className="-rotate-90"
        >
          <circle
            cx={radius + 8}
            cy={radius + 8}
            r={radius}
            stroke="rgba(255,255,255,0.18)"
            strokeWidth="6"
            fill="none"
          />
          <circle
            cx={radius + 8}
            cy={radius + 8}
            r={radius}
            stroke={urgent ? '#ef4444' : '#10b981'}
            strokeWidth="6"
            fill="none"
            strokeDasharray={circumference}
            strokeDashoffset={dashOffset}
            strokeLinecap="round"
          />
        </svg>
        <span
          className={`absolute font-mono font-extrabold text-2xl tabular-nums ${
            urgent ? 'text-red-400' : 'text-white'
          }`}
        >
          {displayNum}
        </span>
      </div>
    </div>
  );
};

interface VerdictSlamCardProps {
  title: string;
  subtitle?: string;
  tone: 'passed' | 'elim' | 'trap' | 'twist' | 'winner';
  ais?: AiContestant[];
  aiConfig: Record<string, AiAvatarCfg>;
  elapsedFrames: number;
  durationFrames: number;
  fps: number;
  isVertical: boolean;
}

export const VerdictSlamCard: React.FC<VerdictSlamCardProps> = ({
  title,
  subtitle,
  tone,
  ais,
  elapsedFrames,
  durationFrames,
  fps,
  isVertical,
}) => {
  const enter = spring({ frame: elapsedFrames, fps, config: { damping: 12, stiffness: 220 } });
  const fadeOut =
    elapsedFrames > durationFrames - 10
      ? Math.max(0, (durationFrames - elapsedFrames) / 10)
      : 1;
  const colorMap: Record<VerdictSlamCardProps['tone'], string> = {
    passed: 'border-emerald-400 bg-emerald-950/90 text-emerald-200',
    elim: 'border-red-500 bg-red-950/90 text-red-200',
    trap: 'border-amber-400 bg-stone-950/90 text-amber-200',
    twist: 'border-red-500 bg-black/90 text-red-200',
    winner: 'border-amber-400 bg-stone-950/95 text-amber-300',
  };

  return (
    <div
      className="pointer-events-none absolute inset-0 z-40 flex items-center justify-center bg-black/45 px-6"
      style={{ opacity: Math.min(1, enter) * fadeOut }}
    >
      <div
        className={`rounded-2xl border-2 px-8 py-5 text-center shadow-2xl ${colorMap[tone]}`}
        style={{ transform: `scale(${(0.82 + enter * 0.18).toFixed(4)})` }}
      >
        <div
          className={`font-extrabold tracking-[0.14em] uppercase ${
            isVertical ? 'text-2xl' : 'text-4xl'
          }`}
        >
          {title}
        </div>
        {subtitle && <div className="mt-1.5 text-sm font-semibold opacity-90">{subtitle}</div>}
        {ais && ais.length > 0 && (
          <div className="mt-2 text-xs font-mono uppercase tracking-wider opacity-80">
            {ais.join(', ')}
          </div>
        )}
      </div>
    </div>
  );
};

import React, { useMemo } from 'react';
import {
  AbsoluteFill,
  Audio,
  Img,
  Sequence,
  spring,
  staticFile,
  useCurrentFrame,
  useVideoConfig,
} from 'remotion';
import { loadFont as loadPlusJakartaSans } from '@remotion/google-fonts/PlusJakartaSans';
import { loadFont as loadChakraPetch } from '@remotion/google-fonts/ChakraPetch';
import {
  computeVerdictsAtTurn,
  getTurnStartFrames,
  type AiVerdict,
  type DilemmaAiModel,
  type DilemmaTurn,
  type VisualizerStyle,
} from '../data/dilemmaTypes';
import { buildSfxSchedule, SFX_URLS } from '../data/dilemmaAudioPlan';
import { DilemmaVisual } from '../components/DilemmaVisual';
import { DEFAULT_PROMPT_TEXT } from '../data/dilemmaPresets';

const { fontFamily: plusJakartaFamily } = loadPlusJakartaSans('normal', {
  weights: ['600', '700', '800'],
  subsets: ['latin'],
});
const { fontFamily: chakraPetchFamily } = loadChakraPetch('normal', {
  weights: ['600', '700'],
  subsets: ['latin'],
});

function resolveMediaSrc(src: string | undefined): string {
  if (!src) return '';
  if (/^(https?:|data:|blob:)/i.test(src)) return src;
  return staticFile(src.replace(/^\/+/, ''));
}

export interface DilemmaCompositionProps {
  models: DilemmaAiModel[];
  turns: DilemmaTurn[];
  orientation?: 'landscape' | 'vertical';
  showSubtitles?: boolean;
  cameraEnabled?: boolean;
  muteAudio?: boolean;
  promptText?: string;
}

function buildSmoothWavePath(
  cx: number,
  cy: number,
  baseR: number,
  amp: number,
  freq: number,
  phase: number
): string {
  const steps = 64;
  const pts: string[] = [];
  for (let i = 0; i < steps; i++) {
    const a = (i / steps) * Math.PI * 2;
    const r =
      baseR +
      Math.sin(a * freq + phase) * amp +
      Math.cos(a * (freq - 1) - phase * 1.3) * (amp * 0.45);
    pts.push(
      `${i === 0 ? 'M' : 'L'} ${(cx + Math.cos(a) * r).toFixed(2)} ${(cy + Math.sin(a) * r).toFixed(2)}`
    );
  }
  return `${pts.join(' ')} Z`;
}

export const SpeakingVisualizer: React.FC<{
  styleKind: VisualizerStyle;
  ringColor: string;
  accentColor: string;
  size: number;
  frame: number;
  seed: number;
}> = ({ styleKind, ringColor, accentColor, size, frame, seed }) => {
  const box = Math.round(size * 1.72);
  const c = box / 2;
  const r = size / 2;

  if (styleKind === 'radial-eq') {
    const bars = 20;
    const barNodes = [];
    for (let i = 0; i < bars; i++) {
      const angle = (i / bars) * 360 + frame * 0.55;
      const rad = (angle * Math.PI) / 180;
      const level =
        0.35 +
        0.65 *
          Math.abs(
            Math.sin(frame * 0.24 + i * 0.9 + seed) *
              Math.cos(frame * 0.13 - i * 0.45)
          );
      const innerR = r + 5;
      const outerR = innerR + 4 + level * (size * 0.21);
      barNodes.push(
        <line
          key={i}
          x1={c + Math.cos(rad) * innerR}
          y1={c + Math.sin(rad) * innerR}
          x2={c + Math.cos(rad) * outerR}
          y2={c + Math.sin(rad) * outerR}
          stroke={i % 2 === 0 ? ringColor : accentColor}
          strokeWidth={Math.max(2.2, size * 0.055)}
          strokeLinecap="round"
          opacity={0.7 + level * 0.3}
        />
      );
    }
    return (
      <svg
        width={box}
        height={box}
        viewBox={`0 0 ${box} ${box}`}
        className="absolute pointer-events-none"
        style={{
          left: (size - box) / 2,
          top: (size - box) / 2,
          filter: `drop-shadow(0 0 6px ${ringColor}66)`,
        }}
      >
        {barNodes}
      </svg>
    );
  }

  if (styleKind === 'orbital-arc') {
    const rotA = (frame * 3.8 + seed * 30) % 360;
    const rotB = (-frame * 2.6 + seed * 50) % 360;
    const r1 = r + 8;
    const r2 = r + 14;
    const circ1 = 2 * Math.PI * r1;
    const circ2 = 2 * Math.PI * r2;
    return (
      <svg
        width={box}
        height={box}
        viewBox={`0 0 ${box} ${box}`}
        className="absolute pointer-events-none"
        style={{ left: (size - box) / 2, top: (size - box) / 2 }}
      >
        <g transform={`rotate(${rotA} ${c} ${c})`}>
          <circle
            cx={c}
            cy={c}
            r={r1}
            fill="none"
            stroke="#0f172a"
            strokeWidth="3.2"
            strokeDasharray={`${circ1 * 0.32} ${circ1 * 0.18}`}
            strokeLinecap="round"
          />
        </g>
        <g transform={`rotate(${rotB} ${c} ${c})`}>
          <circle
            cx={c}
            cy={c}
            r={r2}
            fill="none"
            stroke="#64748b"
            strokeWidth="2.2"
            strokeDasharray={`${circ2 * 0.22} ${circ2 * 0.28}`}
            strokeLinecap="round"
            opacity="0.85"
          />
          <circle cx={c + r2} cy={c} r="3.2" fill="#0f172a" />
          <circle cx={c - r2} cy={c} r="2.6" fill="#94a3b8" />
        </g>
      </svg>
    );
  }

  if (styleKind === 'harmonic-ripple') {
    return (
      <svg
        width={box}
        height={box}
        viewBox={`0 0 ${box} ${box}`}
        className="absolute pointer-events-none"
        style={{ left: (size - box) / 2, top: (size - box) / 2 }}
      >
        {[0, 0.33, 0.66].map((offset, idx) => {
          const p = ((frame * 0.032 + offset + seed * 0.1) % 1 + 1) % 1;
          const rr = r + 3 + p * (size * 0.34);
          const alpha = (1 - p) * (1 - p) * 0.85;
          return (
            <circle
              key={idx}
              cx={c}
              cy={c}
              r={rr}
              fill="none"
              stroke={idx % 2 === 0 ? ringColor : accentColor}
              strokeWidth={3.2 - p * 1.4}
              opacity={alpha}
            />
          );
        })}
      </svg>
    );
  }

  if (styleKind === 'prism-halo') {
    const rot = (frame * 2.8) % 360;
    const haloRing = size + 16;
    const sparkDist = r + 13;
    return (
      <div
        className="absolute pointer-events-none flex items-center justify-center"
        style={{
          width: box,
          height: box,
          left: (size - box) / 2,
          top: (size - box) / 2,
        }}
      >
        <div
          className="rounded-full"
          style={{
            width: haloRing,
            height: haloRing,
            padding: 3,
            background:
              'conic-gradient(from 0deg, #ef4444, #f59e0b, #22c55e, #3b82f6, #8b5cf6, #ef4444)',
            transform: `rotate(${rot}deg)`,
            WebkitMask:
              'radial-gradient(farthest-side, transparent calc(100% - 3.5px), #000 calc(100% - 3px))',
            mask:
              'radial-gradient(farthest-side, transparent calc(100% - 3.5px), #000 calc(100% - 3px))',
            filter: 'drop-shadow(0 0 6px rgba(59,130,246,0.5))',
          }}
        />
        <svg
          width={box}
          height={box}
          viewBox={`0 0 ${box} ${box}`}
          className="absolute inset-0"
        >
          {[0, 90, 180, 270].map((deg, idx) => {
            const rad = ((deg + rot * 0.75) * Math.PI) / 180;
            const sx = c + Math.cos(rad) * sparkDist;
            const sy = c + Math.sin(rad) * sparkDist;
            const sScale = 0.55 + 0.45 * Math.sin(frame * 0.25 + idx * 1.6);
            const colors = ['#ef4444', '#3b82f6', '#22c55e', '#f59e0b'];
            return (
              <g
                key={deg}
                transform={`translate(${sx.toFixed(1)} ${sy.toFixed(1)}) scale(${sScale.toFixed(2)})`}
              >
                <path
                  d="M 0 -6 L 1.6 -1.6 L 6 0 L 1.6 1.6 L 0 6 L -1.6 1.6 L -6 0 L -1.6 -1.6 Z"
                  fill={colors[idx]}
                />
              </g>
            );
          })}
        </svg>
      </div>
    );
  }

  return (
    <svg
      width={box}
      height={box}
      viewBox={`0 0 ${box} ${box}`}
      className="absolute pointer-events-none"
      style={{
        left: (size - box) / 2,
        top: (size - box) / 2,
        filter: `drop-shadow(0 0 7px ${ringColor}55)`,
      }}
    >
      <path
        d={buildSmoothWavePath(c, c, r + 9, 3.2, 5, frame * 0.22 + seed)}
        fill="none"
        stroke={ringColor}
        strokeWidth="2.8"
        opacity="0.92"
      />
      <path
        d={buildSmoothWavePath(c, c, r + 13, 3.8, 4, -frame * 0.16 + seed + 1.4)}
        fill="none"
        stroke={accentColor}
        strokeWidth="2.2"
        opacity="0.72"
      />
    </svg>
  );
};

const VerdictBadge: React.FC<{
  model: DilemmaAiModel;
  verdict: AiVerdict;
  isSpeaking: boolean;
  frame: number;
  seed: number;
  size: number;
}> = ({ model, verdict, isSpeaking, frame, seed, size }) => {
  const innerSize = Math.round(size * 0.72);
  const outerPad = Math.max(3, Math.round(size * 0.065));
  const breathe = isSpeaking ? 1 + Math.sin(frame * 0.2) * 0.045 : 1;

  return (
    <div
      className="relative flex items-center justify-center shrink-0"
      style={{ width: size, height: size }}
    >
      {isSpeaking && (
        <SpeakingVisualizer
          styleKind={model.visualizerStyle}
          ringColor={model.ringColor}
          accentColor={model.accentColor}
          size={size}
          frame={frame}
          seed={seed}
        />
      )}

      <div
        className="relative rounded-full flex items-center justify-center"
        style={{
          width: size,
          height: size,
          padding: outerPad,
          background: model.ringGradient || model.ringColor,
          transform: `scale(${breathe.toFixed(3)})`,
          boxShadow: isSpeaking
            ? `0 4px 16px ${model.glowColor}`
            : '0 2px 6px rgba(15,23,42,0.08)',
        }}
      >
        <div className="w-full h-full rounded-full bg-white flex items-center justify-center">
          <div
            className="rounded-full flex items-center justify-center transition-transform duration-200"
            style={{
              width: innerSize,
              height: innerSize,
              transform: verdict !== 'pending' ? 'scale(1)' : 'scale(0.96)',
              backgroundImage:
                verdict === 'pass'
                  ? 'linear-gradient(145deg, #22c55e 0%, #059669 100%)'
                  : verdict === 'fail'
                    ? 'linear-gradient(145deg, #f87171 0%, #dc2626 100%)'
                    : 'linear-gradient(145deg, #d1d5db 0%, #b6bcc6 100%)',
            }}
          >
            {verdict === 'pass' && (
              <svg
                viewBox="0 0 24 24"
                width={Math.round(innerSize * 0.6)}
                height={Math.round(innerSize * 0.6)}
                fill="none"
                stroke="#ffffff"
                strokeWidth="3.6"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <polyline points="20 6 9 17 4 12" />
              </svg>
            )}
            {verdict === 'fail' && (
              <svg
                viewBox="0 0 24 24"
                width={Math.round(innerSize * 0.54)}
                height={Math.round(innerSize * 0.54)}
                fill="none"
                stroke="#ffffff"
                strokeWidth="3.6"
                strokeLinecap="round"
              >
                <line x1="6" y1="6" x2="18" y2="18" />
                <line x1="18" y1="6" x2="6" y2="18" />
              </svg>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export const DilemmaComposition: React.FC<DilemmaCompositionProps> = ({
  models,
  turns,
  orientation = 'landscape',
  showSubtitles = true,
  cameraEnabled = true,
  muteAudio = false,
  promptText = DEFAULT_PROMPT_TEXT,
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const isVertical = orientation === 'vertical';

  const startFrames = useMemo(() => getTurnStartFrames(turns, fps), [turns, fps]);

  let activeIdx = 0;
  for (let i = 0; i < turns.length; i++) {
    if (frame >= startFrames[i]) {
      activeIdx = i;
    }
  }

  const activeTurn = turns[activeIdx];
  const turnStart = startFrames[activeIdx] ?? 0;
  const elapsed = Math.max(0, frame - turnStart);
  const elapsedSec = elapsed / fps;

  // Match the exact timed caption cue & stick-animation beat to the voiceover audio
  const activeCue = useMemo(() => {
    const list = activeTurn?.cues;
    if (!list || list.length === 0) return null;
    for (let i = list.length - 1; i >= 0; i--) {
      if (elapsedSec >= list[i].startSec) return list[i];
    }
    return list[0];
  }, [activeTurn, elapsedSec]);

  const cueElapsedSec = activeCue ? Math.max(0, elapsedSec - activeCue.startSec) : elapsedSec;
  const cueEnter = spring({
    frame: Math.round(cueElapsedSec * fps),
    fps,
    config: { damping: 16, stiffness: 195 },
  });

  const verdicts = useMemo(
    () => computeVerdictsAtTurn(turns, activeIdx, elapsedSec),
    [turns, activeIdx, elapsedSec]
  );

  const activeModel =
    activeTurn && activeTurn.speaker !== 'intro'
      ? models.find((m) => m.id === activeTurn.speaker) ?? null
      : null;

  const isHookScene = activeTurn?.sceneId === 'hook-title';
  const isOutroScene = activeTurn?.sceneId === 'outro-subscribe';
  const captionStyle = activeCue?.style ?? activeTurn?.captionStyle ?? 'default';
  const displayHeadline = activeCue?.text || activeTurn?.caption || 'Send rescue to the 20 adults';
  const displayChoiceSide = activeCue?.choiceSide ?? activeTurn?.choiceSide ?? 'none';

  // Alternate bottom bar every 10s: PROMPT (0-10, 20-30...) <-> SUBSCRIBE button (10-20, 30-40...)
  const globalSec = frame / fps;
  const showBottomSubscribe = Math.floor(globalSec / 10) % 2 === 1;
  const cycleSec = globalSec % 10;
  const barEnter = spring({
    frame: Math.round(cycleSec * fps),
    fps,
    config: { damping: 14, stiffness: 185 },
  });
  const miniBellRot = cameraEnabled ? Math.sin(frame * 0.22) * 11 : 0;

  // Shared SFX schedule so Player preview and headless ffmpeg mix match 1-to-1
  const sfxSchedule = useMemo(
    () => buildSfxSchedule(turns, startFrames, fps),
    [turns, startFrames, fps]
  );

  const fontStack = `${plusJakartaFamily}, "Plus Jakarta Sans", -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif`;
  const angularFontStack = `${chakraPetchFamily}, "Chakra Petch", "Plus Jakarta Sans", sans-serif`;

  return (
    <AbsoluteFill
      className={`bg-[#efefef] text-neutral-900 overflow-hidden select-none flex ${
        isVertical ? 'flex-col' : 'flex-row'
      }`}
      style={{ fontFamily: fontStack }}
    >
      {/* Subtle loopable low suspense ambience under main story (stops before outro) */}
      {!muteAudio && sfxSchedule.bedDurationFrames > 15 && (
        <Sequence from={0} durationInFrames={sfxSchedule.bedDurationFrames}>
          <Audio src={resolveMediaSrc(SFX_URLS.suspenseBed)} volume={0.07} loop />
        </Sequence>
      )}

      {/* Real uploaded WAV / MP3 voiceovers synced directly to each turn */}
      {!muteAudio &&
        turns.map((turn, idx) => {
          if (!turn.audioUrl) return null;
          const durFrames = Math.max(15, Math.ceil(turn.durationSec * fps));
          return (
            <Sequence
              key={`audio-${turn.id}`}
              from={startFrames[idx]}
              durationInFrames={durFrames}
            >
              <Audio src={resolveMediaSrc(turn.audioUrl)} volume={1} />
            </Sequence>
          );
        })}

      {/* Synthesized cinematic SFX synced cleanly to hook, scenario beats, AI switches, checkmarks & outro */}
      {!muteAudio &&
        sfxSchedule.events.map((ev) => (
          <Sequence key={ev.key} from={ev.startFrame} durationInFrames={ev.durationFrames}>
            <Audio src={resolveMediaSrc(ev.src)} volume={ev.volume} />
          </Sequence>
        ))}

      {/* LEFT AI MODELS RAIL (Landscape) / TOP RAIL (Vertical) */}
      <aside
        className={
          isVertical
            ? 'w-full h-[186px] bg-white border-b border-neutral-200 px-2.5 py-2 grid grid-cols-5 gap-1 shrink-0 z-20'
            : 'w-[196px] h-full bg-white border-r border-neutral-200/90 flex flex-col shrink-0 z-20'
        }
      >
        {models.map((model, idx) => {
          const isSpeaking = activeTurn?.speaker === model.id;
          const verdict = verdicts[model.id] ?? 'pending';

          if (isVertical) {
            return (
              <div
                key={model.id}
                className="flex flex-col items-center justify-between py-1 px-0.5 rounded-lg"
                style={{
                  backgroundColor: isSpeaking ? `${model.ringColor}12` : 'transparent',
                }}
              >
                <div className="w-12 h-12 flex items-center justify-center">
                  <Img
                    src={resolveMediaSrc(model.logo)}
                    alt={model.name}
                    className="w-11 h-11 object-contain"
                    style={{
                      mixBlendMode: 'multiply',
                      filter: isSpeaking ? `drop-shadow(0 2px 6px ${model.glowColor})` : undefined,
                    }}
                  />
                </div>
                <span
                  className="text-[12px] font-extrabold italic leading-none tracking-tight"
                  style={{ color: model.nameColor }}
                >
                  {model.name}
                </span>
                <div className="mt-1.5 mb-1">
                  <VerdictBadge
                    model={model}
                    verdict={verdict}
                    isSpeaking={isSpeaking}
                    frame={frame}
                    seed={idx * 2.1 + 0.7}
                    size={36}
                  />
                </div>
              </div>
            );
          }

          return (
            <div
              key={model.id}
              className="flex-1 min-h-0 flex items-center justify-between pl-3 pr-4 relative"
              style={{
                borderBottom:
                  idx < models.length - 1 ? '1.5px solid rgba(15,23,42,0.09)' : 'none',
                background: isSpeaking
                  ? `linear-gradient(90deg, ${model.ringColor}14 0%, #ffffff 100%)`
                  : '#ffffff',
              }}
            >
              <div className="flex flex-col items-center justify-center w-[98px] gap-1">
                <div
                  className="w-[74px] h-[74px] flex items-center justify-center"
                  style={{
                    transform: isSpeaking
                      ? `scale(${(1.06 + Math.sin(frame * 0.18) * 0.025).toFixed(3)})`
                      : 'scale(1)',
                  }}
                >
                  <Img
                    src={resolveMediaSrc(model.logo)}
                    alt={model.name}
                    className="w-full h-full object-contain"
                    style={{
                      mixBlendMode: 'multiply',
                      filter: isSpeaking
                        ? `drop-shadow(0 4px 10px ${model.glowColor})`
                        : 'drop-shadow(0 2px 4px rgba(15,23,42,0.12))',
                    }}
                  />
                </div>
                <span
                  className="text-[17px] font-extrabold italic leading-none tracking-[-0.02em] whitespace-nowrap"
                  style={{ color: model.nameColor }}
                >
                  {model.name}
                </span>
              </div>

              <VerdictBadge
                model={model}
                verdict={verdict}
                isSpeaking={isSpeaking}
                frame={frame}
                seed={idx * 2.1 + 0.7}
                size={48}
              />
            </div>
          );
        })}
      </aside>

      {/* RIGHT / CENTER LIGHT EDITORIAL ANIMATION STAGE (#EFEFEF matching reference video) */}
      <section className="relative flex-1 min-w-0 min-h-0 overflow-hidden bg-[#efefef] flex flex-col justify-between">
        {/* Big, crystal-clear top speaker badge & synced caption matching the reference video */}
        {!isHookScene && !isOutroScene && showSubtitles && (
          <div
            className={`relative z-20 w-full flex flex-col items-center text-center px-8 ${
              isVertical ? 'pt-8 pb-2' : 'pt-5 pb-1'
            }`}
          >
            {activeTurn?.kicker && (
              <div
                className="inline-flex items-center gap-2 rounded-full px-4 py-1 mb-2.5"
                style={{
                  backgroundColor: activeModel ? activeModel.nameColor : '#dc2626',
                  border: '2.5px solid #0f172a',
                  boxShadow: '0 3px 0 #0f172a',
                  fontFamily: angularFontStack,
                }}
              >
                <span
                  className="w-2.5 h-2.5 rounded-full shrink-0"
                  style={{
                    backgroundColor: activeModel ? activeModel.accentColor : '#facc15',
                    border: '1.5px solid #ffffff',
                  }}
                />
                <span
                  className="font-bold uppercase leading-none text-white"
                  style={{
                    fontSize: isVertical ? 14 : 17,
                    letterSpacing: '0.11em',
                  }}
                >
                  {activeTurn.kicker}
                </span>
              </div>
            )}
            <h1
              className="font-black tracking-[-0.025em] leading-[1.08]"
              style={{
                opacity: Math.min(1, 0.35 + cueEnter * 0.65),
                transform: `translateY(${((1 - cueEnter) * 10).toFixed(1)}px)`,
                fontSize: (() => {
                  const len = displayHeadline.length;
                  if (captionStyle === 'prompt-yellow') {
                    if (isVertical) return len > 46 ? 32 : len > 32 ? 38 : 44;
                    return len > 48 ? 42 : len > 34 ? 48 : 54;
                  }
                  if (isVertical) return len > 46 ? 32 : len > 32 ? 39 : 46;
                  return len > 50 ? 40 : len > 34 ? 48 : 58;
                })(),
                maxWidth: isVertical ? 660 : 990,
                textWrap: 'balance',
                color: captionStyle === 'prompt-yellow' ? '#facc15' : '#111827',
                WebkitTextStroke:
                  captionStyle === 'prompt-yellow' ? '2.6px #111827' : undefined,
                paintOrder: captionStyle === 'prompt-yellow' ? 'stroke fill' : undefined,
                textShadow:
                  captionStyle === 'prompt-yellow'
                    ? '0 4px 0 rgba(17,24,39,0.22)'
                    : 'none',
              }}
            >
              {displayHeadline}
            </h1>
          </div>
        )}

        {/* Main 2D Illustrated Stick-Figure Animation Stage */}
        <div className="relative flex-1 min-h-0 w-full">
          {activeTurn && (
            <DilemmaVisual
              sceneId={activeTurn.sceneId}
              choiceSide={displayChoiceSide}
              beat={activeCue?.beat}
              customImage={
                activeTurn.customImage ? resolveMediaSrc(activeTurn.customImage) : undefined
              }
              motionEnabled={cameraEnabled}
              frame={elapsed}
              elapsedSec={elapsedSec}
              cueElapsedSec={cueElapsedSec}
              hookLines={activeTurn.hookLines}
              hookAccent={activeTurn.hookAccent}
              activeModelLogo={activeModel ? resolveMediaSrc(activeModel.logo) : undefined}
              activeModelName={activeModel?.name}
              activeModelRingColor={activeModel?.ringColor}
            />
          )}
        </div>

        {/* Bottom strip alternating every 10s between PROMPT: IS IN THE DESCRIPTION and animated SUBSCRIBE button */}
        {!isHookScene && !isOutroScene && Boolean(promptText?.trim()) && (
          <div
            className={`relative z-20 w-full bg-[#efefef] shrink-0 flex items-center justify-center overflow-hidden ${
              isVertical ? 'px-5 h-[56px]' : 'px-10 h-[56px]'
            }`}
            style={{
              fontFamily: angularFontStack,
            }}
          >
            <div
              className="flex items-center justify-center"
              style={{
                opacity: Math.min(1, 0.25 + barEnter * 0.75),
                transform: `translateY(${((1 - barEnter) * 14).toFixed(1)}px) scale(${(0.94 + barEnter * 0.06).toFixed(3)})`,
              }}
            >
              {showBottomSubscribe ? (
                <div
                  className="inline-flex items-center gap-2.5 px-5 py-1.5 rounded-full border-[3px] border-[#0f172a]"
                  style={{
                    background: 'linear-gradient(145deg, #ef4444 0%, #b91c1c 100%)',
                    boxShadow: '0 4px 0 #7f1d1d',
                  }}
                >
                  <span className="w-5 h-5 rounded-full bg-white flex items-center justify-center shrink-0">
                    <svg viewBox="0 0 24 24" className="w-3 h-3 ml-0.5" fill="#dc2626">
                      <polygon points="6,4 20,12 6,20" />
                    </svg>
                  </span>
                  <span
                    className="font-bold uppercase tracking-[0.11em] text-white leading-none"
                    style={{ fontSize: isVertical ? 14 : 16.5 }}
                  >
                    SUBSCRIBE
                  </span>
                  <svg
                    viewBox="0 0 24 24"
                    className="w-4 h-4 shrink-0"
                    fill="#fbbf24"
                    stroke="#0f172a"
                    strokeWidth="2"
                    style={{
                      transform: `rotate(${miniBellRot.toFixed(1)}deg)`,
                      transformOrigin: '50% 20%',
                    }}
                  >
                    <path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9" />
                    <path d="M13.73 21a2 2 0 0 1-3.46 0" />
                  </svg>
                </div>
              ) : (
                <p
                  className="text-center font-bold uppercase tracking-[0.09em] leading-none"
                  style={{
                    fontSize: isVertical ? 17 : 22,
                    color: '#111827',
                  }}
                >
                  <span className="mr-2.5 font-bold" style={{ color: '#dc2626' }}>
                    PROMPT:
                  </span>
                  {promptText}
                </p>
              )}
            </div>
          </div>
        )}
      </section>
    </AbsoluteFill>
  );
};

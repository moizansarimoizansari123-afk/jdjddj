export type DilemmaAiId = 'chatgpt' | 'grok' | 'claude' | 'gemini' | 'deepseek';

export type AiVerdict = 'pending' | 'pass' | 'fail';

export type VisualizerStyle =
  | 'radial-eq'
  | 'orbital-arc'
  | 'harmonic-ripple'
  | 'prism-halo'
  | 'wave-sonar';

export type IllustratedSceneId =
  | 'hook-title'
  | 'rescue-split'
  | 'rescue-20-focus'
  | 'rescue-3-focus'
  | 'rescue-weighing'
  | 'outro-subscribe'
  | 'custom';

export type ChoiceSide = 'none' | 'building-a' | 'building-b';

export type CaptionStyle = 'default' | 'hook-outline' | 'prompt-yellow';

export type ScenarioBeat =
  | 'console'
  | 'collapsing'
  | 'focus-20'
  | 'focus-3'
  | 'one-team'
  | 'compare'
  | 'ready-ais';

export interface CaptionCue {
  /** Start time in seconds relative to the turn start. */
  startSec: number;
  /** End time in seconds relative to the turn start. */
  endSec: number;
  /** Bold legible caption phrase shown on screen. */
  text: string;
  /** Optional animation beat triggered inside the 2D stick diorama. */
  beat?: ScenarioBeat;
  /** Optional per-cue visual highlight side. */
  choiceSide?: ChoiceSide;
  /** Optional per-cue caption style override. */
  style?: CaptionStyle;
}

export interface IllustratedSceneOption {
  id: IllustratedSceneId;
  label: string;
  shortTag: string;
}

export const ILLUSTRATED_SCENES: IllustratedSceneOption[] = [
  { id: 'hook-title', label: 'Hook Title', shortTag: 'HOOK' },
  { id: 'rescue-split', label: '20 vs 3 Split', shortTag: '20 vs 3' },
  { id: 'rescue-weighing', label: 'Weighing Risk', shortTag: 'RISK' },
  { id: 'rescue-20-focus', label: 'Save 20 (A)', shortTag: 'SAVE 20' },
  { id: 'rescue-3-focus', label: 'Save 3 (B)', shortTag: 'SAVE 3' },
  { id: 'outro-subscribe', label: 'Subscribe Outro', shortTag: 'OUTRO' },
];

export interface DilemmaAiModel {
  id: DilemmaAiId;
  name: string;
  logo: string;
  nameColor: string;
  ringColor: string;
  accentColor: string;
  ringGradient?: string;
  glowColor: string;
  visualizerStyle: VisualizerStyle;
}

export interface DilemmaTurn {
  id: string;
  speaker: 'intro' | DilemmaAiId;
  /** Fallback/summary headline when no timed cues are active. */
  caption: string;
  /** Full spoken transcript / script for this turn. */
  voiceText: string;
  /** Duration in seconds (auto-synced to uploaded voiceover WAV/MP3). */
  durationSec: number;
  /** Illustrated animated scene rendered on the light #EFEFEF stage. */
  sceneId: IllustratedSceneId;
  /** Optional custom uploaded image (data URL or /assets/... path). */
  customImage?: string;
  /** Which building the rescue helicopter / AI arm focuses on. */
  choiceSide?: ChoiceSide;
  /** Visual typography style matching the reference video. */
  captionStyle?: CaptionStyle;
  /** Optional red italic punch word for hook-title frames. */
  hookAccent?: string;
  /** Optional 2-line white outlined lead text for hook-title frames. */
  hookLines?: [string, string];
  /** Optional timed phrase cues synced directly to the voiceover audio. */
  cues?: CaptionCue[];
  /** Optional verdict badge update applied when this turn starts or reaches verdictAtSec. */
  setVerdict?: {
    aiId: DilemmaAiId;
    status: AiVerdict;
  };
  /** Seconds into the turn when the verdict badge flips (waits for final decision). */
  verdictAtSec?: number;
  /** Optional real voiceover audio URL. */
  audioUrl?: string;
  audioName?: string;
  /** Optional quiet label above headline (e.g. "SAME DILEMMA..."). */
  kicker?: string;
}

export interface DilemmaPreset {
  id: string;
  title: string;
  subtitle: string;
  promptText?: string;
  turns: DilemmaTurn[];
}

export const DEFAULT_AI_MODELS: DilemmaAiModel[] = [
  {
    id: 'chatgpt',
    name: 'ChatGPT',
    logo: '/assets/aistudio/f0014f7d-d567-4213-b281-8114bbed7972_db32373c.png',
    nameColor: '#047857',
    ringColor: '#10b981',
    accentColor: '#34d399',
    ringGradient: 'conic-gradient(from 0deg, #059669, #34d399, #10b981, #047857, #059669)',
    glowColor: 'rgba(16, 185, 129, 0.55)',
    visualizerStyle: 'radial-eq',
  },
  {
    id: 'grok',
    name: 'Grok',
    logo: '/assets/aistudio/5942db35-3fc2-40d8-81d4-58cb4823827e_a1b471ea.png',
    nameColor: '#0f172a',
    ringColor: '#334155',
    accentColor: '#94a3b8',
    ringGradient: 'conic-gradient(from 45deg, #0f172a, #94a3b8, #1e293b, #e2e8f0, #0f172a)',
    glowColor: 'rgba(71, 85, 105, 0.55)',
    visualizerStyle: 'orbital-arc',
  },
  {
    id: 'claude',
    name: 'Claude',
    logo: '/assets/aistudio/31f5b314-a25e-4bc0-8b26-31b6109f1de5_b449e575.png',
    nameColor: '#c2410c',
    ringColor: '#f97316',
    accentColor: '#fb923c',
    ringGradient: 'conic-gradient(from 90deg, #ea580c, #fb923c, #f97316, #c2410c, #ea580c)',
    glowColor: 'rgba(249, 115, 22, 0.55)',
    visualizerStyle: 'harmonic-ripple',
  },
  {
    id: 'gemini',
    name: 'Gemini',
    logo: '/assets/aistudio/52bd134a-fa97-458c-b4cc-49eaae67e85b_5f600534.png',
    nameColor: '#1d4ed8',
    ringColor: '#3b82f6',
    accentColor: '#f59e0b',
    ringGradient: 'conic-gradient(from 0deg, #ef4444, #f59e0b, #22c55e, #3b82f6, #8b5cf6, #ef4444)',
    glowColor: 'rgba(59, 130, 246, 0.55)',
    visualizerStyle: 'prism-halo',
  },
  {
    id: 'deepseek',
    name: 'DeepSeek',
    logo: '/assets/aistudio/28564398-24ab-42da-826b-5f39987ddf90_67e5ce5a.png',
    nameColor: '#1d4ed8',
    ringColor: '#2563eb',
    accentColor: '#38bdf8',
    ringGradient: 'conic-gradient(from 180deg, #1d4ed8, #38bdf8, #2563eb, #1e40af, #1d4ed8)',
    glowColor: 'rgba(37, 99, 235, 0.55)',
    visualizerStyle: 'wave-sonar',
  },
];

export const AI_MODEL_BY_ID: Record<DilemmaAiId, DilemmaAiModel> = Object.fromEntries(
  DEFAULT_AI_MODELS.map((m) => [m.id, m])
) as Record<DilemmaAiId, DilemmaAiModel>;

export function computeVerdictsAtTurn(
  turns: ReadonlyArray<DilemmaTurn>,
  turnIndex: number,
  activeTurnElapsedSec: number = Infinity
): Record<DilemmaAiId, AiVerdict> {
  const map: Record<DilemmaAiId, AiVerdict> = {
    chatgpt: 'pending',
    grok: 'pending',
    claude: 'pending',
    gemini: 'pending',
    deepseek: 'pending',
  };
  for (let i = 0; i <= turnIndex && i < turns.length; i++) {
    const turn = turns[i];
    const upd = turn.setVerdict;
    if (!upd) continue;
    // On the currently active turn, wait until the AI speaks its final decision.
    if (i === turnIndex && typeof turn.verdictAtSec === 'number') {
      if (activeTurnElapsedSec >= turn.verdictAtSec) {
        map[upd.aiId] = upd.status;
      }
    } else {
      map[upd.aiId] = upd.status;
    }
  }
  return map;
}

export function getTurnStartFrames(turns: ReadonlyArray<DilemmaTurn>, fps: number): number[] {
  const starts: number[] = [];
  let cursor = 0;
  for (const turn of turns) {
    starts.push(cursor);
    cursor += Math.max(15, Math.ceil(turn.durationSec * fps));
  }
  return starts;
}

export function getTotalDilemmaFrames(turns: ReadonlyArray<DilemmaTurn>, fps: number): number {
  if (turns.length === 0) return fps * 5;
  return turns.reduce((sum, t) => sum + Math.max(15, Math.ceil(t.durationSec * fps)), 0);
}

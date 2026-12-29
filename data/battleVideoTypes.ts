export type BattleSide = 'a' | 'b';

export type BattleSceneKind = 'hook' | 'round' | 'outro';

export interface BattleCompetitor {
  id: BattleSide;
  name: string;
  shortLabel: string;
  tagline: string;
  color: string;
  accentLight: string;
  avatarUrl?: string;
  initials: string;
}

export interface BattleVideoScene {
  id: string;
  kind: BattleSceneKind;
  /** Topic or question shown in the bottom-left 40% zone (or hook headline). */
  question: string;
  /** Short subtitle for hook / outro scenes. */
  subtitle?: string;
  /** Personality A answer / stat shown in the top-left box. */
  answerA: string;
  /** Personality B answer / stat shown in the top-right box. */
  answerB: string;
  /** Which personality the spinner wheel lands on (for 'round' scenes). */
  winner: BattleSide;
  /** Scene duration in seconds (30 fps). */
  durationSec: number;
  /** Optional variation index so consecutive spins land on different slices of the winner. */
  sliceSeed?: number;
}

export interface BattleVideoPreset {
  id: string;
  title: string;
  subtitle: string;
  sliceCount: number;
  competitorA: BattleCompetitor;
  competitorB: BattleCompetitor;
  scenes: BattleVideoScene[];
}

export const BATTLE_COLOR_SWATCHES = [
  { label: 'Crimson', hex: '#dc2626', light: '#fca5a5' },
  { label: 'Sky Blue', hex: '#0284c7', light: '#7dd3fc' },
  { label: 'Emerald', hex: '#059669', light: '#6ee7b7' },
  { label: 'Amber', hex: '#d97706', light: '#fcd34d' },
  { label: 'Royal Blue', hex: '#2563eb', light: '#93c5fd' },
  { label: 'Violet', hex: '#7c3aed', light: '#c4b5fd' },
  { label: 'Rose', hex: '#e11d48', light: '#fda4af' },
  { label: 'Slate', hex: '#475569', light: '#cbd5e1' },
];

export const BATTLE_STADIUM_BG = '/assets/battle/stadium.jpg';

export const BATTLE_STARTING_SCORE = 980;
export const BATTLE_TARGET_SCORE = 1000;

const RONALDO_MESSI_ROUND_TOPICS: ReadonlyArray<{
  question: string;
  answerA: string;
  answerB: string;
}> = [
  { question: 'CAREER GOALS', answerA: '915+ Official Goals', answerB: '850+ Goals · 380 Assists' },
  { question: 'BALLON D’OR', answerA: '5 Ballon d’Or Awards', answerB: '8 Ballon d’Or Awards' },
  { question: 'CHAMPIONS LEAGUE', answerA: '5 Titles · 140 Goals', answerB: '4 Titles · 129 Goals' },
  { question: 'WORLD CUP & INT’L', answerA: 'Euro 2016 · Nations League', answerB: 'World Cup 2022 · 2x Copa' },
  { question: 'FREE KICKS', answerA: 'Knuckleball Power', answerB: 'Pinpoint Curl Master' },
  { question: 'DRIBBLING', answerA: 'Explosive Stepovers', answerB: 'Close Control Magic' },
  { question: 'HEADERS', answerA: 'Unstoppable Leap', answerB: '2009 UCL Final Header' },
  { question: 'WEAK FOOT', answerA: 'Rocket Left Foot', answerB: 'Decisive Right Finishes' },
  { question: 'PENALTIES', answerA: 'Ice-Cold Clutch Spot', answerB: 'World Cup Final Spot' },
  { question: 'ASSISTS', answerA: '250+ Career Assists', answerB: '380+ Career Assists' },
  { question: 'PACE & POWER', answerA: 'Athletic Monster', answerB: 'Instant Acceleration' },
  { question: 'BIG GAME CLUTCH', answerA: 'Mr. Champions League', answerB: 'Finalissimo & WC Final' },
  { question: 'HAT-TRICKS', answerA: '66+ Career Hat-Tricks', answerB: '59+ Career Hat-Tricks' },
  { question: 'LONGEVITY', answerA: 'Elite Past Age 40', answerB: 'Peak Across 3 Decades' },
  { question: 'LEADERSHIP', answerA: 'Portugal Euro Captain', answerB: 'Argentina WC Captain' },
  { question: 'PASSING VISION', answerA: 'Clinical Final Ball', answerB: 'Alien Through-Balls' },
  { question: 'GOLDEN BOOTS', answerA: '4 European Golden Shoes', answerB: '6 European Golden Shoes' },
  { question: 'EL CLASICO', answerA: '18 Classic Goals', answerB: '26 Classic Goals' },
  { question: 'VOLLEYS & ACROBATICS', answerA: 'Turin Bicycle Kick', answerB: 'Composed Chip Finish' },
  { question: 'WORK RATE', answerA: 'Relentless Training', answerB: 'Effortless Genius' },
  { question: 'INT’L GOALS', answerA: '130+ Country Goals', answerB: '110+ Country Goals' },
  { question: 'CLUB TROPHIES', answerA: 'Premier · LaLiga · Serie A', answerB: 'LaLiga · Ligue 1 · Leagues' },
  { question: 'PRIME SEASON', answerA: '2014/15 — 61 Goals', answerB: '2012 — 91 Calendar Goals' },
  { question: 'MENTALITY', answerA: 'Born Winner Drive', answerB: 'Calm Ice-Cold Focus' },
  { question: 'LONG SHOTS', answerA: '40-Yard Screamers', answerB: 'Curled Outside Box' },
  { question: 'ONE-ON-ONE', answerA: 'Pure Power Finish', answerB: 'Keeper-Freezing Dink' },
  { question: 'KNOCKOUT GOALS', answerA: '67 UCL KO Goals', answerB: 'WC KO Every Round' },
  { question: 'TEAM IMPACT', answerA: 'Instant Title Lift', answerB: 'Playmaker Engine' },
  { question: 'FANS & GLOBAL ICON', answerA: 'Most Followed Athlete', answerB: 'World Beloved Genius' },
  { question: 'COMEBACK MAGIC', answerA: 'Wolfsburg & Atletico', answerB: 'Bernabeu Shirt Hold' },
  { question: 'FIRST TOUCH', answerA: 'Sharp Sprint Control', answerB: 'Velvet Magnet Touch' },
  { question: 'FINISHING', answerA: 'Every Angle Striker', answerB: 'Surgical Left Curler' },
  { question: 'STAMINA', answerA: '90-Minute Machine', answerB: 'Smart Energy Burst' },
  { question: 'PRESSURE MOMENTS', answerA: 'Loves The Spotlight', answerB: 'Silent Assassin' },
  { question: 'CREATIVITY', answerA: 'Backheels & Flicks', answerB: 'Impossible Angles' },
  { question: 'LEGACY', answerA: 'Mr. Football Power', answerB: 'Complete Artist' },
  { question: 'SEMIFINAL CLUTCH', answerA: 'Big Night Hat-Tricks', answerB: 'Solo Runs Past Defense' },
  { question: 'DEBUT TO PEAK', answerA: 'Sporting to Global King', answerB: 'La Masia Legend' },
  { question: 'FINAL DECIDER SPIN', answerA: 'Clutch Power & Longevity', answerB: 'Pure Magic & Playmaking' },
];

export const BATTLE_VIDEO_PRESETS: BattleVideoPreset[] = [
  {
    id: 'ronaldo-vs-messi',
    title: 'Ronaldo vs Messi (1000)',
    subtitle: 'FIRST TO 1000 WINS',
    sliceCount: 12,
    competitorA: {
      id: 'a',
      name: 'Cristiano Ronaldo',
      shortLabel: 'RONALDO',
      tagline: 'CR7 · Striker',
      color: '#dc2626',
      accentLight: '#fca5a5',
      avatarUrl: '/assets/battle/ronaldo_user.jpg',
      initials: 'CR',
    },
    competitorB: {
      id: 'b',
      name: 'Lionel Messi',
      shortLabel: 'MESSI',
      tagline: 'LM10 · Playmaker',
      color: '#0284c7',
      accentLight: '#7dd3fc',
      avatarUrl: '/assets/battle/messi_user.jpg',
      initials: 'LM',
    },
    scenes: [
      {
        id: 'hook',
        kind: 'hook',
        question: 'RONALDO vs MESSI',
        subtitle: 'FIRST TO 1000 WINS',
        answerA: 'Starts at 980',
        answerB: 'Starts at 980',
        winner: 'a',
        durationSec: 2.8,
      },
      ...RONALDO_MESSI_ROUND_TOPICS.map((t, idx) => ({
        id: `r${idx + 1}`,
        kind: 'round' as const,
        question: t.question,
        answerA: t.answerA,
        answerB: t.answerB,
        winner: (idx % 2 === 0 ? 'a' : 'b') as BattleSide,
        durationSec: idx === RONALDO_MESSI_ROUND_TOPICS.length - 1 ? 12.5 : 12.0,
        sliceSeed: idx + 1,
      })),
      {
        id: 'outro',
        kind: 'outro',
        question: 'FIRST TO 1000 CHAMPION',
        subtitle: 'COMMENT FOR PART 2',
        answerA: 'Comment CR7',
        answerB: 'Comment MESSI',
        winner: 'a',
        durationSec: 4.5,
      },
    ],
  },
  {
    id: 'virat-vs-babar',
    title: 'Virat vs Babar',
    subtitle: 'Cricket Batting Showdown',
    sliceCount: 8,
    competitorA: {
      id: 'a',
      name: 'Virat Kohli',
      shortLabel: 'VIRAT',
      tagline: 'Chase Master · #18',
      color: '#2563eb',
      accentLight: '#93c5fd',
      initials: 'VK',
    },
    competitorB: {
      id: 'b',
      name: 'Babar Azam',
      shortLabel: 'BABAR',
      tagline: 'Cover Drive · #56',
      color: '#059669',
      accentLight: '#6ee7b7',
      initials: 'BA',
    },
    scenes: [
      {
        id: 'vb-hook',
        kind: 'hook',
        question: 'VIRAT vs BABAR',
        subtitle: 'ULTIMATE SPINNER BATTLE',
        answerA: '80+ Int’l Centuries',
        answerB: '#1 ODI Consistency',
        winner: 'a',
        durationSec: 2.8,
      },
      {
        id: 'vb-r1',
        kind: 'round',
        question: 'ODI CENTURIES',
        answerA: '50+ ODI Hundreds',
        answerB: '19+ ODI Hundreds',
        winner: 'a',
        durationSec: 5.4,
        sliceSeed: 2,
      },
      {
        id: 'vb-r2',
        kind: 'round',
        question: 'SIGNATURE SHOT',
        answerA: 'Power Flick & Drive',
        answerB: 'Textbook Cover Drive',
        winner: 'b',
        durationSec: 5.4,
        sliceSeed: 3,
      },
      {
        id: 'vb-r3',
        kind: 'round',
        question: 'PRESSURE CHASES',
        answerA: 'King of Run Chases',
        answerB: 'Calm Anchor Batter',
        winner: 'a',
        durationSec: 5.6,
        sliceSeed: 5,
      },
      {
        id: 'vb-outro',
        kind: 'outro',
        question: 'SUBSCRIBE FOR MORE',
        subtitle: 'COMMENT YOUR KING',
        answerA: 'Team Virat',
        answerB: 'Team Babar',
        winner: 'a',
        durationSec: 3.4,
      },
    ],
  },
  {
    id: 'batman-vs-ironman',
    title: 'Batman vs Iron Man',
    subtitle: 'Billionaire Hero Battle',
    sliceCount: 6,
    competitorA: {
      id: 'a',
      name: 'Batman',
      shortLabel: 'BATMAN',
      tagline: 'Dark Knight · Gotham',
      color: '#475569',
      accentLight: '#cbd5e1',
      initials: 'BM',
    },
    competitorB: {
      id: 'b',
      name: 'Iron Man',
      shortLabel: 'IRON MAN',
      tagline: 'Mark 85 · Stark Tech',
      color: '#d97706',
      accentLight: '#fcd34d',
      initials: 'IM',
    },
    scenes: [
      {
        id: 'bi-hook',
        kind: 'hook',
        question: 'BATMAN vs IRON MAN',
        subtitle: 'WHO SURVIVES THE SPIN?',
        answerA: 'Prep Time · Stealth',
        answerB: 'Nanotech · Flight',
        winner: 'b',
        durationSec: 2.8,
      },
      {
        id: 'bi-r1',
        kind: 'round',
        question: 'ARMOR & TECH',
        answerA: 'Tactical Batsuit',
        answerB: 'Mark 85 Nanotech',
        winner: 'b',
        durationSec: 5.4,
        sliceSeed: 1,
      },
      {
        id: 'bi-r2',
        kind: 'round',
        question: 'COMBAT & STRATEGY',
        answerA: '127 Martial Arts Master',
        answerB: 'AI-Assisted Combat',
        winner: 'a',
        durationSec: 5.4,
        sliceSeed: 2,
      },
      {
        id: 'bi-r3',
        kind: 'round',
        question: 'FINAL SHOWDOWN',
        answerA: 'Always Has a Plan',
        answerB: 'I Am Iron Man',
        winner: 'b',
        durationSec: 5.6,
        sliceSeed: 4,
      },
      {
        id: 'bi-outro',
        kind: 'outro',
        question: 'SUBSCRIBE FOR MORE',
        subtitle: 'NEXT HERO BATTLE?',
        answerA: 'Team Batman',
        answerB: 'Team Iron Man',
        winner: 'b',
        durationSec: 3.4,
      },
    ],
  },
];

export const BATTLE_SLICE_OPTIONS = [4, 6, 8, 10, 12, 16] as const;

export function getBattleSceneStarts(
  scenes: ReadonlyArray<BattleVideoScene>,
  fps: number
): number[] {
  const starts: number[] = [];
  let cursor = 0;
  for (const scene of scenes) {
    starts.push(cursor);
    cursor += Math.max(fps, Math.ceil(scene.durationSec * fps));
  }
  return starts;
}

export function getTotalBattleFrames(
  scenes: ReadonlyArray<BattleVideoScene>,
  fps: number
): number {
  if (scenes.length === 0) return fps * 5;
  return scenes.reduce(
    (sum, s) => sum + Math.max(fps, Math.ceil(s.durationSec * fps)),
    0
  );
}

/**
 * Fast, unbiased seeded PRNG (Mulberry32) used so natural spins are truly
 * neutral and random per match seed while staying 100% deterministic across
 * live preview scrubbing and multi-chunk MP4 rendering.
 */
function createSeededRng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export interface WheelSceneAngleResult {
  startDeg: number;
  targetDeg: number;
  resolvedWinner: BattleSide;
  spinDurationRatio: number;
}

/**
 * Computes exact scores right before `sceneIndex` starts (optionally including
 * `sceneIndex`), using the physically resolved needle winners when provided.
 */
export function computeBattleScores(
  scenes: ReadonlyArray<BattleVideoScene>,
  sceneIndex: number,
  includeCurrentRound: boolean,
  resolvedWinners?: ReadonlyArray<BattleSide>
): { scoreA: number; scoreB: number } {
  let scoreA = BATTLE_STARTING_SCORE;
  let scoreB = BATTLE_STARTING_SCORE;
  const limit = includeCurrentRound ? sceneIndex : sceneIndex - 1;
  for (let i = 0; i <= limit && i < scenes.length; i++) {
    const s = scenes[i];
    if (s.kind !== 'round') continue;
    const winner = resolvedWinners?.[i] ?? s.winner;
    if (winner === 'a') scoreA += 1;
    else scoreB += 1;
  }
  return { scoreA, scoreB };
}

/**
 * Trims a race timeline so it ends cleanly the exact moment either competitor
 * hits `targetScore` (default: 1000 starting from 980), preserving the outro.
 */
export function resolveRaceToTargetScenes(
  scenes: ReadonlyArray<BattleVideoScene>,
  sliceCount: number,
  spinSeed: number,
  spinMode: 'natural' | 'manual',
  targetScore = BATTLE_TARGET_SCORE
): BattleVideoScene[] {
  const angles = computeWheelSceneAngles(scenes, sliceCount, spinSeed, spinMode);
  const outroScenes = scenes.filter((s) => s.kind === 'outro');
  const out: BattleVideoScene[] = [];
  let scoreA = BATTLE_STARTING_SCORE;
  let scoreB = BATTLE_STARTING_SCORE;
  let reachedTarget = false;

  for (let i = 0; i < scenes.length; i++) {
    const s = scenes[i];
    if (s.kind === 'outro') continue;
    if (s.kind === 'hook') {
      out.push(s);
      continue;
    }
    if (reachedTarget) break;
    out.push(s);
    const w = angles[i]?.resolvedWinner ?? s.winner;
    if (w === 'a') scoreA += 1;
    else scoreB += 1;
    if (scoreA >= targetScore || scoreB >= targetScore) {
      reachedTarget = true;
    }
  }

  return [...out, ...outroScenes];
}

/**
 * Computes the exact start & resting angles of the center needle for every scene.
 *
 * - In `'natural'` mode (default): simulates a real unbiased physical spin
 *   with random launch velocity (10–15 full rotations + uniform 0°–360° drift).
 *   Zero fixed outcomes! The winner is determined strictly by which slice the
 *   needle naturally slows down and stops on.
 * - In `'manual'` mode: lands naturally inside a slice belonging to `scene.winner`.
 */
export function computeWheelSceneAngles(
  scenes: ReadonlyArray<BattleVideoScene>,
  sliceCount: number,
  spinSeed = 20261226,
  spinMode: 'natural' | 'manual' = 'natural'
): WheelSceneAngleResult[] {
  const safeSlices = Math.max(4, sliceCount % 2 === 0 ? sliceCount : sliceCount + 1);
  const degPerSlice = 360 / safeSlices;
  const rng = createSeededRng((Math.floor(spinSeed) || 1) ^ (safeSlices * 2654435761));
  const results: WheelSceneAngleResult[] = [];

  let currentDeg = rng() * 360; // Neutral random starting dial angle

  for (let i = 0; i < scenes.length; i++) {
    const scene = scenes[i];
    if (scene.kind !== 'round') {
      const staticIdx = Math.min(
        safeSlices - 1,
        Math.floor((((currentDeg % 360) + 360) % 360) / degPerSlice)
      );
      results.push({
        startDeg: currentDeg,
        targetDeg: currentDeg,
        resolvedWinner: staticIdx % 2 === 0 ? 'a' : 'b',
        spinDurationRatio: 0,
      });
      continue;
    }

    if (spinMode === 'natural') {
      // Truly unbiased natural spin impulse: 10–15 full rotations + uniform drift
      const baseLaps = 10 + Math.floor(rng() * 5); // 10..14 full laps
      const driftDeg = rng() * 360;
      let targetDeg = currentDeg + baseLaps * 360 + driftDeg;

      // Gently avoid resting right on top of a thin white divider line (< 3°)
      const mod = ((targetDeg % degPerSlice) + degPerSlice) % degPerSlice;
      const edgePad = 3.2;
      if (mod < edgePad) targetDeg += edgePad - mod + rng() * 2;
      else if (mod > degPerSlice - edgePad) targetDeg -= mod - (degPerSlice - edgePad) + rng() * 2;

      const finalMod = ((targetDeg % 360) + 360) % 360;
      const landedSliceIdx = Math.min(safeSlices - 1, Math.floor(finalMod / degPerSlice));
      const resolvedWinner: BattleSide = landedSliceIdx % 2 === 0 ? 'a' : 'b';

      results.push({
        startDeg: currentDeg,
        targetDeg,
        resolvedWinner,
        spinDurationRatio: 0.78,
      });
      currentDeg = targetDeg;
    } else {
      // Manual mode: land smoothly inside a random slice matching scene.winner
      const candidateIndices: number[] = [];
      for (let idx = 0; idx < safeSlices; idx++) {
        const side: BattleSide = idx % 2 === 0 ? 'a' : 'b';
        if (side === scene.winner) candidateIndices.push(idx);
      }

      const seed = Math.abs((scene.sliceSeed ?? i + 1) + i * 3);
      const chosenSliceIndex = candidateIndices[(seed + Math.floor(rng() * candidateIndices.length)) % candidateIndices.length];
      const offsetFrac = 0.24 + rng() * 0.52;
      const landingAngleOnWheel = chosenSliceIndex * degPerSlice + offsetFrac * degPerSlice;

      const desiredMod = ((landingAngleOnWheel % 360) + 360) % 360;
      const currentMod = ((currentDeg % 360) + 360) % 360;
      let deltaToTarget = desiredMod - currentMod;
      if (deltaToTarget < 0) deltaToTarget += 360;

      const fullLaps = 10 + (seed % 4); // 10–13 silky smooth laps
      const targetDeg = currentDeg + fullLaps * 360 + deltaToTarget;

      results.push({
        startDeg: currentDeg,
        targetDeg,
        resolvedWinner: scene.winner,
        spinDurationRatio: 0.78,
      });
      currentDeg = targetDeg;
    }
  }

  return results;
}

export const CUSTOM_SFX_PATHS = {
  pushGear: 'assets/sfx/custom_push_gear.wav',
  wheelSpin: 'assets/sfx/custom_wheel_spin.wav',
  crowdAmbient: 'assets/sfx/custom_crowd_ambient.wav',
  crowdCheer: 'assets/sfx/custom_crowd_cheer.wav',
  crowdOutro: 'assets/sfx/custom_crowd_outro.wav',
} as const;

export const COMMENTARY_VO_PATHS = {
  ronaldoVsMessi: 'assets/sfx/vo_ronaldo_vs_messi.wav',
  whoWins: 'assets/sfx/vo_who_wins.wav',
  hereWeGo: 'assets/sfx/vo_here_we_go.wav',
  goMessi: 'assets/sfx/vo_go_messi.wav',
  fansCta: 'assets/sfx/vo_fans_cta.wav',
  likeSubscribe: 'assets/sfx/vo_like_subscribe.wav',
} as const;

export interface BattleVoiceCue {
  key: string;
  src: string;
  fromFrame: number;
  durationFrames: number;
  volume: number;
}

/**
 * Shared broadcast commentary cue planner used by both live Remotion preview
 * and server FFmpeg MP4 export so every voice line lands at the exact same frame.
 */
export function getBattleCommentaryCues(
  scenes: ReadonlyArray<BattleVideoScene>,
  starts: ReadonlyArray<number>,
  fps: number
): BattleVoiceCue[] {
  const cues: BattleVoiceCue[] = [];
  let roundCounter = 0;

  scenes.forEach((scene, i) => {
    const start = starts[i] ?? 0;
    const dur = Math.max(fps, Math.ceil(scene.durationSec * fps));

    if (scene.kind === 'hook') {
      cues.push({
        key: `vo-hook-vs-${scene.id}`,
        src: COMMENTARY_VO_PATHS.ronaldoVsMessi,
        fromFrame: start + Math.round(fps * 0.12),
        durationFrames: Math.min(Math.ceil(1.4 * fps), dur),
        volume: 0.96,
      });
      if (dur >= Math.round(fps * 2.1)) {
        cues.push({
          key: `vo-hook-who-${scene.id}`,
          src: COMMENTARY_VO_PATHS.whoWins,
          fromFrame: start + Math.round(fps * 1.48),
          durationFrames: Math.min(Math.ceil(1.22 * fps), dur - Math.round(fps * 1.48)),
          volume: 0.96,
        });
      }
    } else if (scene.kind === 'round') {
      const idx = roundCounter++;
      // Kickoff line at the start of every round
      const opener =
        idx === 4
          ? { src: COMMENTARY_VO_PATHS.ronaldoVsMessi, lenSec: 1.4 }
          : { src: COMMENTARY_VO_PATHS.hereWeGo, lenSec: 1.0 };
      cues.push({
        key: `vo-open-${scene.id}`,
        src: opener.src,
        fromFrame: start + 1,
        durationFrames: Math.min(Math.ceil(opener.lenSec * fps), dur),
        volume: 0.95,
      });

      // Mid-spin hype / fan CTA so the spin stays electric and never boring
      if (idx % 2 === 1 && dur >= Math.round(fps * 8.5)) {
        cues.push({
          key: `vo-cta-${scene.id}`,
          src: COMMENTARY_VO_PATHS.fansCta,
          fromFrame: start + Math.round(fps * 3.4),
          durationFrames: Math.min(Math.ceil(4.25 * fps), dur - Math.round(fps * 3.4)),
          volume: 0.95,
        });
      } else if (dur >= Math.round(fps * 9.0)) {
        cues.push({
          key: `vo-messi-${scene.id}`,
          src: COMMENTARY_VO_PATHS.goMessi,
          fromFrame: start + Math.round(fps * 4.0),
          durationFrames: Math.min(Math.ceil(0.95 * fps), dur - Math.round(fps * 4.0)),
          volume: 0.96,
        });
        cues.push({
          key: `vo-who-${scene.id}`,
          src: COMMENTARY_VO_PATHS.whoWins,
          fromFrame: start + Math.round(fps * 6.9),
          durationFrames: Math.min(Math.ceil(1.22 * fps), dur - Math.round(fps * 6.9)),
          volume: 0.96,
        });
      }
    } else if (scene.kind === 'outro') {
      cues.push({
        key: `vo-outro-vs-${scene.id}`,
        src: COMMENTARY_VO_PATHS.ronaldoVsMessi,
        fromFrame: start + Math.round(fps * 0.35),
        durationFrames: Math.min(Math.ceil(1.4 * fps), Math.max(10, dur - Math.round(fps * 0.35))),
        volume: 0.96,
      });
      if (dur >= Math.round(fps * 2.8)) {
        cues.push({
          key: `vo-outro-sub-${scene.id}`,
          src: COMMENTARY_VO_PATHS.likeSubscribe,
          fromFrame: start + Math.round(fps * 1.95),
          durationFrames: Math.min(Math.ceil(1.12 * fps), dur - Math.round(fps * 1.95)),
          volume: 0.98,
        });
      }
    }
  });

  return cues;
}

export function getSpinTimingFrames(durationFrames: number): {
  pressStartFrame: number;
  spinStartFrame: number;
  spinEndFrame: number;
} {
  const pressStartFrame = 6;
  // Crisp 20-frame (0.67s) solo gear-click beat so the button push SFX punches clearly before spinning
  const spinStartFrame = 26;
  // Exact match to the trimmed Spinning_Wheel_Sound_Effect.mp3 tick phase (9.12s = 274 frames at 30fps)
  const audioSpinSpanFrames = 274;
  if (durationFrames >= spinStartFrame + audioSpinSpanFrames + 24) {
    return {
      pressStartFrame,
      spinStartFrame,
      spinEndFrame: spinStartFrame + audioSpinSpanFrames,
    };
  }
  const holdAfterStop = Math.min(Math.round(durationFrames * 0.16), 48);
  const spinEndFrame = Math.max(spinStartFrame + 60, durationFrames - holdAfterStop);
  return { pressStartFrame, spinStartFrame, spinEndFrame };
}

/**
 * Silky physical bearing-friction deceleration curve:
 * - Soft smooth ramp-in over the first ~6% (zero harsh launch jerk)
 * - Long, hypnotic logarithmic/quintic coast down to a feather-light rest
 */
export function getWheelEaseOut(t: number): number {
  const x = Math.max(0, Math.min(1, t));
  if (x <= 0) return 0;
  if (x >= 1) return 1;
  // Smooth start blend
  const ramp = Math.min(1, x / 0.06);
  const smoothRamp = ramp * ramp * (3 - 2 * ramp);
  // Long velvety quintic + exponential bearing coast
  const quintic = 1 - Math.pow(1 - x, 4.4);
  const expo = (1 - Math.exp(-5.4 * x)) / (1 - Math.exp(-5.4));
  const raw = quintic * 0.58 + expo * 0.42;
  return raw * (0.25 + 0.75 * smoothRamp) / (1 * (0.25 + 0.75 * 1));
}

/**
 * Computes exact frames where the wheel crosses a slice peg boundary, used for
 * both the pointer needle bounce and frame-accurate tick SFX in Remotion & FFmpeg.
 */
export function computeSpinAudioFrames(
  scene: BattleVideoScene,
  startDeg: number,
  targetDeg: number,
  durationFrames: number,
  sliceCount: number
): {
  pressFrame: number;
  tickFrames: number[];
  landFrame: number;
} {
  const { pressStartFrame, spinStartFrame, spinEndFrame } = getSpinTimingFrames(durationFrames);
  const safeSlices = Math.max(4, sliceCount % 2 === 0 ? sliceCount : sliceCount + 1);
  const degPerSlice = 360 / safeSlices;
  const spanFrames = Math.max(1, spinEndFrame - spinStartFrame);
  const totalDelta = targetDeg - startDeg;

  const tickFrames: number[] = [];
  let prevBoundary = Math.floor(startDeg / degPerSlice);
  let lastAddedFrame = -10;

  for (let f = spinStartFrame; f <= spinEndFrame; f++) {
    const progress = (f - spinStartFrame) / spanFrames;
    const deg = startDeg + totalDelta * getWheelEaseOut(progress);
    const boundary = Math.floor(deg / degPerSlice);
    if (boundary !== prevBoundary) {
      prevBoundary = boundary;
      // Space ticks at least 5 frames apart so at most 1 tick <Audio> tag is mounted at once
      if (f - lastAddedFrame >= 5) {
        tickFrames.push(f);
        lastAddedFrame = f;
      }
    }
  }

  return {
    pressFrame: pressStartFrame,
    tickFrames,
    landFrame: spinEndFrame,
  };
}

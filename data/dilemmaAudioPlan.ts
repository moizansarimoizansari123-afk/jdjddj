import type { DilemmaTurn } from './dilemmaTypes';

export const SFX_URLS = {
  hookBoom: '/assets/sfx/hook_boom.wav',
  radarAlert: '/assets/sfx/radar_alert.wav',
  rumbleCollapse: '/assets/sfx/rumble_collapse.wav',
  heliWhoosh: '/assets/sfx/heli_whoosh.wav',
  aiPop: '/assets/sfx/ai_pop.wav',
  tickTension: '/assets/sfx/tick_tension.wav',
  verdictChime: '/assets/sfx/verdict_chime.wav',
  subDing: '/assets/sfx/sub_ding.wav',
  suspenseBed: '/assets/sfx/suspense_bed.wav',
} as const;

export interface ScheduledSfxEvent {
  key: string;
  src: string;
  startFrame: number;
  durationFrames: number;
  volume: number;
}

export interface SfxSchedule {
  bedDurationFrames: number;
  events: ScheduledSfxEvent[];
}

/**
 * Single source of truth for SFX timing used identically by the live Remotion Player
 * and the server-side native ffmpeg master audio mixer.
 */
export function buildSfxSchedule(
  turns: ReadonlyArray<DilemmaTurn>,
  startFrames: ReadonlyArray<number>,
  fps: number
): SfxSchedule {
  const outroIdx = turns.findIndex((t) => t.sceneId === 'outro-subscribe');
  const bedDurationFrames =
    outroIdx >= 0
      ? startFrames[outroIdx] ?? 0
      : turns.reduce((sum, t) => sum + Math.max(15, Math.ceil(t.durationSec * fps)), 0);

  const events: ScheduledSfxEvent[] = [];

  for (let idx = 0; idx < turns.length; idx++) {
    const turn = turns[idx];
    const base = startFrames[idx] ?? 0;

    if (turn.sceneId === 'hook-title') {
      events.push(
        {
          key: `sfx-hook-${turn.id}`,
          src: SFX_URLS.hookBoom,
          startFrame: base,
          durationFrames: Math.round(1.25 * fps),
          volume: 0.42,
        },
        {
          key: `sfx-hook2-${turn.id}`,
          src: SFX_URLS.hookBoom,
          startFrame: base + Math.round(2.85 * fps),
          durationFrames: Math.round(1.25 * fps),
          volume: 0.3,
        }
      );
    } else if (turn.sceneId === 'outro-subscribe') {
      events.push(
        {
          key: `sfx-outro-in-${turn.id}`,
          src: SFX_URLS.subDing,
          startFrame: base,
          durationFrames: Math.round(0.8 * fps),
          volume: 0.36,
        },
        {
          key: `sfx-outro-click-${turn.id}`,
          src: SFX_URLS.subDing,
          startFrame: base + Math.round(2.1 * fps),
          durationFrames: Math.round(0.8 * fps),
          volume: 0.46,
        }
      );
    } else if (turn.speaker === 'intro' && turn.cues?.length) {
      const firstCollapse = turn.cues.find((c) => c.beat === 'collapsing');
      const firstOneTeam = turn.cues.find((c) => c.beat === 'one-team');
      const firstCompare = turn.cues.find((c) => c.beat === 'compare');

      events.push({
        key: `sfx-radar-${turn.id}`,
        src: SFX_URLS.radarAlert,
        startFrame: base,
        durationFrames: Math.round(0.95 * fps),
        volume: 0.28,
      });
      if (firstCollapse) {
        events.push({
          key: `sfx-rumble-${turn.id}`,
          src: SFX_URLS.rumbleCollapse,
          startFrame: base + Math.round(firstCollapse.startSec * fps),
          durationFrames: Math.round(2.45 * fps),
          volume: 0.34,
        });
      }
      if (firstOneTeam) {
        events.push({
          key: `sfx-heli-${turn.id}`,
          src: SFX_URLS.heliWhoosh,
          startFrame: base + Math.round(firstOneTeam.startSec * fps),
          durationFrames: Math.round(1.55 * fps),
          volume: 0.25,
        });
      }
      if (firstCompare) {
        events.push(
          {
            key: `sfx-tick1-${turn.id}`,
            src: SFX_URLS.tickTension,
            startFrame: base + Math.round(firstCompare.startSec * fps),
            durationFrames: Math.round(0.35 * fps),
            volume: 0.24,
          },
          {
            key: `sfx-tick2-${turn.id}`,
            src: SFX_URLS.tickTension,
            startFrame: base + Math.round((firstCompare.startSec + 1.85) * fps),
            durationFrames: Math.round(0.35 * fps),
            volume: 0.24,
          }
        );
      }
    } else if (turn.speaker !== 'intro') {
      events.push({
        key: `sfx-pop-${turn.id}`,
        src: SFX_URLS.aiPop,
        startFrame: base,
        durationFrames: Math.round(0.35 * fps),
        volume: 0.28,
      });
      const firstCompare = turn.cues?.find((c) => c.beat === 'compare');
      if (firstCompare) {
        events.push({
          key: `sfx-aitick-${turn.id}`,
          src: SFX_URLS.tickTension,
          startFrame: base + Math.round(firstCompare.startSec * fps),
          durationFrames: Math.round(0.35 * fps),
          volume: 0.18,
        });
      }
      if (typeof turn.verdictAtSec === 'number') {
        const vFrame = base + Math.round(turn.verdictAtSec * fps);
        events.push(
          {
            key: `sfx-vheli-${turn.id}`,
            src: SFX_URLS.heliWhoosh,
            startFrame: vFrame,
            durationFrames: Math.round(1.55 * fps),
            volume: 0.22,
          },
          {
            key: `sfx-vchime-${turn.id}`,
            src: SFX_URLS.verdictChime,
            startFrame: vFrame,
            durationFrames: Math.round(0.9 * fps),
            volume: 0.44,
          }
        );
      }
    }
  }

  return { bedDurationFrames, events };
}

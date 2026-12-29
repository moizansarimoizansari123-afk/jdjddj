import type { ChatMessage } from './chatPresets';
import type { MessageTiming } from './chatTiming';

export interface ShowAudioEvent {
  id: string;
  file: string;
  startFrame: number;
  durationFrames: number;
  volume: number;
  loop?: boolean;
  fadeInFrames?: number;
  fadeOutFrames?: number;
}

export function buildShowAudioEvents(
  messages: ReadonlyArray<ChatMessage>,
  timings: ReadonlyArray<MessageTiming>,
  fps: number,
  totalCompFrames: number,
  effectiveVolume: number
): ShowAudioEvent[] {
  if (effectiveVolume <= 0) return [];
  const events: ShowAudioEvent[] = [];

  for (let i = 0; i < messages.length; i++) {
    const t = timings[i];
    if (!t || t.countdownEnd === undefined) continue;
    const startFrame = Math.round(t.finishSending * fps);
    const durationFrames = Math.max(
      1,
      Math.min(totalCompFrames - startFrame, Math.round((t.countdownEnd - t.finishSending) * fps))
    );
    if (durationFrames > 0) {
      events.push({
        id: `countdown-${i}-${startFrame}`,
        file: 'media/sfx/fast_ticking.wav',
        startFrame,
        durationFrames,
        volume: effectiveVolume * 0.7,
        loop: true,
        fadeInFrames: Math.min(4, durationFrames),
        fadeOutFrames: Math.min(6, durationFrames),
      });
    }
  }

  return events;
}

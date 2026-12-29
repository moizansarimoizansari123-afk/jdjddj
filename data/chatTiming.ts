import type { ChatMessage } from './chatPresets';

export interface MessageTiming {
  startTyping: number;
  finishTyping: number;
  finishSending: number;
  finishReading: number;
  countdownEnd?: number;
}

export interface ShowStructure {
  isThrillerShow: boolean;
  introDurationSec: number;
  outroDurationSec: number;
}

export function splitGraphemes(text: string): string[] {
  if (!text) return [];
  if (typeof Intl !== 'undefined' && 'Segmenter' in Intl) {
    const segmenter = new Intl.Segmenter(undefined, { granularity: 'grapheme' });
    return Array.from(segmenter.segment(text), (s) => s.segment);
  }
  return Array.from(text);
}

export function getShowStructure(messages: ReadonlyArray<ChatMessage>): ShowStructure {
  const isThrillerShow = messages.some(
    (m) =>
      Boolean(m.puzzleEquation) ||
      Boolean(m.countdownSec) ||
      Boolean(m.bannerTitle) ||
      Boolean(m.eliminateAi) ||
      Boolean(m.eliminateAis?.length)
  );
  return {
    isThrillerShow,
    introDurationSec: isThrillerShow ? 3.2 : 0,
    outroDurationSec: isThrillerShow ? 3.0 : 0,
  };
}

export function computeMessageTimings(messages: ReadonlyArray<ChatMessage>): MessageTiming[] {
  const structure = getShowStructure(messages);
  let cursor = structure.introDurationSec;
  const timings: MessageTiming[] = [];

  for (const msg of messages) {
    const charCount = splitGraphemes(msg.text || '').length;
    const isMoiz = msg.sender === 'Moiz';
    const typingSec = isMoiz
      ? Math.min(3.4, Math.max(0.9, charCount * 0.042))
      : Math.min(2.0, Math.max(0.75, charCount * 0.02));
    const sendPauseSec = isMoiz ? 0.35 : 0.15;
    const readSec = Math.min(3.8, Math.max(1.2, charCount * 0.032));
    const countdownSec =
      typeof msg.countdownSec === 'number' && msg.countdownSec > 0 ? msg.countdownSec : 0;

    const startTyping = cursor;
    const finishTyping = startTyping + typingSec;
    const finishSending = finishTyping + sendPauseSec;
    const countdownEnd = countdownSec > 0 ? finishSending + countdownSec : undefined;
    const finishReading = Math.max(finishSending + readSec, countdownEnd ?? 0);

    timings.push({
      startTyping,
      finishTyping,
      finishSending,
      finishReading,
      ...(countdownEnd !== undefined ? { countdownEnd } : {}),
    });

    cursor = finishReading + 0.25;
  }

  return timings;
}

export function getTotalDurationSec(messages: ReadonlyArray<ChatMessage>): number {
  const visible = messages.filter((m) => m && m.sender !== 'System');
  if (visible.length === 0) return 5;
  const timings = computeMessageTimings(visible);
  const structure = getShowStructure(visible);
  const lastEnd = timings[timings.length - 1]?.finishReading ?? 5;
  return Math.max(5, lastEnd + structure.outroDurationSec + 1.0);
}

export function formatDurationMMSS(totalSec: number): string {
  const clamped = Math.max(0, Math.round(totalSec));
  const m = Math.floor(clamped / 60);
  const s = clamped % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

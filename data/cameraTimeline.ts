import type { ChatMessage } from './chatPresets';
import type { MessageTiming } from './chatTiming';

export type VideoOrientation = 'landscape' | 'vertical';

export interface StageDimensions {
  width: number;
  height: number;
}

export function getStageDimensions(orientation: VideoOrientation): StageDimensions {
  return orientation === 'vertical'
    ? { width: 720, height: 1280 }
    : { width: 1280, height: 720 };
}

export interface CameraKeyframe {
  frame: number;
  s: number;
  tx: number;
  ty: number;
  mode: 'full' | 'focus';
  focusMsgIndex: number | null;
  dimFactor: number;
  whooshVolume: number;
}

export interface CameraState {
  s: number;
  tx: number;
  ty: number;
  mode: 'full' | 'focus';
  focusMsgIndex: number | null;
  dimFactor: number;
}

export function buildCameraTimeline(
  messages: ReadonlyArray<ChatMessage>,
  timings: ReadonlyArray<MessageTiming>,
  fps: number,
  orientation: VideoOrientation
): CameraKeyframe[] {
  const frames: CameraKeyframe[] = [
    {
      frame: 0,
      s: 1,
      tx: 0,
      ty: 0,
      mode: 'full',
      focusMsgIndex: null,
      dimFactor: 0,
      whooshVolume: 0,
    },
  ];

  const isVertical = orientation === 'vertical';
  const zoomScale = isVertical ? 1.08 : 1.06;
  const shiftX = isVertical ? -28 : -24;
  const shiftY = isVertical ? -22 : -18;

  for (let i = 0; i < messages.length; i++) {
    const msg = messages[i];
    const t = timings[i];
    if (!t || !msg.highlight) continue;

    const hitFrame = Math.round(t.finishSending * fps);
    const endFrame = Math.round(t.finishReading * fps);

    frames.push({
      frame: hitFrame,
      s: zoomScale,
      tx: shiftX,
      ty: shiftY,
      mode: 'focus',
      focusMsgIndex: i,
      dimFactor: 0.45,
      whooshVolume: 0.25,
    });
    frames.push({
      frame: Math.max(hitFrame + 1, endFrame),
      s: 1,
      tx: 0,
      ty: 0,
      mode: 'full',
      focusMsgIndex: null,
      dimFactor: 0,
      whooshVolume: 0,
    });
  }

  return frames.sort((a, b) => a.frame - b.frame);
}

export function evaluateCamera(
  keyframes: ReadonlyArray<CameraKeyframe>,
  frame: number,
  _orientation: VideoOrientation
): CameraState {
  if (keyframes.length === 0) {
    return { s: 1, tx: 0, ty: 0, mode: 'full', focusMsgIndex: null, dimFactor: 0 };
  }

  let prev = keyframes[0];
  let next = keyframes[0];

  for (let i = 0; i < keyframes.length; i++) {
    if (keyframes[i].frame <= frame) {
      prev = keyframes[i];
      next = keyframes[Math.min(i + 1, keyframes.length - 1)];
    } else {
      break;
    }
  }

  if (prev === next || next.frame <= prev.frame) {
    return {
      s: prev.s,
      tx: prev.tx,
      ty: prev.ty,
      mode: prev.mode,
      focusMsgIndex: prev.focusMsgIndex,
      dimFactor: prev.dimFactor,
    };
  }

  const transitionFrames = 12;
  const elapsed = Math.max(0, frame - prev.frame);
  const rawT = Math.min(1, elapsed / transitionFrames);
  const eased = 1 - Math.pow(1 - rawT, 3);

  const prevState = keyframes[Math.max(0, keyframes.indexOf(prev) - 1)] ?? prev;
  return {
    s: prevState.s + (prev.s - prevState.s) * eased,
    tx: prevState.tx + (prev.tx - prevState.tx) * eased,
    ty: prevState.ty + (prev.ty - prevState.ty) * eased,
    mode: prev.mode,
    focusMsgIndex: prev.focusMsgIndex,
    dimFactor: prevState.dimFactor + (prev.dimFactor - prevState.dimFactor) * eased,
  };
}

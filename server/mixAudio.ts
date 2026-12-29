import { spawn } from 'child_process';
import fs from 'fs';
import path from 'path';
import type { ChatMessage } from '../data/chatPresets.ts';
import { computeMessageTimings } from '../data/chatTiming.ts';
import { getSoundById, type SoundAsset } from '../data/soundLibrary.ts';
import { buildShowAudioEvents } from '../data/showAudio.ts';
import { buildCameraTimeline, type VideoOrientation } from '../data/cameraTimeline.ts';

const SAMPLE_RATE = 48000;
const CHANNELS = 2;
const TYPING_SFX = 'media/sfx/digital_typing.mp3';
const MOIZ_DELIVER_SFX = 'assets/moiz_deliver_olivia.mp3';
const ZOOM_WHOOSH_SFX = 'assets/sfx/zoom_whoosh.mp3';
const OLIVIA_DELIVER_DURATION_SEC = 1.2;

export interface AudioEvent {
  file: string;
  startFrame: number;
  durationFrames: number;
  volume: number;
  loop: boolean;
  fadeInFrames?: number;
  fadeOutFrames?: number;
}

export interface MixAudioOptions {
  rootDir: string;
  messages: ChatMessage[];
  fps: number;
  totalFrames: number;
  volume: number;
  cameraEnabled: boolean;
  orientation?: VideoOrientation;
  outPath: string;
}

/**
 * Mirrors VideoComposition.tsx's exact <Sequence><Audio> schedule so the
 * single-pass offline AAC mix stays 100% frame-accurate with live preview
 * and completely free of chunk-boundary clicks.
 */
export function buildAudioEvents(opts: Omit<MixAudioOptions, 'rootDir' | 'outPath'>): AudioEvent[] {
  const { messages, fps, totalFrames, cameraEnabled } = opts;
  const effectiveVolume = Math.min(1, Math.max(0, opts.volume));
  if (effectiveVolume <= 0 || totalFrames <= 0) return [];

  const safeMessages = messages.filter((m) => m && m.sender !== 'System');
  const messageTimings = computeMessageTimings(safeMessages);
  const events: AudioEvent[] = [];

  // 1. Zoom whoosh SFX synced to camera keyframes
  if (cameraEnabled) {
    const keyframes = buildCameraTimeline(
      safeMessages,
      messageTimings,
      fps,
      opts.orientation ?? 'landscape'
    );
    const whooshDurationFrames = Math.ceil(0.4 * fps);
    for (const kf of keyframes) {
      if (kf.whooshVolume <= 0) continue;
      events.push({
        file: ZOOM_WHOOSH_SFX,
        startFrame: kf.frame,
        durationFrames: whooshDurationFrames,
        volume: effectiveVolume * kf.whooshVolume,
        loop: false,
      });
    }
  }

  // 2. Background Music (BGM) segments with smooth fade-in / fade-out
  const bgmSegments: Array<{
    asset: SoundAsset;
    from: number;
    durationInFrames: number;
    sharpOut?: boolean;
  }> = [];
  let current: { asset: SoundAsset; from: number } | null = null;

  for (let i = 0; i < safeMessages.length; i++) {
    const msg = safeMessages[i];
    const cue = msg.bgm;
    if (!cue) continue;

    const isScratchCut = msg.sfx === 'vinyl_stop' || msg.sfx === 'record_scratch';
    const cutFrame =
      (i === 0 && cue !== 'none') || (cue === 'none' && !isScratchCut)
        ? Math.round(messageTimings[i].startTyping * fps)
        : Math.round(messageTimings[i].finishSending * fps);

    if (current && cutFrame > current.from) {
      bgmSegments.push({
        asset: current.asset,
        from: current.from,
        durationInFrames: cutFrame - current.from,
        sharpOut: isScratchCut,
      });
    }
    if (cue === 'none') {
      current = null;
    } else {
      const asset = getSoundById(cue);
      current = asset && asset.category === 'bgm' ? { asset, from: cutFrame } : null;
    }
  }
  if (current && totalFrames > current.from) {
    bgmSegments.push({
      asset: current.asset,
      from: current.from,
      durationInFrames: totalFrames - current.from,
    });
  }

  for (const seg of bgmSegments) {
    const fadeInFrames = Math.min(Math.round(fps * 0.4), Math.floor(seg.durationInFrames / 3));
    const fadeOutFrames = seg.sharpOut
      ? Math.min(3, Math.floor(seg.durationInFrames / 4))
      : fadeInFrames;
    events.push({
      file: seg.asset.file,
      startFrame: seg.from,
      durationFrames: seg.durationInFrames,
      volume: effectiveVolume * seg.asset.defaultVolume,
      loop: true,
      fadeInFrames,
      fadeOutFrames,
    });
  }

  // 3. Moiz typing + Olivia delivery + per-message custom SFX
  const deliverDurationFrames = Math.ceil(OLIVIA_DELIVER_DURATION_SEC * fps);
  for (let i = 0; i < safeMessages.length; i++) {
    const msg = safeMessages[i];
    const timing = messageTimings[i];
    const deliverFrame = Math.round(timing.finishSending * fps);
    const customSfx = getSoundById(msg.sfx);
    const isMoizSender = msg.sender === 'Moiz';
    const hasCustomSfx = Boolean(
      customSfx &&
        customSfx.category !== 'bgm' &&
        !(isMoizSender && customSfx.id === 'olivia_notify')
    );

    if (isMoizSender) {
      const startFrame = Math.round(timing.startTyping * fps);
      const typingFrames = Math.max(1, Math.round((timing.finishTyping - timing.startTyping) * fps));
      events.push({
        file: TYPING_SFX,
        startFrame,
        durationFrames: typingFrames,
        volume: effectiveVolume * 0.75,
        loop: true,
      });
      events.push({
        file: MOIZ_DELIVER_SFX,
        startFrame: deliverFrame,
        durationFrames: deliverDurationFrames,
        volume: effectiveVolume * 0.9,
        loop: false,
      });
    }

    if (hasCustomSfx && customSfx) {
      events.push({
        file: customSfx.file,
        startFrame: deliverFrame,
        durationFrames: Math.max(1, Math.ceil((customSfx.durationSec + 0.1) * fps)),
        volume: effectiveVolume * customSfx.defaultVolume,
        loop: false,
      });
    }
  }

  // 4. Thriller intro, rewind montage, 8-AI logo pops, 5-second countdown SFX & verdict slams
  const showEvents = buildShowAudioEvents(safeMessages, messageTimings, fps, totalFrames, effectiveVolume);
  for (const ev of showEvents) {
    events.push({
      file: ev.file,
      startFrame: ev.startFrame,
      durationFrames: ev.durationFrames,
      volume: ev.volume,
      loop: Boolean(ev.loop),
      fadeInFrames: ev.fadeInFrames,
      fadeOutFrames: ev.fadeOutFrames,
    });
  }

  return events;
}

function decodeAudioToFloat32Stereo(absPath: string): Promise<Float32Array> {
  return new Promise((resolve, reject) => {
    const proc = spawn(
      'ffmpeg',
      [
        '-v',
        'error',
        '-i',
        absPath,
        '-f',
        'f32le',
        '-acodec',
        'pcm_f32le',
        '-ac',
        String(CHANNELS),
        '-ar',
        String(SAMPLE_RATE),
        'pipe:1',
      ],
      { stdio: ['ignore', 'pipe', 'pipe'] }
    );

    const chunks: Buffer[] = [];
    const errChunks: Buffer[] = [];
    proc.stdout.on('data', (c: Buffer) => chunks.push(c));
    proc.stderr.on('data', (c: Buffer) => errChunks.push(c));
    proc.on('error', reject);
    proc.on('close', (code) => {
      if (code !== 0) {
        reject(
          new Error(
            `ffmpeg decode failed for ${path.basename(absPath)} (code ${code}): ${Buffer.concat(errChunks).toString().trim()}`
          )
        );
        return;
      }
      const buf = Buffer.concat(chunks);
      const alignedBytes = buf.byteLength - (buf.byteLength % 4);
      const samples = new Float32Array(alignedBytes / 4);
      samples.set(new Float32Array(buf.buffer, buf.byteOffset, alignedBytes / 4));
      resolve(samples);
    });
  });
}

function encodeFloat32StereoToAac(pcm: Float32Array, outPath: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const proc = spawn(
      'ffmpeg',
      [
        '-y',
        '-v',
        'error',
        '-f',
        'f32le',
        '-ar',
        String(SAMPLE_RATE),
        '-ac',
        String(CHANNELS),
        '-i',
        'pipe:0',
        '-c:a',
        'aac',
        '-b:a',
        '192k',
        '-movflags',
        '+faststart',
        outPath,
      ],
      { stdio: ['pipe', 'ignore', 'pipe'] }
    );

    const errChunks: Buffer[] = [];
    let settled = false;
    const fail = (err: Error) => {
      if (settled) return;
      settled = true;
      reject(err);
    };

    proc.stderr.on('data', (c: Buffer) => errChunks.push(c));
    proc.on('error', fail);
    proc.stdin.on('error', (err: NodeJS.ErrnoException) => {
      if (err.code !== 'EPIPE') fail(err);
    });
    proc.on('close', (code) => {
      if (settled) return;
      settled = true;
      if (code !== 0) {
        reject(
          new Error(`ffmpeg AAC encode failed (code ${code}): ${Buffer.concat(errChunks).toString().trim()}`)
        );
      } else {
        resolve();
      }
    });

    const rawBytes = Buffer.from(pcm.buffer, pcm.byteOffset, pcm.byteLength);
    const SLICE_BYTES = 1024 * 1024;
    let offset = 0;

    const writeNext = () => {
      while (offset < rawBytes.byteLength) {
        const end = Math.min(rawBytes.byteLength, offset + SLICE_BYTES);
        const ok = proc.stdin.write(rawBytes.subarray(offset, end));
        offset = end;
        if (!ok) {
          proc.stdin.once('drain', writeNext);
          return;
        }
      }
      proc.stdin.end();
    };
    writeNext();
  });
}

/**
 * Decodes each unique audio asset once, mixes all timeline events into a single
 * 48 kHz stereo master buffer (~200 MB peak RAM, ~2-3s total), and encodes to AAC.
 */
export async function mixTimelineAudio(opts: MixAudioOptions): Promise<void> {
  const { rootDir, fps, totalFrames, outPath } = opts;
  const publicDir = path.resolve(rootDir, 'public');
  const totalSamplesPerChannel = Math.max(1, Math.round((totalFrames / fps) * SAMPLE_RATE));
  const master = new Float32Array(totalSamplesPerChannel * CHANNELS);

  const events = buildAudioEvents(opts);
  const byFile = new Map<string, AudioEvent[]>();
  for (const ev of events) {
    const list = byFile.get(ev.file);
    if (list) list.push(ev);
    else byFile.set(ev.file, [ev]);
  }

  for (const [relFile, fileEvents] of byFile.entries()) {
    const absPath = path.resolve(publicDir, relFile);
    if (!absPath.startsWith(publicDir + path.sep)) {
      throw new Error(`Invalid audio asset path: ${relFile}`);
    }
    if (!fs.existsSync(absPath)) {
      throw new Error(`Required audio asset missing: public/${relFile}`);
    }

    const src = await decodeAudioToFloat32Stereo(absPath);
    const srcFrames = Math.floor(src.length / CHANNELS);
    if (srcFrames === 0) continue;

    for (const ev of fileEvents) {
      if (ev.volume <= 0 || ev.durationFrames <= 0) continue;
      const startSample = Math.round((ev.startFrame / fps) * SAMPLE_RATE);
      if (startSample >= totalSamplesPerChannel) continue;

      const requestedSamples = Math.round((ev.durationFrames / fps) * SAMPLE_RATE);
      const maxPlayable = ev.loop ? requestedSamples : Math.min(requestedSamples, srcFrames);
      const count = Math.min(maxPlayable, totalSamplesPerChannel - startSample);
      if (count <= 0) continue;

      const fadeInSamples = ev.fadeInFrames ? Math.round((ev.fadeInFrames / fps) * SAMPLE_RATE) : 0;
      const fadeOutSamples = ev.fadeOutFrames ? Math.round((ev.fadeOutFrames / fps) * SAMPLE_RATE) : 0;
      const baseVol = ev.volume;

      const firstOffset = startSample < 0 ? -startSample : 0;
      for (let i = firstOffset; i < count; i++) {
        let gain = baseVol;
        if (fadeInSamples > 0 && i < fadeInSamples) {
          gain *= i / fadeInSamples;
        }
        if (fadeOutSamples > 0) {
          const remaining = requestedSamples - i;
          if (remaining < fadeOutSamples) {
            gain *= Math.max(0, remaining / fadeOutSamples);
          }
        }
        const srcIdx = (ev.loop ? i % srcFrames : i) * CHANNELS;
        const dstIdx = (startSample + i) * CHANNELS;
        master[dstIdx] += src[srcIdx] * gain;
        master[dstIdx + 1] += src[srcIdx + 1] * gain;
      }
    }
  }

  // Clamp master to [-1, 1] matching WebAudio / Remotion output stage
  for (let i = 0; i < master.length; i++) {
    const v = master[i];
    if (v > 1) master[i] = 1;
    else if (v < -1) master[i] = -1;
  }

  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  const tmpOut = `${outPath}.tmp.m4a`;
  await encodeFloat32StereoToAac(master, tmpOut);
  fs.renameSync(tmpOut, outPath);
}

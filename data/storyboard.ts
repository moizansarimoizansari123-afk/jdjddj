import waveformData from './waveform.json' with { type: 'json' };
import detectedScenes from './detected_scenes.json' with { type: 'json' };

export const VIDEO_FPS = 30;
export const VIDEO_DURATION_SEC = 180;
export const VIDEO_DURATION_FRAMES = Math.ceil(VIDEO_DURATION_SEC * VIDEO_FPS);

export interface StoryboardScene {
  id: string;
  sceneNumber: string;
  section: string;
  title: string;
  startSec: number;
  endSec: number;
  startFrame: number;
  endFrame: number;
  durationSec: number;
  thumbnail: string;
  sourceFile: string;
  notes: string;
}

export const WAVEFORM_PEAKS: number[] = waveformData as number[];

export const MEDIA_PATHS = {
  rawVideo: '/media/raw/scam_office_cctv_raw.mp4',
  thumbnail: '/media/thumbs/scene_01.jpg',
};

function resolveSection(startSec: number): string {
  if (startSec < 180) return 'Part 1 (00:00-03:00)';
  if (startSec < 360) return 'Part 2 (03:00-06:00)';
  if (startSec < 540) return 'Part 3 (06:00-09:00)';
  return 'Part 4 (09:00-11:36)';
}

function formatClock(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export const STORYBOARD_SCENES: StoryboardScene[] = (
  detectedScenes as { num: string; startSec: number; endSec: number; thumbSec: number; thumb: string }[]
).map((item, idx) => {
  const startFrame = Math.round(item.startSec * VIDEO_FPS);
  const endFrame = Math.max(startFrame + 1, Math.round(item.endSec * VIDEO_FPS));
  const durationSec = Number((item.endSec - item.startSec).toFixed(1));

  return {
    id: `scene-${item.num}`,
    sceneNumber: item.num,
    section: resolveSection(item.startSec),
    title: idx === 0 ? 'Opening CCTV Multi-Cam Feed' : `Scene ${item.num} (${formatClock(item.startSec)} - ${formatClock(item.endSec)})`,
    startSec: item.startSec,
    endSec: item.endSec,
    startFrame,
    endFrame,
    durationSec,
    thumbnail: item.thumb,
    sourceFile: 'I_Destroyed_This_ENTIRE_Scam_Office_Live_On_CCTV.mp4',
    notes: 'Clean raw video segment synced frame-by-frame with original AAC audio. Zero old overlays or voiceover.',
  };
});

export const PROVIDED_ASSETS_AUDIT = [
  {
    category: 'Primary Raw Video Source',
    count: '1 MP4 (1280×720 @ 30fps)',
    status: 'Faststart Progressive',
    detail:
      'I_Destroyed_This_ENTIRE_Scam_Office_Live_On_CCTV.mp4 remuxed to progressive MP4 with 4 MB HTTP Range streaming for zero black-screen playback.',
  },
  {
    category: 'Scene-by-Scene Frame Index',
    count: `${STORYBOARD_SCENES.length} Scenes`,
    status: 'Keyframes Extracted',
    detail:
      'Every scene cut indexed with real extracted video frames and exact frame numbers across the 11:36 runtime.',
  },
  {
    category: 'Previous Videos & Voiceover',
    count: '0 Legacy Files',
    status: 'Removed',
    detail:
      'All previous raw footages, images, voiceover WAV, background music, and captions were permanently deleted.',
  },
  {
    category: 'Original Clip Audio & Waveform',
    count: '200 Waveform Peaks',
    status: 'Synced AAC Audio',
    detail:
      'Original embedded stereo audio from the raw video with 200 extracted RMS waveform bars for instant scrubbing.',
  },
];

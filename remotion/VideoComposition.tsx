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
import { AiContestant, ChatMessage, PRESET_TOPICS } from '../data/chatPresets';
import { computeMessageTimings, getShowStructure, splitGraphemes } from '../data/chatTiming';
import { getSoundById, SoundAsset } from '../data/soundLibrary';
import { buildShowAudioEvents } from '../data/showAudio';
import {
  buildCameraTimeline,
  evaluateCamera,
  type VideoOrientation,
} from '../data/cameraTimeline';
import { CheckCheck, Clock, Trophy } from 'lucide-react';
import { MatchstickEquation } from '../components/MatchstickEquation';
import {
  CountdownRingOverlay,
  ThrillerIntroOverlay,
  ThrillerOutroOverlay,
  VerdictSlamCard,
} from '../components/ThrillerOverlays';

function resolveImgSrc(src: string): string {
  if (/^(data:|blob:|https?:\/\/)/i.test(src)) return src;
  return staticFile(src);
}

export interface VideoCompositionProps {
  muteAudio: boolean;
  volume: number;
  messages?: ChatMessage[];
  cameraEnabled?: boolean;
  orientation?: VideoOrientation;
}

const TYPING_TEXT_CHARS = 'typing...'.split('');
const MAX_RENDERED_BUBBLES_LANDSCAPE = 14;
const MAX_RENDERED_BUBBLES_VERTICAL = 20;
const OLIVIA_DELIVER_DURATION_SEC = 1.2;

const TEXT_WITH_EMOJI_FONT =
  '"Plus Jakarta Sans", "Noto Sans", "Liberation Sans", -apple-system, BlinkMacSystemFont, "Noto Color Emoji", "Apple Color Emoji", "Segoe UI Emoji", sans-serif';

type AiAvatarCfg = {
  logo: string;
  color: string;
  bg?: string;
  fit?: 'cover' | 'contain';
  pad?: string;
};

const AI_CONFIG: Record<string, AiAvatarCfg> = {
  Moiz: { logo: '', color: '#047857' },
  ChatGPT: { logo: 'assets/aistudio/image_533b4e91.png', color: '#059669' },
  Claude: { logo: 'assets/aistudio/image_258dccb7.png', color: '#d97706' },
  Gemini: { logo: 'assets/aistudio/image_95978e84.png', color: '#7c3aed' },
  DeepSeek: { logo: 'assets/aistudio/image_96b8f7af.png', color: '#2563eb' },
  Grok: {
    logo: 'assets/aistudio/image_04efdb1a.png',
    color: '#111827',
    bg: '#000000',
    fit: 'contain',
    pad: 'p-0.5',
  },
  'Meta AI': {
    logo: 'assets/aistudio/image_2abcb77b.png',
    color: '#a21caf',
    bg: '#ffffff',
    fit: 'contain',
    pad: 'p-1',
  },
  Copilot: {
    logo: 'assets/aistudio/image_f5c8b7e1.png',
    color: '#0284c7',
    bg: '#ffffff',
    fit: 'contain',
    pad: 'p-1',
  },
  Perplexity: {
    logo: 'assets/aistudio/image_5963da06.png',
    color: '#0f766e',
    bg: '#1f8080',
    fit: 'cover',
  },
  System: { logo: '', color: '#4b5563' },
};

const GROUP_AVATAR = 'assets/aistudio/image_168a9975.png';
const SHORTS_BOTTOM_LOGO = 'assets/aistudio/image_c747cd0f.png';
const SHORTS_BOTTOM_BG = '#00ce20';
const TYPING_SFX = 'media/sfx/digital_typing.mp3';
const MOIZ_DELIVER_SFX = 'assets/moiz_deliver_olivia.mp3';
const ZOOM_WHOOSH_SFX = 'assets/sfx/zoom_whoosh.mp3';

// Classic warm WhatsApp colors sculpted in realistic Neumorphism (Soft UI)
const NEU_BASE = '#e3d9ca'; // authentic warm WhatsApp beige/sand
const NEU_LIGHT = 'rgba(255, 252, 244, 0.88)';
const NEU_DARK = 'rgba(152, 136, 114, 0.50)';
const SCOREBOARD_AIS = ['ChatGPT', 'Claude', 'Gemini', 'DeepSeek'] as const;
const QUIZ_SCOREBOARD_AIS: AiContestant[] = [
  'ChatGPT',
  'Gemini',
  'Claude',
  'DeepSeek',
  'Grok',
  'Meta AI',
  'Copilot',
  'Perplexity',
];

// Embossed WhatsApp doodle wallpaper pattern (dual-offset light/shadow relief strokes)
const WHATSAPP_DOODLE_PATHS = `
  <g transform="translate(26 24) rotate(-14)">
    <path d="M0 10a10 10 0 1 1 17 7l3 4-5-1A10 10 0 0 1 0 10z"/>
    <circle cx="7" cy="10" r="1"/><circle cx="11" cy="10" r="1"/><circle cx="15" cy="10" r="1"/>
  </g>
  <g transform="translate(92 18) rotate(16)">
    <path d="M2 16l20-8-8 20-2-9-10-3z"/>
  </g>
  <g transform="translate(158 26) rotate(-8)">
    <path d="M12 20s-8-4.8-8-10.5A4.6 4.6 0 0 1 12 6a4.6 4.6 0 0 1 8 3.5C20 15.2 12 20 12 20z"/>
  </g>
  <g transform="translate(52 84) rotate(12)">
    <circle cx="11" cy="11" r="9.5"/>
    <path d="M7.5 13.5c1.5 2 5.5 2 7 0"/>
    <circle cx="8" cy="8.5" r="0.8"/><circle cx="14" cy="8.5" r="0.8"/>
  </g>
  <g transform="translate(128 80) rotate(-18)">
    <path d="M5 3h3l1.5 4.5L7 9.5a11 11 0 0 0 5.5 5.5l2-2.5L19 14v3a2 2 0 0 1-2 2C9.5 19 3 12.5 3 5a2 2 0 0 1 2-2z"/>
  </g>
  <g transform="translate(188 86) rotate(10)">
    <path d="M9 17V5l10-2v12"/>
    <circle cx="6.5" cy="17.5" r="2.5"/><circle cx="16.5" cy="15.5" r="2.5"/>
  </g>
  <g transform="translate(16 146) rotate(15)">
    <rect x="2" y="6" width="19" height="13" rx="3"/>
    <path d="M7 6l1.5-2.5h6L16 6"/>
    <circle cx="11.5" cy="12.5" r="3.2"/>
  </g>
  <g transform="translate(86 142) rotate(-10)">
    <path d="M11 2l2.6 5.5 6 .8-4.4 4.2 1.1 6L11 15.6 5.7 18.5l1.1-6-4.4-4.2 6-.8z"/>
  </g>
  <g transform="translate(152 146) rotate(18)">
    <circle cx="10" cy="10" r="8.5"/>
    <path d="M10 5.5V10l3 2"/>
  </g>
  <g transform="translate(46 196) rotate(-12)">
    <rect x="7" y="2" width="6" height="11" rx="3"/>
    <path d="M4 10a6 6 0 0 0 12 0M10 16v4M7 20h6"/>
  </g>
  <g transform="translate(116 198) rotate(8)">
    <path d="M2 12l4 4L14 7M8 12l4 4 8-9"/>
  </g>
  <g transform="translate(182 194) rotate(-15)">
    <path d="M4 6h11v6a5.5 5.5 0 0 1-11 0V6zM15 7h2a2.5 2.5 0 0 1 0 5h-2M3 18h13"/>
  </g>
`;

const WHATSAPP_NEU_DOODLE_SVG = `<svg xmlns="http://www.w3.org/2000/svg" width="220" height="220" viewBox="0 0 220 220">
  <g transform="translate(-0.9 -0.9)" fill="none" stroke="rgba(255,253,246,0.68)" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round">${WHATSAPP_DOODLE_PATHS}</g>
  <g transform="translate(1.1 1.1)" fill="none" stroke="rgba(146,128,104,0.34)" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round">${WHATSAPP_DOODLE_PATHS}</g>
</svg>`;

const WHATSAPP_NEU_DOODLE_URL = `url("data:image/svg+xml,${encodeURIComponent(WHATSAPP_NEU_DOODLE_SVG)}")`;

const NEU_HEADER_STYLE: React.CSSProperties = {
  backgroundColor: '#ebe4d8',
  backgroundImage: 'linear-gradient(180deg, #f4efe6 0%, #e7dfd2 100%)',
  borderBottom: '1px solid rgba(255,252,244,0.58)',
  boxShadow: '0 8px 18px rgba(142,126,104,0.34), 0 1px 0 rgba(255,252,244,0.5)',
};

const NEU_CANVAS_STYLE: React.CSSProperties = {
  backgroundColor: NEU_BASE,
  backgroundImage: `${WHATSAPP_NEU_DOODLE_URL}, radial-gradient(ellipse 90% 78% at 22% 16%, rgba(255,252,244,0.40) 0%, rgba(227,217,202,0) 58%, rgba(150,134,110,0.22) 100%)`,
  backgroundSize: '220px 220px, 100% 100%',
  backgroundRepeat: 'repeat, no-repeat',
};

const NEU_AVATAR_RING_STYLE: React.CSSProperties = {
  backgroundColor: '#e8e0d2',
  padding: '3px',
  boxShadow: `4px 4px 8px ${NEU_DARK}, -3px -3px 8px ${NEU_LIGHT}`,
};

const NEU_ONLINE_DOT_STYLE: React.CSSProperties = {
  backgroundImage: 'linear-gradient(145deg, #25d366 0%, #00a884 100%)',
  border: '2px solid #ebe4d8',
  boxShadow:
    '2px 2px 5px rgba(132,118,98,0.52), -1px -1px 4px rgba(255,252,244,0.9), inset 1px 1px 2px rgba(255,255,255,0.45)',
};

const NEU_ICON_PUCK_STYLE: React.CSSProperties = {
  backgroundColor: '#ece5d9',
  boxShadow: '3px 3px 7px rgba(146,130,108,0.44), -3px -3px 7px rgba(255,252,244,0.92)',
};

const NEU_MOIZ_BUBBLE_STYLE: React.CSSProperties = {
  backgroundColor: '#d0f2ca',
  backgroundImage: 'linear-gradient(145deg, #e1fbdb 0%, #c1e9b9 100%)',
  border: '1px solid rgba(255,255,250,0.48)',
  boxShadow:
    '6px 6px 13px rgba(132,126,104,0.42), -4px -4px 10px rgba(255,253,245,0.82), inset 1px 1px 2px rgba(255,255,255,0.68)',
};

const NEU_AI_BUBBLE_STYLE: React.CSSProperties = {
  backgroundColor: '#f3efe8',
  backgroundImage: 'linear-gradient(145deg, #faf7f2 0%, #eae3d8 100%)',
  border: '1px solid rgba(255,253,248,0.65)',
  boxShadow: `6px 6px 13px ${NEU_DARK}, -5px -5px 11px rgba(255,252,245,0.85), inset 1px 1px 1px rgba(255,255,255,0.75)`,
};

const NEU_INPUT_TRAY_STYLE: React.CSSProperties = {
  backgroundColor: '#e2d7c7',
  backgroundImage: 'linear-gradient(180deg, #e3d9ca 0%, #dbd0bf 100%)',
  boxShadow: '0 -6px 16px rgba(255,252,244,0.34)',
};

const NEU_INPUT_WELL_STYLE: React.CSSProperties = {
  backgroundColor: '#ebe5dc',
  backgroundImage: 'linear-gradient(145deg, #d8cec0 0%, #f5f1ea 100%)',
  border: '1px solid rgba(255,252,244,0.42)',
  boxShadow: `inset 4px 4px 9px rgba(146,130,108,0.52), inset -4px -4px 9px ${NEU_LIGHT}`,
};

const NEU_SEND_ORB_STYLE: React.CSSProperties = {
  backgroundImage: 'linear-gradient(145deg, #25d366 0%, #00a884 100%)',
  boxShadow:
    '4px 4px 9px rgba(120,126,104,0.48), -3px -3px 8px rgba(255,252,244,0.88), inset 1px 1px 2px rgba(255,255,255,0.46)',
};

const NEU_SCOREBOARD_PANEL_STYLE: React.CSSProperties = {
  backgroundColor: '#dfd4c4',
  backgroundImage:
    'linear-gradient(180deg, #e5dbcc 0%, #dcd1c0 100%)',
  borderLeft: '1px solid rgba(255,252,244,0.62)',
  boxShadow: '-8px 0 20px rgba(142,126,104,0.28)',
};

const NEU_CARD_RAISED_STYLE: React.CSSProperties = {
  backgroundColor: '#eee7dc',
  backgroundImage: 'linear-gradient(145deg, #f6f1e9 0%, #e4dccf 100%)',
  border: '1px solid rgba(255,253,246,0.58)',
  boxShadow: `5px 5px 12px rgba(146,130,108,0.46), -4px -4px 10px rgba(255,252,244,0.84)`,
};

const NEU_WELL_INSET_STYLE: React.CSSProperties = {
  backgroundColor: '#ded4c4',
  backgroundImage: 'linear-gradient(145deg, #d3c8b7 0%, #ece5da 100%)',
  border: '1px solid rgba(255,252,244,0.34)',
  boxShadow: 'inset 4px 4px 8px rgba(144,128,106,0.48), inset -4px -4px 8px rgba(255,252,244,0.84)',
};

const NEU_CARD_ELIMINATED_STYLE: React.CSSProperties = {
  backgroundColor: '#d7ccbc',
  backgroundImage: 'linear-gradient(145deg, #cfc3b2 0%, #ded4c4 100%)',
  border: '1px solid rgba(185,28,28,0.16)',
  boxShadow: 'inset 3px 3px 7px rgba(142,126,104,0.44), inset -2px -2px 6px rgba(255,252,244,0.52)',
};

const NEU_CARD_WINNER_STYLE: React.CSSProperties = {
  backgroundColor: '#faebc1',
  backgroundImage: 'linear-gradient(145deg, #fff6d4 0%, #f1d996 100%)',
  border: '1.5px solid rgba(217,119,6,0.52)',
  boxShadow:
    '5px 5px 12px rgba(160,122,52,0.38), -4px -4px 10px rgba(255,252,240,0.88), inset 1px 1px 2px rgba(255,255,255,0.72)',
};

const NEU_WELL_WINNER_STYLE: React.CSSProperties = {
  backgroundColor: '#efd58e',
  backgroundImage: 'linear-gradient(145deg, #e5c673 0%, #fff1c2 100%)',
  border: '1px solid rgba(180,83,9,0.28)',
  boxShadow: 'inset 3px 3px 6px rgba(162,112,26,0.38), inset -3px -3px 6px rgba(255,252,235,0.85)',
};

const NEU_AVATAR_RING_SM_STYLE: React.CSSProperties = {
  backgroundColor: '#e8e0d2',
  padding: '2px',
  boxShadow: `3px 3px 6px ${NEU_DARK}, -2px -2px 6px ${NEU_LIGHT}`,
};

const NEU_SHORTS_MAT_STYLE: React.CSSProperties = {
  backgroundColor: SHORTS_BOTTOM_BG,
  backgroundImage:
    'radial-gradient(ellipse 90% 80% at 50% 42%, rgba(255,255,255,0.10) 0%, rgba(0,0,0,0) 58%, rgba(0,70,12,0.18) 100%)',
  borderTop: '1px solid rgba(255,255,255,0.28)',
  boxShadow: 'inset 0 8px 18px rgba(0,75,12,0.16), 0 -6px 18px rgba(142,126,104,0.38)',
};

export const VideoComposition: React.FC<VideoCompositionProps> = ({
  muteAudio,
  volume,
  messages = PRESET_TOPICS[0].messages,
  cameraEnabled = true,
  orientation = 'landscape',
}) => {
  const isVertical = orientation === 'vertical';
  const frame = useCurrentFrame();
  const { fps, durationInFrames: totalCompFrames } = useVideoConfig();
  const currentSec = frame / fps;

  const safeMessages = useMemo(
    () => (Array.isArray(messages) ? messages.filter((m) => m && m.sender !== 'System') : []),
    [messages]
  );

  const messageTimings = useMemo(() => computeMessageTimings(safeMessages), [safeMessages]);
  const showStructure = useMemo(() => getShowStructure(safeMessages), [safeMessages]);

  const effectiveVolume = muteAudio ? 0 : Math.min(1, Math.max(0, volume));

  const showAudioEvents = useMemo(
    () =>
      buildShowAudioEvents(safeMessages, messageTimings, fps, totalCompFrames, effectiveVolume),
    [safeMessages, messageTimings, fps, totalCompFrames, effectiveVolume]
  );

  const isIntroActive = showStructure.isThrillerShow && currentSec < showStructure.introDurationSec;
  const lastFinishReading =
    messageTimings.length > 0 ? messageTimings[messageTimings.length - 1].finishReading : 0;
  const isOutroActive = showStructure.isThrillerShow && lastFinishReading > 0 && currentSec >= lastFinishReading;

  // Active 5-second post-image countdown window
  let activeCountdown: { remainingFloat: number; totalSec: number } | null = null;
  for (let i = 0; i < safeMessages.length; i++) {
    const t = messageTimings[i];
    if (t.countdownEnd !== undefined && currentSec >= t.finishSending && currentSec < t.countdownEnd) {
      activeCountdown = {
        remainingFloat: Math.max(0, t.countdownEnd - currentSec),
        totalSec: Math.max(1, t.countdownEnd - t.finishSending),
      };
      break;
    }
  }

  // Active dramatic Verdict Slam Card (shows right as verdict message delivers)
  let activeBanner: {
    title: string;
    subtitle?: string;
    tone: 'passed' | 'elim' | 'trap' | 'twist' | 'winner';
    ais?: AiContestant[];
    elapsedFrames: number;
    durationFrames: number;
  } | null = null;
  for (let i = 0; i < safeMessages.length; i++) {
    const msg = safeMessages[i];
    if (!msg.bannerTitle || !msg.bannerTone) continue;
    const hitFrame = Math.round(messageTimings[i].finishSending * fps);
    const durFrames = Math.round((msg.bannerTone === 'winner' ? 3.2 : 2.15) * fps);
    if (frame >= hitFrame && frame < hitFrame + durFrames) {
      activeBanner = {
        title: msg.bannerTitle,
        subtitle: msg.bannerSubtitle,
        tone: msg.bannerTone,
        ais: msg.bannerAis,
        elapsedFrames: frame - hitFrame,
        durationFrames: durFrames,
      };
      break;
    }
  }

  // Subtle deterministic decaying micro-shake on dramatic hits
  let shakeX = 0;
  let shakeY = 0;
  for (let i = 0; i < safeMessages.length; i++) {
    if (!safeMessages[i].shake) continue;
    const hitSec = messageTimings[i].finishSending;
    const elapsed = currentSec - hitSec;
    if (elapsed >= 0 && elapsed < 0.42) {
      const decay = 1 - elapsed / 0.42;
      const amp = 5.5 * decay * decay;
      shakeX += Math.sin(frame * 2.3) * amp;
      shakeY += Math.cos(frame * 2.9) * amp * 0.6;
    }
  }

  let activeIndex = -1;
  for (let i = 0; i < safeMessages.length; i++) {
    if (currentSec >= messageTimings[i].startTyping) {
      activeIndex = i;
    }
  }

  const activeMsg = activeIndex >= 0 ? safeMessages[activeIndex] : null;
  const activeTiming = activeIndex >= 0 ? messageTimings[activeIndex] : null;

  const isActiveMoiz = activeMsg?.sender === 'Moiz';
  const typingDeadline = activeTiming
    ? isActiveMoiz
      ? activeTiming.finishSending
      : activeTiming.finishTyping
    : -1;
  const isTypingPhase = Boolean(activeMsg && activeTiming && currentSec < typingDeadline);

  const isMoizTypingNow = isTypingPhase && isActiveMoiz;
  const isAiTypingNow = isTypingPhase && !isActiveMoiz;
  const typingSender = isAiTypingNow && activeMsg ? activeMsg.sender : null;
  const typingConfig = typingSender ? AI_CONFIG[typingSender] : null;

  const visibleEntries = useMemo(() => {
    const list: Array<{ msg: ChatMessage; idx: number }> = [];
    for (let i = 0; i < safeMessages.length; i++) {
      if (i < activeIndex) {
        list.push({ msg: safeMessages[i], idx: i });
      } else if (i === activeIndex && activeTiming && currentSec >= activeTiming.finishSending) {
        list.push({ msg: safeMessages[i], idx: i });
      }
    }
    const maxBubbles = isVertical ? MAX_RENDERED_BUBBLES_VERTICAL : MAX_RENDERED_BUBBLES_LANDSCAPE;
    return list.length > maxBubbles ? list.slice(-maxBubbles) : list;
  }, [safeMessages, activeIndex, activeTiming, currentSec, isVertical]);

  const headerSubtitle = useMemo(() => {
    const seen = new Set<string>();
    const names: string[] = [];
    for (const m of safeMessages) {
      if (m.sender !== 'Moiz' && m.sender !== 'System' && !seen.has(m.sender)) {
        seen.add(m.sender);
        names.push(m.sender);
      }
    }
    return names.length > 0
      ? `${names.join(', ')}, You (Moiz)`
      : 'ChatGPT, Claude, Gemini, DeepSeek, You (Moiz)';
  }, [safeMessages]);

  const hasPuzzleData = useMemo(
    () =>
      safeMessages.some(
        (m) => Boolean(m.image) || Boolean(m.puzzleEquation) || Boolean(m.puzzlePrompt)
      ),
    [safeMessages]
  );

  const hasQuizData = useMemo(
    () =>
      !hasPuzzleData &&
      safeMessages.some(
        (m) =>
          Boolean(m.roundLabel) ||
          Boolean(m.eliminateAi) ||
          Boolean(m.eliminateAis?.length) ||
          Boolean(m.awardPoints?.length) ||
          Boolean(m.isFinaleWinners?.length)
      ),
    [safeMessages, hasPuzzleData]
  );

  const scoreboardState = useMemo(() => {
    const scores: Record<AiContestant, number> = {
      ChatGPT: 0,
      Claude: 0,
      Gemini: 0,
      DeepSeek: 0,
      Grok: 0,
      'Meta AI': 0,
      Copilot: 0,
      Perplexity: 0,
    };
    const eliminated = new Set<AiContestant>();
    const eliminatedAtFrame: Partial<Record<AiContestant, number>> = {};
    let roundLabel = 'READY';
    let roundSublabel = '8 AIs · 10 Rounds';
    let winners: AiContestant[] = [];
    let activeImage: string | undefined;
    let activeEquation: string | undefined;
    let activePrompt: string | undefined;
    let activeCountdownSec: number | undefined;
    let puzzleStartSec: number | undefined;
    let revealText: string | undefined;
    let revealTone: ChatMessage['revealTone'] | undefined;
    let revealAtFrame = 0;

    for (let i = 0; i < safeMessages.length; i++) {
      const msg = safeMessages[i];
      const sendSec = messageTimings[i].finishSending;
      if (currentSec < sendSec) break;
      const sendFrame = Math.round(sendSec * fps);

      if (msg.roundLabel) roundLabel = msg.roundLabel;
      if (msg.roundSublabel) roundSublabel = msg.roundSublabel;

      if (msg.image || msg.puzzleEquation) {
        activeImage = msg.image;
        activeEquation = msg.puzzleEquation;
        activePrompt = msg.puzzlePrompt || 'Move 1 stick to fix it';
        activeCountdownSec = msg.countdownSec;
        puzzleStartSec = sendSec;
        revealText = undefined;
        revealTone = undefined;
      } else if (msg.puzzlePrompt) {
        activePrompt = msg.puzzlePrompt;
      }

      if (msg.revealText) {
        revealText = msg.revealText;
        revealTone = msg.revealTone || 'correct';
        revealAtFrame = sendFrame;
        activeCountdownSec = undefined;
      }

      if (msg.awardPoints) {
        for (const ai of msg.awardPoints) {
          scores[ai] = (scores[ai] ?? 0) + 1;
        }
      }
      if (msg.eliminateAi) {
        eliminated.add(msg.eliminateAi);
        if (eliminatedAtFrame[msg.eliminateAi] === undefined) {
          eliminatedAtFrame[msg.eliminateAi] = sendFrame;
        }
      }
      if (msg.eliminateAis) {
        for (const ai of msg.eliminateAis) {
          eliminated.add(ai);
          if (eliminatedAtFrame[ai] === undefined) {
            eliminatedAtFrame[ai] = sendFrame;
          }
        }
      }
      if (msg.isFinaleWinners) winners = msg.isFinaleWinners;
    }

    const aliveCount = QUIZ_SCOREBOARD_AIS.length - eliminated.size;
    let remainingCountdown: number | null = null;
    if (activeCountdownSec && puzzleStartSec !== undefined && !revealText) {
      const elapsed = Math.max(0, currentSec - puzzleStartSec);
      remainingCountdown = Math.max(0, Math.ceil(activeCountdownSec - elapsed));
    }

    return {
      scores,
      eliminated,
      eliminatedAtFrame,
      roundLabel,
      roundSublabel,
      winners,
      aliveCount,
      activeImage,
      activeEquation,
      activePrompt,
      remainingCountdown,
      revealText,
      revealTone,
      revealAtFrame,
    };
  }, [safeMessages, messageTimings, currentSec, fps]);

  let currentTypedText = '';
  let typedGraphemeCount = 0;
  let isActivelyKeying = false;
  if (isMoizTypingNow && activeMsg && activeTiming) {
    const graphemes = splitGraphemes(activeMsg.text);
    const moizElapsed = currentSec - activeTiming.startTyping;
    const typingDurationReal = Math.max(0.01, activeTiming.finishTyping - activeTiming.startTyping);
    const moizProgress = Math.min(1, Math.max(0, moizElapsed / typingDurationReal));
    typedGraphemeCount = Math.floor(moizProgress * graphemes.length);
    currentTypedText = graphemes.slice(0, typedGraphemeCount).join('');
    isActivelyKeying = currentSec < activeTiming.finishTyping;
  }

  // Deterministic frame-synced cursor blink (solid while typing, blinks during send pause)
  const cursorOpacity = isActivelyKeying ? 1 : Math.floor(frame / 14) % 2 === 0 ? 1 : 0;

  // Deterministic frame-synced spring for AI typing indicator & send button
  const typingStartFrame = activeTiming ? Math.round(activeTiming.startTyping * fps) : 0;
  const typingIndicatorSpring = isAiTypingNow
    ? spring({
        frame: Math.max(0, frame - typingStartFrame),
        fps,
        config: { damping: 16, stiffness: 160 },
      })
    : 0;
  const sendButtonSpring = isMoizTypingNow
    ? spring({
        frame: Math.max(0, frame - typingStartFrame),
        fps,
        config: { damping: 14, stiffness: 180 },
      })
    : 0;

  const deliverDurationFrames = Math.ceil(OLIVIA_DELIVER_DURATION_SEC * fps);

  const bgmSegments = useMemo(() => {
    const segments: Array<{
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
      // Start opening BGM from frame 0, cut to silence at typing start for suspense, and switch mid-video BGM right on delivery
      const cutFrame =
        (i === 0 && cue !== 'none') || (cue === 'none' && !isScratchCut)
          ? Math.round(messageTimings[i].startTyping * fps)
          : Math.round(messageTimings[i].finishSending * fps);

      if (current && cutFrame > current.from) {
        segments.push({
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

    if (current && totalCompFrames > current.from) {
      segments.push({
        asset: current.asset,
        from: current.from,
        durationInFrames: totalCompFrames - current.from,
      });
    }
    return segments;
  }, [safeMessages, messageTimings, fps, totalCompFrames]);

  const cameraKeyframes = useMemo(
    () => (cameraEnabled ? buildCameraTimeline(safeMessages, messageTimings, fps, orientation) : []),
    [cameraEnabled, safeMessages, messageTimings, fps, orientation]
  );

  const camera = useMemo(
    () =>
      cameraEnabled
        ? evaluateCamera(cameraKeyframes, frame, orientation)
        : { s: 1, tx: 0, ty: 0, mode: 'full' as const, focusMsgIndex: null, dimFactor: 0 },
    [cameraEnabled, cameraKeyframes, frame, orientation]
  );

  const isShaking = Math.abs(shakeX) > 0.05 || Math.abs(shakeY) > 0.05;
  const effectiveScale = isShaking ? Math.max(camera.s, 1.018) : camera.s;
  const hasTransform =
    (cameraEnabled && (camera.s !== 1 || camera.tx !== 0 || camera.ty !== 0)) || isShaking;
  const cameraTransform = hasTransform
    ? `translate3d(${(camera.tx + shakeX).toFixed(2)}px, ${(camera.ty + shakeY).toFixed(2)}px, 0) scale(${effectiveScale.toFixed(4)})`
    : 'none';

  const whooshDurationFrames = Math.ceil(0.4 * fps);

  return (
    <AbsoluteFill
      className="bg-[#e3d9ca] text-[#111b21] select-none overflow-hidden flex flex-col"
      style={{ fontFamily: TEXT_WITH_EMOJI_FONT }}
    >
      {/* Subtle whoosh SFX synced to each camera zoom transition */}
      {effectiveVolume > 0 &&
        cameraEnabled &&
        cameraKeyframes.map((kf, idx) => {
          if (kf.whooshVolume <= 0) return null;
          return (
            <Sequence
              key={`audio-whoosh-${kf.frame}-${idx}`}
              from={kf.frame}
              durationInFrames={whooshDurationFrames}
            >
              <Audio
                src={staticFile(ZOOM_WHOOSH_SFX)}
                volume={effectiveVolume * kf.whooshVolume}
              />
            </Sequence>
          );
        })}

      {/* Background Music (BGM) segments triggered by message bgm cues */}
      {effectiveVolume > 0 &&
        bgmSegments.map((seg, idx) => {
          const fadeInFrames = Math.min(Math.round(fps * 0.4), Math.floor(seg.durationInFrames / 3));
          const fadeOutFrames = seg.sharpOut
            ? Math.min(3, Math.floor(seg.durationInFrames / 4))
            : fadeInFrames;
          return (
            <Sequence
              key={`audio-bgm-${seg.asset.id}-${seg.from}-${idx}`}
              from={seg.from}
              durationInFrames={seg.durationInFrames}
            >
              <Audio
                src={staticFile(seg.asset.file)}
                loop
                volume={(localFrame) => {
                  const base = effectiveVolume * seg.asset.defaultVolume;
                  if (fadeInFrames > 0 && localFrame < fadeInFrames) {
                    return base * (localFrame / fadeInFrames);
                  }
                  const remaining = seg.durationInFrames - localFrame;
                  if (fadeOutFrames > 0 && remaining < fadeOutFrames) {
                    return base * Math.max(0, remaining / fadeOutFrames);
                  }
                  return base;
                }}
              />
            </Sequence>
          );
        })}

      {/* Audio SFX: Digital typing + Olivia notification for Moiz, plus optional per-message SFX */}
      {effectiveVolume > 0 &&
        safeMessages.map((msg, idx) => {
          const timing = messageTimings[idx];
          const deliverFrame = Math.round(timing.finishSending * fps);
          const customSfx = getSoundById(msg.sfx);
          const isMoizSender = msg.sender === 'Moiz';
          const hasCustomSfx = Boolean(
            customSfx &&
              customSfx.category !== 'bgm' &&
              !(isMoizSender && customSfx.id === 'olivia_notify')
          );

          if (!isMoizSender && !hasCustomSfx) return null;

          const startFrame = Math.round(timing.startTyping * fps);
          const typingFrames = Math.max(
            1,
            Math.round((timing.finishTyping - timing.startTyping) * fps)
          );

          return (
            <React.Fragment key={`audio-msg-${msg.id || idx}`}>
              {isMoizSender && (
                <>
                  <Sequence from={startFrame} durationInFrames={typingFrames}>
                    <Audio
                      src={staticFile(TYPING_SFX)}
                      volume={effectiveVolume * 0.75}
                      loop
                    />
                  </Sequence>
                  <Sequence from={deliverFrame} durationInFrames={deliverDurationFrames}>
                    <Audio
                      src={staticFile(MOIZ_DELIVER_SFX)}
                      volume={effectiveVolume * 0.9}
                    />
                  </Sequence>
                </>
              )}
              {hasCustomSfx && customSfx && (
                <Sequence
                  from={deliverFrame}
                  durationInFrames={Math.max(1, Math.ceil((customSfx.durationSec + 0.1) * fps))}
                >
                  <Audio
                    src={staticFile(customSfx.file)}
                    volume={effectiveVolume * customSfx.defaultVolume}
                  />
                </Sequence>
              )}
            </React.Fragment>
          );
        })}

      {/* Thriller Intro, Rewind Montage, 8-AI Logo Pops, 5s Countdown & Verdict Slam SFX */}
      {effectiveVolume > 0 &&
        showAudioEvents.map((ev) => (
          <Sequence
            key={`show-audio-${ev.id}`}
            from={ev.startFrame}
            durationInFrames={ev.durationFrames}
          >
            <Audio
              src={staticFile(ev.file)}
              loop={ev.loop}
              volume={(localFrame) => {
                let gain = ev.volume;
                if (ev.fadeInFrames && localFrame < ev.fadeInFrames) {
                  gain *= Math.max(0, localFrame / ev.fadeInFrames);
                }
                if (ev.fadeOutFrames) {
                  const remaining = ev.durationFrames - localFrame;
                  if (remaining < ev.fadeOutFrames) {
                    gain *= Math.max(0, remaining / ev.fadeOutFrames);
                  }
                }
                return gain;
              }}
            />
          </Sequence>
        ))}

      {/* Full-stage Intro & Outro overlays in Landscape (rendered inside top 768px WhatsApp zone in Vertical below) */}
      {!isVertical && isIntroActive && (
        <ThrillerIntroOverlay
          currentSec={currentSec}
          frame={frame}
          fps={fps}
          isVertical={false}
          canvasStyle={NEU_CANVAS_STYLE}
          aiList={QUIZ_SCOREBOARD_AIS}
          aiConfig={AI_CONFIG}
        />
      )}
      {!isVertical && isOutroActive && (
        <ThrillerOutroOverlay
          elapsedFrames={Math.max(0, frame - Math.round(lastFinishReading * fps))}
          fps={fps}
          isVertical={false}
          canvasStyle={NEU_CANVAS_STYLE}
        />
      )}

      {/* Stationary Full-Width WhatsApp Header (never zooms or gets cut off in Landscape or Vertical) */}
      <div
        className={`${isVertical ? 'h-[72px] px-5' : 'h-16 px-6'} w-full flex items-center justify-between shrink-0 z-30 relative`}
        style={NEU_HEADER_STYLE}
      >
        <div className="flex items-center gap-3.5 min-w-0">
          <div className="relative shrink-0">
            <div
              className={`${isVertical ? 'w-12 h-12' : 'w-11 h-11'} rounded-full shrink-0 relative`}
              style={NEU_AVATAR_RING_STYLE}
            >
              <div className="w-full h-full rounded-full overflow-hidden relative bg-[#e8e0d2]">
                <Img
                  src={staticFile(GROUP_AVATAR)}
                  alt="AI Backbenchers Group"
                  className="w-full h-full object-cover block"
                />
              </div>
            </div>
            <div
              className="absolute bottom-0 right-0 w-3.5 h-3.5 rounded-full"
              style={NEU_ONLINE_DOT_STYLE}
            />
          </div>
          <div className="min-w-0">
            <div className={`font-extrabold text-[#111b21] ${isVertical ? 'text-xl' : 'text-base'} leading-tight flex items-center gap-1.5 tracking-[-0.01em]`}>
              AI Backbenchers
            </div>
            <div className={`${isVertical ? 'text-sm max-w-[390px] h-5' : 'text-xs max-w-[680px] h-4'} text-[#54656f] truncate mt-0.5 flex items-center font-medium`}>
              {typingSender ? (
                <span className="text-[#00a884] font-semibold inline-flex items-center gap-1">
                  {typingSender} is{' '}
                  <span className="inline-flex">
                    {TYPING_TEXT_CHARS.map((char, i) => {
                      const bounceY = -Math.max(0, Math.sin(frame * 0.25 - i * 0.55)) * 3.5;
                      return (
                        <span
                          key={i}
                          className="inline-block"
                          style={{ transform: `translateY(${bounceY.toFixed(2)}px)` }}
                        >
                          {char}
                        </span>
                      );
                    })}
                  </span>
                </span>
              ) : (
                <span className="truncate">{headerSubtitle}</span>
              )}
            </div>
          </div>
        </div>

        {/* WhatsApp Header Icons in soft warm neumorphic pucks */}
        <div className="flex items-center gap-3 text-[#46565f] shrink-0">
          <div className="h-9 px-2.5 rounded-full flex items-center gap-1" style={NEU_ICON_PUCK_STYLE}>
            <svg viewBox="0 0 24 24" width="18" height="18" stroke="currentColor" strokeWidth="2" fill="none" strokeLinecap="round" strokeLinejoin="round">
              <rect x="2" y="6" width="14" height="12" rx="2" ry="2" />
              <path d="M22 8l-6 4 6 4V8z" />
            </svg>
            <svg viewBox="0 0 24 24" width="9" height="9" stroke="currentColor" strokeWidth="2.5" fill="none" strokeLinecap="round" strokeLinejoin="round">
              <polyline points="6 9 12 15 18 9" />
            </svg>
          </div>
          <div className="w-9 h-9 rounded-full flex items-center justify-center" style={NEU_ICON_PUCK_STYLE}>
            <svg viewBox="0 0 24 24" width="17" height="17" stroke="currentColor" strokeWidth="2" fill="none" strokeLinecap="round" strokeLinejoin="round">
              <circle cx="11" cy="11" r="8" />
              <line x1="21" y1="21" x2="16.65" y2="16.65" />
            </svg>
          </div>
          <div className="w-9 h-9 rounded-full flex items-center justify-center" style={NEU_ICON_PUCK_STYLE}>
            <svg viewBox="0 0 24 24" width="17" height="17" stroke="currentColor" strokeWidth="2" fill="none" strokeLinecap="round" strokeLinejoin="round">
              <circle cx="12" cy="12" r="1" />
              <circle cx="12" cy="5" r="1" />
              <circle cx="12" cy="19" r="1" />
            </svg>
          </div>
        </div>
      </div>

      {/* Main Body below the fixed Header:
          - Landscape (1280x656): Left 70% (896px) zoomable chat+typing | Right 30% (384px) stationary scoreboard
          - Vertical (720x696): 100% zoomable chat+typing (above 512px Shorts logo panel) */}
      <div className={isVertical ? 'relative w-full h-[696px] shrink-0 overflow-hidden' : 'relative w-full flex-1 min-h-0 flex flex-row overflow-hidden'}>
      <div
        className={
          isVertical
            ? 'relative w-full h-full overflow-hidden'
            : 'relative w-[896px] h-full shrink-0 overflow-hidden'
        }
      >
      {/* Camera-transformed Chat Messages + Typing Input stage */}
      <AbsoluteFill
        className="bg-[#e3d9ca] text-[#111b21] flex flex-col overflow-hidden"
        style={{
          transformOrigin: '0 0',
          transform: cameraTransform,
          willChange: cameraEnabled ? 'transform' : undefined,
        }}
      >

      {/* Chat Messages Area */}
      <div
        className={`flex-1 min-h-0 overflow-hidden px-6 pt-5 ${isVertical ? 'pb-5' : 'pb-4'} flex flex-col justify-end relative`}
        style={NEU_CANVAS_STYLE}
      >
        <div className="space-y-4 flex flex-col justify-end w-full z-10 shrink-0">
          {visibleEntries.map(({ msg, idx }) => {
            const isMoizMsg = msg.sender === 'Moiz';
            const config = AI_CONFIG[msg.sender] || { logo: '', color: '#059669' };
            const timing = messageTimings[idx];

            const sendFrame = Math.round(timing.finishSending * fps);
            const framesSinceSend = frame - sendFrame;

            const entrance = spring({
              frame: Math.max(0, framesSinceSend),
              fps,
              config: { damping: 14, stiffness: 120 },
            });

            const baseOpacity = Math.min(1, Math.max(0, entrance));
            // Subtle focus dimming on older/non-focused bubbles when zoomed into a reply or punchline
            const isFocused = camera.focusMsgIndex === idx;
            const focusDim =
              cameraEnabled && camera.focusMsgIndex !== null && !isFocused
                ? 1 - camera.dimFactor * 0.48
                : 1;
            const opacity = baseOpacity * focusDim;
            const translateY = (1 - entrance) * 15;
            const scale = 0.95 + entrance * 0.05;

            // Moiz's double ticks start muted slate on delivery and turn WhatsApp blue once read by the AIs
            const nextTiming = messageTimings[idx + 1];
            const readAtSec =
              nextTiming && safeMessages[idx + 1]?.sender !== 'Moiz'
                ? Math.min(timing.finishSending + 1.0, nextTiming.startTyping)
                : timing.finishSending + 1.0;
            const isReadByAIs = currentSec >= readAtSec;

            const isLongMoiz = isMoizMsg && splitGraphemes(msg.text).length > 58;
            const showHighlightRings =
              cameraEnabled && isMoizMsg && Boolean(msg.highlight) && framesSinceSend >= 0 && framesSinceSend < fps * 1.45;
            const ringFade = showHighlightRings
              ? Math.min(1, framesSinceSend / 4) * Math.max(0, 1 - Math.max(0, framesSinceSend - fps * 1.0) / (fps * 0.45))
              : 0;

            return (
              <div
                key={`${msg.id || 'msg'}-${idx}`}
                className={`flex items-start gap-3 relative shrink-0 ${
                  isMoizMsg
                    ? `ml-auto flex-row-reverse ${isVertical ? 'max-w-[86%]' : 'max-w-[92%]'}`
                    : isVertical
                      ? 'max-w-[86%]'
                      : 'max-w-[84%]'
                } ${isFocused ? 'z-20' : 'z-10'}`}
                style={{
                  opacity: Number(opacity.toFixed(4)),
                  transform: `translateY(${translateY.toFixed(2)}px) scale(${scale.toFixed(4)})`,
                  transformOrigin: isMoizMsg ? 'right bottom' : 'left bottom',
                }}
              >
                {!isMoizMsg && config.logo && (
                  <div
                    className={`${isVertical ? 'w-11 h-11' : 'w-10 h-10'} rounded-full shrink-0 z-10 mt-1 relative`}
                    style={NEU_AVATAR_RING_STYLE}
                  >
                    <div
                      className="w-full h-full rounded-full overflow-hidden flex items-center justify-center relative"
                      style={{ backgroundColor: config.bg || '#e8e0d2' }}
                    >
                      <Img
                        src={staticFile(config.logo)}
                        alt={msg.sender}
                        className={`w-full h-full ${config.fit === 'contain' ? 'object-contain' : 'object-cover'} ${config.pad || ''} block`}
                      />
                    </div>
                  </div>
                )}

                <div
                  className={`${
                    msg.image || msg.puzzleEquation
                      ? 'rounded-2xl p-2 w-[460px] max-w-full'
                      : isVertical
                        ? 'rounded-2xl px-5 py-3.5 w-fit max-w-full'
                        : 'rounded-2xl px-4 py-3 w-fit max-w-full'
                  } relative font-bold text-[#111b21] ${
                    isMoizMsg ? 'rounded-tr-sm' : 'rounded-tl-sm'
                  }`}
                  style={{
                    ...(isMoizMsg ? NEU_MOIZ_BUBBLE_STYLE : NEU_AI_BUBBLE_STYLE),
                    ...(ringFade > 0
                      ? {
                          boxShadow: `0 0 0 2px rgba(245, 158, 11, ${(0.92 * ringFade).toFixed(3)}), 0 0 18px rgba(245, 158, 11, ${(0.42 * ringFade).toFixed(3)}), ${
                            isMoizMsg
                              ? NEU_MOIZ_BUBBLE_STYLE.boxShadow
                              : NEU_AI_BUBBLE_STYLE.boxShadow
                          }`,
                        }
                      : {}),
                  }}
                >
                  {ringFade > 0 &&
                    [0, 1, 2].map((ringIdx) => {
                      const localT = Math.min(1, Math.max(0, (framesSinceSend - ringIdx * 4) / (fps * 0.65)));
                      const eased = 1 - Math.pow(1 - localT, 3);
                      const pad = (isVertical ? 5.5 + ringIdx * 4.5 : 5 + ringIdx * 4.5) * eased;
                      const ringAlpha = ringFade * (0.62 - ringIdx * 0.16) * Math.min(1, localT * 3);
                      if (ringAlpha <= 0.01) return null;
                      return (
                        <div
                          key={ringIdx}
                          className="pointer-events-none absolute rounded-[20px] rounded-tr-xs border-[1.5px]"
                          style={{
                            inset: `-${pad.toFixed(2)}px`,
                            borderColor: `rgba(245, 158, 11, ${ringAlpha.toFixed(3)})`,
                          }}
                        />
                      );
                    })}
                  {!isMoizMsg && (
                    <div className={msg.image || msg.puzzleEquation ? 'mb-1 px-1.5 pt-0.5' : 'mb-1'}>
                      <span
                        className={`${isVertical ? 'text-sm' : 'text-xs'} tracking-wide font-bold`}
                        style={{ color: config.color }}
                      >
                        ~ {msg.sender}
                      </span>
                    </div>
                  )}

                  {(msg.image || msg.puzzleEquation) && (
                    <div className="w-full aspect-[512/198] rounded-xl overflow-hidden bg-black relative mb-2 border border-black/15">
                      {msg.image ? (
                        <Img
                          src={resolveImgSrc(msg.image)}
                          alt={msg.puzzlePrompt || msg.roundSublabel || 'Puzzle'}
                          className="w-full h-full object-contain block"
                        />
                      ) : (
                        <MatchstickEquation equation={msg.puzzleEquation!} />
                      )}
                    </div>
                  )}

                  <p
                    className={`font-bold text-[#111b21] ${
                      msg.image || msg.puzzleEquation ? 'px-1.5 pb-1 ' : ''
                    }${
                      isVertical
                        ? 'text-[19px] leading-snug whitespace-pre-wrap'
                        : `leading-relaxed whitespace-pre-wrap ${isLongMoiz ? 'text-[15px]' : 'text-base'}`
                    }`}
                    style={{ fontFamily: TEXT_WITH_EMOJI_FONT }}
                  >
                    <span>{msg.text}</span>
                    {isMoizMsg && (
                      <span
                        className="inline-flex items-center shrink-0 float-right ml-2.5 mt-1.5"
                        style={{ color: isReadByAIs ? '#0ea5e9' : '#8696a0' }}
                      >
                        <CheckCheck className={isVertical ? 'w-[18px] h-[18px]' : 'w-4 h-4'} />
                      </span>
                    )}
                  </p>
                </div>
              </div>
            );
          })}

          {/* AI Typing indicator */}
          {isAiTypingNow && typingConfig && (
            <div
              className="flex items-center gap-3 shrink-0"
              style={{
                opacity: Math.min(1, Math.max(0, typingIndicatorSpring)),
                transform: `translateY(${((1 - typingIndicatorSpring) * 10).toFixed(2)}px)`,
              }}
            >
              {typingConfig.logo && (
                <div
                  className={`${isVertical ? 'w-11 h-11' : 'w-10 h-10'} rounded-full shrink-0 relative`}
                  style={NEU_AVATAR_RING_STYLE}
                >
                  <div
                    className="w-full h-full rounded-full overflow-hidden flex items-center justify-center relative"
                    style={{ backgroundColor: typingConfig.bg || '#e8e0d2' }}
                  >
                    <Img
                      src={staticFile(typingConfig.logo)}
                      alt={typingSender ?? 'AI'}
                      className={`w-full h-full ${typingConfig.fit === 'contain' ? 'object-contain' : 'object-cover'} ${typingConfig.pad || ''} block`}
                    />
                  </div>
                </div>
              )}
              <div
                className={`${isVertical ? 'rounded-2xl px-5 py-3 text-sm' : 'rounded-2xl px-4 py-2.5 text-xs'} flex items-center gap-2`}
                style={NEU_AI_BUBBLE_STYLE}
              >
                <span className="font-bold" style={{ color: typingConfig.color }}>
                  {typingSender}
                </span>
                <span className="text-[#00a884] font-semibold inline-flex items-center">
                  {TYPING_TEXT_CHARS.map((char, i) => {
                    const bounceY = -Math.max(0, Math.sin(frame * 0.25 - i * 0.55)) * 3.5;
                    return (
                      <span
                        key={i}
                        className="inline-block"
                        style={{ transform: `translateY(${bounceY.toFixed(2)}px)` }}
                      >
                        {char}
                      </span>
                    );
                  })}
                </span>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* WhatsApp Input Bar — recessed neumorphic cavity (expands cleanly when attaching a photo like real WhatsApp) */}
      {(() => {
        const typingHasImage = Boolean(
          isMoizTypingNow && activeMsg && (activeMsg.image || activeMsg.puzzleEquation)
        );
        return (
          <div
            className={`${
              typingHasImage ? 'min-h-[168px] pb-6 pt-3' : 'h-24 pb-8 pt-2'
            } px-6 flex items-end justify-center shrink-0 z-10 relative`}
            style={NEU_INPUT_TRAY_STYLE}
          >
            <div
              className={`w-full ${
                typingHasImage ? 'rounded-3xl p-3 flex flex-col gap-2.5' : 'rounded-full px-5 py-3 flex items-center gap-4'
              }`}
              style={NEU_INPUT_WELL_STYLE}
            >
              {typingHasImage && activeMsg && (
                <div className="flex items-center gap-3 px-1">
                  <div className="w-[154px] h-[60px] rounded-xl overflow-hidden bg-black shrink-0 border border-white/25 shadow-md">
                    {activeMsg.image ? (
                      <Img
                        src={resolveImgSrc(activeMsg.image)}
                        alt="Attached puzzle"
                        className="w-full h-full object-contain block"
                      />
                    ) : (
                      <MatchstickEquation equation={activeMsg.puzzleEquation!} />
                    )}
                  </div>
                  <div className="min-w-0 flex flex-col gap-0.5">
                    <span className="text-[11px] font-extrabold tracking-[0.06em] text-[#00a884] uppercase">
                      {activeMsg.roundLabel || 'PHOTO ATTACHED'}
                    </span>
                    <span className="text-sm font-bold text-[#111b21] truncate">
                      {activeMsg.puzzlePrompt || activeMsg.roundSublabel || 'Image ready to send'}
                    </span>
                  </div>
                </div>
              )}

              <div className={`w-full flex items-center gap-4 ${typingHasImage ? 'px-2 pb-0.5' : ''}`}>
                <svg className="text-[#54656f] shrink-0" viewBox="0 0 24 24" width={isVertical ? '24' : '22'} height={isVertical ? '24' : '22'} stroke="currentColor" strokeWidth="2" fill="none" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M21.44 11.05l-9.19 9.19a6 6 0 0 1-8.49-8.49l9.19-9.19a4 4 0 0 1 5.66 5.66l-9.2 9.19a2 2 0 0 1-2.83-2.83l8.49-8.48" />
                </svg>
                <svg className="text-[#54656f] shrink-0" viewBox="0 0 24 24" width={isVertical ? '24' : '22'} height={isVertical ? '24' : '22'} stroke="currentColor" strokeWidth="2" fill="none" strokeLinecap="round" strokeLinejoin="round">
                  <circle cx="12" cy="12" r="10" />
                  <path d="M8 14s1.5 2 4 2 4-2 4-2" />
                  <line x1="9" y1="9" x2="9.01" y2="9" />
                  <line x1="15" y1="9" x2="15.01" y2="9" />
                </svg>

                <div
                  className={`flex-1 min-w-0 ${isVertical ? 'text-[19px]' : 'text-base'} font-bold text-[#111b21] select-none overflow-hidden flex items-center ${
                    typedGraphemeCount > (isVertical ? 36 : 58) ? 'justify-end' : 'justify-start'
                  }`}
                >
                  {isMoizTypingNow ? (
                    <span
                      className="text-[#111b21] inline-flex items-center whitespace-nowrap"
                      style={{ fontFamily: TEXT_WITH_EMOJI_FONT }}
                    >
                      <span>{currentTypedText}</span>
                      <span
                        className="inline-block w-[2px] h-6 bg-[#00a884] ml-1 shrink-0"
                        style={{ opacity: cursorOpacity }}
                      />
                    </span>
                  ) : (
                    <span className={`text-[#7a868d] font-normal ${isVertical ? 'text-base' : 'text-sm'}`}>
                      Type a message
                    </span>
                  )}
                </div>

                {isMoizTypingNow ? (
                  <div
                    className={`${isVertical ? 'w-11 h-11' : 'w-9 h-9'} rounded-full flex items-center justify-center text-white shrink-0 relative`}
                    style={{
                      ...NEU_SEND_ORB_STYLE,
                      transform: `scale(${(0.5 + sendButtonSpring * 0.5).toFixed(4)})`,
                      opacity: Math.min(1, Math.max(0, sendButtonSpring)),
                    }}
                  >
                    <svg viewBox="0 0 24 24" width="17" height="17" stroke="currentColor" strokeWidth="2.5" fill="none" strokeLinecap="round" strokeLinejoin="round">
                      <line x1="22" y1="2" x2="11" y2="13" />
                      <polygon points="22 2 15 22 11 13 2 9 22 2" />
                    </svg>
                  </div>
                ) : (
                  <svg className="text-[#54656f] shrink-0" viewBox="0 0 24 24" width="22" height="22" stroke="currentColor" strokeWidth="2" fill="none" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M12 1a3 3 0 0 0-3 3v8a3 3 0 0 0 6 0V4a3 3 0 0 0-3-3z" />
                    <path d="M19 10v1a7 7 0 0 1-14 0v-1" />
                    <line x1="12" y1="19" x2="12" y2="23" />
                    <line x1="8" y1="23" x2="16" y2="23" />
                  </svg>
                )}
              </div>
            </div>
          </div>
        );
      })()}
      </AbsoluteFill>

      {/* Live 5-Second Post-Image Countdown Ring & Danger Vignette */}
      {activeCountdown && !isIntroActive && !isOutroActive && (
        <CountdownRingOverlay
          remainingFloat={activeCountdown.remainingFloat}
          totalSec={activeCountdown.totalSec}
          frame={frame}
          fps={fps}
          isVertical={isVertical}
        />
      )}

      {/* Dramatic Verdict Slam Card over dimmed chat viewport */}
      {activeBanner && !isIntroActive && !isOutroActive && (
        <VerdictSlamCard
          title={activeBanner.title}
          subtitle={activeBanner.subtitle}
          tone={activeBanner.tone}
          ais={activeBanner.ais}
          aiConfig={AI_CONFIG}
          elapsedFrames={activeBanner.elapsedFrames}
          durationFrames={activeBanner.durationFrames}
          fps={fps}
          isVertical={isVertical}
        />
      )}
      </div>

      {/* Right 30% (384px) dedicated Neumorphic PUZZLE Scoreboard:
          - Top: Header + REAL remaining count (e.g. 8 LEFT -> 3 LEFT)
          - Middle (~60%): Active Round Prompt + Puzzle Image + Answer/Trap Reveal
          - Bottom (~30%): 4x2 Grid of 8 AI logos with animated red cross on elimination */}
      {!isVertical && hasPuzzleData && (() => {
        const {
          eliminated,
          eliminatedAtFrame,
          roundLabel,
          roundSublabel,
          winners,
          aliveCount,
          activeImage,
          activeEquation,
          activePrompt,
          remainingCountdown,
          revealText,
          revealTone,
          revealAtFrame,
        } = scoreboardState;
        const isFinale = winners.length > 0;
        const hasActivePuzzle = Boolean(activeImage || activeEquation);
        const revealSpring = revealText
          ? spring({
              frame: Math.max(0, frame - revealAtFrame),
              fps,
              config: { damping: 14, stiffness: 160 },
            })
          : 0;

        const revealStyle: React.CSSProperties =
          revealTone === 'winner'
            ? {
                backgroundImage: 'linear-gradient(145deg, #fbbf24 0%, #d97706 100%)',
                color: '#1c1917',
              }
            : revealTone === 'trap'
              ? {
                  backgroundImage: 'linear-gradient(145deg, #ea580c 0%, #c2410c 100%)',
                  color: '#fff7ed',
                }
              : revealTone === 'twist'
                ? {
                    backgroundImage: 'linear-gradient(145deg, #dc2626 0%, #991b1b 100%)',
                    color: '#fef2f2',
                  }
                : {
                    backgroundImage: 'linear-gradient(145deg, #10b981 0%, #047857 100%)',
                    color: '#ecfdf5',
                  };

        return (
          <div
            className="relative w-[384px] h-full shrink-0 p-3.5 flex flex-col gap-2.5 z-20 overflow-hidden"
            style={NEU_SCOREBOARD_PANEL_STYLE}
          >
            {/* Top Header Strip with Real Remaining Count */}
            <div
              className="h-[60px] rounded-2xl px-3.5 flex items-center justify-between gap-2 shrink-0"
              style={isFinale ? NEU_CARD_WINNER_STYLE : NEU_CARD_RAISED_STYLE}
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <div
                  className={`w-9 h-9 rounded-full flex items-center justify-center shrink-0 ${
                    isFinale ? 'text-[#b45309]' : 'text-[#00a884]'
                  }`}
                  style={isFinale ? NEU_WELL_WINNER_STYLE : NEU_WELL_INSET_STYLE}
                >
                  <Trophy className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <div className="text-[14px] font-extrabold text-[#111b21] tracking-[0.06em] leading-tight">
                    SCOREBOARD
                  </div>
                  <div
                    className={`text-[11px] font-extrabold tracking-[0.06em] mt-0.5 truncate ${
                      isFinale ? 'text-[#b45309]' : 'text-[#00a884]'
                    }`}
                  >
                    {roundLabel}
                  </div>
                </div>
              </div>

              <div
                className="min-w-[82px] h-[42px] px-2.5 rounded-xl shrink-0 flex flex-col items-center justify-center leading-none"
                style={isFinale ? NEU_WELL_WINNER_STYLE : NEU_WELL_INSET_STYLE}
              >
                <span
                  className={`text-[18px] font-extrabold tabular-nums ${
                    isFinale ? 'text-[#92400e]' : 'text-[#111b21]'
                  }`}
                >
                  {isFinale ? '🏆 1' : aliveCount}
                </span>
                <span
                  className={`text-[9px] font-extrabold tracking-[0.12em] uppercase mt-0.5 ${
                    isFinale ? 'text-[#b45309]' : 'text-[#54656f]'
                  }`}
                >
                  {isFinale ? 'WINNER' : 'LEFT'}
                </span>
              </div>
            </div>

            {/* Middle Puzzle Image Showcase (stays visible for the entire round) */}
            <div
              className="flex-1 min-h-0 rounded-2xl p-3 flex flex-col gap-2 overflow-hidden"
              style={isFinale ? NEU_CARD_WINNER_STYLE : NEU_CARD_RAISED_STYLE}
            >
              {/* Prompt Text Above the Puzzle Image */}
              <div className="flex items-center justify-between gap-2 shrink-0 px-0.5">
                <div className="min-w-0">
                  <div
                    className={`text-[14px] font-extrabold leading-tight truncate ${
                      isFinale ? 'text-[#78350f]' : 'text-[#111b21]'
                    }`}
                  >
                    {hasActivePuzzle
                      ? activePrompt || 'Move 1 stick to fix it'
                      : 'Matchstick Challenge'}
                  </div>
                  <div
                    className={`text-[10.5px] font-semibold mt-0.5 truncate ${
                      isFinale ? 'text-[#92400e]' : 'text-[#667781]'
                    }`}
                  >
                    {hasActivePuzzle ? roundSublabel : '8 AIs · 10 Puzzles · 1 Wrong = OUT'}
                  </div>
                </div>

                {remainingCountdown !== null && (
                  <div
                    className={`h-8 px-2.5 rounded-lg shrink-0 flex items-center gap-1 tabular-nums font-extrabold text-[13px] ${
                      remainingCountdown <= 5 ? 'text-[#b91c1c]' : 'text-[#00a884]'
                    }`}
                    style={NEU_WELL_INSET_STYLE}
                  >
                    <Clock className="w-3.5 h-3.5" />
                    <span>{remainingCountdown}s</span>
                  </div>
                )}
              </div>

              {/* Active Round Image Area */}
              <div className="flex-1 min-h-0 w-full rounded-xl overflow-hidden bg-black relative flex items-center justify-center border border-black/15 shadow-inner">
                {activeImage ? (
                  <Img
                    src={resolveImgSrc(activeImage)}
                    alt={activePrompt || roundSublabel}
                    className="w-full h-full object-contain block p-1"
                  />
                ) : activeEquation ? (
                  <div className="w-full h-full p-1 flex items-center justify-center">
                    <MatchstickEquation equation={activeEquation} />
                  </div>
                ) : (
                  <div className="w-full h-full flex flex-col items-center justify-center text-center px-5 gap-2">
                    <div className="text-[11px] font-extrabold tracking-[0.16em] text-[#00d494] uppercase">
                      8 AIs vs 10 Puzzles
                    </div>
                    <div className="text-[22px] font-extrabold text-white leading-tight">
                      MOVE 1 STICK
                    </div>
                    <div className="text-[12px] font-semibold text-neutral-300">
                      One wrong answer &amp; you&apos;re OUT!
                    </div>
                  </div>
                )}
              </div>

              {/* Reveal / Verdict Strip */}
              {revealText ? (
                <div
                  className="shrink-0 rounded-xl px-3 py-2 flex items-center justify-center gap-1.5 text-center font-extrabold text-[11.5px] tracking-[0.06em] uppercase shadow-sm"
                  style={{
                    ...revealStyle,
                    opacity: Math.min(1, Math.max(0.2, revealSpring)),
                    transform: `translateY(${((1 - revealSpring) * 6).toFixed(2)}px)`,
                  }}
                >
                  {revealTone === 'winner' ? (
                    <>
                      <Trophy className="w-3.5 h-3.5 shrink-0" />
                      <span>{revealText}</span>
                    </>
                  ) : revealTone === 'trap' ? (
                    <span>⚠ {revealText}</span>
                  ) : revealTone === 'correct' ? (
                    <span>✓ {revealText}</span>
                  ) : (
                    <span>{revealText}</span>
                  )}
                </div>
              ) : (
                <div
                  className="shrink-0 rounded-xl px-3 py-1.5 text-center font-bold text-[10.5px] tracking-[0.08em] uppercase text-[#667781]"
                  style={NEU_WELL_INSET_STYLE}
                >
                  {hasActivePuzzle ? 'Active Puzzle • Waiting for Answers' : 'Get Ready...'}
                </div>
              )}
            </div>

            {/* Bottom 30% (~192px): 4×2 AI Logo Grid with Red Cross Eliminations */}
            <div className="h-[192px] shrink-0 grid grid-cols-4 grid-rows-2 gap-2">
              {QUIZ_SCOREBOARD_AIS.map((aiName) => {
                const cfg = AI_CONFIG[aiName];
                const isOut = eliminated.has(aiName);
                const isWinner = winners.includes(aiName);
                const outFrame = eliminatedAtFrame[aiName] ?? 0;
                const crossSpring = isOut
                  ? spring({
                      frame: Math.max(0, frame - outFrame),
                      fps,
                      config: { damping: 12, stiffness: 200 },
                    })
                  : 0;

                return (
                  <div
                    key={aiName}
                    className="rounded-2xl p-1.5 flex flex-col items-center justify-center gap-1 relative overflow-hidden"
                    style={
                      isWinner
                        ? NEU_CARD_WINNER_STYLE
                        : isOut
                          ? NEU_CARD_ELIMINATED_STYLE
                          : NEU_CARD_RAISED_STYLE
                    }
                  >
                    <div className="relative w-12 h-12 shrink-0">
                      <div
                        className={`w-full h-full rounded-full ${isOut ? 'grayscale opacity-45' : ''}`}
                        style={NEU_AVATAR_RING_SM_STYLE}
                      >
                        <div
                          className="w-full h-full rounded-full overflow-hidden flex items-center justify-center"
                          style={{ backgroundColor: cfg.bg || '#e8e0d2' }}
                        >
                          <Img
                            src={staticFile(cfg.logo)}
                            alt={aiName}
                            className={`w-full h-full ${cfg.fit === 'contain' ? 'object-contain' : 'object-cover'} ${cfg.pad || ''} block`}
                          />
                        </div>
                      </div>

                      {/* Bold Red Cross Stamp on Elimination */}
                      {isOut && (
                        <svg
                          viewBox="0 0 48 48"
                          className="absolute inset-0 w-full h-full pointer-events-none"
                          style={{
                            transform: `scale(${(0.55 + crossSpring * 0.45).toFixed(3)})`,
                            opacity: Math.min(1, Math.max(0, crossSpring)),
                            filter: 'drop-shadow(0 2px 3px rgba(127, 29, 29, 0.55))',
                          }}
                        >
                          <line x1="9" y1="9" x2="39" y2="39" stroke="#ffffff" strokeWidth="9" strokeLinecap="round" opacity="0.82" />
                          <line x1="39" y1="9" x2="9" y2="39" stroke="#ffffff" strokeWidth="9" strokeLinecap="round" opacity="0.82" />
                          <line x1="9" y1="9" x2="39" y2="39" stroke="#dc2626" strokeWidth="5.8" strokeLinecap="round" />
                          <line x1="39" y1="9" x2="9" y2="39" stroke="#dc2626" strokeWidth="5.8" strokeLinecap="round" />
                        </svg>
                      )}

                      {isWinner && (
                        <div
                          className="absolute -top-1.5 -right-2 w-5 h-5 rounded-full bg-amber-500 text-stone-950 flex items-center justify-center shadow"
                          aria-label="Champion"
                        >
                          <Trophy className="w-3 h-3" />
                        </div>
                      )}
                    </div>

                    <span
                      className={`text-[10px] font-extrabold leading-none truncate max-w-full ${
                        isOut
                          ? 'line-through text-[#8c7f6c]'
                          : isWinner
                            ? 'text-[#78350f]'
                            : 'text-[#111b21]'
                      }`}
                    >
                      {aiName}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        );
      })()}

      {/* Right 30% (384px) dedicated Neumorphic Scoreboard area inside the body below the fixed WhatsApp header */}
      {!isVertical && hasQuizData && (() => {
        const { scores, eliminated, roundLabel, roundSublabel, winners, aliveCount } = scoreboardState;
        const isFinale = winners.length > 0;
        const [subMain, subHint] = roundSublabel.includes(' · ')
          ? roundSublabel.split(' · ')
          : [roundSublabel, ''];

        return (
          <div
            className="relative w-[384px] h-full shrink-0 p-4 flex flex-col gap-2.5 z-20 overflow-hidden"
            style={NEU_SCOREBOARD_PANEL_STYLE}
          >
            {/* Scoreboard Header Card */}
            <div
              className="h-[54px] rounded-2xl px-3.5 flex items-center justify-between gap-2 shrink-0"
              style={isFinale ? NEU_CARD_WINNER_STYLE : NEU_CARD_RAISED_STYLE}
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <div
                  className={`w-9 h-9 rounded-full flex items-center justify-center shrink-0 ${
                    isFinale ? 'text-[#b45309]' : 'text-[#00a884]'
                  }`}
                  style={isFinale ? NEU_WELL_WINNER_STYLE : NEU_WELL_INSET_STYLE}
                >
                  <Trophy className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <div className="text-[14px] font-extrabold text-[#111b21] tracking-[0.06em] leading-tight">
                    SCOREBOARD
                  </div>
                  <div
                    className={`text-[10.5px] font-bold tracking-[0.06em] mt-0.5 truncate ${
                      isFinale ? 'text-[#b45309]' : 'text-[#00a884]'
                    }`}
                  >
                    {roundLabel}
                  </div>
                </div>
              </div>
              <div
                className="px-2.5 h-7 rounded-lg flex items-center justify-center shrink-0"
                style={isFinale ? NEU_WELL_WINNER_STYLE : NEU_WELL_INSET_STYLE}
              >
                <span
                  className={`text-[11px] font-extrabold tabular-nums ${
                    isFinale ? 'text-[#92400e]' : 'text-[#54656f]'
                  }`}
                >
                  {isFinale ? '🏆 2' : `${aliveCount}/8`}
                </span>
              </div>
            </div>

            {/* 8 Live AI Contestant Rows */}
            <div className="flex flex-col gap-[7px] shrink-0">
              {QUIZ_SCOREBOARD_AIS.map((aiName) => {
                const cfg = AI_CONFIG[aiName];
                const isOut = eliminated.has(aiName);
                const isWinner = winners.includes(aiName);
                const score = scores[aiName] ?? 0;

                return (
                  <div
                    key={aiName}
                    className={`h-[48px] rounded-xl px-3 flex items-center justify-between gap-2 transition-opacity ${
                      isOut ? 'opacity-70' : ''
                    }`}
                    style={
                      isWinner
                        ? NEU_CARD_WINNER_STYLE
                        : isOut
                          ? NEU_CARD_ELIMINATED_STYLE
                          : NEU_CARD_RAISED_STYLE
                    }
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div
                        className={`w-8 h-8 rounded-full shrink-0 relative ${
                          isOut ? 'grayscale opacity-65' : ''
                        }`}
                        style={NEU_AVATAR_RING_SM_STYLE}
                      >
                        <div
                          className="w-full h-full rounded-full overflow-hidden flex items-center justify-center"
                          style={{ backgroundColor: cfg.bg || '#e8e0d2' }}
                        >
                          <Img
                            src={staticFile(cfg.logo)}
                            alt={aiName}
                            className={`w-full h-full ${cfg.fit === 'contain' ? 'object-contain' : 'object-cover'} ${cfg.pad || ''} block`}
                          />
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5 min-w-0">
                        <span
                          className={`font-bold text-[13.5px] truncate ${
                            isOut
                              ? 'line-through text-[#786b59]'
                              : isWinner
                                ? 'text-[#78350f] font-extrabold'
                                : 'text-[#111b21]'
                          }`}
                        >
                          {aiName}
                        </span>
                        {isOut && (
                          <span className="text-[9.5px] font-extrabold tracking-[0.08em] text-[#b91c1c] shrink-0">
                            OUT
                          </span>
                        )}
                        {isWinner && (
                          <span className="text-[13px] shrink-0" aria-label="Winner">
                            🏆
                          </span>
                        )}
                      </div>
                    </div>

                    <div
                      className="w-[46px] h-[32px] rounded-lg shrink-0 flex items-center justify-center"
                      style={isWinner ? NEU_WELL_WINNER_STYLE : NEU_WELL_INSET_STYLE}
                    >
                      <span
                        className={`font-extrabold text-[15px] tabular-nums ${
                          isWinner
                            ? 'text-[#92400e]'
                            : isOut
                              ? 'text-[#8b7e6b]'
                              : 'text-[#111b21]'
                        }`}
                      >
                        {score}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Bottom Live Round / Winner Showcase */}
            <div
              className="flex-1 min-h-0 rounded-2xl px-4 py-3 flex flex-col items-center justify-center text-center gap-1"
              style={isFinale ? NEU_CARD_WINNER_STYLE : NEU_WELL_INSET_STYLE}
            >
              {isFinale ? (
                <>
                  <div className="text-[11px] font-extrabold tracking-[0.14em] text-[#b45309] uppercase">
                    CHAMPIONS 🏆
                  </div>
                  <div className="text-[18px] font-extrabold text-[#78350f] tracking-wide leading-tight">
                    GEMINI &amp; COPILOT
                  </div>
                  <div className="text-[11px] font-bold text-[#92400e]">
                    10 / 10 Perfect Score
                  </div>
                </>
              ) : (
                <>
                  <div className="text-[10.5px] font-extrabold tracking-[0.14em] text-[#00a884] uppercase">
                    {roundLabel}
                  </div>
                  <div className="text-[17px] font-extrabold text-[#111b21] leading-tight truncate max-w-full">
                    {subMain}
                  </div>
                  {subHint && (
                    <div className="text-[11.5px] font-semibold text-[#6f6250]">
                      {subHint}
                    </div>
                  )}
                </>
              )}
            </div>
          </div>
        );
      })()}

      {!isVertical && !hasQuizData && !hasPuzzleData && (
        <div
          className="relative w-[384px] h-full shrink-0 p-5 flex flex-col gap-3.5 z-20 overflow-hidden"
          style={NEU_SCOREBOARD_PANEL_STYLE}
        >
          {/* Scoreboard Header Card */}
          <div className="rounded-2xl px-4 py-3 flex items-center gap-3 shrink-0" style={NEU_CARD_RAISED_STYLE}>
            <div
              className="w-10 h-10 rounded-full flex items-center justify-center shrink-0 text-[#00a884]"
              style={NEU_WELL_INSET_STYLE}
            >
              <Trophy className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="text-[15px] font-extrabold text-[#111b21] tracking-[0.06em] leading-tight">
                SCOREBOARD
              </div>
              <div className="text-xs font-medium text-[#667781] mt-0.5">
                AI Backbenchers
              </div>
            </div>
          </div>

          {/* 4 Reserved AI Participant Score Slots */}
          <div className="flex flex-col gap-3 shrink-0">
            {SCOREBOARD_AIS.map((aiName) => {
              const cfg = AI_CONFIG[aiName];
              return (
                <div
                  key={aiName}
                  className="rounded-2xl px-3.5 py-2.5 flex items-center justify-between gap-3"
                  style={NEU_CARD_RAISED_STYLE}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div
                      className="w-10 h-10 rounded-full shrink-0 relative"
                      style={NEU_AVATAR_RING_STYLE}
                    >
                      <div
                        className="w-full h-full rounded-full overflow-hidden flex items-center justify-center"
                        style={{ backgroundColor: cfg.bg || '#e8e0d2' }}
                      >
                        <Img
                          src={staticFile(cfg.logo)}
                          alt={aiName}
                          className={`w-full h-full ${cfg.fit === 'contain' ? 'object-contain' : 'object-cover'} ${cfg.pad || ''} block`}
                        />
                      </div>
                    </div>
                    <span className="font-bold text-[15px] text-[#111b21] truncate">
                      {aiName}
                    </span>
                  </div>
                  <div
                    className="w-[64px] h-[40px] rounded-xl shrink-0 flex items-center justify-center"
                    style={NEU_WELL_INSET_STYLE}
                  >
                    <span className="text-[#786b59] font-bold text-lg tabular-nums">
                      —
                    </span>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Reserved Bottom Score Summary Cavity */}
          <div
            className="flex-1 min-h-0 rounded-2xl p-4 flex flex-col items-center justify-center text-center gap-1.5"
            style={NEU_WELL_INSET_STYLE}
          >
            <span className="text-sm font-bold text-[#5e5242] tracking-wide">
              Score Area
            </span>
            <span className="text-xs font-medium text-[#7b6e5c] max-w-[200px] leading-relaxed">
              Reserved for scores &amp; winner highlights
            </span>
          </div>
        </div>
      )}
      </div>

      {/* Vertical 9:16 Intro & Outro overlays fit cleanly in the top 768px WhatsApp zone above the green logo mat */}
      {isVertical && isIntroActive && (
        <div className="absolute top-0 left-0 w-full h-[768px] z-50 overflow-hidden">
          <ThrillerIntroOverlay
            currentSec={currentSec}
            frame={frame}
            fps={fps}
            isVertical
            canvasStyle={NEU_CANVAS_STYLE}
            aiList={QUIZ_SCOREBOARD_AIS}
            aiConfig={AI_CONFIG}
          />
        </div>
      )}
      {isVertical && isOutroActive && (
        <div className="absolute top-0 left-0 w-full h-[768px] z-50 overflow-hidden">
          <ThrillerOutroOverlay
            elapsedFrames={Math.max(0, frame - Math.round(lastFinishReading * fps))}
            fps={fps}
            isVertical
            canvasStyle={NEU_CANVAS_STYLE}
          />
        </div>
      )}

      {/* Bottom 40% (512px) branded logo panel in vertical 9:16 (keeps chat above Shorts UI overlays) */}
      {isVertical && (
        <div
          className="relative w-full h-[512px] shrink-0 overflow-hidden flex items-center justify-center"
          style={NEU_SHORTS_MAT_STYLE}
        >
          <Img
            src={staticFile(SHORTS_BOTTOM_LOGO)}
            alt="AI+ Hindi"
            className="w-[410px] h-[410px] object-contain block -mt-4 rounded-3xl"
            style={{
              boxShadow:
                '12px 12px 26px rgba(0,95,15,0.34), -10px -10px 24px rgba(102,255,124,0.28)',
            }}
          />
        </div>
      )}
    </AbsoluteFill>
  );
};

export type AiContestant =
  | 'ChatGPT'
  | 'Claude'
  | 'Gemini'
  | 'DeepSeek'
  | 'Grok'
  | 'Meta AI'
  | 'Copilot'
  | 'Perplexity';

export interface ChatMessage {
  id: string;
  sender: 'Moiz' | AiContestant | 'System';
  avatarBg: string;
  avatarText: string;
  text: string;
  time: string;
  sfx?: string;
  bgm?: string;
  highlight?: boolean;
  image?: string;
  puzzleEquation?: string;
  puzzlePrompt?: string;
  countdownSec?: number;
  revealText?: string;
  revealTone?: 'correct' | 'trap' | 'twist' | 'winner';
  roundLabel?: string;
  roundSublabel?: string;
  eliminateAi?: AiContestant;
  eliminateAis?: AiContestant[];
  awardPoints?: AiContestant[];
  isFinaleWinners?: AiContestant[];
  bannerTitle?: string;
  bannerSubtitle?: string;
  bannerTone?: 'passed' | 'elim' | 'trap' | 'twist' | 'winner';
  bannerAis?: AiContestant[];
  shake?: boolean;
}

export interface PresetTopic {
  id: string;
  title: string;
  description: string;
  messages: ChatMessage[];
}

export const PRESET_TOPICS: PresetTopic[] = [
  {
    id: 'hmm-emergency',
    title: 'The "Hmm" Emergency',
    description: 'Moiz panics after getting a one-word "Hmm" reply and asks the AI backbenchers for help.',
    messages: [
      {
        id: 'sys-1',
        sender: 'System',
        avatarBg: 'bg-zinc-700',
        avatarText: '🔒',
        text: 'Group settings updated: "Admin only. Humans are strictly not allowed."',
        time: '12:00 AM',
      },
      {
        id: 'm-1',
        sender: 'Moiz',
        avatarBg: 'bg-emerald-600',
        avatarText: '👤',
        text: 'GUYS EMERGENCY!! Maine 4 line ka message bheja aur usne sirf "Hmm" likh diya 😭',
        time: '11:42 PM',
        highlight: true,
        sfx: 'emergency_alarm',
        bgm: 'sneaky_snitch',
      },
      {
        id: 'm-2',
        sender: 'ChatGPT',
        avatarBg: 'bg-emerald-600',
        avatarText: '🟢',
        text: 'Based on my analysis, "Hmm" indicates a 94.2% chance you are cooked. Send a voice note.',
        time: '11:42 PM',
      },
      {
        id: 'm-3',
        sender: 'Claude',
        avatarBg: 'bg-amber-600',
        avatarText: '🟠',
        text: 'Hold on, let us be empathetic here. Maybe she is just busy—or maybe she is deleting your number.',
        time: '11:43 PM',
        sfx: 'sad_trombone',
      },
      {
        id: 'm-4',
        sender: 'Gemini',
        avatarBg: 'bg-purple-600',
        avatarText: '🟣',
        text: 'Reply with "K" to assert dominance. Works 0% of the time, every time.',
        time: '11:43 PM',
        sfx: 'vine_boom',
      },
      {
        id: 'm-5',
        sender: 'DeepSeek',
        avatarBg: 'bg-blue-600',
        avatarText: '🔵',
        text: 'Thinking... (18s)\nConclusion: Brother-zone incoming in 3... 2... 1...',
        time: '11:44 PM',
        shake: true,
        sfx: 'dun_dun_dun',
      },
      {
        id: 'm-6',
        sender: 'Moiz',
        avatarBg: 'bg-emerald-600',
        avatarText: '👤',
        text: 'Wait... usne likha: "Thanks bhai, you are really sweet" 💀',
        time: '11:44 PM',
        highlight: true,
        shake: true,
        sfx: 'epic_boom',
      },
      {
        id: 'm-7',
        sender: 'ChatGPT',
        avatarBg: 'bg-emerald-600',
        avatarText: '🟢',
        text: 'Congratulations! You have unlocked: Brother-Zoned in 4K Ultra HD.',
        time: '11:45 PM',
        sfx: 'cheer_applause',
      },
    ],
  },
  {
    id: 'matchstick-showdown',
    title: '8 AIs vs Matchstick Puzzle',
    description: 'Elimination challenge with live scoreboard, countdown ring, and verdict slams.',
    messages: [
      {
        id: 'sys-2',
        sender: 'System',
        avatarBg: 'bg-zinc-700',
        avatarText: '🔒',
        text: 'Elimination Challenge initialized: 1 Wrong Answer = OUT.',
        time: '9:00 PM',
      },
      {
        id: 'p-1',
        sender: 'Moiz',
        avatarBg: 'bg-emerald-600',
        avatarText: '👤',
        text: 'ROUND 1: Move just ONE matchstick to fix this equation!',
        time: '9:01 PM',
        puzzleEquation: '6 + 4 = 4',
        puzzlePrompt: 'Move 1 stick to fix it',
        roundLabel: 'ROUND 1',
        roundSublabel: '8 AIs Left · 1 Wrong = OUT',
        countdownSec: 5,
        highlight: true,
      },
      {
        id: 'p-2',
        sender: 'ChatGPT',
        avatarBg: 'bg-emerald-600',
        avatarText: '🟢',
        text: 'Move one stick from 6 to make 0: 0 + 4 = 4.',
        time: '9:01 PM',
        awardPoints: ['ChatGPT'],
      },
      {
        id: 'p-3',
        sender: 'Grok',
        avatarBg: 'bg-zinc-900',
        avatarText: '⚫',
        text: 'Easy, just erase the 6 and call it a day.',
        time: '9:01 PM',
        eliminateAi: 'Grok',
        bannerTitle: 'ELIMINATED',
        bannerSubtitle: 'Grok got eliminated in Round 1',
        bannerTone: 'elim',
        bannerAis: ['Grok'],
        shake: true,
        revealText: '0 + 4 = 4 (or 8 - 4 = 4)',
        revealTone: 'correct',
      },
      {
        id: 'p-4',
        sender: 'Gemini',
        avatarBg: 'bg-purple-600',
        avatarText: '🟣',
        text: '8 - 4 = 4 works too! Still standing.',
        time: '9:02 PM',
        awardPoints: ['Gemini'],
      },
    ],
  },
];

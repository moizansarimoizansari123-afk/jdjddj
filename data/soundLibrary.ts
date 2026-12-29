export type SoundCategory = 'shock' | 'comedy' | 'chat' | 'bgm';

export interface SoundAsset {
  id: string;
  name: string;
  category: SoundCategory;
  /** Path relative to public/ (used with Remotion staticFile and preview Audio). */
  file: string;
  durationSec: number;
  defaultVolume: number;
  hint: string;
  loop?: boolean;
  source: 'Mixkit' | 'Kevin MacLeod (CC BY 4.0)' | 'Custom';
}

export const SOUND_LIBRARY: SoundAsset[] = [
  // Shock, Roast & Dramatic SFX (Mixkit Free License)
  { id: 'vine_boom', name: 'Vine Boom', category: 'shock', file: 'assets/sfx/vine_boom.mp3', durationSec: 3.5, defaultVolume: 0.82, hint: 'Roast, shock, "Hmm" ya "Bhai"', source: 'Mixkit' },
  { id: 'bass_boom', name: 'Bass Boom (Short)', category: 'shock', file: 'assets/sfx/bass_boom.mp3', durationSec: 1.15, defaultVolume: 0.85, hint: 'Quick punchy roast hit', source: 'Mixkit' },
  { id: 'epic_boom', name: 'Epic Trailer Boom', category: 'shock', file: 'assets/sfx/epic_boom.mp3', durationSec: 4.0, defaultVolume: 0.85, hint: 'Massive shock / brother-zoned', source: 'Mixkit' },
  { id: 'dun_dun_dun', name: 'Dun Dun Dun', category: 'shock', file: 'assets/sfx/dun_dun_dun.mp3', durationSec: 4.0, defaultVolume: 0.8, hint: 'Plot twist / dramatic sting', source: 'Mixkit' },
  { id: 'suspense_bass', name: 'Suspense Bass', category: 'shock', file: 'assets/sfx/suspense_bass.mp3', durationSec: 4.0, defaultVolume: 0.8, hint: 'Tension / "To be continued" vibe', source: 'Mixkit' },
  { id: 'suspense_swell', name: 'Suspense Swell', category: 'shock', file: 'assets/sfx/suspense_swell.mp3', durationSec: 4.5, defaultVolume: 0.8, hint: 'Big reveal build-up', source: 'Mixkit' },
  { id: 'reverse_boom', name: 'Reverse Boom', category: 'shock', file: 'assets/sfx/reverse_boom.mp3', durationSec: 3.5, defaultVolume: 0.85, hint: 'Whoosh into shock impact', source: 'Mixkit' },
  { id: 'record_scratch', name: 'Record Scratch', category: 'shock', file: 'assets/sfx/record_scratch.mp3', durationSec: 1.15, defaultVolume: 0.85, hint: 'Freeze frame / "Wait a minute!"', source: 'Mixkit' },
  { id: 'vinyl_stop', name: 'Vinyl Stop', category: 'shock', file: 'assets/sfx/vinyl_stop.mp3', durationSec: 2.0, defaultVolume: 0.85, hint: 'Achanak music / mood stop', source: 'Mixkit' },
  { id: 'emergency_alarm', name: 'Emergency Alarm', category: 'shock', file: 'assets/sfx/emergency_alarm.mp3', durationSec: 3.5, defaultVolume: 0.85, hint: '"GUYS EMERGENCY!" alert', source: 'Mixkit' },
  { id: 'alert_ping', name: 'Alert (!)', category: 'shock', file: 'assets/sfx/alert_ping.mp3', durationSec: 1.75, defaultVolume: 0.85, hint: '"Wait... woh typing kar rahi hai!"', source: 'Mixkit' },
  { id: 'police_siren', name: 'Police Siren', category: 'shock', file: 'assets/sfx/police_siren.mp3', durationSec: 1.93, defaultVolume: 0.65, hint: 'Pakra gaya / raid vibe', source: 'Mixkit' },
  { id: 'door_knock', name: 'Heavy Door Knock', category: 'shock', file: 'assets/sfx/door_knock.mp3', durationSec: 1.18, defaultVolume: 0.9, hint: 'FBI knock / ammi aa gayi', source: 'Mixkit' },
  { id: 'heartbeat', name: 'Heartbeat', category: 'shock', file: 'assets/sfx/heartbeat.mp3', durationSec: 3.5, defaultVolume: 0.85, hint: 'Tension / reply ka intezar', source: 'Mixkit' },
  { id: 'church_bell', name: 'Dramatic Bell', category: 'shock', file: 'assets/sfx/church_bell.mp3', durationSec: 4.5, defaultVolume: 0.75, hint: 'Aashiqi khatam / RIP moment', source: 'Mixkit' },
  { id: 'wrong_buzzer', name: 'Wrong Buzzer', category: 'shock', file: 'assets/sfx/wrong_buzzer.mp3', durationSec: 2.5, defaultVolume: 0.7, hint: 'Galat jawab / fail roast', source: 'Mixkit' },

  // Comedy & Reaction SFX (Mixkit Free License)
  { id: 'sad_trombone', name: 'Sad Trombone', category: 'comedy', file: 'assets/sfx/sad_trombone.mp3', durationSec: 4.0, defaultVolume: 0.8, hint: 'Boo-womp / Claude ya Moiz udaas', source: 'Mixkit' },
  { id: 'fail_tone', name: 'Funny Fail Tone', category: 'comedy', file: 'assets/sfx/fail_tone.mp3', durationSec: 1.57, defaultVolume: 0.8, hint: 'Dumb baat / flop plan', source: 'Mixkit' },
  { id: 'fail_piano', name: 'Fail Piano', category: 'comedy', file: 'assets/sfx/fail_piano.mp3', durationSec: 2.35, defaultVolume: 0.8, hint: 'Overconfident ke baad beizzati', source: 'Mixkit' },
  { id: 'game_over', name: 'Game Over Trombone', category: 'comedy', file: 'assets/sfx/game_over.mp3', durationSec: 4.0, defaultVolume: 0.8, hint: 'Plan ya aashiqi khatam', source: 'Mixkit' },
  { id: 'clown_horn', name: 'Clown Horn', category: 'comedy', file: 'assets/sfx/clown_horn.mp3', durationSec: 2.5, defaultVolume: 0.75, hint: 'Joker jaisi baat par', source: 'Mixkit' },
  { id: 'party_horn', name: 'Party Horn', category: 'comedy', file: 'assets/sfx/party_horn.mp3', durationSec: 2.04, defaultVolume: 0.75, hint: 'Ironic celebration / congrats', source: 'Mixkit' },
  { id: 'sad_horn', name: 'Sad Party Horn', category: 'comedy', file: 'assets/sfx/sad_horn.mp3', durationSec: 1.59, defaultVolume: 0.8, hint: 'Fake sad celebration', source: 'Mixkit' },
  { id: 'war_horn', name: 'Epic Horn', category: 'comedy', file: 'assets/sfx/war_horn.mp3', durationSec: 4.0, defaultVolume: 0.75, hint: 'Loud ironic MLG celebration', source: 'Mixkit' },
  { id: 'bonk', name: 'Bonk', category: 'comedy', file: 'assets/sfx/bonk.mp3', durationSec: 0.44, defaultVolume: 0.9, hint: 'Chup kar / aukaat yaad dilana', source: 'Mixkit' },
  { id: 'boing', name: 'Boing', category: 'comedy', file: 'assets/sfx/boing.mp3', durationSec: 1.28, defaultVolume: 0.8, hint: 'Goofy cartoon bounce', source: 'Mixkit' },
  { id: 'slap', name: 'Slap / Chappal', category: 'comedy', file: 'assets/sfx/slap.mp3', durationSec: 1.5, defaultVolume: 0.82, hint: 'Digital thappad / ammi ki chappal', source: 'Mixkit' },
  { id: 'whistle_fall', name: 'Cartoon Slip / Fall', category: 'comedy', file: 'assets/sfx/whistle_fall.mp3', durationSec: 1.54, defaultVolume: 0.8, hint: 'Phisal gaya / bahana / flop', source: 'Mixkit' },
  { id: 'gasp_surprise', name: 'Surprise Gasp', category: 'comedy', file: 'assets/sfx/gasp_surprise.mp3', durationSec: 1.12, defaultVolume: 0.85, hint: '"Huh?" / hairan reaction', source: 'Mixkit' },
  { id: 'gasp_shock', name: 'Shocked Gasp', category: 'comedy', file: 'assets/sfx/gasp_shock.mp3', durationSec: 1.31, defaultVolume: 0.85, hint: 'Search history / raaz khulna', source: 'Mixkit' },
  { id: 'crowd_laugh', name: 'Crowd Laugh', category: 'comedy', file: 'assets/sfx/crowd_laugh.mp3', durationSec: 4.0, defaultVolume: 0.72, hint: 'Beizzati par sab ka hasna', source: 'Mixkit' },
  { id: 'cheer_applause', name: 'Crowd Cheer', category: 'comedy', file: 'assets/sfx/cheer_applause.mp3', durationSec: 4.5, defaultVolume: 0.62, hint: 'Brother-zoned in 4K celebration', source: 'Mixkit' },
  { id: 'crickets', name: 'Crickets Chirping', category: 'comedy', file: 'assets/sfx/crickets.mp3', durationSec: 4.5, defaultVolume: 0.85, hint: 'Awkward khamoshi / no reply', source: 'Mixkit' },

  // Chat & Tech Micro-Sounds
  { id: 'olivia_notify', name: 'Olivia Notify (Active)', category: 'chat', file: 'assets/moiz_deliver_olivia.mp3', durationSec: 1.1, defaultVolume: 0.9, hint: 'Moiz delivery sound (default on)', source: 'Custom' },
  { id: 'digital_typing', name: 'Digital Typing (Active)', category: 'chat', file: 'media/sfx/digital_typing.mp3', durationSec: 14.8, defaultVolume: 0.75, hint: 'Moiz typing sound (default on)', loop: true, source: 'Custom' },
  { id: 'message_pop', name: 'Message Ping', category: 'chat', file: 'assets/sfx/message_pop.mp3', durationSec: 1.1, defaultVolume: 0.75, hint: 'Incoming chat ping', source: 'Mixkit' },
  { id: 'bubble_pop', name: 'Bubble Pop', category: 'chat', file: 'assets/sfx/bubble_pop.mp3', durationSec: 0.42, defaultVolume: 0.75, hint: 'Quick bubble pop / tick', source: 'Mixkit' },
  { id: 'send_swoosh', name: 'Send Swoosh', category: 'chat', file: 'assets/sfx/send_swoosh.mp3', durationSec: 1.5, defaultVolume: 0.75, hint: 'Fast message swoosh', source: 'Mixkit' },
  { id: 'user_join', name: 'User Join', category: 'chat', file: 'assets/sfx/user_join.mp3', durationSec: 2.0, defaultVolume: 0.75, hint: 'Kisi ki group mein entry', source: 'Mixkit' },
  { id: 'user_leave', name: 'User Leave', category: 'chat', file: 'assets/sfx/user_leave.mp3', durationSec: 1.36, defaultVolume: 0.75, hint: 'Group chhor kar jana', source: 'Mixkit' },
  { id: 'shutdown', name: 'System Shutdown', category: 'chat', file: 'assets/sfx/shutdown.mp3', durationSec: 1.7, defaultVolume: 0.8, hint: 'Dimaag band / phone off', source: 'Mixkit' },
  { id: 'tick_tock', name: 'Clock Tick-Tock', category: 'chat', file: 'assets/sfx/tick_tock.mp3', durationSec: 4.5, defaultVolume: 0.7, hint: 'Waiting / suspense pause', source: 'Mixkit' },
  { id: 'fast_ticking', name: 'Fast Countdown Ticking', category: 'shock', file: 'media/sfx/fast_ticking.wav', durationSec: 6.0, defaultVolume: 0.78, hint: 'Thriller 5-second countdown tick', source: 'Custom' },
  { id: 'riser', name: 'Thriller Riser', category: 'shock', file: 'media/sfx/riser.wav', durationSec: 3.2, defaultVolume: 0.72, hint: 'Tension build-up before reveal', source: 'Custom' },
  { id: 'whoosh_fast', name: 'Fast Rewind Whoosh', category: 'chat', file: 'media/sfx/whoosh_fast.wav', durationSec: 0.53, defaultVolume: 0.75, hint: 'Quick cut / rewind swipe', source: 'Custom' },
  { id: 'whoosh_slow', name: 'Deep Whoosh', category: 'chat', file: 'media/sfx/whoosh_slow.wav', durationSec: 1.53, defaultVolume: 0.7, hint: 'Cinematic transition swoosh', source: 'Custom' },
  { id: 'shutter_1', name: 'Flash Shutter', category: 'chat', file: 'media/sfx/shutter_1.wav', durationSec: 1.56, defaultVolume: 0.58, hint: 'Quick snapshot flash', source: 'Custom' },
  { id: 'slice_ring', name: 'Countdown Zero Sting', category: 'shock', file: 'media/sfx/slice_ring.wav', durationSec: 3.0, defaultVolume: 0.65, hint: 'Dramatic slice/ring reveal hit', source: 'Custom' },
  { id: 'pop_short', name: 'Crisp Logo Pop', category: 'chat', file: 'media/sfx/pop.mp3', durationSec: 0.13, defaultVolume: 0.85, hint: 'Snappy pop for logos / badges', source: 'Custom' },
  { id: 'ring_ping', name: 'Clear Ding', category: 'chat', file: 'media/sfx/ring.mp3', durationSec: 0.62, defaultVolume: 0.62, hint: 'Second tick / subtle chime', source: 'Custom' },

  // Beluga-Style Background Music Loops (Kevin MacLeod — CC BY 4.0)
  { id: 'sneaky_snitch', name: 'Sneaky Snitch', category: 'bgm', file: 'assets/bgm/sneaky_snitch.mp3', durationSec: 120, defaultVolume: 0.18, hint: 'Chori-chupke plan / jasoosi', loop: true, source: 'Kevin MacLeod (CC BY 4.0)' },
  { id: 'scheming_weasel', name: 'Scheming Weasel', category: 'bgm', file: 'assets/bgm/scheming_weasel.mp3', durationSec: 89.1, defaultVolume: 0.36, hint: 'Shararat / roasting', loop: true, source: 'Kevin MacLeod (CC BY 4.0)' },
  { id: 'monkeys_spinning', name: 'Monkeys Spinning Monkeys', category: 'bgm', file: 'assets/bgm/monkeys_spinning.mp3', durationSec: 120, defaultVolume: 0.22, hint: 'Full comedy / pagalpan', loop: true, source: 'Kevin MacLeod (CC BY 4.0)' },
  { id: 'investigations', name: 'Investigations', category: 'bgm', file: 'assets/bgm/investigations.mp3', durationSec: 93.5, defaultVolume: 0.2, hint: 'Suspicious / YouTube history leak', loop: true, source: 'Kevin MacLeod (CC BY 4.0)' },
  { id: 'elevator_wait', name: 'Elevator Wait (Local Forecast)', category: 'bgm', file: 'assets/bgm/elevator_wait.mp3', durationSec: 120, defaultVolume: 0.28, hint: 'Awkward typing / wait vibe', loop: true, source: 'Kevin MacLeod (CC BY 4.0)' },
  { id: 'sad_trio', name: 'Sad Trio', category: 'bgm', file: 'assets/bgm/sad_trio.mp3', durationSec: 120, defaultVolume: 0.85, hint: 'Funny sad / udaasi', loop: true, source: 'Kevin MacLeod (CC BY 4.0)' },
  { id: 'heartbreaking', name: 'Heartbreaking', category: 'bgm', file: 'assets/bgm/heartbreaking.mp3', durationSec: 96, defaultVolume: 0.65, hint: 'Dramatic emotional rona dhona', loop: true, source: 'Kevin MacLeod (CC BY 4.0)' },
  { id: 'fluffing_duck', name: 'Fluffing a Duck', category: 'bgm', file: 'assets/bgm/fluffing_duck.mp3', durationSec: 67.4, defaultVolume: 0.17, hint: 'Goofy silly banter', loop: true, source: 'Kevin MacLeod (CC BY 4.0)' },
  { id: 'run_amok', name: 'Run Amok', category: 'bgm', file: 'assets/bgm/run_amok.mp3', durationSec: 107.1, defaultVolume: 0.15, hint: 'Chaos / panic / delete jaldi!', loop: true, source: 'Kevin MacLeod (CC BY 4.0)' },
  { id: 'carefree', name: 'Carefree', category: 'bgm', file: 'assets/bgm/carefree.mp3', durationSec: 120, defaultVolume: 0.24, hint: 'Casual light chat', loop: true, source: 'Kevin MacLeod (CC BY 4.0)' },
];

export const SOUND_BY_ID: Record<string, SoundAsset> = Object.fromEntries(
  SOUND_LIBRARY.map((item) => [item.id, item])
);

export const SFX_SOUNDS = SOUND_LIBRARY.filter((s) => s.category !== 'bgm');
export const BGM_SOUNDS = SOUND_LIBRARY.filter((s) => s.category === 'bgm');

export function getSoundById(id?: string | null): SoundAsset | undefined {
  if (!id || id === 'none') return undefined;
  return SOUND_BY_ID[id];
}

export function getUsedSoundFiles(
  messages: ReadonlyArray<{ sfx?: string; bgm?: string }>
): string[] {
  const files = new Set<string>();
  for (const msg of messages) {
    const sfx = getSoundById(msg.sfx);
    if (sfx) files.add(sfx.file);
    const bgm = getSoundById(msg.bgm);
    if (bgm) files.add(bgm.file);
  }
  return Array.from(files);
}

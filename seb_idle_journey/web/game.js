/* Seb's Epic Auto Zoomies: a tiny parody idle autobattler starring Seb. Plain JS, no build step. */
'use strict';

// =====================================================================
// Content
// =====================================================================
const STICKERS = {
  hello: 'Hello there', all_ears: 'All ears', neat: 'I just think it’s neat', arf: 'Playful arf',
  blep: 'Cheeky blep', derp: 'Certified goofball', playful_nibble: 'Affectionate nom', uno_reverse: 'Uno reverse',
  hug: 'Big warm hug', head_pat: 'Pat pat', puppy_eyes: 'Please?', shy_fingers: 'Shy little ask',
  flustered: 'Flustered wiggle', arms_crossed: 'Not impressed', doubt: 'Press X to doubt', sparkle: 'Sparkle mode',
  laughing: 'Happy tears', energy_butler: 'Energy butler', ice_cream: 'Treat time', pizza_goblin: 'Pizza goblin',
};

const TAGS = {
  chomp: { name: 'Chomp', icon: '🦷', tiers: [[2, '+20% damage'], [4, '+50% damage'], [6, '+100% damage']] },
  fluff: { name: 'Fluff', icon: '🧸', tiers: [[2, 'Start with 20 shield'], [4, '60 shield, +20% max HP'], [6, '150 shield, +40% max HP']] },
  zoom: { name: 'Zoomies', icon: '⚡', tiers: [[2, '+15% attack speed'], [4, '+40% attack speed'], [6, '+80% attack speed']] },
  snack: { name: 'Snack', icon: '🍕', tiers: [[2, 'Heal 1% max HP/s'], [4, 'Heal 2.5% max HP/s'], [6, 'Heal 4% max HP/s']] },
  squeak: { name: 'Squeak', icon: '🔊', tiers: [[2, 'Stun foe 0.8s every 5s'], [4, 'Stun 1.2s every 4s'], [6, 'Stun 1.5s every 3s, stunned foes take +30%']] },
  sparkle: { name: 'Sparkle', icon: '✨', tiers: [[2, '+10% crit'], [4, '+25% crit, crits +0.5×'], [6, '+40% crit, crits +1×']] },
  slobber: { name: 'Slobber', icon: '💧', tiers: [[2, 'Bites add 1 slobber'], [4, 'Bites add 2, slobber ×2'], [6, 'Bites add 3, slobber ×3.5']] },
};
const SET_BONUS = {
  chomp: [{ dmgPct: 0.2 }, { dmgPct: 0.5 }, { dmgPct: 1 }],
  fluff: [{ startShield: 20 }, { startShield: 60, hpPct: 0.2 }, { startShield: 150, hpPct: 0.4 }],
  zoom: [{ apsPct: 0.15 }, { apsPct: 0.4 }, { apsPct: 0.8 }],
  snack: [{ regenPct: 0.01 }, { regenPct: 0.025 }, { regenPct: 0.04 }],
  squeak: [{ stunEvery: 5, stunDur: 0.8 }, { stunEvery: 4, stunDur: 1.2 }, { stunEvery: 3, stunDur: 1.5, stunVuln: 0.3 }],
  sparkle: [{ crit: 0.1 }, { crit: 0.25, critX: 0.5 }, { crit: 0.4, critX: 1 }],
  slobber: [{ slobberOnHit: 1 }, { slobberOnHit: 2, slobberMult: 2 }, { slobberOnHit: 3, slobberMult: 3.5 }],
};
const REPLACE_KEYS = new Set(['stunEvery', 'stunDur', 'slobberMult']);

const TIERS = {
  common: { name: 'Common', cost: 3, color: '#b8aed0', rank: 1 },
  rare: { name: 'Rare', cost: 5, color: '#4fb3ff', rank: 2 },
  epic: { name: 'Epic', cost: 8, color: '#c77dff', rank: 3 },
  legendary: { name: 'Legendary', cost: 12, color: '#ffc83d', rank: 4 },
};

const LEVEL_MULT = [1, 1.8, 3, 4.6, 6.5];
const MAX_STARS = 5;
const stunScale = (lvl) => 1 + 0.2 * (lvl - 1);

// Item numbers are for ★1 before training; stars multiply them by LEVEL_MULT.
const ITEMS = [
  { id: 'slipper', name: 'Chewed Slipper', emoji: '🥿', tier: 'common', tags: ['chomp'], stats: { dmg: 4 }, text: (m) => `+${r(4 * m)} damage` },
  { id: 'duck', name: 'Squeaky Duck', emoji: '🐤', tier: 'common', tags: ['squeak'], fx: [{ every: 5, kind: 'stun', amt: 0.8 }], text: (m, l) => `Every 5s: stun the foe for ${(0.8 * stunScale(l)).toFixed(1)}s` },
  { id: 'blanket', name: 'Dog Blanket', emoji: '🧶', tier: 'common', tags: ['fluff'], stats: { hp: 30 }, text: (m) => `+${r(30 * m)} max HP` },
  { id: 'ball', name: 'Tennis Ball', emoji: '🎾', tier: 'common', tags: ['zoom'], stats: { aps: 0.15 }, text: (m) => `+${r(15 * m)}% attack speed` },
  { id: 'kibble', name: 'Kibble Bowl', emoji: '🥣', tier: 'common', tags: ['snack'], fx: [{ every: 2, kind: 'heal', amt: 4 }], text: (m) => `Every 2s: heal ${r(4 * m)}` },
  { id: 'collar', name: 'Glitter Collar', emoji: '📿', tier: 'common', tags: ['sparkle'], stats: { crit: 0.08 }, text: (m) => `+${r(8 * m)}% crit chance` },
  { id: 'bandana', name: 'Drool Bandana', emoji: '🧣', tier: 'common', tags: ['slobber'], stats: { slobberOnHit: 1 }, text: (m) => `Bites add ${(1 * m).toFixed(1)} slobber` },
  { id: 'stick', name: 'A Really Good Stick', emoji: '🪵', tier: 'common', tags: ['chomp', 'zoom'], stats: { dmg: 2, aps: 0.06 }, text: (m) => `+${r(2 * m)} damage, +${r(6 * m)}% attack speed` },
  { id: 'bone', name: 'Rubber Bone', emoji: '🦴', tier: 'rare', tags: ['chomp', 'squeak'], stats: { dmg: 4 }, fx: [{ every: 6, kind: 'stun', amt: 0.5 }], text: (m, l) => `+${r(4 * m)} damage. Every 6s: stun for ${(0.5 * stunScale(l)).toFixed(1)}s` },
  { id: 'cushion', name: 'Couch Cushion', emoji: '🛋️', tier: 'rare', tags: ['fluff'], stats: { startShield: 45, armor: 1 }, text: (m) => `Start each fight with ${r(45 * m)} shield. +${r(1 * m)} armor` },
  { id: 'frisbee', name: 'Frisbee', emoji: '🥏', tier: 'rare', tags: ['zoom', 'chomp'], fx: [{ every: 4, kind: 'hit', amt: 18 }], text: (m) => `Every 4s: throw it for ${r(18 * m)} damage` },
  { id: 'pizza', name: 'Leftover Pizza', emoji: '🍕', tier: 'rare', tags: ['snack'], stats: { lowHeal: 50 }, text: (m) => `Once per fight, below 50% HP: heal ${r(50 * m)}` },
  { id: 'laser', name: 'Laser Pointer', emoji: '🔴', tier: 'rare', tags: ['zoom', 'sparkle'], stats: { aps: 0.18, crit: 0.05 }, text: (m) => `+${r(18 * m)}% attack speed, +${r(5 * m)}% crit` },
  { id: 'mud', name: 'Mud Puddle', emoji: '🟤', tier: 'rare', tags: ['slobber', 'fluff'], stats: { armor: 2, slobberOnHit: 1 }, text: (m) => `+${r(2 * m)} armor. Bites add ${(1 * m).toFixed(1)} slobber` },
  { id: 'spikes', name: 'Spiky Collar', emoji: '⛓️', tier: 'rare', tags: ['chomp', 'fluff'], stats: { thorns: 4, hp: 15 }, text: (m) => `When hit, deal ${r(4 * m)} back. +${r(15 * m)} max HP` },
  { id: 'hammer', name: 'Squeaky Hammer', emoji: '🔨', tier: 'rare', tags: ['squeak'], fx: [{ every: 3, kind: 'hit', amt: 12 }, { every: 3, kind: 'stun', amt: 0.3 }], text: (m, l) => `Every 3s: bonk for ${r(12 * m)} damage and stun for ${(0.3 * stunScale(l)).toFixed(1)}s` },
  { id: 'pouch', name: 'Treat Pouch', emoji: '👝', tier: 'rare', tags: ['snack'], stats: { goldPct: 0.15, regen: 1 }, text: (m) => `+${r(15 * m)}% treats from fights. Heal ${r(1 * m)}/s` },
  { id: 'roomba', name: 'Roomba Saddle', emoji: '🤖', tier: 'epic', tags: ['zoom'], stats: { aps: 0.4 }, text: (m) => `+${r(40 * m)}% attack speed` },
  { id: 'cheese', name: 'Whole Cheese Wheel', emoji: '🧀', tier: 'epic', tags: ['snack', 'fluff'], stats: { hp: 50, regen: 3 }, text: (m) => `+${r(50 * m)} max HP. Heal ${r(3 * m)}/s` },
  { id: 'sock', name: 'Sock of Destiny', emoji: '🧦', tier: 'epic', tags: ['sparkle', 'chomp'], stats: { critX: 1, crit: 0.05 }, text: (m) => `Crits deal +${(1 * m).toFixed(1)}× more. +${r(5 * m)}% crit` },
  { id: 'cape', name: 'Bath Towel Cape', emoji: '🦸', tier: 'epic', tags: ['fluff', 'squeak'], stats: { startShield: 60 }, fx: [{ arrive: true, kind: 'stun', amt: 1.2 }], text: (m, l) => `Start with ${r(60 * m)} shield. Each new foe is stunned for ${(1.2 * stunScale(l)).toFixed(1)}s` },
  { id: 'hose', name: 'Garden Hose', emoji: '🚿', tier: 'epic', tags: ['slobber'], fx: [{ every: 3, kind: 'slobber', amt: 4 }], text: (m) => `Every 3s: add ${r(4 * m)} slobber` },
  { id: 'mailbag', name: 'The Mailman’s Bag', emoji: '📬', tier: 'epic', tags: ['chomp'], stats: { dmg: 8, dmgPerChomp: 0.08 }, text: (m) => `+${r(8 * m)} damage. +${r(8 * m)}% damage per Chomp item` },
  { id: 'goldbone', name: 'Golden Bone', emoji: '🏆', tier: 'legendary', tags: ['chomp', 'sparkle'], stats: { dmg: 14, crit: 0.15 }, text: (m) => `+${r(14 * m)} damage, +${r(15 * m)}% crit` },
  { id: 'brain', name: 'Pup AI Brain', emoji: '🧠', tier: 'legendary', tags: ['squeak', 'sparkle'], fx: [{ every: 4, kind: 'stunCrit', amt: 1 }], text: (m, l) => `Every 4s: stun for ${stunScale(l).toFixed(1)}s and the next bite is a crit` },
  { id: 'bellyrub', name: 'Infinite Belly Rub', emoji: '🤲', tier: 'legendary', tags: ['snack', 'fluff'], fx: [{ every: 2, kind: 'healPct', amt: 0.04 }], stats: { hp: 40 }, text: (m) => `Every 2s: heal ${r(4 * m)}% max HP. +${r(40 * m)} max HP` },
  { id: 'crystal', name: 'Zoomies Crystal', emoji: '💎', tier: 'legendary', tags: ['zoom', 'slobber'], stats: { aps: 0.5, slobberOnHit: 2 }, text: (m) => `+${r(50 * m)}% attack speed. Bites add ${r(2 * m)} slobber` },
];
const ITEM = Object.fromEntries(ITEMS.map((i) => [i.id, i]));

const TRAINING = [
  { id: 'bite', name: 'Bite Training', sticker: 'playful_nibble', base: 12, growth: 1.2, desc: 'Every level: ×1.10 damage (items too)', eff: (l) => `×${fmt(Math.pow(1.1, l))} damage` },
  { id: 'fluff', name: 'Fluff Training', sticker: 'hug', base: 12, growth: 1.2, desc: 'Every level: ×1.10 HP, heals and shields', eff: (l) => `×${fmt(Math.pow(1.1, l))} HP` },
  { id: 'speed', name: 'Zoomies Practice', sticker: 'energy_butler', base: 40, growth: 1.32, max: 30, desc: 'Every level: +3% attack speed', eff: (l) => `+${l * 3}% attack speed` },
  { id: 'sense', name: 'Treat Sense', sticker: 'ice_cream', base: 30, growth: 1.3, desc: 'Every level: +10% treats from fights', eff: (l) => `+${l * 10}% treats` },
];
const TRAIN = Object.fromEntries(TRAINING.map((t) => [t.id, t]));
const trainCost = (t, l) => Math.ceil(t.base * Math.pow(t.growth, l));

// Every few wins Seb finds 3 power-ups and you pick one. Each lasts a number of fights and stacks up to 3×.
const POWERUPS = {
  surge: { name: 'Zoomies Surge', icon: '⚡', sticker: 'energy_butler', per: 0.3, text: (v) => `+${pct(v)} attack speed`, apply: (b, v) => { b.aps += v; } },
  chomp: { name: 'Big Chomp', icon: '💪', sticker: 'playful_nibble', per: 0.3, text: (v) => `+${pct(v)} damage`, apply: (b, v) => { b.dmg += v; } },
  fluffy: { name: 'Extra Fluffy', icon: '🧸', sticker: 'hug', per: 0.35, text: (v) => `+${pct(v)} max HP`, apply: (b, v) => { b.hp += v; } },
  lucky: { name: 'Lucky Star', icon: '⭐', sticker: 'sparkle', per: 0.12, text: (v) => `+${pct(v)} crit chance`, apply: (b, v) => { b.crit += v; } },
  rain: { name: 'Treat Rain', icon: '💰', sticker: 'ice_cream', per: 0.6, text: (v) => `+${pct(v)} treats`, apply: (b, v) => { b.gold += v; } },
  nose: { name: 'Loot Nose', icon: '👃', sticker: 'neat', per: 0.5, text: (v) => `+${pct(v)} loot chance`, apply: (b, v) => { b.loot += v; } },
  bubble: { name: 'Bubble Bath', icon: '🫧', sticker: 'hug', per: 0.25, text: (v) => `Start fights with ${pct(v)} HP as shield`, apply: (b, v) => { b.shieldPct += v; } },
  snack: { name: 'Snack Pack', icon: '🍖', sticker: 'pizza_goblin', per: 0.015, text: (v) => `Heal ${(v * 100).toFixed(1)}% max HP/s`, apply: (b, v) => { b.regenPct += v; } },
  squeak: { name: 'Mega Squeak', icon: '📣', sticker: 'arf', per: 0.6, text: (v) => `Every 5s: stun the foe ${v.toFixed(1)}s`, apply: (b, v) => { b.squeak += v; } },
  slobber: { name: 'Slobber Storm', icon: '💦', sticker: 'blep', per: 1.5, text: (v) => `Bites add +${v.toFixed(1)} slobber`, apply: (b, v) => { b.slobber += v; } },
  armor: { name: 'Bone Armor', icon: '🦴', sticker: 'arms_crossed', per: 0.12, text: (v) => `Take ${pct(v)} less damage`, apply: (b, v) => { b.dr += v; } },
  vampire: { name: 'Vampire Nibble', icon: '🧛', sticker: 'playful_nibble', per: 0.08, text: (v) => `Heal ${pct(v)} of bite damage`, apply: (b, v) => { b.lifesteal += v; } },
  prickly: { name: 'Prickly Fur', icon: '🌵', sticker: 'doubt', per: 0.3, text: (v) => `Reflect ${pct(v)} of damage taken`, apply: (b, v) => { b.reflect += v; } },
  crunch: { name: 'Crit Crunch', icon: '💥', sticker: 'sparkle', per: 0.6, text: (v) => `Crits deal +${v.toFixed(1)}× more`, apply: (b, v) => { b.critX += v; } },
  rage: { name: 'Zoomie Rage', icon: '😤', sticker: 'arms_crossed', per: 0.5, text: (v) => `+${pct(v)} damage below 50% HP`, apply: (b, v) => { b.rage += v; } },
  slowmo: { name: 'Slow-mo Stare', icon: '🐢', sticker: 'doubt', per: 0.12, text: (v) => `Foes attack ${pct(v)} slower`, apply: (b, v) => { b.foeSlow += v; } },
  first: { name: 'First Strike', icon: '🏁', sticker: 'arf', per: 3, text: (v) => `Each new foe takes a free ${v.toFixed(0)}× bite`, apply: (b, v) => { b.firstStrike += v; } },
  execute: { name: 'Gotcha!', icon: '🎯', sticker: 'uno_reverse', per: 0.06, text: (v) => `Foes below ${pct(v)} HP get bitten instantly`, apply: (b, v) => { b.execute += v; } },
  double: { name: 'Double Bite', icon: '🐾', sticker: 'blep', per: 0.15, text: (v) => `${pct(Math.min(v, 0.9))} chance to bite twice`, apply: (b, v) => { b.double += v; } },
  nap: { name: 'Power Nap', icon: '💤', sticker: 'hug', per: 0.25, text: (v) => `Once per fight: get back up with ${pct(Math.min(v, 1))} HP`, apply: (b, v) => { b.revive += v; } },
  party: { name: 'Party Hat', icon: '🎉', sticker: 'laughing', per: 0.12, text: (v) => `+${pct(v)} damage, HP and attack speed`, apply: (b, v) => { b.dmg += v; b.hp += v; b.aps += v; } },
  derp: { name: 'Certified Goofball', icon: '🤪', sticker: 'derp', per: 0.25, text: (v) => `Foes miss ${pct(Math.min(v * 0.6, 0.6))} of attacks (they’re laughing)`, apply: (b, v) => { b.dodge += Math.min(v * 0.6, 0.6); } },
};
const POWER_KEYS = Object.keys(POWERUPS);
const POWER_EVERY = 5; // wins between power-up picks
const POWER_FIGHTS = 25; // fights a pick lasts
const POWER_MAX_STACKS = 3;
const powerValue = (p) => POWERUPS[p.kind].per * p.stacks * (p.shiny ? 2 : 1);

const ZONES = [
  { name: 'The Living Room', ground: '#2b2140', sky: ['#2a1f48', '#120d1d'],
    foes: [['Dust Bunny', '🐰', ['fast']], ['Lost Sock', '🧦', []], ['Remote Under the Couch', '📺', ['armor']], ['Crumb Gremlin', '🍪', ['regen']]],
    boss: ['Rogue Roomba, Eater of Cables', '🤖', ['armor', 'enrage']], quip: 'It beeps. It bumps. It must be bitten.' },
  { name: 'The Kitchen', ground: '#3a2a1c', sky: ['#4a2a1a', '#1a0f0a'],
    foes: [['Angry Toaster', '🍞', ['heavy']], ['Feral Onion', '🧅', ['thorns']], ['Rogue Spoon', '🥄', ['fast']], ['Suspicious Fridge Light', '💡', ['regen']]],
    boss: ['The Oven Timer', '⏲️', ['heavy', 'enrage']], quip: 'BEEP. BEEP. BEEP. The oven is done. So are you.' },
  { name: 'The Laundry Abyss', ground: '#1d2b3a', sky: ['#1a2f4a', '#0a121d'],
    foes: [['Sock Mimic', '🧦', ['armor']], ['Lint Elemental', '☁️', ['regen']], ['Hanger Swarm', '🪝', ['fast']], ['Static Cling', '⚡', ['squeaky']]],
    boss: ['Spin Cycle Leviathan', '🌀', ['fast', 'squeaky', 'big']], quip: '1400 RPM of pure menace.' },
  { name: 'The Front Garden', ground: '#1f3a22', sky: ['#24466b', '#0f1d2b'],
    foes: [['Bin Day Raccoon', '🦝', ['fast']], ['Gossiping Pigeon', '🐦', ['fast', 'squeaky']], ['Garden Troll', '🧌', ['armor', 'big']], ['Sneaky Puddle', '💧', ['regen']]],
    boss: ['The Mailman', '📮', ['armor', 'thorns']], quip: 'He brings letters. He rings the doorbell. He must be stopped.' },
  { name: 'The Bathroom', ground: '#20363d', sky: ['#1f4a55', '#0a1a1e'],
    foes: [['Rubber Duck', '🦆', ['squeaky']], ['Shampoo Bottle', '🧴', ['armor']], ['Bath Bomb', '💣', ['explode']], ['Towel Snake', '🐍', ['thorns', 'fast']]],
    boss: ['THE BATH', '🛁', ['armor', 'regen', 'enrage', 'big']], quip: 'Seb’s oldest, wettest nemesis.' },
];
const LOOP_PREFIX = ['', 'Ascended ', 'Mega ', 'Ultra ', 'Cosmic ', 'Legendary ', 'Absurdly Epic '];
const TRAIT_TEXT = {
  fast: 'Fast', armor: 'Armored', regen: 'Regenerates', heavy: 'Hits hard', thorns: 'Thorny', squeaky: 'Stuns Seb',
  enrage: 'Enrages', big: 'Big', explode: 'Explodes',
};
const LEVELS_PER_ZONE = 5;
const FATIGUE_AT = 25;
const STASH_MAX = 30;
const OFFLINE_CAP_H = 8;

const MOODS = {
  bubbly: ['+20% treats', { gold: 0.2 }], happy: ['+20% treats', { gold: 0.2 }],
  content: ['+10% HP', { hp: 0.1 }], grumpy: ['+15% damage', { dmg: 0.15 }],
  sad: ['+20% HP', { hp: 0.2 }], sleepy: ['+50% loot while away', { offlineLoot: 0.5 }], meh: ['no buff', {}],
};

const LINES = {
  kill: ['arf!', 'bork', 'gottem', 'nom', 'too easy', 'next!', 'mine now', '*tail wag*'],
  boss: ['oh no', 'big one', 'brave pup mode', 'ok slightly scared'],
  hurt: ['ow', 'rude', 'hey!!', 'not the fluff'],
  loot: ['ooh', 'mine', 'shiny', 'I just think it’s neat', 'want'],
  power: ['POWER', 'yes!!', 'zoom zoom', 'heck yeah'],
};
const TAGLINES = [
  'An adventure of truly moderate proportions.', 'Now with 0% microtransactions.', 'The house is the dungeon.',
  'Buildcrafting, but for a dog.', 'Certified goofball simulator.', 'Based on a true story (the sock was real).',
];

// =====================================================================
// Helpers
// =====================================================================
const r = (n) => Math.round(n);
const pct = (n) => Math.round(n * 100) + '%';
const pick = (a, rnd = Math.random) => a[Math.floor(rnd() * a.length)];
function fmt(n) {
  if (!isFinite(n)) return '∞';
  if (n < 1000) return n < 10 ? (Math.round(n * 10) / 10).toString() : Math.floor(n).toString();
  const units = ['K', 'M', 'B', 'T', 'Qa', 'Qi', 'Sx', 'Sp', 'Oc', 'No', 'Dc'];
  let i = -1;
  while (n >= 1000 && i < units.length - 1) { n /= 1000; i++; }
  return (n >= 100 ? n.toFixed(0) : n >= 10 ? n.toFixed(1) : n.toFixed(2)) + units[i];
}
function zoneInfo(level) {
  const zi = Math.floor((level - 1) / LEVELS_PER_ZONE);
  const loop = Math.floor(zi / ZONES.length);
  const prefix = LOOP_PREFIX[Math.min(loop, LOOP_PREFIX.length - 1)];
  return { zone: ZONES[zi % ZONES.length], loop, prefix };
}
const isBoss = (level) => level % LEVELS_PER_ZONE === 0;
const slotsFor = (best) => 5 + (best > 10 ? 1 : 0) + (best > 25 ? 1 : 0) + (best > 50 ? 1 : 0);
const levelGrowth = (level) => Math.pow(1.21, level - 1);
const fightTreats = (level, boss) => 4 * Math.pow(1.15, level - 1) * (boss ? 5 : 1);
const shopPrice = (tier, best) => Math.ceil(TIERS[tier].cost * 6 * Math.pow(1.15, best - 1));
const rerollPrice = (best) => Math.ceil(3 * Math.pow(1.15, best - 1));
const scrapValue = (it, best) => Math.ceil(shopPrice(ITEM[it.id].tier, best) * 0.15 * it.level);
let uidCounter = 1;
const newUid = () => Date.now().toString(36) + (uidCounter++).toString(36);

// =====================================================================
// Build: equipped items + training -> Seb's stats
// =====================================================================
function tagCounts(items) {
  const c = Object.fromEntries(Object.keys(TAGS).map((t) => [t, 0]));
  for (const it of items) for (const t of ITEM[it.id].tags) c[t]++;
  return c;
}
function activeSets(items) {
  const counts = tagCounts(items);
  const active = {};
  for (const t of Object.keys(TAGS)) {
    const lvl = TAGS[t].tiers.filter(([n]) => counts[t] >= n).length;
    if (lvl) active[t] = lvl;
  }
  return { counts, active };
}

function buildHero(items, train = {}, buff = {}) {
  const h = {
    baseHp: 100, baseDmg: 5, aps: 1, apsPct: 0, crit: 0.05, critX: 2, armor: 0, regen: 0, thorns: 0,
    slobberOnHit: 0, slobberMult: 1, startShield: 0, lowHeal: 0, goldPct: 0, dmgPct: 0, hpPct: 0, regenPct: 0,
    stunEvery: 0, stunDur: 0, stunVuln: 0, dmgPerChomp: 0, fx: [],
  };
  const counts = tagCounts(items);
  for (const it of items) {
    const def = ITEM[it.id];
    const m = LEVEL_MULT[it.level - 1];
    for (const [k, v] of Object.entries(def.stats || {})) {
      if (k === 'hp') h.baseHp += v * m;
      else if (k === 'dmg') h.baseDmg += v * m;
      else h[k] += v * m;
    }
    for (const f of def.fx || []) {
      const amt = f.kind === 'stun' || f.kind === 'stunCrit' ? f.amt * stunScale(it.level) : f.amt * m;
      h.fx.push({ ...f, amt, src: def.emoji, t: 0 });
    }
  }
  for (const [t, lvl] of Object.entries(activeSets(items).active)) {
    for (const [k, v] of Object.entries(SET_BONUS[t][lvl - 1])) {
      if (REPLACE_KEYS.has(k)) h[k] = v;
      else h[k] += v;
    }
  }
  h.dmgPct += h.dmgPerChomp * counts.chomp;
  h.crit += buff.crit || 0;
  h.critX += buff.critX || 0;
  h.dr = Math.min(0.75, buff.dr || 0);
  h.lifesteal = buff.lifesteal || 0;
  h.reflect = buff.reflect || 0;
  h.rage = buff.rage || 0;
  h.foeSlow = Math.min(0.6, buff.foeSlow || 0);
  h.firstStrike = buff.firstStrike || 0;
  h.execute = Math.min(0.3, buff.execute || 0);
  h.double = Math.min(0.9, buff.double || 0);
  h.revive = Math.min(1, buff.revive || 0);
  h.dodge = buff.dodge || 0;
  h.regenPct += buff.regenPct || 0;
  h.slobberOnHit += buff.slobber || 0;
  if (buff.squeak) h.fx.push({ every: 5, kind: 'stun', amt: buff.squeak, src: '📣', t: 0 });
  h.dmgScale = Math.pow(1.1, train.bite || 0) * (1 + h.dmgPct) * (1 + (buff.dmg || 0));
  h.hpScale = Math.pow(1.1, train.fluff || 0) * (1 + (buff.hp || 0));
  h.dmg = h.baseDmg * h.dmgScale;
  h.maxHp = h.baseHp * h.hpScale * (1 + h.hpPct);
  h.aps = (h.aps + 0.03 * (train.speed || 0)) * (1 + h.apsPct) * (1 + (buff.aps || 0));
  h.crit = Math.min(0.85, h.crit);
  h.armor *= h.hpScale;
  h.regen *= h.hpScale;
  h.startShield = h.startShield * h.hpScale + h.maxHp * (buff.shieldPct || 0);
  h.lowHeal *= h.hpScale;
  h.thorns *= h.dmgScale;
  for (const f of h.fx) {
    if (f.kind === 'heal') f.amt *= h.hpScale;
    if (f.kind === 'hit') f.amt *= h.dmgScale;
  }
  h.goldMult = (1 + h.goldPct) * (1 + 0.1 * (train.sense || 0)) * (1 + (buff.gold || 0));
  h.lootBonus = buff.loot || 0;
  return h;
}

// =====================================================================
// Foes
// =====================================================================
function makeFoes(level, rnd = Math.random) {
  const { zone, prefix } = zoneInfo(level);
  const boss = isBoss(level);
  const n = boss ? 1 : level <= 2 ? 1 : level <= 6 ? 1 + (rnd() < 0.5 ? 1 : 0) : 2 + (rnd() < 0.4 ? 1 : 0);
  const share = boss ? 1 : [1, 0.7, 0.52][n - 1];
  const g = levelGrowth(level);
  const foes = [];
  for (let i = 0; i < n; i++) {
    const [name, emoji, traits] = boss ? zone.boss : pick(zone.foes, rnd);
    let hp = 40 * g * share * (boss ? 2.4 : 1);
    let dmg = 5 * Math.pow(1.19, level - 1) * (boss ? 1.25 : 1) * (n > 1 ? 0.8 : 1);
    let aps = 0.9;
    if (traits.includes('big')) hp *= 1.4;
    if (traits.includes('heavy')) { dmg *= 1.4; aps *= 0.8; }
    if (traits.includes('fast')) { aps *= 1.5; dmg *= 0.75; }
    foes.push({
      name: prefix + name, emoji, traits, boss, hp, maxHp: hp, dmg, aps,
      armor: traits.includes('armor') ? (1 + level * 0.3) * Math.pow(1.08, level - 1) : 0,
      regen: traits.includes('regen') ? 0.015 : 0,
      thorns: traits.includes('thorns') ? 0.1 : 0,
    });
  }
  return foes;
}

// =====================================================================
// Battle engine (pure: no DOM). Events go to `emit`.
// =====================================================================
function createBattle(items, train, buff, level, rnd = Math.random, emit = () => {}) {
  const h = buildHero(items, train, buff);
  return {
    h, level, t: 0, rnd, emit, over: false, won: false,
    hp: h.maxHp, shield: h.startShield, atkT: 0, stunT: 0, lowUsed: false, nextCrit: false, setStunT: 0,
    foes: makeFoes(level, rnd), fi: 0, gap: 0.6, foeAtkT: 0, foeStun: 0, slob: 0, slobAcc: 0, foeT: 0, squeakT: 0,
  };
}
const curFoe = (B) => B.foes[B.fi];

function dealToFoe(B, amount, kind) {
  const f = curFoe(B);
  if (!f || B.over) return 0;
  let d = amount;
  if (kind !== 'slobber') d = Math.max(amount * 0.1, d - f.armor);
  if (B.foeStun > 0 && B.h.stunVuln) d *= 1 + B.h.stunVuln;
  f.hp -= d;
  B.emit('foeHit', { d, kind });
  if (kind === 'bite' && B.h.lifesteal) heal(B, d * B.h.lifesteal, '🧛');
  if (f.thorns && kind === 'bite') hurtSeb(B, d * f.thorns, 'thorns');
  if (!B.over && f.hp > 0 && B.h.execute && f.hp < f.maxHp * B.h.execute) { B.emit('execute', {}); f.hp = 0; }
  if (f.hp <= 0 && !B.over) killFoe(B);
  return d;
}
function hurtSeb(B, amount, kind) {
  if (B.over) return;
  if (kind === 'hit' && B.h.dodge && B.rnd() < B.h.dodge) { B.emit('dodge', {}); return; }
  let d = kind === 'hit' ? Math.max(amount * 0.1, amount - B.h.armor) * (1 - B.h.dr) : amount;
  const total = d;
  if (kind === 'hit' && B.h.reflect && curFoe(B)) dealToFoe(B, amount * B.h.reflect, 'thorns');
  if (B.over) return;
  const absorbed = Math.min(B.shield, d);
  B.shield -= absorbed;
  d -= absorbed;
  B.hp -= d;
  B.emit('sebHit', { d: total, kind, absorbed });
  if (B.h.lowHeal && !B.lowUsed && B.hp > 0 && B.hp < B.h.maxHp * 0.5) { B.lowUsed = true; heal(B, B.h.lowHeal, '🍕'); }
  if (B.hp <= 0 && B.h.revive && !B.revived) { B.revived = true; B.hp = B.h.maxHp * B.h.revive; B.emit('revive', {}); return; }
  if (B.hp <= 0) { B.hp = 0; B.over = true; B.won = false; B.emit('lose', {}); }
}
function heal(B, amt, src) {
  const before = B.hp;
  B.hp = Math.min(B.h.maxHp, B.hp + amt);
  if (B.hp - before >= 1) B.emit('heal', { d: B.hp - before, src });
}
function killFoe(B) {
  const f = curFoe(B);
  B.emit('kill', { foe: f });
  B.fi++;
  B.slob = 0; B.foeStun = 0; B.gap = 0.5; B.foeT = 0; B.foeAtkT = 0;
  if (f.traits.includes('explode')) hurtSeb(B, f.dmg * 3, 'explode');
  if (B.fi >= B.foes.length && !B.over) { B.over = true; B.won = true; B.emit('win', {}); }
}
function applyFx(B, f) {
  const foe = curFoe(B);
  switch (f.kind) {
    case 'stun': if (foe) { B.foeStun = Math.max(B.foeStun, f.amt); B.emit('stun', { src: f.src }); } break;
    case 'stunCrit': if (foe) { B.foeStun = Math.max(B.foeStun, f.amt); B.nextCrit = true; B.emit('stun', { src: f.src }); } break;
    case 'heal': heal(B, f.amt, f.src); break;
    case 'healPct': heal(B, B.h.maxHp * f.amt, f.src); break;
    case 'hit': if (foe) { B.emit('proc', { src: f.src }); dealToFoe(B, f.amt, 'proc'); } break;
    case 'slobber': if (foe) { B.slob += f.amt; B.emit('proc', { src: f.src }); } break;
  }
}
function battleStep(B, dt) {
  if (B.over) return;
  B.t += dt;
  const h = B.h;
  const regen = h.regen + h.regenPct * h.maxHp;
  if (regen) B.hp = Math.min(h.maxHp, B.hp + regen * dt);
  if (B.t > FATIGUE_AT) {
    const k = (B.t - FATIGUE_AT) * 0.015 * dt;
    B.hp -= h.maxHp * k;
    if (B.hp <= 0) { B.hp = 0; B.over = true; B.won = false; B.emit('lose', {}); return; }
    const f = curFoe(B);
    if (f && B.gap <= 0) { f.hp -= f.maxHp * k; if (f.hp <= 0) { killFoe(B); return; } }
  }
  if (B.gap > 0) {
    B.gap -= dt;
    if (B.gap <= 0 && curFoe(B)) {
      B.emit('foeArrive', { foe: curFoe(B) });
      for (const f of h.fx) if (f.arrive) applyFx(B, f);
      if (h.firstStrike) dealToFoe(B, h.dmg * h.firstStrike, 'proc');
    }
    return;
  }
  const foe = curFoe(B);
  if (!foe) return;
  B.foeT += dt;
  for (const f of h.fx) {
    if (!f.every) continue;
    f.t += dt;
    if (f.t >= f.every) { f.t -= f.every; applyFx(B, f); if (B.over || curFoe(B) !== foe) return; }
  }
  if (h.stunEvery) {
    B.setStunT += dt;
    if (B.setStunT >= h.stunEvery) { B.setStunT -= h.stunEvery; B.foeStun = Math.max(B.foeStun, h.stunDur); B.emit('stun', { src: '🔊' }); }
  }
  if (B.slob > 0) {
    B.slobAcc += dt;
    if (B.slobAcc >= 0.5) {
      B.slobAcc -= 0.5;
      dealToFoe(B, B.slob * 0.3 * h.slobberMult * h.dmgScale, 'slobber');
      if (B.over || curFoe(B) !== foe) return;
    }
  }
  if (B.stunT > 0) B.stunT -= dt;
  else {
    B.atkT += dt;
    const iv = 1 / h.aps;
    while (B.atkT >= iv) {
      B.atkT -= iv;
      const bites = h.double && B.rnd() < h.double ? 2 : 1;
      for (let k = 0; k < bites; k++) {
        let d = h.dmg * (h.rage && B.hp < h.maxHp * 0.5 ? 1 + h.rage : 1);
        const crit = B.nextCrit || B.rnd() < h.crit;
        B.nextCrit = false;
        if (crit) d *= h.critX;
        B.slob += h.slobberOnHit;
        B.emit('bite', { crit });
        dealToFoe(B, d, 'bite');
        if (B.over || curFoe(B) !== foe) return;
      }
    }
  }
  if (foe.regen) foe.hp = Math.min(foe.maxHp, foe.hp + foe.maxHp * foe.regen * dt);
  if (B.foeStun > 0) { B.foeStun -= dt; return; }
  if (foe.traits.includes('squeaky')) {
    B.squeakT += dt;
    if (B.squeakT >= 5) { B.squeakT = 0; B.stunT = 0.5; B.emit('sebStunned', {}); }
  }
  B.foeAtkT += dt;
  const fiv = 1 / (foe.aps * (1 - h.foeSlow));
  if (B.foeAtkT >= fiv) {
    B.foeAtkT -= fiv;
    let d = foe.dmg;
    if (foe.traits.includes('enrage') && B.foeT > 8) d *= 1 + (B.foeT - 8) * 0.06;
    B.emit('foeAttack', {});
    hurtSeb(B, d, 'hit');
    if (h.thorns && !B.over) dealToFoe(B, h.thorns, 'thorns');
  }
}

// =====================================================================
// Persistent game state
// =====================================================================
const SAVE_KEY = 'seb-auto-zoomies-3';
let mood = null;
const moodBuff = () => (mood && MOODS[mood] ? MOODS[mood][1] : {});

function freshState() {
  return {
    v: 3, gold: 20, best: 1, level: 1, auto: true, push: true, paused: false,
    items: [], equipped: [], train: { bite: 0, fluff: 0, speed: 0, sense: 0 }, shop: [], shopRolls: 0,
    powers: [], offer: null, powerWins: 0,
    album: {}, legends: [], kills: 0, fights: 0, wins: 0, savedAt: Date.now(),
  };
}
let S = freshState();

const equippedItems = (st = S) => st.equipped.map((u) => st.items.find((it) => it.uid === u)).filter(Boolean);
function buffsFor(st = S) {
  const m = moodBuff();
  const b = { aps: 0, dmg: m.dmg || 0, hp: m.hp || 0, crit: 0, gold: m.gold || 0, loot: 0, shieldPct: 0, regenPct: 0, squeak: 0, slobber: 0,
    dr: 0, lifesteal: 0, reflect: 0, critX: 0, rage: 0, foeSlow: 0, firstStrike: 0, execute: 0, double: 0, revive: 0, dodge: 0 };
  for (const p of st.powers || []) POWERUPS[p.kind].apply(b, powerValue(p));
  return b;
}
const heroFor = (st = S) => buildHero(equippedItems(st), st.train, buffsFor(st));
function rollOffer(st, rnd = Math.random) {
  const keys = POWER_KEYS.slice();
  st.offer = [];
  for (let i = 0; i < 3; i++) {
    const k = keys.splice(Math.floor(rnd() * keys.length), 1)[0];
    st.offer.push({ kind: k, shiny: rnd() < 0.15 });
  }
}
function choosePower(st, i) {
  const o = st.offer && st.offer[i];
  if (!o) return null;
  st.offer = null;
  let p = st.powers.find((x) => x.kind === o.kind);
  if (p) { p.stacks = Math.min(POWER_MAX_STACKS, p.stacks + 1); p.fights = POWER_FIGHTS; p.shiny = p.shiny || o.shiny; }
  else { p = { kind: o.kind, stacks: 1, fights: POWER_FIGHTS, shiny: o.shiny }; st.powers.push(p); }
  return p;
}

function lootOdds(level) {
  if (level <= 5) return { common: 85, rare: 15, epic: 0, legendary: 0 };
  if (level <= 12) return { common: 60, rare: 32, epic: 8, legendary: 0 };
  if (level <= 25) return { common: 40, rare: 38, epic: 19, legendary: 3 };
  if (level <= 50) return { common: 25, rare: 40, epic: 28, legendary: 7 };
  return { common: 15, rare: 35, epic: 35, legendary: 15 };
}
function rollItem(level, rnd = Math.random, rolls = 1) {
  const odds = lootOdds(level);
  let best = 'common';
  for (let i = 0; i < rolls; i++) {
    let x = rnd() * 100, tier = 'common';
    for (const [t, w] of Object.entries(odds)) { if (x < w) { tier = t; break; } x -= w; }
    if (TIERS[tier].rank > TIERS[best].rank) best = tier;
  }
  return pick(ITEMS.filter((it) => it.tier === best), rnd).id;
}

// Adds an item: a copy of something owned below ★5 levels that one up (equipped copies first).
function gainItem(st, id) {
  const owned = st.items.filter((it) => it.id === id && it.level < MAX_STARS)
    .sort((a, b) => (st.equipped.includes(b.uid) - st.equipped.includes(a.uid)) || b.level - a.level)[0];
  if (owned) { owned.level++; return { merged: owned }; }
  if (st.items.length >= STASH_MAX) {
    const v = scrapValue({ id, level: 1 }, st.best);
    st.gold += v;
    return { scrapped: id, gold: v };
  }
  const it = { uid: newUid(), id, level: 1 };
  st.items.push(it);
  const slots = slotsFor(st.best);
  if (st.equipped.length < slots) st.equipped.push(it.uid);
  return { added: it };
}

function rollShop(st, rnd = Math.random) {
  st.shop = [];
  for (let i = 0; i < 4; i++) {
    const id = rollItem(st.best + 3, rnd);
    st.shop.push({ id, sold: false });
  }
}
function buyShop(st, i) {
  const o = st.shop[i];
  if (!o || o.sold) return null;
  const price = shopPrice(ITEM[o.id].tier, st.best);
  if (st.gold < price) return null;
  st.gold -= price;
  o.sold = true;
  return gainItem(st, o.id);
}
function buyTraining(st, id) {
  const t = TRAIN[id];
  const l = st.train[id];
  if (t.max !== undefined && l >= t.max) return false;
  const c = trainCost(t, l);
  if (st.gold < c) return false;
  st.gold -= c;
  st.train[id]++;
  return true;
}

// Rewards and level movement after a fight. Returns a summary.
function resolveFight(st, B, rnd = Math.random, lootBonus = 0) {
  const level = B.level;
  const h = B.h;
  st.fights++;
  const out = { won: B.won, level, gold: 0, loot: null };
  if (B.won) {
    st.wins++;
    st.kills += B.foes.length;
    out.gold = fightTreats(level, isBoss(level)) * h.goldMult;
    st.gold += out.gold;
    const chance = isBoss(level) ? 1 : Math.min(1, 0.3 * (1 + lootBonus + h.lootBonus));
    if (rnd() < chance) {
      const id = rollItem(level, rnd, isBoss(level) ? 2 : 1);
      out.loot = { id, res: gainItem(st, id) };
    }
    if (level >= st.best) { st.best = level + 1; out.unlocked = st.best; }
    if (st.push) st.level = Math.min(st.best, level + 1);
    if (isBoss(level)) rollShop(st, rnd);
    st.powerWins = (st.powerWins || 0) + 1;
    if (st.powerWins >= POWER_EVERY && !st.offer) { st.powerWins = 0; rollOffer(st, rnd); out.offer = true; }
  } else {
    out.gold = fightTreats(level, false) * h.goldMult * 0.25;
    st.gold += out.gold;
    if (st.push && st.level > 1) { st.level = level - 1; out.droppedBack = true; }
  }
  for (const p of st.powers) p.fights--;
  st.powers = st.powers.filter((p) => p.fights > 0);
  return out;
}

// Fights Seb would have done while nobody was watching (no power-ups).
function simulateAway(st, seconds, rnd = Math.random) {
  const sum = { fights: 0, wins: 0, gold: 0, loot: [], startBest: st.best, secs: Math.min(seconds, OFFLINE_CAP_H * 3600) };
  let left = sum.secs;
  const lootBonus = moodBuff().offlineLoot || 0;
  while (left > 0 && sum.fights < 2000) {
    const B = createBattle(equippedItems(st), st.train, buffsFor(st), st.level, rnd, () => {});
    while (!B.over && B.t < 90) battleStep(B, 0.1);
    if (!B.over) B.over = true;
    left -= B.t + 2;
    const res = resolveFight(st, B, rnd, lootBonus);
    sum.fights++;
    if (res.won) sum.wins++;
    sum.gold += res.gold;
    if (res.loot) sum.loot.push(res.loot);
  }
  sum.endBest = st.best;
  return sum;
}

// =====================================================================
// UI (browser only)
// =====================================================================
const $ = (id) => document.getElementById(id);
const stickerSrc = (name) => `stickers/${name}.png`;
const ui = { face: 'all_ears', faceT: 0, shownFace: null, battle: null, speed: 1, sel: null, endT: 0, waitT: 0, hiddenAt: 0 };

function setFace(sticker, secs) { ui.face = sticker; ui.faceT = secs; collect(sticker); }
function baseFace() {
  const B = ui.battle;
  if (B) {
    if (B.over) return B.won ? 'laughing' : 'puppy_eyes';
    if (B.hp < B.h.maxHp * 0.3) return 'flustered';
    const f = curFoe(B);
    if (f && f.boss) return 'doubt';
    return 'playful_nibble';
  }
  return 'all_ears';
}
function collect(sticker) {
  if (!STICKERS[sticker] || S.album[sticker]) return;
  S.album[sticker] = Date.now();
  renderAlbum();
}
function legend(text) {
  S.legends.unshift([Date.now(), text]);
  S.legends.length = Math.min(S.legends.length, 60);
  renderLog();
}
function say(text) {
  const b = $('heroBubble');
  b.textContent = text;
  b.hidden = false;
  clearTimeout(ui.sayT);
  ui.sayT = setTimeout(() => { b.hidden = true; }, 1500);
}
function floater(text, cls, who) {
  if (document.hidden) return;
  const layer = $('floaters');
  if (layer.childElementCount > 40) return;
  const f = document.createElement('div');
  f.className = 'float ' + cls;
  f.textContent = text;
  const box = $(who).getBoundingClientRect(), arena = $('arena').getBoundingClientRect();
  f.style.left = box.left - arena.left + box.width / 2 - 20 + (Math.random() * 50 - 25) + 'px';
  f.style.top = box.top - arena.top + 10 + Math.random() * 24 + 'px';
  layer.appendChild(f);
  setTimeout(() => f.remove(), 1000);
}
function restartClass(el, c) { el.classList.remove(c); void el.offsetWidth; el.classList.add(c); }
function escapeHtml(s) { return String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])); }
function toast(text) {
  const t = $('toast');
  t.textContent = text;
  t.hidden = false;
  clearTimeout(ui.toastT);
  ui.toastT = setTimeout(() => { t.hidden = true; }, 2600);
}
function modal(sticker, title, text) {
  $('modalImg').hidden = false;
  $('modalImg').src = stickerSrc(sticker);
  $('modalTitle').textContent = title;
  $('modalText').textContent = text;
  $('modal').hidden = false;
}

function onBattleEvent(type, e) {
  switch (type) {
    case 'bite': restartClass($('hero'), 'attack'); if (e.crit) setFace('sparkle', 0.6); break;
    case 'foeHit':
      restartClass($('enemy'), 'hit');
      floater(fmt(e.d), e.kind === 'slobber' ? 'slob' : e.kind === 'proc' ? 'proc' : e.kind === 'thorns' ? 'boop' : '', 'enemy');
      break;
    case 'foeAttack': restartClass($('enemy'), 'lunge'); break;
    case 'sebHit': {
      const blocked = e.absorbed >= e.d;
      restartClass($('hero'), 'hurt');
      floater((blocked ? '🛡 ' : '-') + fmt(e.d), blocked ? 'shield' : 'ouch', 'hero');
      if (Math.random() < 0.05) say(pick(LINES.hurt));
      break;
    }
    case 'heal': floater('+' + fmt(e.d), 'heal', 'hero'); if (e.src === '🍕') setFace('pizza_goblin', 1.2); break;
    case 'stun': floater((e.src || '') + ' stun!', 'proc', 'enemy'); if (Math.random() < 0.3) setFace('arf', 0.6); break;
    case 'proc': floater(e.src, 'proc', 'enemy'); break;
    case 'sebStunned': floater('stunned!', 'ouch', 'hero'); setFace('flustered', 0.5); break;
    case 'dodge': floater('miss!', 'boop', 'hero'); if (Math.random() < 0.2) setFace('derp', 0.6); break;
    case 'revive': floater('💤 back up!', 'heal', 'hero'); setFace('hug', 1.2); say('not yet!'); break;
    case 'execute': floater('🎯 gotcha!', 'crit', 'enemy'); setFace('uno_reverse', 0.8); break;
    case 'kill':
      $('enemy').classList.add('gone');
      if (Math.random() < 0.3) say(pick(LINES.kill));
      setFace(Math.random() < 0.06 ? 'derp' : 'blep', 0.7);
      break;
    case 'foeArrive':
      showFoe(e.foe);
      if (e.foe.boss) { say(pick(LINES.boss)); setFace('arms_crossed', 1.5); }
      break;
  }
}

function showFoe(f) {
  const en = $('enemy');
  en.classList.remove('gone', 'stunned');
  en.classList.add('arriving');
  en.classList.toggle('boss', !!f.boss);
  $('enemyEmoji').textContent = f.emoji;
  $('enemyName').textContent = f.name;
  $('enemyTraits').textContent = f.traits.map((t) => TRAIT_TEXT[t]).join(' · ');
  $('enemyHp').style.width = '100%';
  void en.offsetWidth;
  en.classList.remove('arriving');
}
function startBattle() {
  if (ui.battle) return;
  if (!equippedItems().length && S.items.length) { say('I should equip something'); }
  ui.endT = 0;
  ui.battle = createBattle(equippedItems(), S.train, buffsFor(), S.level, Math.random, onBattleEvent);
  $('enemy').classList.add('gone');
  renderAll();
}

function endBattle() {
  const B = ui.battle;
  ui.battle = null;
  const res = resolveFight(S, B);
  const level = res.level;
  const name = B.foes[0].name;
  if (res.won) {
    let msg = `Won! +${fmt(res.gold)} 🦴`;
    if (res.loot) msg += lootText(res.loot);
    toast(msg);
    if (res.loot) { setFace('neat', 1.6); say(pick(LINES.loot)); } else setFace('laughing', 1.2);
    if (isBoss(level) && res.unlocked) {
      const { zone } = zoneInfo(level);
      legend(`Seb defeated ${name} (level ${level}) and conquered ${zone.name}. Bards are composing. Badly.`);
      setFace('uno_reverse', 2.5);
    }
    if (res.unlocked && res.unlocked === slotsUnlockLevel(res.unlocked)) toast(`New equip slot! (${slotsFor(S.best)} slots)`);
    if (res.offer) { setFace('all_ears', 2); say('ooh, power-ups!'); }
  } else {
    setFace('shy_fingers', 1.6);
    toast(res.droppedBack ? `Lost at level ${level}. Back to ${S.level} to grind some gear.` : `Lost at level ${level}. +${fmt(res.gold)} 🦴`);
  }
  ui.waitT = S.auto ? 1.0 : 0;
  save();
  renderAll();
}
const slotsUnlockLevel = (best) => ([11, 26, 51].includes(best) ? best : -1);
function lootText(loot) {
  const d = ITEM[loot.id];
  if (loot.res.merged) return ` · ${d.emoji} ${d.name} → ★${loot.res.merged.level}`;
  if (loot.res.scrapped) return ` · ${d.emoji} scrapped (stash full) +${fmt(loot.res.gold)} 🦴`;
  return ` · Loot: ${d.emoji} ${d.name}`;
}

// ---------- rendering ----------
function itemCard(id, level) {
  const d = ITEM[id];
  const lvl = level || 1;
  return `<div class="emoji">${d.emoji}</div>
    <div class="iname" style="color:${TIERS[d.tier].color}">${escapeHtml(d.name)}${level ? ` <span class="stars">${'★'.repeat(level)}</span>` : ''}</div>
    <div class="itags">${d.tags.map((t) => `<span class="chip">${TAGS[t].icon} ${TAGS[t].name}</span>`).join('')}</div>
    <div class="itext">${escapeHtml(d.text(LEVEL_MULT[lvl - 1], lvl))}</div>`;
}

function renderTop() {
  $('gold').textContent = fmt(S.gold);
  $('best').textContent = S.best;
  const { zone, prefix } = zoneInfo(S.level);
  $('zoneName').textContent = (prefix ? prefix.trim() + ' ' : '') + zone.name;
  $('levelNum').textContent = S.level;
  $('levelTag').textContent = isBoss(S.level) ? `BOSS: ${zone.boss[1]} ${zone.boss[0]}` : S.level === S.best ? 'New level' : 'Farming';
  $('lvlDown').disabled = S.level <= 1;
  $('lvlUp').disabled = S.level >= S.best;
  $('lvlMax').disabled = S.level >= S.best;
  const arena = $('arena');
  if (arena.dataset.zone !== zone.name) {
    arena.dataset.zone = zone.name;
    arena.style.setProperty('--sky1', zone.sky[0]);
    arena.style.setProperty('--sky2', zone.sky[1]);
    arena.style.setProperty('--ground', zone.ground);
  }
  $('autoFight').checked = S.auto;
  $('pushOn').checked = S.push;
  $('fightBtn').hidden = !!ui.battle || S.auto || S.paused;
  $('pauseBtn').textContent = S.paused ? '▶ Resume' : '⏸ Pause';
  $('pauseBtn').classList.toggle('primary', S.paused);
  $('pauseBtn').classList.toggle('ghost', !S.paused);
  $('pausedVeil').hidden = !S.paused;
  document.body.classList.toggle('paused', S.paused);
}

function renderBattle() {
  const B = ui.battle;
  const h = B ? B.h : heroFor();
  const hp = B ? B.hp : h.maxHp;
  const sh = B ? B.shield : h.startShield;
  $('heroHp').style.width = Math.max(0, (hp / h.maxHp) * 100) + '%';
  $('heroShield').style.width = Math.min(100, (sh / h.maxHp) * 100) + '%';
  $('heroHpText').textContent = `${fmt(Math.max(0, hp))}${sh >= 1 ? ` +${fmt(sh)}🛡` : ''}`;
  const f = B && curFoe(B);
  if (f && B.gap <= 0) {
    $('enemyHp').style.width = Math.max(0, (f.hp / f.maxHp) * 100) + '%';
    $('enemyHpText').textContent = fmt(Math.max(0, f.hp)) + (B.slob ? `  💧${Math.round(B.slob)}` : '');
    $('enemy').classList.toggle('stunned', B.foeStun > 0);
  } else if (!B) $('enemy').classList.add('gone');
  $('foeQueue').textContent = B && B.fi + 1 < B.foes.length ? 'Up next: ' + B.foes.slice(B.fi + 1).map((x) => x.emoji).join(' ') : '';
  $('fatigue').hidden = !(B && !B.over && B.t > FATIGUE_AT);
  const buffs = (S.powers || []).map((p) => `${POWERUPS[p.kind].icon}${p.stacks > 1 ? '×' + p.stacks : ''} ${p.fights}`);
  $('buffs').textContent = buffs.join('  ');
  $('buffs').title = (S.powers || []).map((p) => `${POWERUPS[p.kind].name}${p.shiny ? ' (shiny)' : ''}: ${POWERUPS[p.kind].text(powerValue(p))}, ${p.fights} fights left`).join('\n');
  const face = ui.faceT > 0 ? ui.face : baseFace();
  if (face !== ui.shownFace) { ui.shownFace = face; $('heroImg').src = stickerSrc(face); collect(face); }
}

function renderGear() {
  const eq = equippedItems();
  const slots = slotsFor(S.best);
  let html = '';
  for (let i = 0; i < 8; i++) {
    const it = eq[i];
    if (i >= slots) html += `<div class="slot locked" title="Unlocks after level ${[10, 25, 50][i - 5]}">🔒</div>`;
    else if (it) html += slotHtml(it);
    else html += '<div class="slot empty"></div>';
  }
  $('equipped').innerHTML = html;
  const stash = S.items.filter((it) => !S.equipped.includes(it.uid))
    .sort((a, b) => TIERS[ITEM[b.id].tier].rank - TIERS[ITEM[a.id].tier].rank || b.level - a.level);
  $('stash').innerHTML = stash.map(slotHtml).join('') || '<p class="hint">Loot that isn’t equipped lands here.</p>';
  $('slotCount').textContent = `${eq.length}/${slots}`;
  $('stashCount').textContent = `${S.items.length}/${STASH_MAX}`;
  document.querySelectorAll('#equipped .slot[data-uid], #stash .slot[data-uid]').forEach((b) => b.onclick = () => {
    ui.sel = ui.sel === b.dataset.uid ? null : b.dataset.uid;
    renderGear();
  });
  const sel = S.items.find((it) => it.uid === ui.sel);
  const det = $('detail');
  if (!sel) { det.hidden = true; return; }
  const isEq = S.equipped.includes(sel.uid);
  const full = eq.length >= slots;
  det.innerHTML = `<div class="itemcard">${itemCard(sel.id, sel.level)}</div>
    <div class="detail-btns">
      ${isEq ? '<button class="ghost" id="unequipBtn">Unequip</button>' : `<button class="primary" id="equipBtn" ${full ? 'title="Equip slots are full: unequip something first"' : ''}>${full ? 'Swap in' : 'Equip'}</button>`}
      <button class="ghost" id="scrapBtn">Scrap +${fmt(scrapValue(sel, S.best))} 🦴</button>
    </div>
    ${!isEq && full ? '<p class="hint small">Slots are full. Swap replaces your weakest equipped item.</p>' : ''}
    ${ui.battle ? '<p class="hint small">Changes apply from the next fight.</p>' : ''}`;
  det.hidden = false;
  if ($('equipBtn')) $('equipBtn').onclick = () => {
    if (full) {
      const weakest = eq.slice().sort((a, b) => TIERS[ITEM[a.id].tier].rank * a.level - TIERS[ITEM[b.id].tier].rank * b.level)[0];
      S.equipped = S.equipped.filter((u) => u !== weakest.uid);
    }
    S.equipped.push(sel.uid);
    setFace('energy_butler', 1);
    afterChange();
  };
  if ($('unequipBtn')) $('unequipBtn').onclick = () => { S.equipped = S.equipped.filter((u) => u !== sel.uid); setFace('doubt', 0.8); afterChange(); };
  $('scrapBtn').onclick = () => {
    S.gold += scrapValue(sel, S.best);
    S.items = S.items.filter((it) => it.uid !== sel.uid);
    S.equipped = S.equipped.filter((u) => u !== sel.uid);
    ui.sel = null;
    setFace('shy_fingers', 1);
    afterChange();
  };
}
function slotHtml(it) {
  const d = ITEM[it.id];
  return `<button class="slot ${ui.sel === it.uid ? 'sel' : ''}" data-uid="${it.uid}" style="--tier:${TIERS[d.tier].color}" title="${escapeHtml(d.name)}"><span>${d.emoji}</span><small>${'★'.repeat(it.level)}</small></button>`;
}
function afterChange() { save(); renderAll(); }

function renderSets() {
  const { counts, active } = activeSets(equippedItems());
  const keys = Object.keys(TAGS).filter((t) => counts[t]).sort((a, b) => counts[b] - counts[a]);
  const unused = Object.keys(TAGS).filter((t) => !counts[t]);
  $('unusedSets').innerHTML = keys.length
    ? (unused.length ? 'Other sets: ' + unused.map((t) => `<span class="chip" title="${TAGS[t].tiers.map(([n, x]) => `${n}: ${x}`).join(' · ')}">${TAGS[t].icon} ${TAGS[t].name}</span>`).join('') : '')
    : 'Every item has tags. Equip 2, 4 or 6 items with the same tag to unlock its set bonus.';
  $('sets').innerHTML = keys.map((t) => {
    const lvl = active[t] || 0;
    const tiers = TAGS[t].tiers.map(([n, txt], i) => `<span class="${i < lvl ? 'on' : ''}">${n}: ${txt}</span>`).join('');
    return `<div class="set ${lvl ? 'active' : 'some'}"><b>${TAGS[t].icon} ${TAGS[t].name} <em>${counts[t]}</em></b><div class="tiers">${tiers}</div></div>`;
  }).join('');
}
function renderStats() {
  const h = heroFor();
  const dps = h.dmg * h.aps * (1 + h.crit * (h.critX - 1));
  $('stats').innerHTML = [
    ['❤️', 'HP', fmt(h.maxHp)], ['🦷', 'Bite', fmt(h.dmg)], ['⚡', 'Bites/s', h.aps.toFixed(2)],
    ['✨', 'Crit', `${pct(h.crit)} ×${h.critX.toFixed(1)}`], ['🛡', 'Armor', fmt(h.armor)], ['📈', 'Bite DPS', fmt(dps)],
  ].map(([i, k, v]) => `<div><span>${i} ${k}</span><b>${v}</b></div>`).join('');
}

function renderShop() {
  if (!S.shop.length) rollShop(S);
  $('shop').innerHTML = S.shop.map((o, i) => {
    const d = ITEM[o.id];
    const price = shopPrice(d.tier, S.best);
    const owned = S.items.find((it) => it.id === o.id && it.level < MAX_STARS);
    const note = o.sold ? 'Bought' : owned ? `You own it: buying makes it ★${owned.level + 1}` : '';
    return `<button class="offer ${o.sold ? 'sold' : ''} ${S.gold < price ? 'cant' : ''} ${owned && !o.sold ? 'upgrade' : ''}" data-i="${i}" ${o.sold ? 'disabled' : ''} style="--tier:${TIERS[d.tier].color}">
      ${itemCard(o.id, owned && !o.sold ? owned.level + 1 : 0)}
      <div class="price">${fmt(price)} 🦴</div>${note ? `<div class="note">${note}</div>` : ''}</button>`;
  }).join('');
  $('shop').querySelectorAll('.offer').forEach((b) => b.onclick = () => {
    const res = buyShop(S, Number(b.dataset.i));
    if (!res) { say('need more treats'); setFace('puppy_eyes', 1); return; }
    if (res.merged) { setFace('energy_butler', 1.2); say(`★${res.merged.level}!`); }
    else { setFace('neat', 1); say(pick(LINES.loot)); }
    afterChange();
  });
  const rp = rerollPrice(S.best);
  $('rerollBtn').textContent = `🎲 New offers (${fmt(rp)} 🦴)`;
  $('rerollBtn').disabled = S.gold < rp;
}
function renderTraining() {
  $('training').innerHTML = TRAINING.map((t) => {
    const l = S.train[t.id];
    const maxed = t.max !== undefined && l >= t.max;
    const c = trainCost(t, l);
    return `<div class="up">
      <img src="${stickerSrc(t.sticker)}" alt="" onerror="this.style.visibility='hidden'">
      <div><b>${t.name}</b><span class="lv">Lv ${l}${maxed ? ' · max' : ''}</span><small>${t.desc}</small><div class="eff">${t.eff(l)}</div></div>
      <button data-id="${t.id}" ${maxed || S.gold < c ? 'disabled' : ''}>${maxed ? 'Maxed' : `${fmt(c)} 🦴`}</button>
    </div>`;
  }).join('');
  $('training').querySelectorAll('button[data-id]').forEach((b) => b.onclick = () => {
    if (buyTraining(S, b.dataset.id)) { setFace(TRAIN[b.dataset.id].sticker, 0.9); afterChange(); }
  });
}
function renderAlbum() {
  const names = Object.keys(STICKERS);
  $('album').innerHTML = names.map((k) => `
    <div class="sticker ${S.album[k] ? '' : 'locked'}"><img src="${stickerSrc(k)}" alt="" onerror="this.style.visibility='hidden'"><div>${S.album[k] ? STICKERS[k] : '???'}</div></div>`).join('');
  $('albumCount').textContent = `${names.filter((k) => S.album[k]).length} of ${names.length} found.`;
}
function renderLog() {
  $('log').innerHTML = S.legends.map(([t, text]) => {
    const d = new Date(t);
    return `<li><time>${d.toLocaleDateString([], { day: 'numeric', month: 'short' })} ${d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</time>${escapeHtml(text)}</li>`;
  }).join('') || '<li>No legends yet. Go bite something.</li>';
  $('record').textContent = `Best level: ${S.best} · Fights: ${S.fights} · Wins: ${S.wins} · Foes bitten: ${S.kills}`;
}
function renderMood() {
  const m = mood && MOODS[mood];
  $('moodPill').hidden = !m;
  if (m) $('mood').textContent = `Pup is ${mood}: ${m[0]}`;
}
let lastPanelKey = '';
function renderPanels(force) {
  const key = Math.floor(S.gold) + '|' + S.best + '|' + JSON.stringify(S.train) + '|' + S.shop.map((o) => o.sold).join();
  if (!force && key === lastPanelKey) return;
  lastPanelKey = key;
  renderShop();
  renderTraining();
}
function renderOffer() {
  const box = $('offer');
  if (!S.offer) { box.hidden = true; box.dataset.key = ''; return; }
  const key = JSON.stringify(S.offer);
  if (box.dataset.key === key && !box.hidden) return;
  box.dataset.key = key;
  box.hidden = false;
  $('offerCards').innerHTML = S.offer.map((o, i) => {
    const P = POWERUPS[o.kind];
    const have = S.powers.find((p) => p.kind === o.kind);
    const stacks = have ? Math.min(POWER_MAX_STACKS, have.stacks + 1) : 1;
    const v = powerValue({ kind: o.kind, stacks, shiny: o.shiny || (have && have.shiny) });
    return `<button class="pcard ${o.shiny ? 'shiny' : ''}" data-i="${i}">
      <img src="${stickerSrc(P.sticker)}" alt="" onerror="this.style.visibility='hidden'">
      <b>${P.icon} ${P.name}${o.shiny ? ' ✨' : ''}</b>
      <span>${P.text(v)}</span>
      <small>${have ? `Stacks to ×${stacks}, ` : ''}${POWER_FIGHTS} fights</small></button>`;
  }).join('');
  $('offerCards').querySelectorAll('.pcard').forEach((b) => b.onclick = () => {
    const p = choosePower(S, Number(b.dataset.i));
    if (!p) return;
    const P = POWERUPS[p.kind];
    setFace(P.sticker, 1.5);
    say('yes!!');
    toast(`${P.icon} ${P.name} ×${p.stacks} for ${p.fights} fights`);
    afterChange();
  });
}
function renderAll() { renderOffer(); renderTop(); renderGear(); renderSets(); renderStats(); renderBattle(); renderPanels(true); }

// ---------- loop ----------
let last = 0;
function tick() {
  const now = performance.now();
  const dt = Math.min(0.25, (now - last) / 1000);
  last = now;
  if (ui.faceT > 0) ui.faceT -= dt;
  const B = ui.battle;
  if (S.paused) { /* frozen until resumed */ } else if (B) {
    let sim = dt * ui.speed;
    while (sim > 0 && !B.over) { const d = Math.min(0.05, sim); battleStep(B, d); sim -= d; }
    if (B.over) { ui.endT += dt; if (ui.endT > 1.0) endBattle(); }
  } else if (S.auto) {
    ui.waitT -= dt * ui.speed;
    if (ui.waitT <= 0) startBattle();
  }
  renderBattle();
  renderTop();
  renderOffer();
  renderPanels(false);
  requestAnimationFrame(tick);
}

// ---------- saving & away time ----------
async function save() {
  S.savedAt = Date.now();
  const body = JSON.stringify(S);
  try { localStorage.setItem(SAVE_KEY, body); } catch {}
  try { await fetch('api/save', { method: 'PUT', headers: { 'content-type': 'application/json' }, body, keepalive: true }); } catch {}
}
function catchUp(seconds) {
  if (!S.auto || S.paused || seconds < 60) return;
  ui.battle = null;
  const sum = simulateAway(S, seconds);
  if (!sum.fights) return;
  const merged = sum.loot.filter((l) => l.res.merged).length;
  const scrapped = sum.loot.filter((l) => l.res.scrapped).length;
  const fresh = sum.loot.filter((l) => l.res.added);
  const lootLine = sum.loot.length
    ? ` Loot: ${fresh.length} new item${fresh.length === 1 ? '' : 's'}${fresh.length ? ' ' + fresh.slice(0, 8).map((l) => ITEM[l.id].emoji).join('') : ''}, ${merged} star-up${merged === 1 ? '' : 's'}${scrapped ? `, ${scrapped} scrapped (stash full)` : ''}.`
    : '';
  const prog = sum.endBest > sum.startBest ? ` He pushed from level ${sum.startBest} to ${sum.endBest}.` : '';
  legend(`While you were away (${awayText(sum.secs)}) Seb fought ${sum.fights} times and won ${sum.wins}.${prog}`);
  setFace('hello', 3);
  modal('hello', 'Welcome back!', `Seb kept zooming for ${awayText(sum.secs)}: ${sum.fights} fights, ${sum.wins} wins, +${fmt(sum.gold)} 🦴.${prog}${lootLine}`);
  save();
}
function awayText(s) {
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60);
  return h ? `${h}h ${m}m` : `${m}m`;
}
async function load() {
  let local = null, remote = null;
  try { local = JSON.parse(localStorage.getItem(SAVE_KEY)); } catch {}
  try { const r = await fetch('api/save'); if (r.ok) remote = await r.json(); } catch {}
  const saves = [local, remote].filter(Boolean);
  const best = saves.filter((x) => x.v === 3).sort((a, b) => (b.savedAt || 0) - (a.savedAt || 0))[0];
  if (best) {
    S = Object.assign(freshState(), best);
    S.train = Object.assign(freshState().train, best.train || {});
    catchUp((Date.now() - S.savedAt) / 1000);
    if ($('modal').hidden) setFace('hello', 2);
    return;
  }
  let oldAlbum = null;
  try { oldAlbum = (JSON.parse(localStorage.getItem('seb-auto-zoomies')) || {}).album; } catch {}
  const old = saves.find((x) => x.album);
  S.album = Object.assign({}, oldAlbum || {}, old ? old.album : {});
  for (const id of ['slipper', 'blanket']) gainItem(S, id);
  rollShop(S);
  legend('Seb woke up, stretched, and chose violence (against socks). The journey begins.');
  modal('hello', 'Seb’s Epic Auto Zoomies', 'Seb fights the house by himself, level after level. Fights drop loot: equip it to build Seb up, and spend treats on training and the shop. If a level is too tough he drops back to grind gear. Every few wins you pick one of 3 power-ups. He keeps going while you’re away, unless you pause him.');
  save();
}
async function refreshMood() {
  try { const r = await fetch('api/mood'); if (r.ok) mood = (await r.json()).mood; } catch { mood = null; }
  renderMood();
}

function initUi() {
  $('heroImg').onerror = () => $('hero').classList.add('noimg');
  $('heroImg').onload = () => $('hero').classList.remove('noimg');
  $('modalOk').onclick = () => { $('modal').hidden = true; };
  $('fightBtn').onclick = startBattle;
  const togglePause = () => {
    S.paused = !S.paused;
    if (S.paused) { setFace('hug', 1); say('nap time'); } else { setFace('arf', 1); say('zoom!'); ui.waitT = 0.5; }
    afterChange();
  };
  $('pauseBtn').onclick = togglePause;
  $('pausedVeil').onclick = togglePause;
  document.addEventListener('keydown', (e) => { if ((e.key === ' ' || e.key === 'p') && e.target === document.body) { e.preventDefault(); togglePause(); } });
  $('lvlDown').onclick = () => { S.level = Math.max(1, S.level - 1); afterChange(); };
  $('lvlUp').onclick = () => { S.level = Math.min(S.best, S.level + 1); afterChange(); };
  $('lvlMax').onclick = () => { S.level = S.best; afterChange(); };
  $('autoFight').onchange = (e) => { S.auto = e.target.checked; ui.waitT = 0.3; afterChange(); };
  $('pushOn').onchange = (e) => { S.push = e.target.checked; afterChange(); };
  $('rerollBtn').onclick = () => {
    const rp = rerollPrice(S.best);
    if (S.gold < rp) return;
    S.gold -= rp;
    rollShop(S);
    setFace('doubt', 0.8);
    afterChange();
  };
  document.querySelectorAll('#speedBox button').forEach((b) => b.onclick = () => {
    ui.speed = Number(b.dataset.speed);
    document.querySelectorAll('#speedBox button').forEach((x) => x.classList.toggle('on', x === b));
  });
  document.querySelectorAll('.tabs button').forEach((b) => b.onclick = () => {
    document.querySelectorAll('.tabs button, .tab').forEach((x) => x.classList.remove('on'));
    b.classList.add('on');
    $('tab-' + b.dataset.tab).classList.add('on');
  });
  let t = 0;
  setInterval(() => { $('tagline').textContent = TAGLINES[++t % TAGLINES.length]; }, 12000);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) { ui.hiddenAt = Date.now(); save(); }
    else if (ui.hiddenAt) { const s = (Date.now() - ui.hiddenAt) / 1000; ui.hiddenAt = 0; catchUp(s); renderAll(); }
  });
}

if (typeof window !== 'undefined' && typeof document !== 'undefined') {
  (async () => {
    initUi();
    await refreshMood();
    await load();
    renderAlbum();
    renderLog();
    renderAll();
    last = performance.now();
    ui.waitT = 1;
    requestAnimationFrame(tick);
    setInterval(refreshMood, 60000);
    setInterval(save, 20000);
  })();
}
if (typeof module !== 'undefined') {
  module.exports = {
    ITEMS, ITEM, TIERS, TAGS, TRAINING, POWERUPS, buildHero, createBattle, battleStep, makeFoes, freshState, buffsFor, rollOffer, choosePower,
    gainItem, rollShop, buyShop, buyTraining, resolveFight, simulateAway, equippedItems, slotsFor, trainCost,
    shopPrice, scrapValue, isBoss, setState: (s) => { S = s; }, getState: () => S,
  };
}

/* Seb's Epic Auto Zoomies: a tiny parody autobattler starring Seb. Plain JS, no build step. */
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
  common: { name: 'Common', cost: 3, color: '#b8aed0' },
  rare: { name: 'Rare', cost: 5, color: '#4fb3ff' },
  epic: { name: 'Epic', cost: 8, color: '#c77dff' },
  legendary: { name: 'Legendary', cost: 12, color: '#ffc83d' },
};

const LEVEL_MULT = [1, 1.8, 3];
const MAX_LEVEL = 3;
const stunScale = (lvl) => 1 + 0.25 * (lvl - 1);

// stats are per ★1 and scale with LEVEL_MULT. fx: {every|start, kind, amt}. text(m, lvl) describes the item.
const ITEMS = [
  // common
  { id: 'slipper', name: 'Chewed Slipper', emoji: '🥿', tier: 'common', tags: ['chomp'], stats: { dmg: 4 }, text: (m) => `+${r(4 * m)} damage` },
  { id: 'duck', name: 'Squeaky Duck', emoji: '🐤', tier: 'common', tags: ['squeak'], fx: [{ every: 5, kind: 'stun', amt: 0.8 }], text: (m, l) => `Every 5s: stun the foe for ${(0.8 * stunScale(l)).toFixed(1)}s` },
  { id: 'blanket', name: 'Dog Blanket', emoji: '🧶', tier: 'common', tags: ['fluff'], stats: { hp: 30 }, text: (m) => `+${r(30 * m)} max HP` },
  { id: 'ball', name: 'Tennis Ball', emoji: '🎾', tier: 'common', tags: ['zoom'], stats: { aps: 0.15 }, text: (m) => `+${r(15 * m)}% attack speed` },
  { id: 'kibble', name: 'Kibble Bowl', emoji: '🥣', tier: 'common', tags: ['snack'], fx: [{ every: 2, kind: 'heal', amt: 4 }], text: (m) => `Every 2s: heal ${r(4 * m)}` },
  { id: 'collar', name: 'Glitter Collar', emoji: '📿', tier: 'common', tags: ['sparkle'], stats: { crit: 0.08 }, text: (m) => `+${r(8 * m)}% crit chance` },
  { id: 'bandana', name: 'Drool Bandana', emoji: '🧣', tier: 'common', tags: ['slobber'], stats: { slobberOnHit: 1 }, text: (m) => `Bites add ${(1 * m).toFixed(1)} slobber` },
  { id: 'stick', name: 'A Really Good Stick', emoji: '🪵', tier: 'common', tags: ['chomp', 'zoom'], stats: { dmg: 2, aps: 0.06 }, text: (m) => `+${r(2 * m)} damage, +${r(6 * m)}% attack speed` },
  // rare
  { id: 'bone', name: 'Rubber Bone', emoji: '🦴', tier: 'rare', tags: ['chomp', 'squeak'], stats: { dmg: 4 }, fx: [{ every: 6, kind: 'stun', amt: 0.5 }], text: (m, l) => `+${r(4 * m)} damage. Every 6s: stun for ${(0.5 * stunScale(l)).toFixed(1)}s` },
  { id: 'cushion', name: 'Couch Cushion', emoji: '🛋️', tier: 'rare', tags: ['fluff'], stats: { startShield: 45, armor: 1 }, text: (m) => `Start each fight with ${r(45 * m)} shield. +${r(1 * m)} armor` },
  { id: 'frisbee', name: 'Frisbee', emoji: '🥏', tier: 'rare', tags: ['zoom', 'chomp'], fx: [{ every: 4, kind: 'hit', amt: 18 }], text: (m) => `Every 4s: throw it for ${r(18 * m)} damage` },
  { id: 'pizza', name: 'Leftover Pizza', emoji: '🍕', tier: 'rare', tags: ['snack'], stats: { lowHeal: 50 }, text: (m) => `Once per fight, below 50% HP: heal ${r(50 * m)}` },
  { id: 'laser', name: 'Laser Pointer', emoji: '🔴', tier: 'rare', tags: ['zoom', 'sparkle'], stats: { aps: 0.18, crit: 0.05 }, text: (m) => `+${r(18 * m)}% attack speed, +${r(5 * m)}% crit` },
  { id: 'mud', name: 'Mud Puddle', emoji: '🟤', tier: 'rare', tags: ['slobber', 'fluff'], stats: { armor: 2, slobberOnHit: 1 }, text: (m) => `+${r(2 * m)} armor. Bites add ${(1 * m).toFixed(1)} slobber` },
  { id: 'spikes', name: 'Spiky Collar', emoji: '⛓️', tier: 'rare', tags: ['chomp', 'fluff'], stats: { thorns: 4, hp: 15 }, text: (m) => `When hit, deal ${r(4 * m)} back. +${r(15 * m)} max HP` },
  { id: 'hammer', name: 'Squeaky Hammer', emoji: '🔨', tier: 'rare', tags: ['squeak'], fx: [{ every: 3, kind: 'hit', amt: 12 }, { every: 3, kind: 'stun', amt: 0.3 }], text: (m, l) => `Every 3s: bonk for ${r(12 * m)} damage and stun for ${(0.3 * stunScale(l)).toFixed(1)}s` },
  { id: 'pouch', name: 'Treat Pouch', emoji: '👝', tier: 'rare', tags: ['snack'], stats: { winGold: 2, regen: 1 }, text: (m) => `+${r(2 * m)} treats after each win. Heal ${r(1 * m)}/s` },
  // epic
  { id: 'roomba', name: 'Roomba Saddle', emoji: '🤖', tier: 'epic', tags: ['zoom'], stats: { aps: 0.4 }, text: (m) => `+${r(40 * m)}% attack speed` },
  { id: 'cheese', name: 'Whole Cheese Wheel', emoji: '🧀', tier: 'epic', tags: ['snack', 'fluff'], stats: { hp: 50, regen: 3 }, text: (m) => `+${r(50 * m)} max HP. Heal ${r(3 * m)}/s` },
  { id: 'sock', name: 'Sock of Destiny', emoji: '🧦', tier: 'epic', tags: ['sparkle', 'chomp'], stats: { critX: 1, crit: 0.05 }, text: (m) => `Crits deal +${(1 * m).toFixed(1)}× more. +${r(5 * m)}% crit` },
  { id: 'cape', name: 'Bath Towel Cape', emoji: '🦸', tier: 'epic', tags: ['fluff', 'squeak'], stats: { startShield: 60 }, fx: [{ arrive: true, kind: 'stun', amt: 1.2 }], text: (m, l) => `Start with ${r(60 * m)} shield. Each new foe is stunned for ${(1.2 * stunScale(l)).toFixed(1)}s` },
  { id: 'hose', name: 'Garden Hose', emoji: '🚿', tier: 'epic', tags: ['slobber'], fx: [{ every: 3, kind: 'slobber', amt: 4 }], text: (m) => `Every 3s: add ${r(4 * m)} slobber` },
  { id: 'mailbag', name: 'The Mailman’s Bag', emoji: '📬', tier: 'epic', tags: ['chomp'], stats: { dmg: 8, dmgPerChomp: 0.08 }, text: (m) => `+${r(8 * m)} damage. +${r(8 * m)}% damage per Chomp item` },
  // legendary
  { id: 'goldbone', name: 'Golden Bone', emoji: '🏆', tier: 'legendary', tags: ['chomp', 'sparkle'], stats: { dmg: 14, crit: 0.15 }, text: (m) => `+${r(14 * m)} damage, +${r(15 * m)}% crit` },
  { id: 'brain', name: 'Pup AI Brain', emoji: '🧠', tier: 'legendary', tags: ['squeak', 'sparkle'], fx: [{ every: 4, kind: 'stunCrit', amt: 1 }], text: (m, l) => `Every 4s: stun for ${stunScale(l).toFixed(1)}s and the next bite is a crit` },
  { id: 'bellyrub', name: 'Infinite Belly Rub', emoji: '🤲', tier: 'legendary', tags: ['snack', 'fluff'], fx: [{ every: 2, kind: 'healPct', amt: 0.04 }], stats: { hp: 40 }, text: (m) => `Every 2s: heal ${r(4 * m)}% max HP. +${r(40 * m)} max HP` },
  { id: 'crystal', name: 'Zoomies Crystal', emoji: '💎', tier: 'legendary', tags: ['zoom', 'slobber'], stats: { aps: 0.5, slobberOnHit: 2 }, text: (m) => `+${r(50 * m)}% attack speed. Bites add ${r(2 * m)} slobber` },
];
const ITEM = Object.fromEntries(ITEMS.map((i) => [i.id, i]));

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
const TRAIT_TEXT = {
  fast: 'Fast', armor: 'Armored', regen: 'Regenerates', heavy: 'Hits hard', thorns: 'Thorny', squeaky: 'Stuns Seb',
  enrage: 'Enrages', big: 'Big', explode: 'Explodes',
};
const ROUNDS = 15;
const ROUNDS_PER_ZONE = 3;
const START_HEARTS = 4;
const START_GOLD = 10;
const REROLL_COST = 1;
const SHOP_SIZE = 5;
const FATIGUE_AT = 25;

const MOODS = {
  bubbly: ['+2 treats at the start of a run', { gold: 2 }], happy: ['+2 treats at the start of a run', { gold: 2 }],
  content: ['+10 max HP', { hp: 10 }], grumpy: ['+2 damage', { dmg: 2 }],
  sad: ['+25 max HP', { hp: 25 }], sleepy: ['first reroll in each shop is free', { freeReroll: 1 }], meh: ['no buff', {}],
};

const LINES = {
  kill: ['arf!', 'bork', 'gottem', 'nom', 'too easy', 'next!', 'mine now', '*tail wag*'],
  boss: ['oh no', 'big one', 'brave pup mode', 'ok slightly scared'],
  hurt: ['ow', 'rude', 'hey!!', 'not the fluff'],
  buy: ['ooh', 'mine', 'shiny', 'I just think it’s neat', 'want'],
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
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
function fmt(n) {
  if (n < 1000) return n < 10 ? (Math.round(n * 10) / 10).toString() : Math.floor(n).toString();
  return (n / 1000).toFixed(n < 10000 ? 1 : 0) + 'K';
}
const zoneOf = (round) => ZONES[clamp(Math.floor((round - 1) / ROUNDS_PER_ZONE), 0, ZONES.length - 1)];
const isBossRound = (round) => round % ROUNDS_PER_ZONE === 0;
const slotsFor = (round) => 5 + (round > 3 ? 1 : 0) + (round > 9 ? 1 : 0);
const MAX_SLOTS = 7;
const incomeFor = (round) => 7 + Math.floor(round / 3) * 2;
const sellValue = (it) => Math.max(1, Math.floor((TIERS[ITEM[it.id].tier].cost * it.level) / 2));

// =====================================================================
// Build: items -> Seb's stats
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

function buildHero(items, moodBuff = {}) {
  const h = {
    maxHp: 100 + (moodBuff.hp || 0), dmg: 5 + (moodBuff.dmg || 0), aps: 1, apsPct: 0, crit: 0.05, critX: 2, armor: 0, regen: 0,
    thorns: 0, slobberOnHit: 0, slobberMult: 1, startShield: 0, lowHeal: 0, winGold: 0,
    dmgPct: 0, hpPct: 0, regenPct: 0, stunEvery: 0, stunDur: 0, stunVuln: 0, dmgPerChomp: 0, fx: [],
  };
  const counts = tagCounts(items);
  for (const it of items) {
    const def = ITEM[it.id];
    const m = LEVEL_MULT[it.level - 1];
    for (const [k, v] of Object.entries(def.stats || {})) {
      if (k === 'hp') h.maxHp += v * m;
      else h[k] += v * m;
    }
    for (const f of def.fx || []) {
      const amt = f.kind === 'stun' || f.kind === 'stunCrit' ? f.amt * stunScale(it.level) : f.amt * m;
      h.fx.push({ ...f, amt, src: def.emoji, t: 0 });
    }
  }
  const { active } = activeSets(items);
  for (const [t, lvl] of Object.entries(active)) {
    for (const [k, v] of Object.entries(SET_BONUS[t][lvl - 1])) {
      if (REPLACE_KEYS.has(k)) h[k] = v;
      else h[k] += v;
    }
  }
  h.dmgPct += h.dmgPerChomp * counts.chomp;
  h.dmg *= 1 + h.dmgPct;
  h.aps *= 1 + h.apsPct;
  h.maxHp *= 1 + h.hpPct;
  h.crit = Math.min(0.85, h.crit);
  return h;
}

// =====================================================================
// Foes
// =====================================================================
function makeFoes(round, rnd = Math.random) {
  const zone = zoneOf(round);
  const boss = isBossRound(round);
  const n = boss ? 1 : round <= 2 ? 1 : round <= 5 ? 1 + (rnd() < 0.5 ? 1 : 0) : 2 + (rnd() < 0.4 ? 1 : 0);
  const share = boss ? 1 : [1, 0.7, 0.52][n - 1];
  const foes = [];
  for (let i = 0; i < n; i++) {
    const [name, emoji, traits] = boss ? zone.boss : pick(zone.foes, rnd);
    let hp = 42 * Math.pow(1.215, round - 1) * share * (boss ? 2.1 : 1);
    let dmg = 5 * Math.pow(1.165, round - 1) * (boss ? 1.25 : 1) * (n > 1 ? 0.8 : 1);
    let aps = 0.9;
    if (traits.includes('big')) hp *= 1.4;
    if (traits.includes('heavy')) { dmg *= 1.4; aps *= 0.8; }
    if (traits.includes('fast')) { aps *= 1.5; dmg *= 0.75; }
    foes.push({
      name, emoji, traits, boss, hp, maxHp: hp, dmg, aps,
      armor: traits.includes('armor') ? 1 + round * 0.35 : 0,
      regen: traits.includes('regen') ? 0.015 : 0,
      thorns: traits.includes('thorns') ? 0.1 : 0,
    });
  }
  return foes;
}

// =====================================================================
// Battle engine (pure: no DOM). Events go to `emit`.
// =====================================================================
function createBattle(items, round, moodBuff, rnd = Math.random, emit = () => {}) {
  const h = buildHero(items, moodBuff);
  return {
    h, round, t: 0, rnd, emit, over: false, won: false,
    hp: h.maxHp, shield: h.startShield, atkT: 0, stunT: 0, lowUsed: false, nextCrit: false, setStunT: 0,
    foes: makeFoes(round, rnd), fi: 0, gap: 0.6, foeAtkT: 0, foeStun: 0, slob: 0, slobAcc: 0, foeT: 0, squeakT: 0,
  };
}
const curFoe = (B) => B.foes[B.fi];

function dealToFoe(B, amount, kind) {
  const f = curFoe(B);
  if (!f || B.over) return 0;
  let d = amount;
  if (kind !== 'slobber') d = Math.max(1, d - f.armor);
  if (B.foeStun > 0 && B.h.stunVuln) d *= 1 + B.h.stunVuln;
  f.hp -= d;
  B.emit('foeHit', { d, kind });
  if (f.thorns && kind === 'bite') hurtSeb(B, d * f.thorns, 'thorns');
  if (f.hp <= 0 && !B.over) killFoe(B);
  return d;
}

function hurtSeb(B, amount, kind) {
  if (B.over) return;
  let d = kind === 'hit' ? Math.max(1, amount - B.h.armor) : amount;
  const total = d;
  const absorbed = Math.min(B.shield, d);
  B.shield -= absorbed;
  d -= absorbed;
  B.hp -= d;
  B.emit('sebHit', { d: total, kind, absorbed });
  if (B.h.lowHeal && !B.lowUsed && B.hp > 0 && B.hp < B.h.maxHp * 0.5) {
    B.lowUsed = true;
    heal(B, B.h.lowHeal, '🍕');
  }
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
  B.slob = 0;
  B.foeStun = 0;
  B.gap = 0.5;
  B.foeT = 0;
  B.foeAtkT = 0;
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
    case 'hit': if (foe) { B.emit('proc', { src: f.src }); dealToFoe(B, f.amt * (1 + B.h.dmgPct), 'proc'); } break;
    case 'slobber': if (foe) { B.slob += f.amt; B.emit('proc', { src: f.src }); } break;
  }
}

function battleStep(B, dt) {
  if (B.over) return;
  B.t += dt;
  const h = B.h;
  const regen = h.regen + h.regenPct * h.maxHp;
  if (regen) B.hp = Math.min(h.maxHp, B.hp + regen * dt);
  // Bedtime: long fights make everyone sleepy, so nothing stalls forever.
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
      dealToFoe(B, B.slob * 0.3 * h.slobberMult * (1 + 0.08 * (B.round - 1)), 'slobber');
      if (B.over || curFoe(B) !== foe) return;
    }
  }
  if (B.stunT > 0) B.stunT -= dt;
  else {
    B.atkT += dt;
    const iv = 1 / h.aps;
    while (B.atkT >= iv) {
      B.atkT -= iv;
      let d = h.dmg;
      const crit = B.nextCrit || B.rnd() < h.crit;
      B.nextCrit = false;
      if (crit) d *= h.critX;
      B.slob += h.slobberOnHit;
      B.emit('bite', { crit });
      dealToFoe(B, d, 'bite');
      if (B.over || curFoe(B) !== foe) return;
    }
  }
  if (foe.regen) foe.hp = Math.min(foe.maxHp, foe.hp + foe.maxHp * foe.regen * dt);
  if (B.foeStun > 0) { B.foeStun -= dt; return; }
  if (foe.traits.includes('squeaky')) {
    B.squeakT += dt;
    if (B.squeakT >= 5) { B.squeakT = 0; B.stunT = 0.5; B.emit('sebStunned', {}); }
  }
  B.foeAtkT += dt;
  const fiv = 1 / foe.aps;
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
// Run state
// =====================================================================
const SAVE_KEY = 'seb-auto-zoomies';
let mood = null;
const moodBuff = () => (mood && MOODS[mood] ? MOODS[mood][1] : {});

function freshMeta() {
  return { v: 2, run: null, runs: 0, victories: 0, bestRound: 0, album: {}, legends: [], savedAt: Date.now() };
}
function newRun(buff = moodBuff()) {
  return { round: 1, hearts: START_HEARTS, gold: START_GOLD + (buff.gold || 0), items: [], shop: [], wins: 0, phase: 'shop', rerolls: 0, lastResult: null };
}
let M = freshMeta();

function shopOdds(round) {
  if (round <= 3) return { common: 80, rare: 20, epic: 0, legendary: 0 };
  if (round <= 6) return { common: 55, rare: 35, epic: 10, legendary: 0 };
  if (round <= 9) return { common: 35, rare: 40, epic: 22, legendary: 3 };
  if (round <= 12) return { common: 20, rare: 40, epic: 32, legendary: 8 };
  return { common: 10, rare: 35, epic: 40, legendary: 15 };
}
function rollShop(run, rnd = Math.random) {
  const odds = shopOdds(run.round);
  run.shop = [];
  for (let i = 0; i < SHOP_SIZE; i++) {
    let x = rnd() * 100, tier = 'common';
    for (const [t, w] of Object.entries(odds)) { if (x < w) { tier = t; break; } x -= w; }
    run.shop.push({ id: pick(ITEMS.filter((it) => it.tier === tier), rnd).id, sold: false });
  }
}
function canBuy(run, idx) {
  const o = run.shop[idx];
  if (!o || o.sold) return 'gone';
  if (run.gold < TIERS[ITEM[o.id].tier].cost) return 'gold';
  if (run.items.some((it) => it.id === o.id && it.level < MAX_LEVEL)) return 'ok';
  if (run.items.length >= slotsFor(run.round)) return 'full';
  return 'ok';
}
function buyOffer(run, idx) {
  if (canBuy(run, idx) !== 'ok') return null;
  const o = run.shop[idx];
  run.gold -= TIERS[ITEM[o.id].tier].cost;
  o.sold = true;
  const owned = run.items.find((it) => it.id === o.id && it.level < MAX_LEVEL);
  if (owned) { owned.level++; return { merged: owned }; }
  const it = { id: o.id, level: 1 };
  run.items.push(it);
  return { added: it };
}
function sellItem(run, i) {
  const it = run.items[i];
  if (!it) return 0;
  const v = sellValue(it);
  run.gold += v;
  run.items.splice(i, 1);
  return v;
}
function finishBattle(run, won, buff = moodBuff()) {
  const h = buildHero(run.items, buff);
  let income = incomeFor(run.round);
  if (won) { run.wins++; income += 2 + Math.round(h.winGold); } else run.hearts -= 1;
  run.lastResult = { won, round: run.round, income };
  if (run.hearts <= 0) { run.phase = 'over'; return; }
  if (run.round >= ROUNDS) { run.phase = won ? 'victory' : 'over'; return; }
  run.round++;
  run.gold += income;
  run.rerolls = 0;
  rollShop(run);
  run.phase = 'shop';
}

// =====================================================================
// UI (browser only)
// =====================================================================
const $ = (id) => document.getElementById(id);
const stickerSrc = (name) => `stickers/${name}.png`;
const ui = { face: 'all_ears', faceT: 0, shownFace: null, battle: null, speed: 1, selected: -1, endT: 0 };

function setFace(sticker, secs) { ui.face = sticker; ui.faceT = secs; collect(sticker); }
function baseFace() {
  const B = ui.battle;
  const run = M.run;
  if (B) {
    if (B.over) return B.won ? 'laughing' : 'puppy_eyes';
    if (B.hp < B.h.maxHp * 0.3) return 'flustered';
    const f = curFoe(B);
    if (f && f.boss) return 'doubt';
    return 'playful_nibble';
  }
  if (!run) return 'hello';
  if (run.phase === 'victory') return 'uno_reverse';
  if (run.phase === 'over') return 'puppy_eyes';
  return 'all_ears';
}
function collect(sticker) {
  if (!STICKERS[sticker] || M.album[sticker]) return;
  M.album[sticker] = Date.now();
  renderAlbum();
}
function legend(text) {
  M.legends.unshift([Date.now(), text]);
  M.legends.length = Math.min(M.legends.length, 60);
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
      if (blocked && Math.random() < 0.1) setFace('hug', 0.6);
      if (Math.random() < 0.06) say(pick(LINES.hurt));
      break;
    }
    case 'heal': floater('+' + fmt(e.d), 'heal', 'hero'); if (e.src === '🍕') setFace('pizza_goblin', 1.2); else if (Math.random() < 0.1) setFace('ice_cream', 0.6); break;
    case 'stun': floater((e.src || '') + ' stun!', 'proc', 'enemy'); if (Math.random() < 0.3) setFace('arf', 0.6); break;
    case 'proc': floater(e.src, 'proc', 'enemy'); break;
    case 'sebStunned': floater('stunned!', 'ouch', 'hero'); setFace('flustered', 0.5); break;
    case 'kill':
      $('enemy').classList.add('gone');
      if (Math.random() < 0.3) say(pick(LINES.kill));
      setFace(Math.random() < 0.06 ? 'derp' : 'blep', 0.7);
      if (e.foe.boss) legend(`Seb defeated ${e.foe.name}. Bards are composing. Badly.`);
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
  const run = M.run;
  if (!run || run.phase !== 'shop') return;
  if (!run.items.length) { say('I should buy something first'); setFace('doubt', 1.2); return; }
  run.phase = 'battle';
  ui.selected = -1;
  ui.endT = 0;
  ui.battle = createBattle(run.items, run.round, moodBuff(), Math.random, onBattleEvent);
  $('enemy').classList.add('gone');
  renderAll();
}

function endBattle() {
  const B = ui.battle;
  const run = M.run;
  const won = B.won;
  const round = run.round;
  ui.battle = null;
  finishBattle(run, won);
  M.bestRound = Math.max(M.bestRound, won ? round : round - 1);
  const build = run.items.map((i) => ITEM[i.id].emoji + '★'.repeat(i.level)).join(' ');
  if (run.phase === 'victory') {
    M.victories++;
    legend(`Seb beat THE BATH and won the run with ${run.hearts} ♥ left. Build: ${build}`);
    setFace('uno_reverse', 4);
    modal('uno_reverse', 'Victory! THE BATH is defeated', `Seb conquered the whole house with ${run.hearts} ♥ left. Legends will be sung.`, true);
  } else if (run.phase === 'over') {
    legend(`Run over at fight ${round} (${zoneOf(round).name}) after ${run.wins} wins. Build: ${build}`);
    setFace('puppy_eyes', 4);
    const title = run.hearts <= 0 ? 'Out of hearts' : `${zoneOf(round).boss[0]} wins this time`;
    modal('puppy_eyes', title, `Seb made it to fight ${round} with ${run.wins} wins. He is still a very good pup. Try another build?`, true);
  } else {
    setFace(won ? (isBossRound(round) ? 'neat' : 'laughing') : 'shy_fingers', 2);
    toast(won ? `Won! +${run.lastResult.income} 🦴` : `Lost a heart. +${run.lastResult.income} 🦴`);
    if (round === 3 || round === 9) toast(`${won ? 'Won!' : 'Lost a heart.'} +${run.lastResult.income} 🦴 · New backpack slot!`);
  }
  save();
  renderAll();
}

function toast(text) {
  const t = $('toast');
  t.textContent = text;
  t.hidden = false;
  clearTimeout(ui.toastT);
  ui.toastT = setTimeout(() => { t.hidden = true; }, 2400);
}
function modal(sticker, title, text, newRun = false) {
  $('modalNewRun').hidden = !newRun;
  $('modalImg').hidden = false;
  $('modalImg').src = stickerSrc(sticker);
  $('modalTitle').textContent = title;
  $('modalText').textContent = text;
  $('modal').hidden = false;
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

function renderShop() {
  const run = M.run;
  const box = $('shop');
  if (!run || run.phase !== 'shop') {
    box.innerHTML = run && run.phase === 'battle' ? '<p class="hint">The shop is closed while Seb fights.</p>' : '';
    return;
  }
  box.innerHTML = run.shop.map((o, i) => {
    const d = ITEM[o.id];
    const st = canBuy(run, i);
    const owned = run.items.find((it) => it.id === o.id);
    const upgrade = owned && owned.level < MAX_LEVEL && !o.sold;
    const note = o.sold ? 'Bought' : upgrade ? `Owned: buying makes it ★${owned.level + 1}` : owned ? 'Owned at ★3' : st === 'full' ? 'Backpack full' : '';
    return `<button class="offer ${o.sold ? 'sold' : ''} ${st !== 'ok' ? 'cant' : ''} ${upgrade ? 'upgrade' : ''}" data-i="${i}" ${o.sold ? 'disabled' : ''} style="--tier:${TIERS[d.tier].color}">
      ${itemCard(o.id, upgrade ? owned.level + 1 : 0)}
      <div class="price">${TIERS[d.tier].cost} 🦴</div>${note ? `<div class="note">${note}</div>` : ''}</button>`;
  }).join('');
  box.querySelectorAll('.offer').forEach((b) => b.onclick = () => {
    const i = Number(b.dataset.i);
    const st = canBuy(run, i);
    if (st === 'gold') { say('need more treats'); setFace('puppy_eyes', 1); return; }
    if (st === 'full') { say('backpack is full. sell something?'); setFace('shy_fingers', 1.2); return; }
    const res = buyOffer(run, i);
    if (!res) return;
    if (res.merged) { setFace('energy_butler', 1.2); say(`★${res.merged.level}!`); }
    else { setFace(Math.random() < 0.5 ? 'neat' : 'head_pat', 1); if (Math.random() < 0.4) say(pick(LINES.buy)); }
    save();
    renderAll();
  });
}

function renderBackpack() {
  const run = M.run;
  const slots = run ? slotsFor(run.round) : 5;
  const items = run ? run.items : [];
  let html = '';
  for (let i = 0; i < slots; i++) {
    const it = items[i];
    html += it
      ? `<button class="slot ${ui.selected === i ? 'sel' : ''}" data-i="${i}" style="--tier:${TIERS[ITEM[it.id].tier].color}" title="${escapeHtml(ITEM[it.id].name)}"><span>${ITEM[it.id].emoji}</span><small>${'★'.repeat(it.level)}</small></button>`
      : '<div class="slot empty"></div>';
  }
  for (let i = slots; i < MAX_SLOTS; i++) html += `<div class="slot locked" title="Unlocks after ${i === 5 ? 'the first boss' : 'the third boss'}">🔒</div>`;
  $('backpack').innerHTML = html;
  $('backpack').querySelectorAll('button.slot').forEach((b) => b.onclick = () => {
    ui.selected = ui.selected === Number(b.dataset.i) ? -1 : Number(b.dataset.i);
    renderBackpack();
  });
  const sel = items[ui.selected];
  const det = $('detail');
  if (sel) {
    const canSell = run.phase === 'shop';
    det.innerHTML = `<div class="itemcard" style="--tier:${TIERS[ITEM[sel.id].tier].color}">${itemCard(sel.id, sel.level)}</div>
      <button id="sellBtn" class="ghost" ${canSell ? '' : 'disabled'}>Sell for ${sellValue(sel)} 🦴</button>`;
    det.hidden = false;
    $('sellBtn').onclick = () => {
      const v = sellItem(run, ui.selected);
      ui.selected = -1;
      setFace('shy_fingers', 1);
      toast(`Sold for ${v} 🦴`);
      save();
      renderAll();
    };
  } else det.hidden = true;
  $('slotCount').textContent = `${items.length}/${slots}`;
}

function renderSets() {
  const items = M.run ? M.run.items : [];
  const { counts, active } = activeSets(items);
  const keys = Object.keys(TAGS).filter((t) => counts[t]).sort((a, b) => counts[b] - counts[a]);
  const unused = Object.keys(TAGS).filter((t) => !counts[t]);
  $('unusedSets').innerHTML = keys.length
    ? (unused.length ? 'Other sets: ' + unused.map((t) => `<span class="chip" title="${TAGS[t].tiers.map(([n, x]) => `${n}: ${x}`).join(' · ')}">${TAGS[t].icon} ${TAGS[t].name}</span>`).join('') : '')
    : 'Every item has tags. Own 2, 4 or 6 items with the same tag to unlock its set bonus.';
  $('sets').innerHTML = keys.map((t) => {
    const lvl = active[t] || 0;
    const tiers = TAGS[t].tiers.map(([n, txt], i) => `<span class="${i < lvl ? 'on' : ''}">${n}: ${txt}</span>`).join('');
    return `<div class="set ${lvl ? 'active' : counts[t] ? 'some' : ''}"><b>${TAGS[t].icon} ${TAGS[t].name} <em>${counts[t]}</em></b><div class="tiers">${tiers}</div></div>`;
  }).join('');
}

function renderStats() {
  const items = M.run ? M.run.items : [];
  const h = buildHero(items, moodBuff());
  const dps = h.dmg * h.aps * (1 + h.crit * (h.critX - 1));
  $('stats').innerHTML = [
    ['❤️', 'HP', fmt(h.maxHp)], ['🦷', 'Bite', fmt(h.dmg)], ['⚡', 'Bites/s', h.aps.toFixed(2)],
    ['✨', 'Crit', `${pct(h.crit)} ×${h.critX.toFixed(1)}`], ['🛡', 'Armor', fmt(h.armor)], ['📈', 'Bite DPS', fmt(dps)],
  ].map(([i, k, v]) => `<div><span>${i} ${k}</span><b>${v}</b></div>`).join('');
}

function renderTop() {
  const run = M.run;
  $('gold').textContent = run ? run.gold : 0;
  $('hearts').textContent = run ? '♥'.repeat(Math.max(0, run.hearts)) + '♡'.repeat(Math.max(0, START_HEARTS - run.hearts)) : '';
  $('wins').textContent = M.victories;
  const round = run ? run.round : 1;
  const zone = zoneOf(round);
  $('zoneName').textContent = zone.name;
  $('stageLabel').textContent = run ? `Fight ${round}/${ROUNDS}${isBossRound(round) ? ' · BOSS' : ''} · ${run.wins} wins` : '';
  const arena = $('arena');
  if (arena.dataset.zone !== zone.name) {
    arena.dataset.zone = zone.name;
    arena.style.setProperty('--sky1', zone.sky[0]);
    arena.style.setProperty('--sky2', zone.sky[1]);
    arena.style.setProperty('--ground', zone.ground);
  }
  const phase = run ? run.phase : 'none';
  $('fightBtn').hidden = phase !== 'shop';
  $('fightBtn').textContent = isBossRound(round) ? `👑 Fight the boss` : `⚔️ Fight!`;
  $('newRunBtn').hidden = !(phase === 'over' || phase === 'victory' || !run);
  $('rerollBtn').hidden = phase !== 'shop';
  const free = moodBuff().freeReroll && run && run.rerolls === 0;
  $('rerollBtn').textContent = free ? '🎲 Reroll (free)' : `🎲 Reroll (${REROLL_COST} 🦴)`;
  $('rerollBtn').disabled = !run || (!free && run.gold < REROLL_COST);
  $('speedBox').hidden = phase !== 'battle';
  $('shopPanel').classList.toggle('dim', phase === 'battle');
  $('nextUp').textContent = run && phase === 'shop'
    ? (isBossRound(round) ? `Next: boss ${zone.boss[1]} ${zone.boss[0]} (${zone.boss[2].map((t) => TRAIT_TEXT[t]).join(', ')})` : `Next: foes from ${zone.name}`)
    : '';
}

function renderBattle() {
  const B = ui.battle;
  const h = B ? B.h : buildHero(M.run ? M.run.items : [], moodBuff());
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
  const face = ui.faceT > 0 ? ui.face : baseFace();
  if (face !== ui.shownFace) { ui.shownFace = face; $('heroImg').src = stickerSrc(face); collect(face); }
}

function renderAlbum() {
  const names = Object.keys(STICKERS);
  $('album').innerHTML = names.map((k) => `
    <div class="sticker ${M.album[k] ? '' : 'locked'}"><img src="${stickerSrc(k)}" alt="" onerror="this.style.visibility='hidden'"><div>${M.album[k] ? STICKERS[k] : '???'}</div></div>`).join('');
  $('albumCount').textContent = `${names.filter((k) => M.album[k]).length} of ${names.length} found.`;
}
function renderLog() {
  $('log').innerHTML = M.legends.map(([t, text]) => {
    const d = new Date(t);
    return `<li><time>${d.toLocaleDateString([], { day: 'numeric', month: 'short' })} ${d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</time>${escapeHtml(text)}</li>`;
  }).join('') || '<li>No legends yet. Go bite something.</li>';
  $('record').textContent = `Runs: ${M.runs} · Victories: ${M.victories} · Best: fight ${M.bestRound}/${ROUNDS}`;
}
function renderMood() {
  const m = mood && MOODS[mood];
  $('moodPill').hidden = !m;
  if (m) $('mood').textContent = `Pup is ${mood}: ${m[0]}`;
}
function renderAll() { renderTop(); renderShop(); renderBackpack(); renderSets(); renderStats(); renderBattle(); }

// ---------- loop ----------
let last = 0;
function tick() {
  const now = performance.now();
  const dt = Math.min(0.25, (now - last) / 1000);
  last = now;
  if (ui.faceT > 0) ui.faceT -= dt;
  const B = ui.battle;
  if (B) {
    let sim = dt * ui.speed;
    while (sim > 0 && !B.over) { const d = Math.min(0.05, sim); battleStep(B, d); sim -= d; }
    if (B.over) { ui.endT += dt; if (ui.endT > 1.2) endBattle(); }
  }
  renderBattle();
  requestAnimationFrame(tick);
}

// ---------- saving ----------
async function save() {
  M.savedAt = Date.now();
  const body = JSON.stringify(M);
  try { localStorage.setItem(SAVE_KEY, body); } catch {}
  try { await fetch('api/save', { method: 'PUT', headers: { 'content-type': 'application/json' }, body, keepalive: true }); } catch {}
}
async function load() {
  let local = null, remote = null;
  try { local = JSON.parse(localStorage.getItem(SAVE_KEY) || localStorage.getItem('seb-idle-zoomies')); } catch {}
  try { const r = await fetch('api/save'); if (r.ok) remote = await r.json(); } catch {}
  const saves = [local, remote].filter(Boolean);
  const best = saves.filter((x) => x.v === 2).sort((a, b) => (b.savedAt || 0) - (a.savedAt || 0))[0];
  if (best) {
    M = Object.assign(freshMeta(), best);
    if (M.run && M.run.phase === 'battle') M.run.phase = 'shop'; // a fight cut short replays from the shop
    if (!M.run) startRun(); else setFace('hello', 2);
    return;
  }
  const old = saves.find((x) => x.v === 1);
  if (old && old.album) M.album = old.album;
  legend('Seb woke up, stretched, and chose violence (against socks). The journey begins.');
  modal('hello', 'Seb’s Epic Auto Zoomies', 'Shop for items, build Seb a loadout, then press Fight and watch him take on the house by himself. Items that share a tag unlock set bonuses, and buying a copy of an item you own levels it up. 15 fights, 5 bosses, 4 hearts.');
  startRun();
}
function startRun() {
  M.run = newRun();
  M.runs++;
  rollShop(M.run);
  ui.battle = null;
  ui.selected = -1;
  setFace('hello', 2);
  save();
  renderAll();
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
  $('newRunBtn').onclick = () => { $('modal').hidden = true; startRun(); };
  $('modalNewRun').onclick = () => { $('modal').hidden = true; startRun(); };
  $('rerollBtn').onclick = () => {
    const run = M.run;
    const free = moodBuff().freeReroll && run.rerolls === 0;
    if (!free && run.gold < REROLL_COST) return;
    if (!free) run.gold -= REROLL_COST;
    run.rerolls++;
    rollShop(run);
    setFace('doubt', 0.8);
    save();
    renderAll();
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
    requestAnimationFrame(tick);
    setInterval(refreshMood, 60000);
    document.addEventListener('visibilitychange', () => { if (document.hidden) save(); });
  })();
}
if (typeof module !== 'undefined') {
  module.exports = {
    ITEMS, ITEM, TIERS, TAGS, buildHero, createBattle, battleStep, makeFoes, newRun, rollShop, canBuy, buyOffer,
    sellItem, finishBattle, slotsFor, activeSets, tagCounts, sellValue, ROUNDS, MAX_LEVEL, LEVEL_MULT,
  };
}

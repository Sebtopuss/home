/* Seb's Epic Idle Zoomies: a tiny parody idle RPG. Plain JS, no build step. */
'use strict';

// ---------- content ----------
const STICKERS = {
  hello: 'Hello there', all_ears: 'All ears', neat: 'I just think it’s neat', arf: 'Playful arf',
  blep: 'Cheeky blep', derp: 'Certified goofball', playful_nibble: 'Affectionate nom', uno_reverse: 'Uno reverse',
  hug: 'Big warm hug', head_pat: 'Pat pat', puppy_eyes: 'Please?', shy_fingers: 'Shy little ask',
  flustered: 'Flustered wiggle', arms_crossed: 'Not impressed', doubt: 'Press X to doubt', sparkle: 'Sparkle mode',
  laughing: 'Happy tears', energy_butler: 'Energy butler', ice_cream: 'Treat time', pizza_goblin: 'Pizza goblin',
};

const ZONES = [
  { name: 'The Living Room', ground: '#2b2140', sky: ['#2a1f48', '#120d1d'],
    foes: [['Dust Bunny', '🐰'], ['Lost Sock', '🧦'], ['Remote Under the Couch', '📺'], ['Crumb Gremlin', '🍪']],
    boss: ['Rogue Roomba, Eater of Cables', '🤖'], quip: 'It beeps. It bumps. It must be bitten.' },
  { name: 'The Kitchen', ground: '#3a2a1c', sky: ['#4a2a1a', '#1a0f0a'],
    foes: [['Angry Toaster', '🍞'], ['Feral Onion', '🧅'], ['Rogue Spoon', '🥄'], ['Suspicious Fridge Light', '💡']],
    boss: ['The Oven Timer', '⏲️'], quip: 'BEEP. BEEP. BEEP. The oven is done. So are you.' },
  { name: 'The Laundry Abyss', ground: '#1d2b3a', sky: ['#1a2f4a', '#0a121d'],
    foes: [['Sock Mimic', '🧦'], ['Lint Elemental', '☁️'], ['Hanger Swarm', '🪝'], ['Static Cling', '⚡']],
    boss: ['Spin Cycle Leviathan', '🌀'], quip: '1400 RPM of pure menace.' },
  { name: 'The Attic of Doom', ground: '#2a2a2a', sky: ['#2b2533', '#0b0a0e'],
    foes: [['Cobweb Lurker', '🕸️'], ['Forgotten Box', '📦'], ['Spooky Draft', '👻'], ['Ancient Xbox', '🎮']],
    boss: ['The Spider Under the Rafters', '🕷️'], quip: 'Eight legs. Zero rent paid.' },
  { name: 'The Front Garden', ground: '#1f3a22', sky: ['#24466b', '#0f1d2b'],
    foes: [['Bin Day Raccoon', '🦝'], ['Gossiping Pigeon', '🐦'], ['Garden Troll', '🧌'], ['Sneaky Puddle', '💧']],
    boss: ['The Mailman', '📮'], quip: 'He brings letters. He rings the doorbell. He must be stopped.' },
  { name: 'The Wi-Fi Dead Zone', ground: '#1c1c34', sky: ['#1a1440', '#06050f'],
    foes: [['Buffering Wheel', '⏳'], ['Bulb That Won’t Pair', '💡'], ['404 Ghost', '👻'], ['Surprise Firmware Update', '🔄']],
    boss: ['The Router Reboot', '📡'], quip: 'Have you tried turning Seb off and on again?' },
  { name: 'The Bathroom', ground: '#20363d', sky: ['#1f4a55', '#0a1a1e'],
    foes: [['Rubber Duck', '🦆'], ['Shampoo Bottle', '🧴'], ['Bath Bomb', '💣'], ['Towel Snake', '🐍']],
    boss: ['THE BATH', '🛁'], quip: 'Seb’s oldest, wettest nemesis.' },
];
const LOOP_PREFIX = ['', 'Ascended ', 'Mega ', 'Ultra ', 'Cosmic ', 'Legendary ', 'Absurdly Epic '];
const STAGES_PER_ZONE = 5;
const WAVES = 10;
const BOSS_TIME = 30;

const UPGRADES = [
  { id: 'bite', name: 'Bite Force', sticker: 'playful_nibble', base: 10, growth: 1.14,
    desc: 'More chomp per chomp.', eff: (l) => `${fmt(biteAt(l))} bite` },
  { id: 'fluff', name: 'Extra Fluff', sticker: 'hug', base: 12, growth: 1.14,
    desc: 'Fluff absorbs damage. Science.', eff: (l) => `${fmt(fluffAt(l))} max HP` },
  { id: 'zoom', name: 'Zoomies', sticker: 'energy_butler', base: 40, growth: 1.3, max: 40,
    desc: 'Attack faster. Run in circles.', eff: (l) => `${(1 + 0.1 * l).toFixed(1)} attacks/s` },
  { id: 'crit', name: 'Sparkle Crits', sticker: 'sparkle', base: 35, growth: 1.24, max: 25,
    desc: 'A chance to bite with sparkles.', eff: (l) => `${Math.round(critChance(l) * 100)}% for ×${critMult(l).toFixed(1)}` },
  { id: 'magnet', name: 'Treat Magnet', sticker: 'ice_cream', base: 25, growth: 1.17,
    desc: 'Foes drop more treats. Somehow.', eff: (l) => `×${(1 + 0.15 * l).toFixed(2)} treats` },
  { id: 'snack', name: 'Snack Breaks', sticker: 'pizza_goblin', base: 30, growth: 1.22, max: 25,
    desc: 'Heal while you fight.', eff: (l) => `${(1 + 0.5 * l).toFixed(1)}% HP/s` },
  { id: 'boop', name: 'Boop Power', sticker: 'head_pat', base: 15, growth: 1.15,
    desc: 'Tap the foe to boop it.', eff: (l) => `${Math.round(boopRatio(l) * 100)}% of bite per boop` },
];

const SKILLS = [
  { id: 'arf', name: 'ARF!', sticker: 'arf', unlock: 1, cd: 20, dur: 0,
    desc: 'A bark so loud it does 10× bite.' },
  { id: 'eyes', name: 'Puppy Eyes', sticker: 'puppy_eyes', unlock: 5, cd: 45, dur: 6,
    desc: 'Foes can’t bring themselves to attack. Heals 30%.' },
  { id: 'goblin', name: 'Pizza Goblin', sticker: 'pizza_goblin', unlock: 10, cd: 90, dur: 15,
    desc: '2× treats and 2× zoomies for 15s.' },
];

const MOODS = {
  bubbly: ['+25% treats', { gold: 1.25 }], happy: ['+25% treats', { gold: 1.25 }],
  content: ['+10% everything', { gold: 1.1, bite: 1.1, fluff: 1.1 }], grumpy: ['+25% bite', { bite: 1.25 }],
  sad: ['+25% fluff', { fluff: 1.25 }], sleepy: ['+50% nap treats', { offline: 1.5 }], meh: ['no buff', {}],
};

const LINES = {
  kill: ['arf!', 'bork', 'gottem', 'nom', 'too easy', 'next!', 'is that all', 'mine now', '*tail wag*'],
  boss: ['oh no', 'big one', 'brave pup mode', 'I am not scared', 'ok slightly scared'],
  hurt: ['ow', 'rude', 'hey!!', 'not the fluff'],
  stage: ['I just think it’s neat', 'onward!', 'zoom zoom', 'adventure!!'],
};
const TAGLINES = [
  'An adventure of truly moderate proportions.', 'Now with 0% microtransactions.', 'Your journey is epic. Your couch is comfy.',
  'Press nothing to continue.', 'Certified goofball simulator.', 'The house is the dungeon.',
  'Idle so hard. Zoom so much.', 'Based on a true story (the sock was real).',
];

// ---------- balance ----------
const biteAt = (l) => 5 * (1 + l) * Math.pow(1.05, l);
const fluffAt = (l) => 60 * (1 + 0.5 * l) * Math.pow(1.05, l);
const critChance = (l) => Math.min(0.55, 0.05 + 0.02 * l);
const critMult = (l) => 3 + 0.1 * l;
const boopRatio = (l) => 0.3 + 0.2 * l;
const enemyHp = (s, w, kind) => 16 * Math.pow(1.27, s - 1) * (1 + 0.05 * (w - 1)) * (kind === 'boss' ? 10 : kind === 'elite' ? 5 : 1);
const enemyDmg = (s, kind) => 3 * Math.pow(1.2, s - 1) * (kind === 'boss' ? 2 : kind === 'elite' ? 1.5 : 1);
const enemyGold = (s, kind) => 2 * Math.pow(1.19, s - 1) * (kind === 'boss' ? 15 : kind === 'elite' ? 5 : 1);
const upgradeCost = (u, l) => Math.ceil(u.base * Math.pow(u.growth, l));
const napGain = (best) => (best < 15 ? 0 : Math.floor(Math.pow((best - 10) / 5, 1.6)));

// ---------- state ----------
const SAVE_KEY = 'seb-idle-zoomies';
function freshState() {
  return {
    v: 1, gold: 0, bones: 0, stage: 1, wave: 1, best: 1, autoAdvance: true, autoSkills: false,
    levels: Object.fromEntries(UPGRADES.map((u) => [u.id, 0])),
    album: {}, legends: [], seenBoss: {}, beaten: {}, goldRate: 0, savedAt: Date.now(), totalKills: 0, naps: 0,
  };
}
let S = freshState();
let mood = null;
const run = {
  heroHp: 1, enemy: null, atkT: 0, enemyAtkT: 0, gap: 0, fainted: 0, bossT: 0,
  cd: {}, active: {}, face: 'all_ears', faceT: 0, rateWindow: [], buyAmt: 1,
};

// ---------- derived stats ----------
const moodMod = (k) => (mood && MOODS[mood] && MOODS[mood][1][k]) || 1;
const boneMult = () => 1 + 0.1 * S.bones;
const stats = () => {
  const L = S.levels;
  const goblin = run.active.goblin > 0;
  return {
    bite: biteAt(L.bite) * boneMult() * moodMod('bite'),
    maxHp: fluffAt(L.fluff) * moodMod('fluff'),
    aps: (1 + 0.1 * L.zoom) * (goblin ? 2 : 1),
    crit: critChance(L.crit), critX: critMult(L.crit),
    gold: (1 + 0.15 * L.magnet) * boneMult() * moodMod('gold') * (goblin ? 2 : 1),
    regen: (0.01 + 0.005 * L.snack),
    boop: boopRatio(L.boop),
  };
};
const heroLevel = () => 1 + Object.values(S.levels).reduce((a, b) => a + b, 0);

function zoneOf(stage) {
  const zi = Math.floor((stage - 1) / STAGES_PER_ZONE);
  const zone = ZONES[zi % ZONES.length];
  const loop = Math.floor(zi / ZONES.length);
  return { zone, loop, prefix: LOOP_PREFIX[Math.min(loop, LOOP_PREFIX.length - 1)] + (loop >= LOOP_PREFIX.length ? `${loop}× ` : ''), isZoneBossStage: stage % STAGES_PER_ZONE === 0 };
}

function spawnEnemy() {
  const { zone, prefix, isZoneBossStage } = zoneOf(S.stage);
  let kind = 'normal';
  let name, emoji;
  if (S.wave === WAVES) {
    kind = isZoneBossStage ? 'boss' : 'elite';
    if (kind === 'boss') [name, emoji] = zone.boss;
    else { const f = zone.foes[S.stage % zone.foes.length]; name = 'Elite ' + f[0]; emoji = f[1]; }
  } else {
    [name, emoji] = zone.foes[Math.floor(Math.random() * zone.foes.length)];
  }
  const hp = enemyHp(S.stage, S.wave, kind);
  run.enemy = { name: prefix + name, emoji, kind, hp, maxHp: hp };
  run.enemyAtkT = 1.2;
  run.bossT = kind === 'normal' ? 0 : BOSS_TIME;
  if (kind === 'boss' && !S.seenBoss[S.stage]) {
    S.seenBoss[S.stage] = true;
    say(pick(LINES.boss));
    legend(`${run.enemy.name} blocks the way. ${zone.quip}`);
  }
  if (kind !== 'normal') setFace('arms_crossed', 1.5);
  ui.enemyArrive();
}

// ---------- combat ----------
function heroAttack(mult = 1, source = 'bite') {
  const e = run.enemy;
  if (!e || run.gap > 0 || run.fainted > 0) return;
  const st = stats();
  let dmg = st.bite * mult;
  let crit = false;
  if (source !== 'boop' && Math.random() < st.crit) { dmg *= st.critX; crit = true; }
  e.hp -= dmg;
  ui.floater(fmt(dmg), source === 'boop' ? 'boop' : crit ? 'crit' : '', 'enemy');
  ui.enemyHit();
  if (source === 'bite') ui.heroAttack();
  if (crit) setFace('sparkle', 0.7);
  if (e.hp <= 0) killEnemy();
}

function killEnemy() {
  const e = run.enemy;
  const st = stats();
  const g = enemyGold(S.stage, e.kind) * st.gold;
  addGold(g);
  ui.floater('+' + fmt(g) + ' 🦴', 'gold', 'enemy');
  S.totalKills++;
  run.enemy = null;
  run.gap = 0.45;
  run.bossT = 0;
  if (e.kind === 'normal') {
    if (Math.random() < 0.25) say(pick(LINES.kill));
    setFace(Math.random() < 0.05 ? 'derp' : Math.random() < 0.5 ? 'blep' : 'laughing', 0.8);
    if (S.wave < WAVES - 1 || S.autoAdvance) S.wave++;
  } else {
    const { zone } = zoneOf(S.stage);
    if (e.kind === 'boss') {
      legend(`Seb defeated ${e.name} and conquered ${zone.name}. Bards are composing. Badly.`);
      setFace('uno_reverse', 2);
      if (!S.beaten[S.stage]) {
        S.beaten[S.stage] = true;
        ui.modal('uno_reverse', `${e.name} defeated!`, `Seb has conquered ${zone.name}. Onward to whatever is next. Probably more socks.`);
      }
    } else {
      setFace('neat', 1.2);
      say(pick(LINES.stage));
    }
    S.stage++;
    S.wave = 1;
    if (S.stage > S.best) {
      S.best = S.stage;
      if (S.best % 10 === 0) legend(`New record: stage ${S.best}. Seb is, objectively, a very good pup.`);
    }
  }
}

function heroHurt(dmg) {
  if (run.active.eyes > 0) return;
  run.heroHp -= dmg / stats().maxHp;
  ui.floater('-' + fmt(dmg), 'ouch', 'hero');
  ui.heroHurt();
  if (Math.random() < 0.12) say(pick(LINES.hurt));
  if (run.heroHp <= 0) faint('Seb fainted');
}

function faint(why) {
  run.heroHp = 0;
  run.fainted = 2.5;
  setFace('flustered', 2.5);
  const wasBoss = run.enemy && run.enemy.kind !== 'normal';
  if (wasBoss) {
    S.autoAdvance = false;
    S.wave = WAVES - 1;
    legend(`${why} against ${run.enemy.name}. Seb will train (farm treats) and try again.`);
  } else {
    S.wave = 1;
  }
  run.enemy = null;
  run.bossT = 0;
}

function addGold(g) {
  S.gold += g;
  run.rateWindow.push([performance.now(), g]);
}

// ---------- skills ----------
function useSkill(id) {
  const sk = SKILLS.find((s) => s.id === id);
  if (!sk || S.best < sk.unlock || (run.cd[id] || 0) > 0 || run.fainted > 0) return;
  if (id === 'arf' && (!run.enemy || run.gap > 0)) return;
  run.cd[id] = sk.cd;
  if (sk.dur) run.active[id] = sk.dur;
  setFace(sk.sticker, Math.max(1.2, sk.dur));
  if (id === 'arf') { say('ARF!!'); heroAttack(10, 'skill'); }
  if (id === 'eyes') { run.heroHp = Math.min(1, run.heroHp + 0.3); say('please?'); }
  if (id === 'goblin') say('pizza.');
}

// ---------- faces ----------
function setFace(sticker, secs) { run.face = sticker; run.faceT = secs; collect(sticker); }
function baseFace() {
  if (run.fainted > 0) return 'flustered';
  if (run.heroHp < 0.3) return 'shy_fingers';
  if (run.enemy && run.enemy.kind !== 'normal') return 'doubt';
  return 'all_ears';
}
function collect(sticker) {
  if (!STICKERS[sticker] || S.album[sticker]) return;
  S.album[sticker] = Date.now();
  ui.renderAlbum();
}

// ---------- main loop ----------
function step(dt) {
  const st = stats();
  for (const k in run.cd) run.cd[k] = Math.max(0, run.cd[k] - dt);
  for (const k in run.active) run.active[k] = Math.max(0, run.active[k] - dt);
  if (run.faceT > 0) run.faceT -= dt;

  if (run.fainted > 0) {
    run.fainted -= dt;
    if (run.fainted <= 0) { run.heroHp = 1; run.gap = 0.3; }
    return;
  }
  run.heroHp = Math.min(1, run.heroHp + st.regen * dt);

  if (!run.enemy) {
    run.gap -= dt;
    if (run.gap <= 0) spawnEnemy();
    return;
  }
  if (run.gap > 0) { run.gap -= dt; return; }

  run.atkT += dt;
  const interval = 1 / st.aps;
  while (run.atkT >= interval && run.enemy) { run.atkT -= interval; heroAttack(); }
  if (!run.enemy) return;

  run.enemyAtkT -= dt;
  if (run.enemyAtkT <= 0) {
    run.enemyAtkT = run.enemy.kind === 'normal' ? 1.5 : 1.2;
    heroHurt(enemyDmg(S.stage, run.enemy.kind));
  }
  if (run.enemy && run.bossT > 0) {
    run.bossT -= dt;
    if (run.bossT <= 0) faint('Time ran out');
  }
  if (S.autoSkills) for (const sk of SKILLS) {
    if (sk.id === 'eyes' && run.heroHp > 0.5) continue;
    useSkill(sk.id);
  }
}

let last = performance.now();
function tick() {
  const now = performance.now();
  let dt = (now - last) / 1000;
  last = now;
  if (dt > 15) { // tab was asleep: count it as napping, not as a frozen fight
    grantOffline(dt, false);
    dt = 0.05;
  }
  while (dt > 0) { const d = Math.min(0.05, dt); step(d); dt -= d; }
  const cutoff = now - 60000;
  while (run.rateWindow.length && run.rateWindow[0][0] < cutoff) run.rateWindow.shift();
  ui.render();
}

function currentRate() {
  if (!run.rateWindow.length) return S.goldRate;
  const span = Math.max(10, (performance.now() - run.rateWindow[0][0]) / 1000);
  const r = run.rateWindow.reduce((a, [, g]) => a + g, 0) / span;
  // smooth so one boss kill doesn't spike it
  return S.goldRate ? S.goldRate * 0.7 + r * 0.3 : r;
}

function grantOffline(secs, announce) {
  const capped = Math.min(secs, 12 * 3600);
  const earned = (S.goldRate || 0) * capped * 0.5 * moodMod('offline');
  if (earned <= 0) return;
  S.gold += earned;
  if (announce && secs > 60) {
    setFace('hello', 3);
    ui.modal('hello', 'Welcome back!', `While you were away Seb napped for ${duration(capped)} and dreamt up ${fmt(earned)} 🦴 treats.`);
  }
}

// ---------- shop ----------
function buyPlan(u) {
  const max = u.max ?? Infinity;
  let lvl = S.levels[u.id];
  let n = 0, cost = 0;
  const want = run.buyAmt === 'max' ? Infinity : run.buyAmt;
  while (n < want && lvl < max) {
    const c = upgradeCost(u, lvl);
    if (run.buyAmt === 'max' && cost + c > S.gold) break;
    cost += c; n++; lvl++;
  }
  if (run.buyAmt === 'max' && n === 0 && S.levels[u.id] < max) { n = 1; cost = upgradeCost(u, S.levels[u.id]); }
  return { n, cost };
}
function buy(id) {
  const u = UPGRADES.find((x) => x.id === id);
  const { n, cost } = buyPlan(u);
  if (!n || cost > S.gold) return;
  const before = stats().maxHp;
  S.gold -= cost;
  S.levels[id] += n;
  if (id === 'fluff') run.heroHp = Math.min(1, (run.heroHp * before) / stats().maxHp + 0.0001);
  setFace(u.sticker, 0.9);
  if (!S.autoAdvance && id === 'bite' && Math.random() < 0.3) say('I feel stronger');
  ui.renderUpgrades(true);
}

function bigNap() {
  const gain = napGain(S.best);
  if (!gain) return;
  const keep = { bones: S.bones + gain, album: S.album, legends: S.legends, beaten: S.beaten, seenBoss: S.seenBoss, naps: S.naps + 1, totalKills: S.totalKills, autoSkills: S.autoSkills };
  S = Object.assign(freshState(), keep);
  run.enemy = null; run.heroHp = 1; run.gap = 0.5; run.cd = {}; run.active = {}; run.rateWindow = [];
  legend(`Seb took Big Nap #${S.naps} and dreamt up ${gain} Dream Bones. Back to the living room, stronger and fluffier.`);
  setFace('hug', 3);
  ui.modal('hug', 'Big Nap!', `Seb curls up and dreams of ${gain} Dream Bones. Every bone is +10% bite and treats, forever. Zoom again!`);
  save();
  ui.renderUpgrades(true);
}

// ---------- legends / misc ----------
function legend(text) {
  S.legends.unshift([Date.now(), text]);
  S.legends.length = Math.min(S.legends.length, 60);
  ui.renderLog();
}
function say(text) { ui.say(text); }
const pick = (a) => a[Math.floor(Math.random() * a.length)];
function fmt(n) {
  if (!isFinite(n)) return '∞';
  if (n < 1000) return n < 10 ? (Math.round(n * 10) / 10).toString() : Math.floor(n).toString();
  const units = ['K', 'M', 'B', 'T', 'Qa', 'Qi', 'Sx', 'Sp', 'Oc', 'No', 'Dc'];
  let i = -1;
  while (n >= 1000 && i < units.length - 1) { n /= 1000; i++; }
  return (n >= 100 ? n.toFixed(0) : n >= 10 ? n.toFixed(1) : n.toFixed(2)) + units[i];
}
function duration(s) {
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60);
  return h ? `${h}h ${m}m` : m ? `${m}m` : `${Math.floor(s)}s`;
}

// ---------- saving ----------
function snapshot() { S.goldRate = currentRate(); S.savedAt = Date.now(); return JSON.stringify(S); }
async function save() {
  const body = snapshot();
  try { localStorage.setItem(SAVE_KEY, body); } catch {}
  try { await fetch('api/save', { method: 'PUT', headers: { 'content-type': 'application/json' }, body, keepalive: true }); } catch {}
}
function restore(obj) {
  if (!obj || obj.v !== 1) return false;
  S = Object.assign(freshState(), obj);
  S.levels = Object.assign(freshState().levels, obj.levels || {});
  return true;
}
async function load() {
  let local = null, remote = null;
  try { local = JSON.parse(localStorage.getItem(SAVE_KEY)); } catch {}
  try { const r = await fetch('api/save'); if (r.ok) remote = await r.json(); } catch {}
  const best = [local, remote].filter(Boolean).sort((a, b) => (b.savedAt || 0) - (a.savedAt || 0))[0];
  if (restore(best)) grantOffline((Date.now() - S.savedAt) / 1000, true);
  else {
    legend('Seb woke up, stretched, and chose violence (against socks). The journey begins.');
    setFace('hello', 3);
    ui.modal('hello', 'Seb’s Epic Idle Zoomies', 'Seb fights the house all by himself. Buy upgrades with treats 🦴, tap foes to boop them, and use skills when they light up. He keeps going while you’re away.');
  }
}
async function refreshMood() {
  try {
    const r = await fetch('api/mood');
    if (r.ok) mood = (await r.json()).mood;
  } catch { mood = null; }
  ui.renderMood();
}

// ---------- UI ----------
const $ = (id) => document.getElementById(id);
const stickerSrc = (name) => `stickers/${name}.png`;
const ui = {
  shownFace: null,
  lastUpgradeKey: '',
  init() {
    $('heroImg').onerror = () => $('hero').classList.add('noimg');
    $('heroImg').onload = () => $('hero').classList.remove('noimg');
    $('enemy').onclick = () => {
      if (!run.enemy || run.gap > 0) return;
      heroAttack(stats().boop, 'boop');
      if (Math.random() < 0.08) setFace('head_pat', 0.6);
    };
    $('bossBtn').onclick = () => { S.autoAdvance = true; };
    $('autoAdvance').onchange = (e) => { S.autoAdvance = e.target.checked; };
    $('napBtn').onclick = () => { if (napGain(S.best) && confirmNap()) bigNap(); };
    $('modalOk').onclick = () => { $('modal').hidden = true; };
    document.querySelectorAll('.tabs button').forEach((b) => b.onclick = () => {
      document.querySelectorAll('.tabs button, .tab').forEach((x) => x.classList.remove('on'));
      b.classList.add('on');
      $('tab-' + b.dataset.tab).classList.add('on');
    });
    document.querySelectorAll('.buy-amount button').forEach((b) => b.onclick = () => {
      document.querySelectorAll('.buy-amount button').forEach((x) => x.classList.remove('on'));
      b.classList.add('on');
      run.buyAmt = b.dataset.amt === 'max' ? 'max' : Number(b.dataset.amt);
      ui.renderUpgrades(true);
    });
    $('skills').innerHTML = SKILLS.map((s) => `
      <button class="skill" id="sk-${s.id}" data-id="${s.id}">
        <img src="${stickerSrc(s.sticker)}" alt="" onerror="this.style.visibility='hidden'">
        <div><b>${s.name}</b><small>${s.desc}</small></div>
        <div class="cd" id="cd-${s.id}" hidden></div>
      </button>`).join('') + `<label class="toggle" style="grid-column:1/-1"><input type="checkbox" id="autoSkills"> Auto-use skills (Seb decides. Seb is a good boy.)</label>`;
    document.querySelectorAll('.skill').forEach((b) => b.onclick = () => useSkill(b.dataset.id));
    $('autoSkills').onchange = (e) => { S.autoSkills = e.target.checked; };
    $('upgrades').innerHTML = UPGRADES.map((u) => `
      <div class="up">
        <img src="${stickerSrc(u.sticker)}" alt="" onerror="this.replaceWith(Object.assign(document.createElement('div'),{className:'ico',textContent:'🐶'}))">
        <div><b>${u.name}</b><span class="lv" id="lv-${u.id}"></span><small>${u.desc}</small><div class="eff" id="eff-${u.id}"></div></div>
        <button id="buy-${u.id}" data-id="${u.id}"></button>
      </div>`).join('');
    document.querySelectorAll('.up button').forEach((b) => b.onclick = () => buy(b.dataset.id));
    let t = 0;
    setInterval(() => { $('tagline').textContent = TAGLINES[++t % TAGLINES.length]; }, 12000);
  },
  render() {
    $('gold').textContent = fmt(S.gold);
    $('bones').textContent = S.bones;
    const { zone, prefix } = zoneOf(S.stage);
    $('zoneName').textContent = (prefix ? prefix.trim() + ' ' : '') + zone.name;
    $('stageLabel').textContent = `Stage ${S.stage} · Wave ${S.wave}/${WAVES}` + (S.autoAdvance ? '' : ' · farming');
    const arena = $('arena');
    if (arena.dataset.zone !== zone.name) {
      arena.dataset.zone = zone.name;
      arena.style.setProperty('--sky1', zone.sky[0]);
      arena.style.setProperty('--sky2', zone.sky[1]);
      arena.style.setProperty('--ground', zone.ground);
    }
    if (!run.enemy && run.fainted <= 0) { ui.scroll = (ui.scroll || 0) - 4; arena.style.setProperty('--scroll', ui.scroll + 'px'); }
    // hero
    $('heroHp').style.width = Math.max(0, run.heroHp * 100) + '%';
    $('heroLv').textContent = heroLevel();
    $('hero').classList.toggle('fainted', run.fainted > 0);
    const face = run.faceT > 0 ? run.face : baseFace();
    if (face !== ui.shownFace) { ui.shownFace = face; $('heroImg').src = stickerSrc(face); collect(face); }
    // enemy
    const e = run.enemy;
    const en = $('enemy');
    if (e) {
      $('enemyHp').style.width = Math.max(0, (e.hp / e.maxHp) * 100) + '%';
    } else if (!en.classList.contains('gone')) en.classList.add('gone');
    $('bossTimer').hidden = !(e && run.bossT > 0);
    if (e && run.bossT > 0) $('bossTime').textContent = Math.ceil(run.bossT);
    $('bossBtn').hidden = S.autoAdvance;
    $('autoAdvance').checked = S.autoAdvance;
    $('autoSkills').checked = S.autoSkills;
    // skills
    for (const s of SKILLS) {
      const b = $('sk-' + s.id), cd = $('cd-' + s.id);
      const locked = S.best < s.unlock;
      b.classList.toggle('locked', locked);
      b.classList.toggle('active', (run.active[s.id] || 0) > 0);
      const left = run.cd[s.id] || 0;
      cd.hidden = !(locked || left > 0);
      cd.textContent = locked ? `🔒 stage ${s.unlock}` : Math.ceil(left) + 's';
    }
    ui.renderUpgrades(false);
    // nap
    $('bestStage').textContent = S.best;
    $('napGain').textContent = napGain(S.best);
    $('napBtn').disabled = !napGain(S.best);
  },
  renderUpgrades(force) {
    const key = run.buyAmt + '|' + Math.floor(Math.log10(S.gold + 1) * 20) + '|' + JSON.stringify(S.levels) + '|' + Math.floor(S.gold);
    if (!force && key === ui.lastUpgradeKey) return;
    ui.lastUpgradeKey = key;
    for (const u of UPGRADES) {
      const l = S.levels[u.id];
      const maxed = u.max !== undefined && l >= u.max;
      const { n, cost } = buyPlan(u);
      $('lv-' + u.id).textContent = `Lv ${l}${maxed ? ' · max' : ''}`;
      $('eff-' + u.id).textContent = u.eff(l) + (maxed || !n ? '' : `  →  ${u.eff(l + n)}`);
      const btn = $('buy-' + u.id);
      btn.disabled = maxed || !n || cost > S.gold;
      btn.innerHTML = maxed ? 'Maxed' : `${fmt(cost)} 🦴<span>+${n} level${n > 1 ? 's' : ''}</span>`;
    }
  },
  renderAlbum() {
    const names = Object.keys(STICKERS);
    $('album').innerHTML = names.map((k) => `
      <div class="sticker ${S.album[k] ? '' : 'locked'}"><img src="${stickerSrc(k)}" alt="" loading="lazy" onerror="this.style.visibility='hidden'"><div>${S.album[k] ? STICKERS[k] : '???'}</div></div>`).join('');
    $('albumCount').textContent = `${names.filter((k) => S.album[k]).length} of ${names.length} found.`;
  },
  renderLog() {
    $('log').innerHTML = S.legends.map(([t, text]) => {
      const d = new Date(t);
      return `<li><time>${d.toLocaleDateString([], { day: 'numeric', month: 'short' })} ${d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</time>${escapeHtml(text)}</li>`;
    }).join('');
  },
  renderMood() {
    const m = mood && MOODS[mood];
    $('moodPill').hidden = !m;
    if (m) $('mood').textContent = `Pup is ${mood}: ${m[0]}`;
  },
  enemyArrive() {
    const en = $('enemy');
    const e = run.enemy;
    en.classList.remove('gone');
    en.classList.add('arriving');
    en.classList.toggle('boss', e.kind !== 'normal');
    $('enemyEmoji').textContent = e.emoji;
    $('enemyName').textContent = e.name;
    $('enemyHp').style.width = '100%';
    void en.offsetWidth;
    en.classList.remove('arriving');
  },
  enemyHit() { restartClass($('enemy'), 'hit'); },
  heroAttack() { restartClass($('hero'), 'attack'); },
  heroHurt() { restartClass($('hero'), 'hurt'); },
  floater(text, cls, who) {
    if (document.hidden) return;
    const f = document.createElement('div');
    f.className = 'float ' + cls;
    f.textContent = text;
    const box = $(who).getBoundingClientRect(), arena = $('arena').getBoundingClientRect();
    f.style.left = box.left - arena.left + box.width / 2 - 20 + (Math.random() * 40 - 20) + 'px';
    f.style.top = box.top - arena.top + 10 + Math.random() * 20 + 'px';
    $('floaters').appendChild(f);
    setTimeout(() => f.remove(), 1000);
  },
  say(text) {
    const b = $('heroBubble');
    b.textContent = text;
    b.hidden = false;
    clearTimeout(ui.sayT);
    ui.sayT = setTimeout(() => { b.hidden = true; }, 1600);
  },
  modal(sticker, title, text) {
    $('modalImg').hidden = false;
    $('modalImg').src = stickerSrc(sticker);
    $('modalTitle').textContent = title;
    $('modalText').textContent = text;
    $('modal').hidden = false;
  },
};
function restartClass(el, c) { el.classList.remove(c); void el.offsetWidth; el.classList.add(c); }
function escapeHtml(s) { return s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])); }
function confirmNap() {
  // The nap button sits on its own tab, so a second tap on the same button confirms.
  const b = $('napBtn');
  if (b.dataset.armed) { delete b.dataset.armed; b.textContent = '😴 Take a Big Nap'; return true; }
  b.dataset.armed = '1';
  b.textContent = 'Tap again to nap (resets stage, treats and upgrades)';
  setTimeout(() => { delete b.dataset.armed; b.textContent = '😴 Take a Big Nap'; }, 4000);
  return false;
}

// ---------- boot ----------
if (typeof window !== 'undefined' && typeof document !== 'undefined') {
  (async () => {
    ui.init();
    await refreshMood();
    await load();
    ui.renderAlbum();
    ui.renderLog();
    ui.renderUpgrades(true);
    last = performance.now();
    setInterval(tick, 50);
    setInterval(save, 15000);
    setInterval(refreshMood, 60000);
    document.addEventListener('visibilitychange', () => { if (document.hidden) save(); });
    window.addEventListener('pagehide', save);
  })();
}
if (typeof module !== 'undefined') module.exports = { biteAt, fluffAt, enemyHp, enemyDmg, enemyGold, upgradeCost, UPGRADES, napGain, critChance, critMult };

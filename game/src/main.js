// Comet Kart GP — game state, input, player physics and the race loop.
// Rendering lives in render.js, the circuits in track.js, racers in
// karts.js, items in items.js and the synth in audio.js.

import { TRACKS, buildTrack, trackPickups, findSegment, wrapZ, clamp, SEG_LEN } from './track.js';
import { MAX_SPEED, TOTAL_LAPS, CUP_POINTS, makeGrid, rankKarts, driveAI, advance, tickTimers } from './karts.js';
import { rollItem, useItem, hitKart, tickProjectiles } from './items.js';
import { ensureAudio, engineSound, setMuted, isMuted, sfx } from './audio.js';
import { drawScene, drawHUD, drawCountdown, drawMenu, drawResults, drawPaused } from './render.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const statusEl = document.getElementById('status');
let W = 1280, H = 720;

function resize() {
  const dpr = Math.min(window.devicePixelRatio || 1, 1.6);
  W = Math.round(window.innerWidth * dpr);
  H = Math.round(window.innerHeight * dpr);
  canvas.width = W;
  canvas.height = H;
}
window.addEventListener('resize', resize);
resize();

const params = new URLSearchParams(location.search);
const FREEZE = params.has('freeze');

const st = {
  mode: 'menu',           // menu | countdown | race | finished | paused
  tracks: TRACKS,
  menuTrack: 0,
  track: null,
  karts: [],
  player: null,
  pickups: { boxes: [], coins: [], pads: [] },
  bubbles: [],
  peels: [],
  standings: [],
  position: 0,            // camera z
  playerX: 0,
  steerVis: 0,
  skyOffset: 0,
  time: 0,
  raceTime: 0,
  countdown: 0,
  message: '',
  messageT: 0,
  wrongWay: false,
  showPlayer: true,
  prevMode: 'race',
  finishTimer: 0,
  revTime: 0,
  lastPlace: 12,
  menuMode: 'single',     // single | cup
  cup: null,              // { round, tracks:[4 indices], points:{name:pts}, scored:bool }
};

const world = {
  get bubbles() { return st.bubbles; },
  get peels() { return st.peels; },
  onBoost: (k) => { if (k.isPlayer) sfx.boost(); },
  onBubble: (k) => { if (k.isPlayer) sfx.bubble(); },
  onPeel: (k) => { if (k.isPlayer) sfx.peel(); },
  onShield: (k) => { if (k.isPlayer) sfx.shield(); },
  onComet: (k) => { if (k.isPlayer) { sfx.comet(); say('☄️ COMET STAR!'); } },
  onShieldBreak: (k) => { if (k.isPlayer) { sfx.bump(); say('Shield saved you!'); } },
  onSpin: (k) => {
    if (k.isPlayer) { sfx.spin(); say('💫 You spun out!'); }
  },
};

function say(msg) { st.message = msg; st.messageT = 2.4; }

function setupRace(trackIndex) {
  st.track = buildTrack(TRACKS[trackIndex]);
  st.karts = makeGrid(st.track.length);
  st.player = st.karts.find((k) => k.isPlayer);
  st.pickups = trackPickups(st.track);
  st.bubbles = [];
  st.peels = [];
  st.raceTime = 0;
  st.message = '';
  st.messageT = 0;
  st.revTime = 0;
  st.finishTimer = 0;
  st.lastPlace = st.player.place;
  st.standings = rankKarts(st.karts);
  syncCamera();
}

function syncCamera() {
  st.position = st.player.z - 1150 * 0.84;
  st.playerX = st.player.x;
}

// ---------------------------------------------------------------- input
const keys = {};
let mouseSteer = 0;
let mouseActive = 0;

window.addEventListener('keydown', (e) => {
  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
  if (e.repeat) return;
  keys[e.code] = true;
  ensureAudio();
  if (st.mode === 'menu') {
    if (e.code === 'ArrowLeft' || e.code === 'KeyA') { st.menuTrack = (st.menuTrack + TRACKS.length - 1) % TRACKS.length; setupRace(st.menuTrack); sfx.click(); }
    if (e.code === 'ArrowRight' || e.code === 'KeyD') { st.menuTrack = (st.menuTrack + 1) % TRACKS.length; setupRace(st.menuTrack); sfx.click(); }
    if (e.code === 'ArrowUp' || e.code === 'ArrowDown' || e.code === 'KeyW' || e.code === 'KeyS' || e.code === 'Tab') {
      st.menuMode = st.menuMode === 'cup' ? 'single' : 'cup'; sfx.click();
    }
    if (e.code === 'Enter' || e.code === 'Space') { if (st.menuMode === 'cup') startCup(); else { st.cup = null; startCountdown(); } }
  } else if (st.mode === 'race' || st.mode === 'countdown') {
    if (e.code === 'Space' || e.code === 'KeyE') fireItem();
    if (e.code === 'KeyP' || e.code === 'Escape') { st.prevMode = st.mode; st.mode = 'paused'; }
    if (e.code === 'KeyR') startCountdown();
  } else if (st.mode === 'paused') {
    if (e.code === 'KeyP' || e.code === 'Escape') st.mode = st.prevMode;
    if (e.code === 'KeyR') startCountdown();
  } else if (st.mode === 'finished') {
    if (e.code === 'Enter' || e.code === 'Space') advanceAfterFinish();
    if (e.code === 'Escape') { st.cup = null; st.mode = 'menu'; setupRace(st.menuTrack); }
  }
  if (e.code === 'KeyM') setMuted(!isMuted());
});
window.addEventListener('keyup', (e) => { keys[e.code] = false; });

canvas.addEventListener('pointermove', (e) => {
  mouseSteer = clamp((e.clientX / window.innerWidth - 0.5) * 2.6, -1, 1);
  mouseActive = 2.5;
});
canvas.addEventListener('pointerdown', (e) => {
  ensureAudio();
  if (st.mode === 'menu') {
    const fx = e.clientX / window.innerWidth, fy = e.clientY / window.innerHeight;
    if (fy > 0.245 && fy < 0.30) { // mode pills
      st.menuMode = fx < 0.5 ? 'single' : 'cup'; sfx.click(); return;
    }
    if (fy >= 0.315 && fy < 0.66) { // 4x3 track card grid
      const col = Math.min(3, Math.max(0, Math.floor((fx - 0.06) / 0.22)));
      const row = Math.min(2, Math.max(0, Math.floor((fy - 0.315) / 0.115)));
      const picked = row * 4 + col;
      if (picked !== st.menuTrack) { st.menuTrack = picked; setupRace(picked); sfx.click(); }
      return;
    }
    if (st.menuMode === 'cup') startCup(); else { st.cup = null; startCountdown(); }
  } else if (st.mode === 'race') fireItem();
  else if (st.mode === 'finished') advanceAfterFinish();
});

function steerInput() {
  let s = 0;
  if (keys.ArrowLeft || keys.KeyA) s -= 1;
  if (keys.ArrowRight || keys.KeyD) s += 1;
  if (s === 0 && mouseActive > 0 && Math.abs(mouseSteer) > 0.18) s = mouseSteer;
  return s;
}
const accelInput = () => !!(keys.ArrowUp || keys.KeyW);
const brakeInput = () => !!(keys.ArrowDown || keys.KeyS);
const driftInput = () => !!(keys.ShiftLeft || keys.ShiftRight || keys.KeyK);

function fireItem() {
  if (st.mode !== 'race') return;
  useItem(st.player, world);
}

function startCountdown() {
  ensureAudio();
  setupRace(st.menuTrack);
  st.mode = 'countdown';
  st.countdown = 3.4;
  st.lastCount = 4;
  const cupNote = st.cup ? ` Comet Cup round ${st.cup.round + 1} of 4.` : '';
  statusEl.textContent = `Race starting on ${st.track.def.name}. Three laps, twelve karts.${cupNote}`;
}

// Comet Cup: four rounds across four different circuits, points by place
// (15-12-10-8-7-6-5-4-3-2-1-0), standings carried between rounds.
function startCup() {
  const start = st.menuTrack;
  st.cup = {
    round: 0,
    tracks: [0, 3, 6, 9].map((o) => (start + o) % TRACKS.length),
    points: {},
    scored: false,
  };
  st.menuTrack = st.cup.tracks[0];
  startCountdown();
}

function scoreCupRound() {
  if (!st.cup || st.cup.scored) return;
  st.cup.scored = true;
  st.standings.forEach((k, i) => {
    st.cup.points[k.def.name] = (st.cup.points[k.def.name] || 0) + (CUP_POINTS[i] || 0);
  });
}

function cupStandings() {
  if (!st.cup) return [];
  return st.karts.map((k) => ({ def: k.def, isPlayer: k.isPlayer, pts: st.cup.points[k.def.name] || 0 }))
    .sort((a, b) => b.pts - a.pts);
}
st.cupStandings = cupStandings;
window.__cometKart = st; // debug/testing handle

function advanceAfterFinish() {
  if (st.cup && st.cup.round < 3) {
    st.cup.round += 1;
    st.cup.scored = false;
    st.menuTrack = st.cup.tracks[st.cup.round];
    startCountdown();
  } else if (st.cup) {
    st.cup = null;
    st.mode = 'menu';
    setupRace(st.menuTrack);
  } else {
    startCountdown();
  }
}

// ---------------------------------------------------------------- player
function drivePlayer(dt) {
  const p = st.player;
  const seg = findSegment(st.track, p.z + 968);
  const speedRatio = p.speed / MAX_SPEED;
  const steer = steerInput();
  st.steerVis += (steer - st.steerVis) * Math.min(1, dt * 10);

  const drifting = driftInput() && steer !== 0 && p.speed > MAX_SPEED * 0.42 && p.spin <= 0;
  if (drifting) {
    if (p.drift === 0) p.driftDir = Math.sign(steer);
    if (Math.sign(steer) === p.driftDir) p.drift = Math.min(2.2, p.drift + dt);
  } else if (p.drift > 0) {
    if (p.drift > 0.72) {
      p.boost = Math.max(p.boost, p.drift > 1.5 ? 1.7 : 1.0);
      sfx.drift();
      say(p.drift > 1.5 ? '🔥 MAX MINI-TURBO!' : 'Mini-turbo!');
    }
    p.drift = 0;
  }

  const steerPower = (p.drift > 0 ? 3.1 : 2.25) * dt * clamp(speedRatio * 1.6, 0.25, 1.15);
  if (p.spin <= 0) p.x += steer * steerPower;
  p.x -= seg.curve * speedRatio * dt * 0.30;   // centrifugal drift outward
  p.x = clamp(p.x, -2.1, 2.1);

  const offroad = Math.abs(p.x) > 1.04;
  let top = MAX_SPEED;
  if (p.boost > 0) top = MAX_SPEED * 1.30;
  else if (p.star > 0) top = MAX_SPEED * 1.18;
  if (offroad && p.boost <= 0) top = Math.min(top, MAX_SPEED * 0.40);
  if (p.spin > 0) top = MAX_SPEED * 0.10;

  if (accelInput() && p.spin <= 0) {
    p.speed += (p.boost > 0 ? 9800 : 5600) * dt;
  } else if (brakeInput()) {
    p.speed -= (p.speed > 600 ? 10500 : 2600) * dt;
  } else {
    p.speed -= 1500 * dt;
  }
  if (offroad && p.speed > top) p.speed -= 6500 * dt;
  p.speed = clamp(p.speed, -2600, top);
  st.wrongWay = p.speed < -400;

  const prevLap = p.lap;
  advance(p, dt, st.track, st.raceTime);
  if (p.lap > prevLap && !p.finished) {
    if (p.lap === TOTAL_LAPS) { say('🏁 FINAL LAP!'); sfx.lap(); }
    else { say(`LAP ${p.lap}`); sfx.lap(); }
  }
  if (p.finished && st.mode === 'race') {
    st.standings = rankKarts(st.karts);
    scoreCupRound();
    st.mode = 'finished';
    st.finishTimer = 0;
    sfx.finish();
    statusEl.textContent = `You finished in place ${p.place}.`;
  }

  // Slipstream: tuck in behind a kart, charge, surge past.
  let drafting = false;
  for (const k of st.karts) {
    if (k.isPlayer || k.finished) continue;
    const dz = k.dist - p.dist;
    if (dz > 500 && dz < 3000 && Math.abs(k.x - p.x) < 0.32 && p.speed > MAX_SPEED * 0.55) drafting = true;
  }
  if (drafting && p.boost <= 0) {
    p.slip += dt;
    if (p.slip > 1.15) { p.boost = 1.25; p.slip = 0; say('💨 Slipstream boost!'); sfx.boost(); }
  } else p.slip = Math.max(0, p.slip - dt * 2);

  // Kart-to-kart contact.
  for (const k of st.karts) {
    if (k.isPlayer || k.finished) continue;
    const dz = k.dist - p.dist;
    if (Math.abs(dz) < 680 && Math.abs(k.x - p.x) < 0.34) {
      if (p.star > 0) { hitKart(k, world); continue; }
      if (k.star > 0) { hitKart(p, world); continue; }
      const push = (p.x < k.x ? -1 : 1) * dt * 2.4;
      p.x += push; k.x -= push * 0.6;
      if (dz > 0 && p.speed > k.speed) { p.speed = k.speed * 0.94; sfx.bump(); }
    }
  }
}

// ---------------------------------------------------------------- pickups
function segIndex(z) {
  return Math.floor(wrapZ(st.track, z) / SEG_LEN) % st.track.count;
}

function checkPickups(kart, isPlayer) {
  const idx = segIndex(kart.z);
  for (const box of st.pickups.boxes) {
    if (box.taken > 0) continue;
    if (Math.abs(box.seg - idx) <= 1 && Math.abs(box.offset - kart.x) < 0.40) {
      if (!kart.item && kart.roulette <= 0 && !kart.finished) {
        box.taken = 7;
        if (isPlayer) { kart.roulette = 0.95; sfx.box(); }
        else {
          kart.item = rollItem(kart.place, st.karts.length);
          kart.itemCount = kart.item === 'triple' ? 3 : 1;
        }
      }
    }
  }
  if (!isPlayer) return;
  for (const coin of st.pickups.coins) {
    if (!coin.taken && Math.abs(coin.seg - idx) <= 1 && Math.abs(coin.offset - kart.x) < 0.38) {
      coin.taken = true;
      kart.coins += 1;
      kart.speed = Math.min(MAX_SPEED * 1.3, kart.speed + 420);
      sfx.coin();
    }
  }
  for (const pad of st.pickups.pads) {
    if (Math.abs(pad.seg - idx) <= 1 && Math.abs(kart.x) < 0.55 && kart.boost < 1.2) {
      kart.boost = 1.45;
      say('⚡ Boost pad!');
      sfx.boost();
    }
  }
}

function aiUseItems(dt) {
  for (const k of st.karts) {
    if (k.isPlayer || k.finished || !k.item) continue;
    k.aiItemTimer -= dt;
    if (k.aiItemTimer > 0) continue;
    const ahead = st.karts.some((o) => o !== k && o.dist - k.dist > 0 && o.dist - k.dist < 15000);
    const behind = st.karts.some((o) => o !== k && k.dist - o.dist > 0 && k.dist - o.dist < 9000);
    let fire = false;
    if (k.item === 'bubble') fire = ahead;
    else if (k.item === 'peel') fire = behind || Math.random() < 0.4;
    else if (k.item === 'comet') fire = k.place >= 4;
    else fire = true;
    if (fire) { useItem(k, world); k.aiItemTimer = 2.5 + Math.random() * 4; }
    else k.aiItemTimer = 0.8;
  }
}

// ---------------------------------------------------------------- update
function update(dt) {
  st.time += dt;
  mouseActive = Math.max(0, mouseActive - dt);
  st.messageT = Math.max(0, st.messageT - dt);
  for (const box of st.pickups.boxes) box.taken = Math.max(0, box.taken - dt);

  if (st.mode === 'menu') {
    // Slow attract camera rolling down the selected circuit.
    st.position += dt * 2600;
    st.playerX = Math.sin(st.time * 0.24) * 0.35;
    const seg = findSegment(st.track, st.position);
    st.skyOffset += seg.curve * dt * 0.7;
    st.showPlayer = false;
    engineSound(0, false, false);
    return;
  }
  st.showPlayer = true;

  if (st.mode === 'countdown') {
    if (accelInput()) st.revTime += dt; else st.revTime = Math.max(0, st.revTime - dt * 2);
    st.countdown -= dt;
    const n = Math.ceil(st.countdown - 0.4);
    if (n !== st.lastCount && n >= 0) { st.lastCount = n; sfx.count(n === 0); }
    for (const k of st.karts) { k.wobble += dt * 3; }
    if (st.countdown <= 0.4) {
      st.mode = 'race';
      st.raceTime = 0;
      for (const k of st.karts) k.lapStart = 0;
      if (st.revTime > 2.4) { st.player.spin = 0.85; say('💨 Burnout! Too much rev!'); }
      else if (st.revTime > 0.25) { st.player.boost = 1.35; say('🚀 Rocket start!'); sfx.boost(); }
    }
    syncCamera();
    engineSound(accelInput() ? 0.55 : 0.12, false, true);
    return;
  }

  if (st.mode === 'paused') { engineSound(0, false, false); return; }

  // race + finished (AI keep running so the results table fills in)
  st.raceTime += dt;
  if (st.mode === 'race') drivePlayer(dt);
  else {
    // Victory cruise: gentle auto-drive under the results panel.
    const p = st.player;
    p.speed += (MAX_SPEED * 0.55 - p.speed) * dt;
    p.x += (0 - p.x) * dt * 0.6;
    advance(p, dt, st.track, st.raceTime);
  }

  const segAt = (z) => findSegment(st.track, z);
  for (const k of st.karts) {
    tickTimers(k, dt);
    if (!k.isPlayer) {
      driveAI(k, dt, { track: st.track, segAt, peels: st.peels, raceTime: st.raceTime, playerDist: st.player.dist });
      checkPickups(k, false);
    }
  }
  tickTimers(st.player, dt);

  if (st.player.roulette > 0) {
    st.player.roulette -= dt;
    if (Math.random() < 0.55) sfx.roulette();
    if (st.player.roulette <= 0) {
      st.player.item = rollItem(st.player.place, st.karts.length);
      st.player.itemCount = st.player.item === 'triple' ? 3 : 1;
      say(`🎁 ${st.player.item === 'comet' ? 'COMET STAR!' : 'Item ready — SPACE!'}`);
      sfx.box();
    }
  }
  checkPickups(st.player, true);
  aiUseItems(dt);
  tickProjectiles(world, st.karts, dt);

  st.standings = rankKarts(st.karts);
  if (st.mode === 'race' && st.player.place < st.lastPlace && st.player.place <= 3) {
    say(`Now ${['', '1st', '2nd', '3rd'][st.player.place]}!`);
  }
  st.lastPlace = st.player.place;

  const seg = findSegment(st.track, st.player.z);
  st.skyOffset += seg.curve * (st.player.speed / MAX_SPEED) * dt * 1.15;
  syncCamera();
  engineSound(clamp(st.player.speed / MAX_SPEED, 0, 1.25), st.player.boost > 0, st.mode === 'race');
}

// ---------------------------------------------------------------- shots
// Deterministic scenes for the entry screenshots
// (?shot=menu|grid|race|cup).
function setupShot(name) {
  if (name === 'menu') {
    setupRace(4);
    st.menuTrack = 4;
    st.menuMode = 'cup';
    st.mode = 'menu';
    st.showPlayer = false;
    st.position = st.track.length * 0.2;
    return;
  }
  if (name === 'cup') {
    st.menuTrack = 10;
    st.cup = {
      round: 3,
      tracks: [1, 4, 7, 10],
      points: {},
      scored: true,
    };
    setupRace(10);
    st.mode = 'finished';
    st.raceTime = 201.6;
    const L = st.track.length;
    const base = L * 0.06;
    // Final-round order with the player winning the race and the cup.
    const order = [...st.karts].sort((a, b) => (b.isPlayer - a.isPlayer));
    order.forEach((k, i) => {
      k.dist = 3 * L + base + (12 - i) * 2200;
      k.z = wrapZ(st.track, base + (12 - i) * 2200);
      k.x = (i % 3 - 1) * 0.4;
      k.lap = 4; k.finished = i < 10;
      k.finishTime = 194.8 + i * 2.4;
      k.speed = MAX_SPEED * 0.6;
      if (k.isPlayer) { k.bestLap = 61.4; k.coins = 13; }
      // Three earlier rounds of points, then this round's haul.
      st.cup.points[k.def.name] = (k.isPlayer ? 34 : 30 - i * 2) + (CUP_POINTS[i] || 0);
    });
    st.standings = rankKarts(st.karts);
    syncCamera();
    return;
  }
  setupRace(name === 'race' ? 11 : 0);
  if (name === 'race') st.menuTrack = 11;
  const p = st.player;
  const L = st.track.length;
  if (name === 'grid') {
    st.mode = 'countdown';
    st.countdown = 2.4;
    for (const k of st.karts) k.speed = 0;
  } else if (name === 'race' || name === 'item') {
    st.mode = 'race';
    st.raceTime = 74.6;
    const base = L * 0.155;
    const gaps = [5200, 4100, 3100, 2200, 1400, 700, null, -900, -1900, -3000, -4200, -5500];
    const lanes = [-0.35, 0.42, -0.12, 0.55, -0.5, 0.25, 0, -0.45, 0.5, -0.2, 0.3, -0.55];
    let gi = 0;
    st.karts.forEach((k) => {
      if (k.isPlayer) {
        k.dist = L + base; k.z = base; k.x = 0.12; k.lap = 2;
        k.speed = MAX_SPEED * 1.06; k.boost = 1.4; k.coins = 7; k.bestLap = 61.2;
        k.item = 'bubble'; k.itemCount = 1;
      } else {
        const d = gaps[gi] === null ? -900 : gaps[gi];
        k.dist = L + base + d; k.z = wrapZ(st.track, base + d); k.x = lanes[gi]; k.lap = 2;
        k.speed = MAX_SPEED * 0.92;
        gi++;
      }
    });
    say('🏁 LAP 2 — Aurora Summit!');
    st.messageT = 2;
    st.standings = rankKarts(st.karts);
  }
  syncCamera();
}

// ---------------------------------------------------------------- loop
setupRace(0);
const shot = params.get('shot');
if (shot) setupShot(shot);

let last = performance.now();
function frame(now) {
  requestAnimationFrame(frame);
  let dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  if (!FREEZE) update(dt);
  else st.time += 0; // frozen frame for screenshots

  drawScene(ctx, W, H, st);
  if (st.mode === 'menu') drawMenu(ctx, W, H, st);
  else if (st.mode === 'countdown') { drawHUD(ctx, W, H, st); drawCountdown(ctx, W, H, st.countdown - 0.4); }
  else if (st.mode === 'race') drawHUD(ctx, W, H, st);
  else if (st.mode === 'finished') { drawHUD(ctx, W, H, st); drawResults(ctx, W, H, st); }
  else if (st.mode === 'paused') { drawHUD(ctx, W, H, st); drawPaused(ctx, W, H); }
}
requestAnimationFrame(frame);

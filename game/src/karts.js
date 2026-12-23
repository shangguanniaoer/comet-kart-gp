// The twelve racers: names, colours, grid slots and the AI drivers.

export const RACERS = [
  { name: 'YOU',   body: '#ff4757', trim: '#ffd32a', helmet: '#ffffff', skill: 1.00 },
  { name: 'PIP',   body: '#2ed573', trim: '#ffffff', helmet: '#ffa502', skill: 0.965 },
  { name: 'NOVA',  body: '#5352ed', trim: '#7bed9f', helmet: '#ff6b81', skill: 0.985 },
  { name: 'BISCUIT', body: '#ffa502', trim: '#8d5524', helmet: '#2f3542', skill: 0.945 },
  { name: 'ZEPHYR', body: '#1e90ff', trim: '#ffffff', helmet: '#eccc68', skill: 0.975 },
  { name: 'MISO',  body: '#ff6b81', trim: '#ffffff', helmet: '#3742fa', skill: 0.955 },
  { name: 'ORBIT', body: '#7d5fff', trim: '#fffa65', helmet: '#ffffff', skill: 0.99 },
  { name: 'FERN',  body: '#20bf6b', trim: '#fed330', helmet: '#eb3b5a', skill: 0.935 },
  { name: 'MOCHI', body: '#f8a5c2', trim: '#ffffff', helmet: '#786fa6', skill: 0.950 },
  { name: 'PIXEL', body: '#00d2d3', trim: '#341f97', helmet: '#f368e0', skill: 0.980 },
  { name: 'WILLOW', body: '#8395a7', trim: '#feca57', helmet: '#1dd1a1', skill: 0.940 },
  { name: 'VESPER', body: '#5f27cd', trim: '#ff9f43', helmet: '#c8d6e5', skill: 0.970 },
];

export const MAX_SPEED = 11800;      // world units per second
export const TOTAL_LAPS = 3;

// A kart's race state. `dist` is total race distance (laps folded in),
// `z` its position on the current lap, `x` its lateral offset (-1..1 road).
export function makeKart(def, slot, trackLength) {
  const row = Math.floor(slot / 2);
  const col = slot % 2 === 0 ? -0.42 : 0.42;
  const back = (row + 1) * 2600;
  return {
    def, slot, isPlayer: def.name === 'YOU',
    x: col, z: trackLength - back, dist: -back,
    speed: 0, lap: 1, finished: false, finishTime: 0,
    item: null, itemCount: 0, roulette: 0,
    boost: 0, spin: 0, shield: 0, star: 0, slip: 0,
    drift: 0, driftDir: 0, steerVis: 0, wobble: Math.random() * 10,
    aiTargetX: col, aiTimer: 0, aiItemTimer: 2 + Math.random() * 4,
    coins: 0, place: slot + 1, bestLap: 0, lapStart: 0, half: false, crossedStart: false,
  };
}

// Grid order is shuffled for the AI; the player starts slot 5 of 12,
// mid-pack, so the first corner is a twelve-kart fight.
export function makeGrid(trackLength) {
  const ai = RACERS.slice(1).map((d, i) => ({ d, k: Math.random() + i * 0.01 }))
    .sort((a, b) => a.k - b.k).map((o) => o.d);
  const order = [...ai.slice(0, 5), RACERS[0], ...ai.slice(5)];
  return order.map((def, slot) => makeKart(def, slot, trackLength));
}

// Comet Cup points by finishing place, twelve places deep.
export const CUP_POINTS = [15, 12, 10, 8, 7, 6, 5, 4, 3, 2, 1, 0];

export function rankKarts(karts) {
  const sorted = [...karts].sort((a, b) => {
    if (a.finished && b.finished) return a.finishTime - b.finishTime;
    if (a.finished) return -1;
    if (b.finished) return 1;
    return b.dist - a.dist;
  });
  sorted.forEach((k, i) => { k.place = i + 1; });
  return sorted;
}

export const ordinal = (n) => n + (['th', 'st', 'nd', 'rd'][((n % 100) > 10 && (n % 100) < 14) ? 0 : Math.min(n % 10, 4)] || 'th');

// One AI driver tick: follow a racing line that tightens into curves,
// brake for the sharp ones, dodge peels, and use items with intent.
export function driveAI(kart, dt, ctx) {
  const { track, segAt, peels, raceTime, playerDist } = ctx;
  const seg = segAt(kart.z);
  const ahead = segAt(kart.z + 2600);

  kart.aiTimer -= dt;
  if (kart.aiTimer <= 0) {
    kart.aiTimer = 0.7 + Math.random() * 1.1;
    const curveBias = -ahead.curve * 0.14;
    kart.aiTargetX = Math.max(-0.78, Math.min(0.78, curveBias + (Math.random() - 0.5) * 0.9));
  }
  for (const peel of peels) {
    const dz = peel.dist - kart.dist;
    if (dz > 0 && dz < 3200 && Math.abs(peel.x - kart.x) < 0.4) {
      kart.aiTargetX = peel.x > 0 ? -0.7 : 0.7;
    }
  }

  const steerRate = 1.5 * dt;
  kart.x += Math.max(-steerRate, Math.min(steerRate, kart.aiTargetX - kart.x));
  kart.steerVis = (kart.aiTargetX - kart.x) * 1.4;
  // Centrifugal push in fast corners, same as the player feels.
  kart.x -= seg.curve * (kart.speed / MAX_SPEED) * dt * 0.32;
  kart.x = Math.max(-1.7, Math.min(1.7, kart.x));

  let top = MAX_SPEED * kart.def.skill;
  const curveAhead = Math.abs(ahead.curve);
  if (curveAhead > 3.4) top *= 0.80;
  else if (curveAhead > 2.2) top *= 0.90;
  if (Math.abs(kart.x) > 1.02) top = Math.min(top, MAX_SPEED * 0.42); // off-road
  // Gentle rubber-banding keeps the pack honest without feeling scripted.
  const gap = kart.dist - playerDist;
  if (gap > 26000) top *= 0.965;
  else if (gap < -26000) top *= 1.035;
  if (kart.boost > 0) top = MAX_SPEED * 1.28;
  if (kart.star > 0) top = MAX_SPEED * 1.18;
  if (kart.spin > 0) top = MAX_SPEED * 0.12;

  const accel = kart.boost > 0 ? 9000 : 5200;
  if (kart.speed < top) kart.speed = Math.min(top, kart.speed + accel * dt);
  else kart.speed = Math.max(top, kart.speed - 7000 * dt);

  advance(kart, dt, track, raceTime);
}

// Move a kart forward, folding lap crossings into its total distance.
export function advance(kart, dt, track, raceTime) {
  const step = kart.speed * dt;
  kart.dist += step;
  kart.z += step;
  if (kart.z >= track.length) {
    kart.z -= track.length;
    if (!kart.crossedStart) { kart.crossedStart = true; kart.lapStart = raceTime; }
    else if (kart.half && !kart.finished) {
      const lapTime = raceTime - kart.lapStart;
      if (kart.lap >= 1 && lapTime > 5 && (!kart.bestLap || lapTime < kart.bestLap)) kart.bestLap = lapTime;
      kart.lapStart = raceTime;
      kart.lap += 1;
      kart.half = false;
      if (kart.lap > TOTAL_LAPS) { kart.finished = true; kart.finishTime = raceTime; }
    }
  }
  if (kart.crossedStart && kart.z > track.length * 0.5) kart.half = true;
}

export function tickTimers(kart, dt) {
  kart.boost = Math.max(0, kart.boost - dt);
  kart.spin = Math.max(0, kart.spin - dt);
  kart.shield = Math.max(0, kart.shield - dt);
  kart.star = Math.max(0, kart.star - dt);
  kart.wobble += dt * (2 + kart.speed / MAX_SPEED * 9);
}

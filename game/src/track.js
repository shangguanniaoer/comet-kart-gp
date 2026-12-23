// Track building: a closed loop of road segments with curves and hills.
// Twelve circuits: two hand-laid, ten generated from themed seeds below.
// Each is a list of [length, curve, hill] sections.

export const SEG_LEN = 200;          // world units per segment
export const RUMBLE = 3;             // segments per colour band
export const ROAD_W = 2150;          // half-width of the road surface
export const CAM_H = 1150;           // camera height above the road
export const CAM_DEPTH = 0.84;       // perspective depth
export const DRAW_DIST = 150;        // segments drawn ahead
export const FOG_DENSITY = 4.6;

export const TRACKS = [
  {
    id: 'cove', name: 'Sunset Cove', sub: 'Palm bends, one mean hairpin',
    sky: ['#2b4a8f', '#7ec8e3', '#ffd9a0'], sun: '#fff3b0', sunY: 0.30,
    far: '#3d6b8e', near: '#2e5d4f', groundA: '#3f9e57', groundB: '#37914e',
    roadA: '#5a5f6e', roadB: '#525766', rumbleA: '#e64545', rumbleB: '#f4f1e8',
    lane: '#f7e9b8', fog: '#bfe0ea', night: false, deco: 'palm',
    sections: [
      [26, 0, 0], [30, 1.2, 8], [24, 0, -6], [34, -2.4, 0], [20, 0, 14],
      [30, 3.4, -10], [22, 0, 0], [36, -1.6, 18], [26, 2.2, -16], [20, 0, 6],
      [40, 5.2, 0], [24, 0, -8], [30, -3.2, 10], [22, 0, 0], [28, 1.8, -12],
      [34, -4.4, 4], [24, 0, 0],
    ],
  },
  {
    id: 'ridge', name: 'Neon Ridge', sub: 'Night switchbacks, city glow',
    sky: ['#0b1030', '#27306e', '#7a4a9e'], sun: '#f2f4ff', sunY: 0.20,
    far: '#1c2450', near: '#141a3d', groundA: '#232a52', groundB: '#1e2450',
    roadA: '#3c4160', roadB: '#363c58', rumbleA: '#ff4fd8', rumbleB: '#22d3ee',
    lane: '#a5f3fc', fog: '#2a3060', night: true, deco: 'neon',
    sections: [
      [24, 0, 10], [32, -3.0, -14], [22, 0, 0], [36, 2.6, 16], [20, -5.4, 0],
      [28, 0, -18], [34, 3.8, 8], [22, 0, 0], [30, -2.0, 20], [26, 4.6, -8],
      [20, 0, 0], [38, -4.8, 6], [24, 1.6, -10], [28, 0, 12], [30, 3.0, -16],
      [22, 0, 0],
    ],
  },
];

// Ten more circuits, generated parametrically from a seed: each theme fixes
// the palette, decoration and weather, and the seed lays out a distinct
// sequence of straights, sweepers, hairpins and hills, so every circuit is
// a real, selectable, finishable loop with its own character.
function genSections(seed, twist, climb) {
  let s = seed;
  const rnd = () => { s = (s * 1103515245 + 12345) & 0x7fffffff; return s / 0x7fffffff; };
  const sections = [[26, 0, 0]];
  const bends = 15 + Math.floor(rnd() * 4);
  for (let i = 0; i < bends; i++) {
    const len = 20 + Math.floor(rnd() * 18);
    const kind = rnd();
    let curve = 0;
    if (kind > 0.18) curve = (0.9 + rnd() * twist) * (rnd() > 0.5 ? 1 : -1);
    if (kind > 0.86) curve = (4.2 + rnd() * 1.6) * Math.sign(curve || 1); // hairpin
    const hill = Math.round((rnd() - 0.5) * 2 * climb);
    sections.push([len, Math.round(curve * 10) / 10, hill]);
  }
  sections.push([24, 0, 0]);
  return sections;
}

const THEMES = [
  { id: 'dunes', name: 'Ember Dunes', sub: 'Desert straights and cactus hairpins', seed: 424242, twist: 3.2, climb: 8,
    sky: ['#7a3b8f', '#e2703a', '#ffd29d'], sun: '#fff0c0', sunY: 0.34, far: '#a85638', near: '#8a4526',
    groundA: '#e8b06a', groundB: '#dfa55c', roadA: '#6b5a52', roadB: '#63534c', rumbleA: '#c0392b', rumbleB: '#f7ead1',
    lane: '#ffe9b8', fog: '#f2c894', night: false, deco: 'cactus' },
  { id: 'frost', name: 'Frostbite Pass', sub: 'Snowfall, icy switchbacks', seed: 135791, twist: 4.4, climb: 20,
    sky: ['#5b7fa6', '#a8c6e0', '#eef6fb'], sun: '#ffffff', sunY: 0.24, far: '#7d9bbd', near: '#5d7d9e',
    groundA: '#eef4f8', groundB: '#e2ecf3', roadA: '#5d6a7a', roadB: '#556372', rumbleA: '#2e6fb7', rumbleB: '#ffffff',
    lane: '#dbeafe', fog: '#dfeaf2', night: false, deco: 'pine', weather: 'snow' },
  { id: 'sakura', name: 'Sakura Drift', sub: 'Petal-pink dusk and flowing esses', seed: 246802, twist: 3.6, climb: 10,
    sky: ['#5e4a8a', '#c86b98', '#ffd9c9'], sun: '#ffe9d6', sunY: 0.32, far: '#7a5a8e', near: '#5d7a5e',
    groundA: '#6fae6a', groundB: '#64a25f', roadA: '#5f5a6e', roadB: '#575266', rumbleA: '#f2a7c3', rumbleB: '#ffffff',
    lane: '#ffe4ee', fog: '#eec9d4', night: false, deco: 'sakura' },
  { id: 'volcano', name: 'Volcano Rim', sub: 'Lava glow on black-rock bends', seed: 987654, twist: 4.0, climb: 16,
    sky: ['#1a0f14', '#4a1f24', '#8a3324'], sun: '#ffb37a', sunY: 0.28, far: '#33181c', near: '#241014',
    groundA: '#3a2a2c', groundB: '#332527', roadA: '#4a4048', roadB: '#423a40', rumbleA: '#ff6b35', rumbleB: '#2b2126',
    lane: '#ffb37a', fog: '#5e3226', night: true, deco: 'rock' },
  { id: 'jungle', name: 'Emerald Jungle', sub: 'Rain-slick canopy corners', seed: 112233, twist: 4.6, climb: 12,
    sky: ['#274e5e', '#4e8a7a', '#b8d9b0'], sun: '#e8f5d6', sunY: 0.22, far: '#2e5d4f', near: '#1f4a3a',
    groundA: '#2e7d46', groundB: '#287040', roadA: '#4f5a52', roadB: '#475248', rumbleA: '#f2c14e', rumbleB: '#1f4a3a',
    lane: '#e8f5d6', fog: '#8ab89a', night: false, deco: 'palm', weather: 'rain' },
  { id: 'crystal', name: 'Crystal Coast', sub: 'Turquoise bays and glassy straights', seed: 334455, twist: 2.8, climb: 7,
    sky: ['#2a6ea8', '#6fc3df', '#d9f4f0'], sun: '#ffffff', sunY: 0.20, far: '#3d8aa8', near: '#2e7a7a',
    groundA: '#e8dcc0', groundB: '#dfd2b2', roadA: '#5a6a72', roadB: '#52626a', rumbleA: '#22b8cf', rumbleB: '#ffffff',
    lane: '#e0fbff', fog: '#bfe8ec', night: false, deco: 'crystal' },
  { id: 'metro', name: 'Midnight Metro', sub: 'Downtown neon chicanes', seed: 556677, twist: 3.8, climb: 6,
    sky: ['#0d0a26', '#33255e', '#6e3a8a'], sun: '#f2f4ff', sunY: 0.18, far: '#241a4a', near: '#181238',
    groundA: '#2a2450', groundB: '#252046', roadA: '#3a3a58', roadB: '#343450', rumbleA: '#ffd32a', rumbleB: '#7d5fff',
    lane: '#c9c2ff', fog: '#332a5e', night: true, deco: 'neon' },
  { id: 'harvest', name: 'Golden Harvest', sub: 'Autumn fields and barn-red bends', seed: 778899, twist: 3.0, climb: 9,
    sky: ['#4a6ea8', '#a8c6e0', '#ffe0b3'], sun: '#fff3b0', sunY: 0.26, far: '#8a7a4a', near: '#6e5d38',
    groundA: '#d9a84e', groundB: '#cfa144', roadA: '#66584a', roadB: '#5e5144', rumbleA: '#b7432f', rumbleB: '#f7ead1',
    lane: '#ffe9b8', fog: '#ecd3a0', night: false, deco: 'pine' },
  { id: 'storm', name: 'Storm Harbor', sub: 'Gale rain over the dockside loop', seed: 990011, twist: 4.2, climb: 11,
    sky: ['#2c3a4a', '#54687a', '#93a8b8'], sun: '#dfe8ee', sunY: 0.22, far: '#3a4a5a', near: '#2c3a46',
    groundA: '#4a5d54', groundB: '#43544c', roadA: '#454f5a', roadB: '#3f4852', rumbleA: '#e8b13a', rumbleB: '#2c3a46',
    lane: '#d9e6ee', fog: '#7a8f9e', night: false, deco: 'rock', weather: 'rain' },
  { id: 'aurora', name: 'Aurora Summit', sub: 'Northern lights, frozen ridge', seed: 121212, twist: 4.8, climb: 22,
    sky: ['#06121f', '#123a3a', '#2e7a5e'], sun: '#eafff2', sunY: 0.16, far: '#16303a', near: '#0f2630',
    groundA: '#cfe4ea', groundB: '#c2d9e2', roadA: '#44545e', roadB: '#3e4e58', rumbleA: '#2ee6a8', rumbleB: '#eafff2',
    lane: '#c9ffe8', fog: '#2a5a52', night: true, deco: 'pine', weather: 'aurora' },
];
for (const t of THEMES) TRACKS.push({ ...t, sections: genSections(t.seed, t.twist, t.climb) });

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const lerp = (a, b, t) => a + (b - a) * t;
const easeIn = (a, b, t) => a + (b - a) * t * t;
const easeInOut = (a, b, t) => a + (b - a) * (-Math.cos(t * Math.PI) / 2 + 0.5);

// Build the segment loop for a track definition. Each segment knows its
// near/far world points, curve, colour band and roadside decoration.
export function buildTrack(def) {
  const segments = [];
  const lastY = () => (segments.length ? segments[segments.length - 1].p2.world.y : 0);

  function addSegment(curve, y2) {
    const n = segments.length;
    segments.push({
      index: n,
      curve,
      p1: { world: { x: 0, y: lastY(), z: n * SEG_LEN }, camera: {}, screen: {} },
      p2: { world: { x: 0, y: y2, z: (n + 1) * SEG_LEN }, camera: {}, screen: {} },
      color: Math.floor(n / RUMBLE) % 2,
      sprites: [],
      cars: [],
      fog: 0,
      clip: 0,
      looped: false,
    });
  }

  function addRoad(enter, hold, leave, curve, dy) {
    const startY = lastY();
    const endY = startY + dy * SEG_LEN;
    const total = enter + hold + leave;
    for (let n = 0; n < enter; n++) addSegment(easeIn(0, curve, n / enter), easeInOut(startY, endY, n / total));
    for (let n = 0; n < hold; n++) addSegment(curve, easeInOut(startY, endY, (enter + n) / total));
    for (let n = 0; n < leave; n++) addSegment(easeInOut(curve, 0, n / leave), easeInOut(startY, endY, (enter + hold + n) / total));
  }

  for (const [len, curve, hill] of def.sections) {
    const third = Math.max(4, Math.floor(len / 3));
    addRoad(third, len - third * 2, third, curve, hill);
  }

  // Close the loop: ease the height back to the start line.
  const n = segments.length;
  const drift = segments[n - 1].p2.world.y;
  for (let i = 0; i < n; i++) {
    const t = i / n;
    segments[i].p1.world.y -= drift * t;
    segments[i].p2.world.y -= drift * ((i + 1) / n);
  }
  segments[n - 1].p2.world.y = 0;

  decorate(segments, def);
  return { def, segments, length: n * SEG_LEN, count: n };
}

// Roadside dressing, item-box rows, coin lines and boost pads, all placed
// deterministically so every visit to a circuit looks the same.
function decorate(segments, def) {
  const n = segments.length;
  let seed = [...def.id].reduce((a, c) => (a * 31 + c.charCodeAt(0)) & 0x7fffffff, 1234567);
  const rnd = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; };

  for (let i = 8; i < n; i++) {
    const seg = segments[i];
    if (i % 7 === 0) seg.sprites.push({ kind: def.deco, offset: -2.6 - rnd() * 2.2, scale: 0.9 + rnd() * 0.7 });
    if (i % 11 === 4) seg.sprites.push({ kind: def.deco, offset: 2.7 + rnd() * 2.4, scale: 0.9 + rnd() * 0.7 });
    if (i % 23 === 9) seg.sprites.push({ kind: 'sign', offset: (i % 46 === 9 ? -1.9 : 1.9), scale: 1, text: def.name.split(' ')[0].toUpperCase() });
    if (i % 17 === 6) seg.sprites.push({ kind: 'cone', offset: (rnd() > 0.5 ? -1.35 : 1.35), scale: 1 });
    if (i % 31 === 15) seg.sprites.push({ kind: 'billboard', offset: i % 62 === 15 ? -3.4 : 3.4, scale: 1, text: ['COMET GP', 'DRIFT!', 'TURBO →', 'GO GO GO'][Math.floor(rnd() * 4)] });
  }

}

// Attach the pickups built by decorate() (kept separate so a race can reset).
export function trackPickups(track) {
  const n = track.count;
  const def = track.def;
  const boxes = [];
  for (const f of [0.10, 0.30, 0.52, 0.72, 0.90]) {
    const i = Math.floor(f * n);
    for (const lane of [-0.55, 0, 0.55]) boxes.push({ seg: i, offset: lane, taken: 0 });
  }
  const coins = [];
  for (const f of [0.18, 0.44, 0.64, 0.84]) {
    const base = Math.floor(f * n);
    for (let k = 0; k < 6; k++) coins.push({ seg: (base + k * 2) % n, offset: Math.sin(k / 5 * Math.PI) * 0.7 - 0.35, taken: false });
  }
  const pads = [Math.floor(0.38 * n), Math.floor(0.78 * n)].map((seg) => ({ seg, offset: 0 }));
  void def;
  return { boxes, coins, pads };
}

export function findSegment(track, z) {
  const i = Math.floor(z / SEG_LEN) % track.count;
  return track.segments[i < 0 ? i + track.count : i];
}

export function wrapZ(track, z) {
  const L = track.length;
  return ((z % L) + L) % L;
}

// Project a world point into screen space for the current camera.
export function project(p, camX, camY, camZ, w, h) {
  p.camera.x = (p.world.x || 0) - camX;
  p.camera.y = (p.world.y || 0) - camY;
  p.camera.z = (p.world.z || 0) - camZ;
  p.screen.scale = CAM_DEPTH / Math.max(1, p.camera.z);
  p.screen.x = Math.round(w / 2 + p.screen.scale * p.camera.x * w / 2);
  p.screen.y = Math.round(h / 2 - p.screen.scale * p.camera.y * h / 2);
  p.screen.w = Math.round(p.screen.scale * ROAD_W * w / 2);
}

export { clamp, lerp };

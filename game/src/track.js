// Track building: a closed loop of road segments with curves and hills.
// Two hand-laid circuits; each is a list of [length, curve, hill] sections.

export const SEG_LEN = 200;          // world units per segment
export const RUMBLE = 3;             // segments per colour band
export const ROAD_W = 2150;          // half-width of the road surface
export const CAM_H = 1150;           // camera height above the road
export const CAM_DEPTH = 0.84;       // perspective depth
export const DRAW_DIST = 150;        // segments drawn ahead
export const FOG_DENSITY = 4.6;

export const TRACKS = [
  {
    id: 'cove', name: 'Sunset Cove', sub: 'Palm bends, a beach straight and one mean hairpin',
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
    id: 'ridge', name: 'Neon Ridge', sub: 'Night switchbacks under the city glow',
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
  let seed = def.id === 'cove' ? 1234567 : 7654321;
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

// Items: what the boxes hold, how the odds shift with your place, and
// what happens when each one is fired. Original names, classic jobs.

export const ITEMS = {
  berry:  { name: 'Turbo Berry',   icon: '🍓', blurb: 'A burst of speed' },
  triple: { name: 'Triple Berry',  icon: '🍓🍓🍓', blurb: 'Three bursts, banked' },
  bubble: { name: 'Homing Bubble', icon: '🫧', blurb: 'Hunts the kart ahead' },
  peel:   { name: 'Banana Peel',   icon: '🍌', blurb: 'Dropped behind you' },
  shield: { name: 'Shield Orb',    icon: '🛡️', blurb: 'Blocks one hit' },
  comet:  { name: 'Comet Star',    icon: '☄️', blurb: 'Fast, glowing, untouchable' },
};

// Comeback-weighted table: leaders get defence, trailers get rockets.
export function rollItem(place, fieldSize) {
  const t = fieldSize <= 1 ? 0 : (place - 1) / (fieldSize - 1); // 0 leader .. 1 last
  const table = [
    ['peel', 26 - 14 * t],
    ['berry', 30],
    ['shield', 20 - 8 * t],
    ['bubble', 6 + 26 * t],
    ['triple', 4 + 16 * t],
    ['comet', 0.5 + 9 * t * t],
  ];
  let total = 0;
  for (const [, w] of table) total += w;
  let r = Math.random() * total;
  for (const [id, w] of table) { r -= w; if (r <= 0) return id; }
  return 'berry';
}

// Fire `kart`'s held item into the race. `world` carries the live arrays
// (bubbles, peels) and callbacks for sound/messages.
export function useItem(kart, world) {
  if (!kart.item || kart.spin > 0 || kart.finished) return false;
  const id = kart.item;
  if (id === 'berry' || id === 'triple') {
    kart.boost = Math.max(kart.boost, 2.1);
    kart.itemCount -= 1;
    if (kart.itemCount <= 0) kart.item = null;
    world.onBoost?.(kart);
    return true;
  }
  kart.item = null;
  kart.itemCount = 0;
  if (id === 'bubble') {
    world.bubbles.push({ from: kart, dist: kart.dist + 900, x: kart.x, speed: 15500, life: 9 });
    world.onBubble?.(kart);
  } else if (id === 'peel') {
    world.peels.push({ dist: kart.dist - 1100, x: kart.x, owner: kart, arm: 0.6 });
    world.onPeel?.(kart);
  } else if (id === 'shield') {
    kart.shield = 11;
    world.onShield?.(kart);
  } else if (id === 'comet') {
    kart.star = 5.2;
    kart.boost = Math.max(kart.boost, 5.2);
    world.onComet?.(kart);
  }
  return true;
}

// A hit lands unless a shield or comet star eats it. Returns what happened.
export function hitKart(kart, world) {
  if (kart.finished || kart.spin > 0) return 'none';
  if (kart.star > 0) return 'star';
  if (kart.shield > 0) {
    kart.shield = 0;
    world.onShieldBreak?.(kart);
    return 'shield';
  }
  kart.spin = 1.25;
  kart.boost = 0;
  world.onSpin?.(kart);
  return 'spin';
}

// Advance bubbles and peels; resolve their collisions with the field.
export function tickProjectiles(world, karts, dt) {
  for (const b of world.bubbles) {
    b.life -= dt;
    b.dist += b.speed * dt;
    // Steer toward the nearest kart ahead of the bubble.
    let target = null;
    for (const k of karts) {
      if (k === b.from || k.finished) continue;
      const dz = k.dist - b.dist;
      if (dz > -600 && dz < 9000 && (!target || dz < target.dist - b.dist)) target = k;
    }
    if (target) b.x += Math.max(-2.4 * dt, Math.min(2.4 * dt, target.x - b.x));
    for (const k of karts) {
      if (k === b.from || k.finished) continue;
      if (Math.abs(k.dist - b.dist) < 750 && Math.abs(k.x - b.x) < 0.42) {
        hitKart(k, world);
        b.life = 0;
        break;
      }
    }
  }
  for (let i = world.bubbles.length - 1; i >= 0; i--) if (world.bubbles[i].life <= 0) world.bubbles.splice(i, 1);

  for (const p of world.peels) {
    p.arm -= dt;
    if (p.arm > 0) continue;
    for (const k of karts) {
      if (k.finished) continue;
      if (Math.abs(k.dist - p.dist) < 620 && Math.abs(k.x - p.x) < 0.36) {
        if (hitKart(k, world) !== 'none') { p.dead = true; break; }
      }
    }
  }
  for (let i = world.peels.length - 1; i >= 0; i--) if (world.peels[i].dead) world.peels.splice(i, 1);
}

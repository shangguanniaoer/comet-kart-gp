// All drawing: sky and parallax, the pseudo-3D road, karts and pickups,
// then the HUD, menus and results over the top.

import { SEG_LEN, ROAD_W, CAM_H, CAM_DEPTH, DRAW_DIST, FOG_DENSITY, project, wrapZ, clamp } from './track.js';
import { MAX_SPEED, TOTAL_LAPS, ordinal } from './karts.js';
import { ITEMS } from './items.js';

const TAU = Math.PI * 2;

function poly(ctx, x1, y1, x2, y2, x3, y3, x4, y4, color) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.lineTo(x3, y3); ctx.lineTo(x4, y4);
  ctx.closePath(); ctx.fill();
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function text(ctx, str, x, y, size, color, align = 'center', weight = 800, shadow = true) {
  ctx.font = `${weight} ${size}px "Trebuchet MS", "Segoe UI", system-ui, sans-serif`;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  if (shadow) { ctx.fillStyle = 'rgba(10,12,30,0.55)'; ctx.fillText(str, x + size * 0.045, y + size * 0.06); }
  ctx.fillStyle = color;
  ctx.fillText(str, x, y);
}

export function fmtTime(t) {
  if (!t || t < 0) return '--:--.-';
  const m = Math.floor(t / 60);
  const s = t - m * 60;
  return `${m}:${s < 10 ? '0' : ''}${s.toFixed(1)}`;
}

// ---------------------------------------------------------------- sky
function drawSky(ctx, W, H, def, skyOffset, time) {
  const g = ctx.createLinearGradient(0, 0, 0, H * 0.62);
  g.addColorStop(0, def.sky[0]); g.addColorStop(0.55, def.sky[1]); g.addColorStop(1, def.sky[2]);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);

  // Sun / moon with a soft halo.
  const sx = W * 0.78 - (skyOffset * W * 0.02 % W);
  const sy = H * def.sunY;
  const halo = ctx.createRadialGradient(sx, sy, 4, sx, sy, H * 0.24);
  halo.addColorStop(0, def.night ? 'rgba(220,228,255,0.5)' : 'rgba(255,240,180,0.75)');
  halo.addColorStop(1, 'rgba(255,240,180,0)');
  ctx.fillStyle = halo;
  ctx.fillRect(sx - H * 0.24, sy - H * 0.24, H * 0.48, H * 0.48);
  ctx.fillStyle = def.sun;
  ctx.beginPath(); ctx.arc(sx, sy, H * (def.night ? 0.035 : 0.052), 0, TAU); ctx.fill();
  if (def.night) {
    ctx.fillStyle = def.sky[1];
    ctx.beginPath(); ctx.arc(sx + H * 0.02, sy - H * 0.012, H * 0.03, 0, TAU); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    for (let i = 0; i < 90; i++) {
      const px = ((i * 173.3) % W), py = ((i * 97.7) % (H * 0.42));
      const tw = 0.5 + 0.5 * Math.sin(time * 2 + i);
      ctx.globalAlpha = 0.35 + 0.6 * tw;
      ctx.fillRect(px, py, 2, 2);
    }
    ctx.globalAlpha = 1;
  } else {
    // Drifting clouds.
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    for (let i = 0; i < 7; i++) {
      const cx = (((i * 331 + time * 6) % (W + 320)) - 160);
      const cy = H * (0.08 + (i % 3) * 0.07);
      const s = H * (0.028 + (i % 4) * 0.008);
      for (const [ox, oy, r] of [[0, 0, 1], [1.1, 0.15, 0.75], [-1.1, 0.18, 0.7], [0.4, -0.35, 0.8]]) {
        ctx.beginPath(); ctx.arc(cx + ox * s * 1.6, cy + oy * s, s * r, 0, TAU); ctx.fill();
      }
    }
  }

  // Two parallax ridges; the near one carries palms or neon rooftops.
  ridge(ctx, W, H, def.far, H * 0.47, H * 0.10, skyOffset * 14, 0.011, 3.1);
  ridge(ctx, W, H, def.near, H * 0.52, H * 0.075, skyOffset * 34, 0.017, 7.7);
  if (def.night) {
    for (let i = 0; i < 46; i++) {
      const bx = ((i * 67 - skyOffset * 34) % (W + 60) + W + 60) % (W + 60) - 30;
      const bh = H * (0.03 + ((i * 37) % 10) / 10 * 0.07);
      ctx.fillStyle = '#101736';
      ctx.fillRect(bx, H * 0.545 - bh, 26, bh);
      ctx.fillStyle = i % 3 ? '#ffd166' : '#22d3ee';
      for (let wy = 0; wy < 3; wy++) if ((i + wy) % 2) ctx.fillRect(bx + 5 + (wy % 2) * 11, H * 0.545 - bh + 6 + wy * 10, 5, 6);
    }
  }

  // Weather: rain streaks, snowfall, or aurora curtains.
  if (def.weather === 'rain') {
    ctx.strokeStyle = 'rgba(200,225,245,0.55)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    for (let i = 0; i < 130; i++) {
      const rx = ((i * 97.3 + time * 620) % (W + 80)) - 40;
      const ry = ((i * 61.7 + time * 980) % H);
      ctx.moveTo(rx, ry); ctx.lineTo(rx - 7, ry + 22);
    }
    ctx.stroke();
  } else if (def.weather === 'snow') {
    ctx.fillStyle = 'rgba(255,255,255,0.9)';
    for (let i = 0; i < 150; i++) {
      const rx = ((i * 83.1 + Math.sin(time + i) * 24 + time * 36) % (W + 20)) - 10;
      const ry = ((i * 47.9 + time * (52 + (i % 5) * 14)) % H);
      ctx.beginPath(); ctx.arc(rx, ry, 1.6 + (i % 3), 0, TAU); ctx.fill();
    }
  } else if (def.weather === 'aurora') {
    for (let band = 0; band < 3; band++) {
      const g2 = ctx.createLinearGradient(0, H * 0.04, 0, H * 0.34);
      const cols = ['rgba(46,230,168,', 'rgba(56,189,248,', 'rgba(167,139,250,'];
      g2.addColorStop(0, cols[band] + '0)');
      g2.addColorStop(0.45, cols[band] + '0.34)');
      g2.addColorStop(1, cols[band] + '0)');
      ctx.fillStyle = g2;
      ctx.beginPath();
      ctx.moveTo(0, H * (0.10 + band * 0.05));
      for (let x = 0; x <= W; x += 24) {
        ctx.lineTo(x, H * (0.10 + band * 0.05) + Math.sin(x * 0.006 + time * 0.7 + band * 2.1) * H * 0.035);
      }
      for (let x = W; x >= 0; x -= 24) {
        ctx.lineTo(x, H * (0.26 + band * 0.05) + Math.sin(x * 0.006 + time * 0.7 + band * 2.1) * H * 0.035);
      }
      ctx.closePath(); ctx.fill();
    }
  }
}

function ridge(ctx, W, H, color, base, amp, offset, freq, phase) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(0, H * 0.62);
  for (let x = 0; x <= W; x += 16) {
    const y = base - Math.abs(Math.sin((x + offset) * freq + phase)) * amp
      - Math.sin((x + offset) * freq * 2.7 + phase) * amp * 0.3;
    ctx.lineTo(x, y);
  }
  ctx.lineTo(W, H * 0.62);
  ctx.closePath(); ctx.fill();
}

// ---------------------------------------------------------------- road
function drawSegment(ctx, W, def, seg) {
  const p1 = seg.p1.screen, p2 = seg.p2.screen;
  const c = seg.color;
  ctx.fillStyle = c ? def.groundA : def.groundB;
  ctx.fillRect(0, p2.y, W, p1.y - p2.y);

  const r1 = p1.w / 7.5, r2 = p2.w / 7.5;
  poly(ctx, p1.x - p1.w - r1, p1.y, p1.x - p1.w, p1.y, p2.x - p2.w, p2.y, p2.x - p2.w - r2, p2.y, c ? def.rumbleA : def.rumbleB);
  poly(ctx, p1.x + p1.w + r1, p1.y, p1.x + p1.w, p1.y, p2.x + p2.w, p2.y, p2.x + p2.w + r2, p2.y, c ? def.rumbleA : def.rumbleB);
  poly(ctx, p1.x - p1.w, p1.y, p1.x + p1.w, p1.y, p2.x + p2.w, p2.y, p2.x - p2.w, p2.y, c ? def.roadA : def.roadB);

  if (seg.index === 0 || seg.index === 1) {
    // Chequered start/finish line.
    const cols = 10;
    for (let i = 0; i < cols; i++) {
      const t1 = i / cols, t2 = (i + 1) / cols;
      const col = (i + seg.index) % 2 ? '#14161f' : '#f8f8f8';
      poly(ctx,
        p1.x - p1.w + 2 * p1.w * t1, p1.y, p1.x - p1.w + 2 * p1.w * t2, p1.y,
        p2.x - p2.w + 2 * p2.w * t2, p2.y, p2.x - p2.w + 2 * p2.w * t1, p2.y, col);
    }
  } else if (c) {
    const lw1 = p1.w / 42, lw2 = p2.w / 42;
    for (const lane of [-0.34, 0.34]) {
      poly(ctx, p1.x + p1.w * lane - lw1, p1.y, p1.x + p1.w * lane + lw1, p1.y,
        p2.x + p2.w * lane + lw2, p2.y, p2.x + p2.w * lane - lw2, p2.y, def.lane);
    }
  }
  if (seg.fog > 0.01) {
    ctx.globalAlpha = seg.fog;
    ctx.fillStyle = def.fog;
    ctx.fillRect(0, p2.y, W, p1.y - p2.y);
    ctx.globalAlpha = 1;
  }
}

// ---------------------------------------------------------------- sprites
function drawPalm(ctx, x, y, s, night) {
  ctx.strokeStyle = night ? '#0d2b26' : '#7a5230';
  ctx.lineWidth = Math.max(1, s * 0.055);
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.quadraticCurveTo(x + s * 0.08, y - s * 0.55, x + s * 0.22, y - s * 0.95);
  ctx.stroke();
  ctx.strokeStyle = night ? '#14532d' : '#1f9d55';
  ctx.lineWidth = Math.max(1, s * 0.045);
  for (let i = 0; i < 7; i++) {
    const a = Math.PI * (0.08 + i * 0.15);
    ctx.beginPath();
    ctx.moveTo(x + s * 0.22, y - s * 0.95);
    ctx.quadraticCurveTo(
      x + s * 0.22 + Math.cos(a) * s * 0.42, y - s * 0.95 - Math.sin(a) * s * 0.3,
      x + s * 0.22 + Math.cos(a) * s * 0.62, y - s * 0.95 - Math.sin(a) * s * 0.3 + s * 0.22);
    ctx.stroke();
  }
}

function drawNeonPost(ctx, x, y, s) {
  ctx.strokeStyle = '#1f2a5e';
  ctx.lineWidth = Math.max(1, s * 0.05);
  ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x, y - s); ctx.stroke();
  const cols = ['#ff4fd8', '#22d3ee', '#ffd166'];
  ctx.fillStyle = cols[Math.floor(Math.abs(x)) % 3];
  ctx.shadowColor = ctx.fillStyle; ctx.shadowBlur = s * 0.12;
  ctx.beginPath(); ctx.arc(x, y - s, s * 0.09, 0, TAU); ctx.fill();
  ctx.shadowBlur = 0;
}


function drawPine(ctx, x, y, s, night) {
  ctx.fillStyle = '#5d4030';
  ctx.fillRect(x - s * 0.035, y - s * 0.22, s * 0.07, s * 0.22);
  ctx.fillStyle = night ? '#14532d' : '#1e7a46';
  for (let i = 0; i < 3; i++) {
    const w = s * (0.52 - i * 0.13), yy = y - s * (0.16 + i * 0.3);
    poly(ctx, x - w / 2, yy, x + w / 2, yy, x, yy - s * 0.46, x, yy - s * 0.46, ctx.fillStyle);
  }
  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  ctx.beginPath(); ctx.arc(x, y - s * 1.08, s * 0.05, 0, TAU); ctx.fill();
}

function drawCactus(ctx, x, y, s) {
  ctx.strokeStyle = '#2e8a57';
  ctx.lineCap = 'round';
  ctx.lineWidth = s * 0.13;
  ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x, y - s * 0.95); ctx.stroke();
  ctx.lineWidth = s * 0.1;
  ctx.beginPath(); ctx.moveTo(x, y - s * 0.55); ctx.lineTo(x - s * 0.3, y - s * 0.55); ctx.lineTo(x - s * 0.3, y - s * 0.82); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(x, y - s * 0.42); ctx.lineTo(x + s * 0.3, y - s * 0.42); ctx.lineTo(x + s * 0.3, y - s * 0.7); ctx.stroke();
  ctx.fillStyle = '#ff6b81';
  ctx.beginPath(); ctx.arc(x, y - s * 1.0, s * 0.07, 0, TAU); ctx.fill();
}

function drawSakura(ctx, x, y, s) {
  ctx.strokeStyle = '#4a3428';
  ctx.lineWidth = Math.max(1, s * 0.06);
  ctx.beginPath(); ctx.moveTo(x, y); ctx.quadraticCurveTo(x + s * 0.05, y - s * 0.5, x, y - s * 0.78); ctx.stroke();
  for (const [ox, oy, r] of [[0, -0.95, 0.34], [-0.3, -0.8, 0.26], [0.3, -0.82, 0.27], [0.05, -1.12, 0.24]]) {
    ctx.fillStyle = 'rgba(248,165,194,0.92)';
    ctx.beginPath(); ctx.arc(x + ox * s, y + oy * s, r * s, 0, TAU); ctx.fill();
  }
  ctx.fillStyle = 'rgba(255,214,232,0.9)';
  for (let i = 0; i < 5; i++) {
    ctx.beginPath(); ctx.arc(x + Math.sin(i * 2.4) * s * 0.4, y - s * (0.35 + i * 0.14), s * 0.035, 0, TAU); ctx.fill();
  }
}

function drawRock(ctx, x, y, s, night) {
  ctx.fillStyle = night ? '#3a2c30' : '#6e7a82';
  poly(ctx, x - s * 0.42, y, x - s * 0.18, y - s * 0.62, x + s * 0.14, y - s * 0.8, x + s * 0.44, y, ctx.fillStyle);
  ctx.fillStyle = night ? '#ff6b35' : 'rgba(255,255,255,0.35)';
  poly(ctx, x - s * 0.05, y - s * 0.72, x + s * 0.14, y - s * 0.8, x + s * 0.2, y - s * 0.4, x + s * 0.02, y - s * 0.36, ctx.fillStyle);
}

function drawCrystal(ctx, x, y, s) {
  for (const [ox, h, w] of [[0, 1.0, 0.2], [-0.26, 0.62, 0.15], [0.26, 0.74, 0.16]]) {
    const g = ctx.createLinearGradient(x, y - s * h, x, y);
    g.addColorStop(0, 'rgba(165,243,252,0.95)');
    g.addColorStop(1, 'rgba(34,184,207,0.75)');
    poly(ctx, x + ox * s - w * s, y, x + ox * s, y - s * h, x + ox * s + w * s, y, x + ox * s, y, g);
  }
}

function drawSign(ctx, x, y, s, label, night) {
  ctx.fillStyle = '#4a4f63';
  ctx.fillRect(x - s * 0.03, y - s * 0.72, s * 0.06, s * 0.72);
  ctx.fillStyle = night ? '#1b2450' : '#2563eb';
  roundRect(ctx, x - s * 0.52, y - s * 1.12, s * 1.04, s * 0.44, s * 0.07); ctx.fill();
  ctx.strokeStyle = '#ffffff'; ctx.lineWidth = Math.max(1, s * 0.025); ctx.stroke();
  if (s > 26) text(ctx, label, x, y - s * 0.9, s * 0.21, '#ffffff');
}

function drawBillboard(ctx, x, y, s, label, night) {
  ctx.fillStyle = '#3c4157';
  ctx.fillRect(x - s * 0.05, y - s * 0.9, s * 0.1, s * 0.9);
  const g = ctx.createLinearGradient(x, y - s * 1.9, x, y - s * 0.9);
  g.addColorStop(0, night ? '#3b1d6e' : '#ff8c42');
  g.addColorStop(1, night ? '#7a1e5e' : '#e64545');
  ctx.fillStyle = g;
  roundRect(ctx, x - s * 0.95, y - s * 1.9, s * 1.9, s * 1.0, s * 0.08); ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.85)'; ctx.lineWidth = Math.max(1, s * 0.03); ctx.stroke();
  if (s > 30) text(ctx, label, x, y - s * 1.4, s * 0.34, '#ffffff');
}

function drawCone(ctx, x, y, s) {
  poly(ctx, x - s * 0.16, y, x + s * 0.16, y, x + s * 0.045, y - s * 0.42, x - s * 0.045, y - s * 0.42, '#ff7b2f');
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(x - s * 0.1, y - s * 0.27, s * 0.2, s * 0.09);
}

function drawItemBox(ctx, x, y, s, time) {
  const bob = Math.sin(time * 3 + x * 0.01) * s * 0.08;
  const yy = y - s * 0.55 + bob;
  const rot = Math.sin(time * 2.4 + x * 0.01) * 0.35;
  ctx.save();
  ctx.translate(x, yy); ctx.rotate(rot);
  const g = ctx.createLinearGradient(-s / 2, -s / 2, s / 2, s / 2);
  g.addColorStop(0, 'rgba(125,211,252,0.95)');
  g.addColorStop(0.5, 'rgba(167,139,250,0.95)');
  g.addColorStop(1, 'rgba(244,114,182,0.95)');
  ctx.fillStyle = g;
  roundRect(ctx, -s / 2, -s / 2, s, s, s * 0.16); ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.95)';
  ctx.lineWidth = Math.max(1.5, s * 0.05); ctx.stroke();
  text(ctx, '?', 0, s * 0.03, s * 0.72, '#ffffff');
  ctx.restore();
}

function drawCoin(ctx, x, y, s, time) {
  const squish = Math.abs(Math.cos(time * 4 + x * 0.02)) * 0.75 + 0.25;
  ctx.save();
  ctx.translate(x, y - s * 0.42 + Math.sin(time * 3 + x) * s * 0.05);
  ctx.scale(squish, 1);
  ctx.fillStyle = '#ffd32a';
  ctx.beginPath(); ctx.arc(0, 0, s * 0.3, 0, TAU); ctx.fill();
  ctx.strokeStyle = '#e8a812'; ctx.lineWidth = Math.max(1, s * 0.05); ctx.stroke();
  ctx.fillStyle = '#fff3b0';
  ctx.beginPath(); ctx.arc(0, 0, s * 0.17, 0, TAU); ctx.fill();
  ctx.restore();
}

function drawBoostPad(ctx, x, y, w, h) {
  ctx.fillStyle = 'rgba(34,211,238,0.85)';
  for (let i = 0; i < 3; i++) {
    const yy = y - i * h * 0.34;
    poly(ctx, x - w * 0.3, yy, x, yy - h * 0.3, x + w * 0.3, yy, x, yy - h * 0.12, 'rgba(34,211,238,0.9)');
  }
}

function drawPeel(ctx, x, y, s) {
  ctx.font = `${s}px serif`;
  ctx.textAlign = 'center'; ctx.textBaseline = 'bottom';
  ctx.fillText('🍌', x, y + s * 0.1);
}

function drawBubble(ctx, x, y, s, time) {
  const yy = y - s * 0.5 + Math.sin(time * 6 + x) * s * 0.06;
  const g = ctx.createRadialGradient(x - s * 0.15, yy - s * 0.15, s * 0.05, x, yy, s * 0.5);
  g.addColorStop(0, 'rgba(255,255,255,0.95)');
  g.addColorStop(0.4, 'rgba(147,197,253,0.55)');
  g.addColorStop(1, 'rgba(59,130,246,0.75)');
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.arc(x, yy, s * 0.48, 0, TAU); ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.9)';
  ctx.lineWidth = Math.max(1, s * 0.04); ctx.stroke();
}

// ---------------------------------------------------------------- kart
// Rear three-quarter kart: fat wheels, body shell, spoiler, driver.
export function drawKart(ctx, x, y, w, def, opts = {}) {
  const h = w * 0.62;
  const steer = opts.steer || 0;
  const bounce = Math.sin(opts.wobble || 0) * h * 0.012;
  ctx.save();
  ctx.translate(x, y + bounce);
  if (opts.spinAngle) ctx.rotate(opts.spinAngle);
  ctx.rotate(steer * 0.05);

  // Shadow
  ctx.fillStyle = 'rgba(8,10,24,0.35)';
  ctx.beginPath(); ctx.ellipse(0, h * 0.03, w * 0.52, h * 0.1, 0, 0, TAU); ctx.fill();

  const wheel = (wx, wy, ww, wh) => {
    ctx.fillStyle = '#191c26';
    roundRect(ctx, wx - ww / 2, wy - wh, ww, wh, ww * 0.32); ctx.fill();
    ctx.fillStyle = '#3d4356';
    roundRect(ctx, wx - ww * 0.3, wy - wh * 0.78, ww * 0.6, wh * 0.56, ww * 0.2); ctx.fill();
    ctx.fillStyle = def.trim;
    ctx.beginPath(); ctx.arc(wx, wy - wh * 0.5, ww * 0.16, 0, TAU); ctx.fill();
  };
  wheel(-w * 0.40, 0, w * 0.21, h * 0.46);
  wheel(w * 0.40, 0, w * 0.21, h * 0.46);
  wheel(-w * 0.30, -h * 0.34, w * 0.15, h * 0.32);
  wheel(w * 0.30, -h * 0.34, w * 0.15, h * 0.32);

  // Boost flames
  if (opts.boost) {
    for (const fx of [-w * 0.17, w * 0.17]) {
      const fl = h * (0.5 + Math.random() * 0.45);
      const g = ctx.createLinearGradient(0, -h * 0.16, 0, -h * 0.16 + fl);
      g.addColorStop(0, 'rgba(255,255,255,0.95)');
      g.addColorStop(0.35, 'rgba(56,189,248,0.9)');
      g.addColorStop(1, 'rgba(59,130,246,0)');
      ctx.fillStyle = g;
      poly(ctx, fx - w * 0.07, -h * 0.16, fx + w * 0.07, -h * 0.16, fx, -h * 0.16 + fl, fx, -h * 0.16 + fl, g);
    }
  }

  // Body shell
  const bodyG = ctx.createLinearGradient(0, -h * 0.85, 0, 0);
  bodyG.addColorStop(0, def.body);
  bodyG.addColorStop(1, shade(def.body, -38));
  ctx.fillStyle = bodyG;
  ctx.beginPath();
  ctx.moveTo(-w * 0.44, -h * 0.08);
  ctx.quadraticCurveTo(-w * 0.47, -h * 0.5, -w * 0.3, -h * 0.58);
  ctx.lineTo(-w * 0.2, -h * 0.78);
  ctx.quadraticCurveTo(0, -h * 0.88, w * 0.2, -h * 0.78);
  ctx.lineTo(w * 0.3, -h * 0.58);
  ctx.quadraticCurveTo(w * 0.47, -h * 0.5, w * 0.44, -h * 0.08);
  ctx.quadraticCurveTo(0, h * 0.04, -w * 0.44, -h * 0.08);
  ctx.closePath(); ctx.fill();
  // Racing stripe + tail panel
  ctx.fillStyle = def.trim;
  ctx.fillRect(-w * 0.07, -h * 0.8, w * 0.14, h * 0.66);
  ctx.fillStyle = 'rgba(10,12,24,0.55)';
  roundRect(ctx, -w * 0.34, -h * 0.34, w * 0.68, h * 0.17, h * 0.05); ctx.fill();
  ctx.fillStyle = '#ffdf6b';
  for (const lx of [-w * 0.26, w * 0.26]) { ctx.beginPath(); ctx.arc(lx, -h * 0.255, w * 0.045, 0, TAU); ctx.fill(); }
  // Exhausts
  ctx.fillStyle = '#9aa3b8';
  for (const ex of [-w * 0.17, w * 0.17]) { ctx.beginPath(); ctx.arc(ex, -h * 0.14, w * 0.05, 0, TAU); ctx.fill(); }

  // Spoiler
  ctx.fillStyle = shade(def.body, -22);
  ctx.fillRect(-w * 0.3, -h * 0.72, w * 0.06, h * 0.2);
  ctx.fillRect(w * 0.24, -h * 0.72, w * 0.06, h * 0.2);
  ctx.fillStyle = def.trim;
  roundRect(ctx, -w * 0.46, -h * 0.86, w * 0.92, h * 0.13, h * 0.05); ctx.fill();

  // Driver: suit, arms to the wheel, helmet with visor stripe.
  ctx.fillStyle = shade(def.body, 26);
  roundRect(ctx, -w * 0.17, -h * 1.02, w * 0.34, h * 0.42, w * 0.12); ctx.fill();
  ctx.strokeStyle = shade(def.body, 26);
  ctx.lineWidth = w * 0.09; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(-w * 0.15, -h * 0.92); ctx.lineTo(-w * 0.27 - steer * w * 0.03, -h * 0.66); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(w * 0.15, -h * 0.92); ctx.lineTo(w * 0.27 - steer * w * 0.03, -h * 0.66); ctx.stroke();
  const helmG = ctx.createRadialGradient(-w * 0.07, -h * 1.32, w * 0.04, 0, -h * 1.22, w * 0.24);
  helmG.addColorStop(0, '#ffffff');
  helmG.addColorStop(0.35, def.helmet);
  helmG.addColorStop(1, shade(def.helmet.startsWith('#') ? def.helmet : '#cccccc', -30));
  ctx.fillStyle = helmG;
  ctx.beginPath(); ctx.arc(steer * w * 0.035, -h * 1.2, w * 0.205, 0, TAU); ctx.fill();
  ctx.fillStyle = def.body;
  ctx.beginPath();
  ctx.arc(steer * w * 0.035, -h * 1.2, w * 0.205, Math.PI * 1.15, Math.PI * 1.85);
  ctx.lineTo(steer * w * 0.035, -h * 1.2);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = 'rgba(15,20,40,0.85)';
  roundRect(ctx, -w * 0.16 + steer * w * 0.035, -h * 1.3, w * 0.32, h * 0.11, h * 0.05); ctx.fill();

  if (opts.shield) {
    ctx.strokeStyle = 'rgba(125,211,252,0.9)';
    ctx.fillStyle = 'rgba(125,211,252,0.16)';
    ctx.lineWidth = Math.max(2, w * 0.02);
    ctx.beginPath(); ctx.ellipse(0, -h * 0.62, w * 0.62, h * 0.78, 0, 0, TAU); ctx.fill(); ctx.stroke();
  }
  if (opts.star) {
    ctx.fillStyle = 'rgba(255,215,64,0.9)';
    for (let i = 0; i < 6; i++) {
      const a = (opts.time || 0) * 5 + i * TAU / 6;
      const sx2 = Math.cos(a) * w * 0.55, sy2 = -h * 0.6 + Math.sin(a) * h * 0.55;
      ctx.beginPath(); ctx.arc(sx2, sy2, w * 0.035, 0, TAU); ctx.fill();
    }
  }
  ctx.restore();

  if (opts.label && w > 46) {
    text(ctx, opts.label, x, y - w * 0.95, Math.min(17, w * 0.16), '#ffffff');
  }
}

function shade(hex, amt) {
  const n = parseInt(hex.slice(1), 16);
  const r = clamp((n >> 16) + amt, 0, 255);
  const g = clamp(((n >> 8) & 0xff) + amt, 0, 255);
  const b = clamp((n & 0xff) + amt, 0, 255);
  return `rgb(${r},${g},${b})`;
}

// ---------------------------------------------------------------- scene
export function drawScene(ctx, W, H, st) {
  const { track, player } = st;
  const def = track.def;
  drawSky(ctx, W, H, def, st.skyOffset, st.time);

  const baseSeg = track.segments[Math.floor(wrapZ(track, st.position) / SEG_LEN) % track.count];
  const basePct = (wrapZ(track, st.position) % SEG_LEN) / SEG_LEN;
  const playerSeg = track.segments[Math.floor(wrapZ(track, st.position + CAM_H * CAM_DEPTH) / SEG_LEN) % track.count];
  const playerPct = ((st.position + CAM_H * CAM_DEPTH) % SEG_LEN) / SEG_LEN;
  const playerY = playerSeg.p1.world.y + (playerSeg.p2.world.y - playerSeg.p1.world.y) * playerPct;
  const camY = playerY + CAM_H;
  const startPos = st.position;

  let maxy = H;
  let x = 0;
  let dx = -(baseSeg.curve * basePct);
  const drawn = [];

  for (let n = 0; n < DRAW_DIST; n++) {
    const seg = track.segments[(baseSeg.index + n) % track.count];
    seg.looped = seg.index < baseSeg.index;
    seg.fog = Math.pow(n / DRAW_DIST, 2) * 0.92;
    seg.clip = maxy;
    const camZ = startPos - (seg.looped ? track.length : 0);
    project(seg.p1, st.playerX * ROAD_W - x, camY, camZ, W, H);
    project(seg.p2, st.playerX * ROAD_W - x - dx, camY, camZ, W, H);
    x += dx;
    dx += seg.curve;
    if (seg.p1.camera.z <= CAM_DEPTH || seg.p2.screen.y >= seg.p1.screen.y || seg.p2.screen.y >= maxy) continue;
    drawSegment(ctx, W, def, seg);
    drawn.push(seg);
    maxy = seg.p1.screen.y;
  }

  // Entities, far to near, bucketed by the segment they sit on.
  const bySeg = new Map();
  const bucket = (segIdx, item) => {
    if (!bySeg.has(segIdx)) bySeg.set(segIdx, []);
    bySeg.get(segIdx).push(item);
  };
  for (const seg of drawn) for (const sp of seg.sprites) bucket(seg.index, { kind: 'sprite', sp, seg });
  const relSeg = (z) => Math.floor(wrapZ(track, z) / SEG_LEN) % track.count;
  for (const box of st.pickups.boxes) if (!box.taken) bucket(box.seg, { kind: 'box', box });
  for (const coin of st.pickups.coins) if (!coin.taken) bucket(coin.seg, { kind: 'coin', coin });
  for (const pad of st.pickups.pads) bucket(pad.seg, { kind: 'pad', pad });
  for (const peel of st.peels) bucket(relSeg(peel.dist), { kind: 'peel', peel });
  for (const bub of st.bubbles) bucket(relSeg(bub.dist), { kind: 'bubble', bub });
  for (const kart of st.karts) if (!kart.isPlayer) bucket(relSeg(kart.z), { kind: 'kart', kart });

  const segByIndex = new Map(drawn.map((s) => [s.index, s]));
  for (let i = drawn.length - 1; i >= 0; i--) {
    const seg = drawn[i];
    const items = bySeg.get(seg.index);
    if (!items) continue;
    const p1 = seg.p1.screen;
    const scale = seg.p1.screen.scale;
    const destW = p1.w;
    for (const it of items) {
      if (it.kind === 'sprite') {
        const sx = p1.x + scale * it.sp.offset * ROAD_W * W / 2;
        const s = scale * W * 0.5 * it.sp.scale;
        if (s < 2) continue;
        if (it.sp.kind === 'palm') drawPalm(ctx, sx, p1.y, s * 1.15, def.night);
        else if (it.sp.kind === 'neon') drawNeonPost(ctx, sx, p1.y, s * 1.05);
        else if (it.sp.kind === 'pine') drawPine(ctx, sx, p1.y, s * 1.1, def.night);
        else if (it.sp.kind === 'cactus') drawCactus(ctx, sx, p1.y, s * 1.0);
        else if (it.sp.kind === 'sakura') drawSakura(ctx, sx, p1.y, s * 1.1);
        else if (it.sp.kind === 'rock') drawRock(ctx, sx, p1.y, s * 0.95, def.night);
        else if (it.sp.kind === 'crystal') drawCrystal(ctx, sx, p1.y, s * 1.0);
        else if (it.sp.kind === 'sign') drawSign(ctx, sx, p1.y, s * 0.62, it.sp.text, def.night);
        else if (it.sp.kind === 'billboard') drawBillboard(ctx, sx, p1.y, s * 0.95, it.sp.text, def.night);
        else if (it.sp.kind === 'cone') drawCone(ctx, sx, p1.y, s * 0.34);
      } else if (it.kind === 'box') {
        const sx = p1.x + it.box.offset * destW;
        drawItemBox(ctx, sx, p1.y, clamp(destW * 0.22, 4, 96), st.time);
      } else if (it.kind === 'coin') {
        const sx = p1.x + it.coin.offset * destW;
        drawCoin(ctx, sx, p1.y, clamp(destW * 0.26, 3, 120), st.time);
      } else if (it.kind === 'pad') {
        drawBoostPad(ctx, p1.x, p1.y, destW, Math.max(4, (seg.p1.screen.y - seg.p2.screen.y) * 2.4));
      } else if (it.kind === 'peel') {
        const sx = p1.x + it.peel.x * destW;
        drawPeel(ctx, sx, p1.y, clamp(destW * 0.34, 5, 130));
      } else if (it.kind === 'bubble') {
        const sx = p1.x + it.bub.x * destW;
        drawBubble(ctx, sx, p1.y, clamp(destW * 0.5, 6, 190), st.time);
      } else if (it.kind === 'kart') {
        const k = it.kart;
        const pct = (wrapZ(track, k.z) % SEG_LEN) / SEG_LEN;
        const kx = p1.x + (seg.p2.screen.x - p1.x) * pct + k.x * (destW + (seg.p2.screen.w - destW) * pct);
        const ky = p1.y + (seg.p2.screen.y - p1.y) * pct;
        const kw = clamp((destW + (seg.p2.screen.w - destW) * pct) * 0.34, 3, W * 0.30);
        if (ky > seg.clip + kw) continue;
        drawKart(ctx, kx, ky, kw, k.def, {
          steer: k.steerVis, wobble: k.wobble, boost: k.boost > 0,
          shield: k.shield > 0, star: k.star > 0, time: st.time,
          spinAngle: k.spin > 0 ? (1.25 - k.spin) * TAU * 1.6 : 0,
          label: k.def.name,
        });
      }
    }
    void segByIndex;
  }

  // Player kart, anchored low-centre with speed shake and drift sparks.
  if (st.showPlayer !== false) {
    const speedRatio = player.speed / MAX_SPEED;
    const bounce = Math.sin(st.time * 31) * speedRatio * H * 0.004;
    const px = W / 2 + st.steerVis * W * 0.012;
    const py = H * 0.985 + bounce;
    const pw = W * 0.185;
    if (player.drift > 0.15) {
      const col = player.drift > 1.5 ? '#ff9f1a' : player.drift > 0.75 ? '#38bdf8' : '#e2e8f0';
      ctx.fillStyle = col;
      for (let i = 0; i < 14; i++) {
        const side = i % 2 ? 1 : -1;
        const sx = px + side * pw * 0.42 + (Math.random() - 0.5) * pw * 0.2;
        const sy = py - Math.random() * H * 0.03;
        ctx.beginPath(); ctx.arc(sx, sy, 2 + Math.random() * 3.5, 0, TAU); ctx.fill();
      }
    }
    drawKart(ctx, px, py, pw, player.def, {
      steer: st.steerVis, wobble: player.wobble, boost: player.boost > 0,
      shield: player.shield > 0, star: player.star > 0, time: st.time,
      spinAngle: player.spin > 0 ? (1.25 - player.spin) * TAU * 1.6 : 0,
    });
    if (speedRatio > 0.72 || player.boost > 0) {
      ctx.strokeStyle = 'rgba(255,255,255,0.35)';
      ctx.lineWidth = 2;
      for (let i = 0; i < 10; i++) {
        const a = (i / 10) * TAU + st.time * 0.7;
        const r1 = H * 0.52, r2 = r1 + H * 0.1 * speedRatio;
        ctx.beginPath();
        ctx.moveTo(W / 2 + Math.cos(a) * r1 * 1.5, H / 2 + Math.sin(a) * r1);
        ctx.lineTo(W / 2 + Math.cos(a) * r2 * 1.5, H / 2 + Math.sin(a) * r2);
        ctx.stroke();
      }
    }
  }
}

// ---------------------------------------------------------------- HUD
const minimapCache = new Map();
function minimapPoints(track) {
  if (minimapCache.has(track.def.id)) return minimapCache.get(track.def.id);
  const pts = [];
  let heading = -Math.PI / 2, px = 0, py = 0;
  for (const seg of track.segments) {
    heading += seg.curve * 0.0115;
    px += Math.cos(heading); py += Math.sin(heading);
    pts.push([px, py]);
  }
  let minX = 1e9, maxX = -1e9, minY = 1e9, maxY = -1e9;
  for (const [x, y] of pts) { minX = Math.min(minX, x); maxX = Math.max(maxX, x); minY = Math.min(minY, y); maxY = Math.max(maxY, y); }
  const out = { pts, minX, maxX, minY, maxY };
  minimapCache.set(track.def.id, out);
  return out;
}

export function drawHUD(ctx, W, H, st) {
  const p = st.player;
  const u = H / 720;

  // Position + lap, top left.
  text(ctx, ordinal(p.place), 26 * u, 52 * u, 64 * u, '#ffffff', 'left');
  text(ctx, `/ ${st.karts.length}`, 152 * u, 66 * u, 26 * u, 'rgba(255,255,255,0.85)', 'left');
  text(ctx, `LAP ${Math.min(p.lap, TOTAL_LAPS)}/${TOTAL_LAPS}`, 28 * u, 104 * u, 30 * u, '#ffd32a', 'left');
  text(ctx, `⏱ ${fmtTime(st.raceTime)}   BEST ${fmtTime(p.bestLap)}`, 28 * u, 138 * u, 21 * u, '#ffffff', 'left');
  text(ctx, `🪙 ${p.coins}`, 28 * u, 168 * u, 21 * u, '#ffe27a', 'left');
  if (st.cup) text(ctx, `🏆 CUP ${st.cup.round + 1}/4 · ${st.cup.points[p.def.name] || 0} pts`, 96 * u, 168 * u, 19 * u, '#ffd32a', 'left');

  // Live standings, left edge.
  const rows = st.standings;
  ctx.fillStyle = 'rgba(10,14,34,0.45)';
  roundRect(ctx, 18 * u, 192 * u, 176 * u, rows.length * 23 * u + 14 * u, 12 * u); ctx.fill();
  rows.forEach((k, i) => {
    const y = 214 * u + i * 23 * u;
    ctx.fillStyle = k.def.body;
    ctx.beginPath(); ctx.arc(38 * u, y, 8 * u, 0, TAU); ctx.fill();
    text(ctx, `${i + 1}. ${k.def.name}${k.finished ? ' 🏁' : ''}`, 54 * u, y, 17 * u,
      k.isPlayer ? '#ffd32a' : '#ffffff', 'left', k.isPlayer ? 900 : 700);
  });

  // Item slot, top right.
  const ix = W - 150 * u, iy = 24 * u, is = 118 * u;
  ctx.fillStyle = 'rgba(10,14,34,0.55)';
  roundRect(ctx, ix, iy, is, is, 18 * u); ctx.fill();
  ctx.strokeStyle = p.item ? '#ffd32a' : 'rgba(255,255,255,0.35)';
  ctx.lineWidth = 3 * u; ctx.stroke();
  if (p.roulette > 0) {
    const ids = Object.keys(ITEMS);
    const id = ids[Math.floor(st.time * 14) % ids.length];
    text(ctx, ITEMS[id].icon, ix + is / 2, iy + is / 2, 52 * u, '#ffffff');
  } else if (p.item) {
    text(ctx, ITEMS[p.item].icon, ix + is / 2, iy + is * 0.44, p.item === 'triple' ? 34 * u : 54 * u, '#ffffff');
    text(ctx, ITEMS[p.item].name, ix + is / 2, iy + is * 0.82, 16 * u, '#ffd32a');
    if (p.itemCount > 1) text(ctx, `×${p.itemCount}`, ix + is - 18 * u, iy + 20 * u, 24 * u, '#ffffff');
  } else {
    text(ctx, 'ITEM', ix + is / 2, iy + is / 2, 20 * u, 'rgba(255,255,255,0.5)');
  }
  text(ctx, 'SPACE = use', ix + is / 2, iy + is + 20 * u, 16 * u, 'rgba(255,255,255,0.85)');

  // Speedometer, bottom right.
  const kmh = Math.round(p.speed / MAX_SPEED * 198);
  text(ctx, `${kmh}`, W - 150 * u, H - 74 * u, 66 * u, p.boost > 0 ? '#38bdf8' : '#ffffff', 'right');
  text(ctx, 'km/h', W - 138 * u, H - 44 * u, 22 * u, 'rgba(255,255,255,0.85)', 'left');
  const bw = 190 * u;
  ctx.fillStyle = 'rgba(10,14,34,0.55)';
  roundRect(ctx, W - 32 * u - bw, H - 34 * u, bw, 13 * u, 6 * u); ctx.fill();
  ctx.fillStyle = p.boost > 0 ? '#38bdf8' : '#ffd32a';
  roundRect(ctx, W - 32 * u - bw, H - 34 * u, bw * clamp(p.speed / (MAX_SPEED * 1.3), 0, 1), 13 * u, 6 * u); ctx.fill();

  // Minimap, bottom left.
  const mm = minimapPoints(st.track);
  const mw = 190 * u, mh = 150 * u, mx = 22 * u, my = H - mh - 22 * u;
  ctx.fillStyle = 'rgba(10,14,34,0.45)';
  roundRect(ctx, mx, my, mw, mh, 14 * u); ctx.fill();
  const sx = (mw - 28 * u) / Math.max(1, mm.maxX - mm.minX);
  const sy = (mh - 28 * u) / Math.max(1, mm.maxY - mm.minY);
  const sc = Math.min(sx, sy);
  const ox = mx + mw / 2 - (mm.minX + mm.maxX) / 2 * sc;
  const oy = my + mh / 2 - (mm.minY + mm.maxY) / 2 * sc;
  ctx.strokeStyle = 'rgba(255,255,255,0.85)';
  ctx.lineWidth = 5 * u; ctx.lineJoin = 'round';
  ctx.beginPath();
  mm.pts.forEach(([x, y], i) => { const X = ox + x * sc, Y = oy + y * sc; i ? ctx.lineTo(X, Y) : ctx.moveTo(X, Y); });
  ctx.closePath(); ctx.stroke();
  for (const k of st.karts) {
    const idx = Math.floor(wrapZ(st.track, k.z) / SEG_LEN) % st.track.count;
    const [x, y] = mm.pts[idx];
    ctx.fillStyle = k.def.body;
    ctx.strokeStyle = k.isPlayer ? '#ffffff' : 'rgba(0,0,0,0.4)';
    ctx.lineWidth = 2 * u;
    ctx.beginPath(); ctx.arc(ox + x * sc, oy + y * sc, (k.isPlayer ? 7 : 5) * u, 0, TAU); ctx.fill(); ctx.stroke();
  }

  if (st.message) {
    const a = clamp(st.messageT, 0, 1);
    ctx.globalAlpha = a;
    text(ctx, st.message, W / 2, H * 0.24, 54 * u, '#ffd32a');
    ctx.globalAlpha = 1;
  }
  if (st.wrongWay) text(ctx, '⚠ WRONG WAY ⚠', W / 2, H * 0.34, 40 * u, '#ff4757');
  if (p.drift > 0.15) {
    text(ctx, p.drift > 1.5 ? '🔥 MAX DRIFT!' : 'DRIFTING…', W / 2, H * 0.8, 26 * u,
      p.drift > 1.5 ? '#ff9f1a' : '#bae6fd');
  }
}

export function drawCountdown(ctx, W, H, n) {
  const u = H / 720;
  if (n > 0) {
    text(ctx, String(Math.ceil(n)), W / 2, H * 0.38, 150 * u, '#ffffff');
    text(ctx, 'Hold ↑ for a rocket start…', W / 2, H * 0.56, 26 * u, '#ffd32a');
  } else {
    text(ctx, 'GO!', W / 2, H * 0.38, 150 * u, '#2ed573');
  }
}

export function drawMenu(ctx, W, H, st) {
  const u = H / 720;
  ctx.fillStyle = 'rgba(8,10,28,0.42)';
  ctx.fillRect(0, 0, W, H);
  text(ctx, '☄️ COMET KART GP', W / 2, H * 0.085, 72 * u, '#ffffff');
  text(ctx, '12 TRACKS · 12 RACERS · 4-ROUND COMET CUP · 5 ITEMS · 3 LAPS', W / 2, H * 0.155, 27 * u, '#ffd32a');
  text(ctx, 'Drift the bends. Grab the boxes. Cross first.', W / 2, H * 0.198, 22 * u, '#bae6fd');

  // Mode pills: single race or the four-round Comet Cup.
  const modes = [['🏁 SINGLE RACE', 'single'], ['🏆 COMET CUP ×4', 'cup']];
  modes.forEach(([label, id], i) => {
    const pw = 330 * u, ph = 44 * u;
    const px = W / 2 + (i - 0.5) * (pw + 24 * u) - pw / 2;
    const py = H * 0.245;
    const sel = st.menuMode === id;
    ctx.fillStyle = sel ? 'rgba(255,211,42,0.95)' : 'rgba(10,14,34,0.72)';
    roundRect(ctx, px, py, pw, ph, 22 * u); ctx.fill();
    ctx.strokeStyle = sel ? '#ffffff' : 'rgba(255,255,255,0.4)';
    ctx.lineWidth = 2.5 * u; ctx.stroke();
    text(ctx, label, px + pw / 2, py + ph / 2 + 1 * u, 24 * u, sel ? '#1c2340' : '#ffffff');
  });

  // Twelve track cards, 4 x 3.
  st.tracks.forEach((t, i) => {
    const cw = W * 0.205, ch = H * 0.10;
    const col = i % 4, row = Math.floor(i / 4);
    const cx = W * 0.06 + col * W * 0.22;
    const cy = H * 0.315 + row * H * 0.115;
    const sel = i === st.menuTrack;
    const g = ctx.createLinearGradient(cx, cy, cx, cy + ch);
    g.addColorStop(0, t.sky[1]); g.addColorStop(1, t.sky[2]);
    ctx.fillStyle = g;
    roundRect(ctx, cx, cy, cw, ch, 14 * u); ctx.fill();
    ctx.fillStyle = sel ? 'rgba(255,211,42,0.28)' : 'rgba(8,10,28,0.34)';
    roundRect(ctx, cx, cy, cw, ch, 14 * u); ctx.fill();
    ctx.strokeStyle = sel ? '#ffd32a' : 'rgba(255,255,255,0.45)';
    ctx.lineWidth = (sel ? 4 : 2) * u; ctx.stroke();
    const icon = t.weather === 'snow' ? '❄️' : t.weather === 'rain' ? '🌧️' : t.weather === 'aurora' ? '🌌' : t.night ? '🌙' : '🌅';
    text(ctx, `${icon} ${t.name}`, cx + cw / 2, cy + ch * 0.34, 25 * u, '#ffffff');
    text(ctx, t.sub, cx + cw / 2, cy + ch * 0.68, 13 * u, 'rgba(255,255,255,0.92)');
    if (sel) text(ctx, st.menuMode === 'cup' ? 'CUP STARTS HERE' : 'SELECTED', cx + cw / 2, cy + ch * 0.9, 14 * u, '#ffd32a');
  });

  const blink = 0.65 + 0.35 * Math.sin(st.time * 4);
  ctx.globalAlpha = blink;
  text(ctx, st.menuMode === 'cup' ? 'Press ENTER to start the Comet Cup' : 'Press ENTER or click to race',
    W / 2, H * 0.705, 34 * u, '#ffffff');
  ctx.globalAlpha = 1;
  text(ctx, '←→ choose track · ↑↓ single / cup · ←→ / A D steer · ↑ accelerate · ↓ brake', W / 2, H * 0.775, 22 * u, '#ffffff');
  text(ctx, 'SHIFT drift (release for mini-turbo) · SPACE use item · P pause · M mute', W / 2, H * 0.82, 22 * u, 'rgba(255,255,255,0.9)');
  text(ctx, '12 karts: YOU · PIP · NOVA · BISCUIT · ZEPHYR · MISO · ORBIT · FERN · MOCHI · PIXEL · WILLOW · VESPER',
    W / 2, H * 0.875, 19 * u, '#bae6fd');
}

export function drawResults(ctx, W, H, st) {
  const u = H / 720;
  ctx.fillStyle = 'rgba(8,10,28,0.55)';
  ctx.fillRect(0, 0, W, H);
  const p = st.player;
  const cup = st.cup;
  const cupRows = cup ? st.cupStandings() : null;
  const cupWinner = cupRows && cup.round === 3 ? cupRows[0] : null;
  const headline = cupWinner
    ? (cupWinner.isPlayer ? '🏆 COMET CUP CHAMPION!' : `🏆 ${cupWinner.def.name} WINS THE CUP`)
    : (p.place === 1 ? '🏆 YOU WIN!' : `🏁 ${ordinal(p.place)} PLACE`);
  text(ctx, headline, W / 2, H * 0.075, 58 * u, '#ffd32a');
  const sub = cup
    ? `Comet Cup round ${cup.round + 1}/4 · ${st.track.def.name} · your time ${fmtTime(p.finishTime)} · best lap ${fmtTime(p.bestLap)} · 🪙 ${p.coins}`
    : `${st.track.def.name} · your time ${fmtTime(p.finishTime)} · best lap ${fmtTime(p.bestLap)} · 🪙 ${p.coins}`;
  text(ctx, sub, W / 2, H * 0.14, 23 * u, '#bae6fd');

  const rows = cupRows || st.standings.map((k) => ({ def: k.def, isPlayer: k.isPlayer, kart: k }));
  const pw = 600 * u, px = W / 2 - pw / 2, py = H * 0.175;
  const rh = 40 * u;
  ctx.fillStyle = 'rgba(10,14,34,0.8)';
  roundRect(ctx, px, py, pw, rows.length * rh + 24 * u, 18 * u); ctx.fill();
  if (cup) text(ctx, cup.round === 3 ? 'FINAL CUP STANDINGS' : 'CUP STANDINGS', W / 2, py + 20 * u, 19 * u, '#ffd32a');
  rows.forEach((r, i) => {
    const y = py + (cup ? 52 : 34) * u + i * rh;
    if (r.isPlayer) {
      ctx.fillStyle = 'rgba(255,211,42,0.22)';
      roundRect(ctx, px + 10 * u, y - 18 * u, pw - 20 * u, 36 * u, 10 * u); ctx.fill();
    }
    ctx.fillStyle = r.def.body;
    ctx.beginPath(); ctx.arc(px + 44 * u, y, 12 * u, 0, TAU); ctx.fill();
    text(ctx, `${ordinal(i + 1)}`, px + 92 * u, y, 24 * u, '#ffffff', 'left');
    text(ctx, r.def.name, px + 176 * u, y, 24 * u, r.isPlayer ? '#ffd32a' : '#ffffff', 'left');
    const right = cup ? `${r.pts} pts` : (r.kart.finished ? fmtTime(r.kart.finishTime) : 'racing…');
    text(ctx, right, px + pw - 36 * u, y, 23 * u, 'rgba(255,255,255,0.92)', 'right');
  });
  const prompt = cup
    ? (cup.round < 3 ? `ENTER next round: ${st.tracks[cup.tracks[cup.round + 1]].name} · ESC menu` : 'ENTER back to menu')
    : 'ENTER race again · ESC menu';
  text(ctx, prompt, W / 2, H * 0.945, 26 * u, '#ffffff');
}

export function drawPaused(ctx, W, H) {
  const u = H / 720;
  ctx.fillStyle = 'rgba(8,10,28,0.5)';
  ctx.fillRect(0, 0, W, H);
  text(ctx, '⏸ PAUSED', W / 2, H * 0.42, 64 * u, '#ffffff');
  text(ctx, 'P resume · R restart · ESC menu', W / 2, H * 0.54, 26 * u, '#ffd32a');
}

// Everything the eye sees: the dusk sky, the ridges, the valley floor in
// perspective strips, the beacon rings, the trimotor herself, and the lit
// brass instruments. One coherent world, indigo to amber, drawn every frame.
import { LAND_POINTS, PALETTE, PANEL, RINGS, RUNWAY } from './config.js';
import { feet, headingDegrees, knots } from './plane.js';
import { riverX, terrainHeight } from './terrain.js';
import { distanceToTarget, nextTarget } from './world.js';

export const SCREEN_TITLE = 0;
export const SCREEN_PLAY = 1;
export const SCREEN_PAUSED = 2;
export const SCREEN_OVER = 3;

const TAU = Math.PI * 2;

function clamp(v, min, max) {
  return v < min ? min : v > max ? max : v;
}

function lerp(a, b, t) {
  return a + (b - a) * t;
}

function hexRgb(hex) {
  return [parseInt(hex.slice(1, 3), 16), parseInt(hex.slice(3, 5), 16), parseInt(hex.slice(5, 7), 16)];
}

function mix(hexA, hexB, t) {
  const a = hexRgb(hexA);
  const b = hexRgb(hexB);
  return `rgb(${Math.round(lerp(a[0], b[0], t))},${Math.round(lerp(a[1], b[1], t))},${Math.round(lerp(a[2], b[2], t))})`;
}

/** Deterministic wobble for ridges and stars: same input, same ridge. */
function wobble(seed, x) {
  return Math.sin(x * 0.011 + seed * 3.1) * 0.6 + Math.sin(x * 0.027 + seed * 7.7) * 0.3 + Math.sin(x * 0.053 + seed * 1.3) * 0.15;
}

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  let W = 0;
  let H = 0;
  let dpr = 1;

  // Stars are fixed once: the same sky every night.
  const stars = [];
  for (let i = 0; i < 110; i += 1) {
    const s = (i * 2654435761) % 1000 / 1000;
    const s2 = (i * 40503) % 1000 / 1000;
    stars.push({ x: s, y: s2 * 0.55, r: 0.6 + s2 * 1.3, tw: s * TAU });
  }
  const clouds = [];
  for (let i = 0; i < 7; i += 1) {
    clouds.push({ x: (i * 0.17 + 0.05) % 1, y: 0.12 + (i % 3) * 0.07, w: 0.16 + (i % 4) * 0.03, s: 0.6 + (i % 3) * 0.35 });
  }

  function resize() {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    W = canvas.clientWidth || window.innerWidth;
    H = canvas.clientHeight || window.innerHeight;
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  window.addEventListener('resize', resize);
  resize();

  function project(view, x, y, z) {
    const dx = x - view.camX;
    const dy = y - view.camY;
    const dz = z - view.camZ;
    const rx = dx * view.cosH - dz * view.sinH;
    const rz = dx * view.sinH + dz * view.cosH;
    if (rz < 2) return null;
    const s = view.focal / rz;
    return { x: W / 2 + rx * s, y: view.horizonY - dy * s, s };
  }

  function drawSky(view, time) {
    const g = ctx.createLinearGradient(0, 0, 0, view.horizonY + H * 0.22);
    g.addColorStop(0, PALETTE.skyTop);
    g.addColorStop(0.55, PALETTE.skyMid);
    g.addColorStop(0.85, PALETTE.skyLow);
    g.addColorStop(1, PALETTE.horizon);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, view.horizonY + H * 0.22);
    // Stars fade out toward the lit horizon.
    for (const st of stars) {
      const a = (0.35 + 0.65 * Math.abs(Math.sin(time * 0.7 + st.tw))) * (1 - st.y * 1.4);
      if (a <= 0.05) continue;
      ctx.globalAlpha = clamp(a, 0, 1);
      ctx.fillStyle = PALETTE.star;
      ctx.fillRect(st.x * W, st.y * view.horizonY, st.r, st.r);
    }
    ctx.globalAlpha = 1;
    // The low sun, half down behind the far ridge.
    const sunX = W * 0.74;
    const sunY = view.horizonY - H * 0.045;
    const glow = ctx.createRadialGradient(sunX, sunY, 4, sunX, sunY, H * 0.22);
    glow.addColorStop(0, 'rgba(255, 217, 160, 0.85)');
    glow.addColorStop(0.35, 'rgba(232, 160, 76, 0.35)');
    glow.addColorStop(1, 'rgba(232, 160, 76, 0)');
    ctx.fillStyle = glow;
    ctx.fillRect(sunX - H * 0.22, sunY - H * 0.22, H * 0.44, H * 0.44);
    ctx.fillStyle = PALETTE.sunCore;
    ctx.beginPath();
    ctx.arc(sunX, sunY, H * 0.032, 0, TAU);
    ctx.fill();
    // Slow clouds, lit from below by the dusk: thin and faint, never blobs.
    ctx.fillStyle = 'rgba(232, 180, 140, 0.09)';
    for (const c of clouds) {
      const cx = ((c.x + time * 0.002 * c.s) % 1.15) * W - W * 0.07;
      const cy = c.y * view.horizonY;
      ctx.beginPath();
      ctx.ellipse(cx, cy, c.w * W * 0.5, H * 0.009, 0, 0, TAU);
      ctx.fill();
    }
  }

  function drawRidges(view) {
    const layers = [
      { seed: 1.7, base: 0.10, amp: 0.075, color: PALETTE.ridgeFar, par: 0.10 },
      { seed: 4.2, base: 0.06, amp: 0.11, color: PALETTE.ridgeMid, par: 0.22 },
      { seed: 8.9, base: 0.02, amp: 0.14, color: PALETTE.ridgeNear, par: 0.45 },
    ];
    for (const layer of layers) {
      ctx.fillStyle = layer.color;
      ctx.beginPath();
      ctx.moveTo(0, view.horizonY + 2);
      for (let sx = 0; sx <= W; sx += 18) {
        const wx = sx + view.camX * layer.par * 8;
        const y = view.horizonY - H * (layer.base + (wobble(layer.seed, wx) * 0.5 + 0.5) * layer.amp);
        ctx.lineTo(sx, y);
      }
      ctx.lineTo(W, view.horizonY + 2);
      ctx.closePath();
      ctx.fill();
    }
  }

  function groundColor(h, dz, x, z) {
    // The strip is the one place the ground is allowed to be flat and dark.
    if (z >= RUNWAY.z0 && z <= RUNWAY.z1 && Math.abs(x - RUNWAY.centreX) <= RUNWAY.halfWidth) return PALETTE.runway;
    // River: a ribbon of dusk light down the valley.
    if (Math.abs(x - riverX(z)) < 13 && h < 20) return dz > 500 ? PALETTE.riverDark : PALETTE.river;
    let base;
    if (h < 14) base = PALETTE.valleyFloor;
    else if (h < 90) base = mix(PALETTE.valleyFloor, PALETTE.valleyHigh, (h - 14) / 76);
    else if (h < 165) base = mix(PALETTE.valleyHigh, PALETTE.ridgeNear, (h - 90) / 75);
    else base = mix(PALETTE.ridgeNear, PALETTE.snow, clamp((h - 165) / 60, 0, 0.75));
    const fog = clamp(dz / 950, 0, 0.82);
    return mix(base, PALETTE.skyLow, fog);
  }

  function drawTerrain(view) {
    // Slices from near to far, drawn far-to-near so the near ground covers.
    // Each slice pair is painted as one quad per ground sample, so the river,
    // the strip and the ridge colours each follow their own ground.
    const slices = [];
    let z = view.camZ + 8;
    let step = 5;
    while (z < view.camZ + 950 && slices.length < 70) {
      slices.push(z);
      z += step;
      step *= 1.07;
    }
    const XS = 26;
    const x0 = -400;
    const x1 = 400;
    for (let k = slices.length - 1; k > 0; k -= 1) {
      const zFar = slices[k];
      const zNear = slices[k - 1];
      const top = [];
      const bottom = [];
      const heights = [];
      let ok = true;
      for (let i = 0; i <= XS; i += 1) {
        const x = x0 + ((x1 - x0) * i) / XS;
        const h = terrainHeight(x, zFar);
        const pf = project(view, x, h, zFar);
        const pn = project(view, x, terrainHeight(x, zNear), zNear);
        if (!pf || !pn) { ok = false; break; }
        top.push(pf);
        bottom.push(pn);
        heights.push(h);
      }
      if (!ok) continue;
      const dz = zFar - view.camZ;
      for (let i = 0; i < XS; i += 1) {
        const xMid = x0 + ((x1 - x0) * (i + 0.5)) / XS;
        ctx.beginPath();
        ctx.moveTo(top[i].x, top[i].y);
        ctx.lineTo(top[i + 1].x, top[i + 1].y);
        ctx.lineTo(bottom[i + 1].x, bottom[i + 1].y);
        ctx.lineTo(bottom[i].x, bottom[i].y);
        ctx.closePath();
        ctx.fillStyle = groundColor((heights[i] + heights[i + 1]) / 2, dz, xMid, zFar);
        ctx.fill();
      }
    }
    // Runway edge lights: amber dots down both sides of the strip.
    ctx.fillStyle = PALETTE.runwayLight;
    for (let rz = RUNWAY.z0; rz <= RUNWAY.z1; rz += 60) {
      for (const side of [-1, 1]) {
        const p = project(view, RUNWAY.centreX + side * (RUNWAY.halfWidth + 3), 1, rz);
        if (p && p.s > 0.4) {
          ctx.beginPath();
          ctx.arc(p.x, p.y, Math.max(1.2, 2.4 * p.s), 0, TAU);
          ctx.fill();
        }
      }
    }
  }

  function drawRings(view, world) {
    for (let i = 0; i < RINGS.length; i += 1) {
      const ring = RINGS[i];
      if (i < world.state.nextRing) continue;
      const p = project(view, ring.x, ring.y, ring.z);
      if (!p) continue;
      const rPx = ring.r * p.s;
      if (rPx < 2 || rPx > W) continue;
      const isPass = i >= 5;
      const color = isPass ? PALETTE.ringPass : PALETTE.ring;
      ctx.save();
      ctx.shadowColor = color;
      ctx.shadowBlur = Math.max(6, rPx * 0.35);
      ctx.strokeStyle = color;
      ctx.lineWidth = Math.max(2, rPx * 0.09);
      ctx.globalAlpha = 0.95;
      ctx.beginPath();
      ctx.arc(p.x, p.y, rPx, 0, TAU);
      ctx.stroke();
      ctx.restore();
      // The beacon lamp on top of the ring.
      ctx.fillStyle = '#fff2cf';
      ctx.beginPath();
      ctx.arc(p.x, p.y - rPx, Math.max(2, rPx * 0.12), 0, TAU);
      ctx.fill();
      // Flash when just taken.
      if (world.flashRing === i && world.plane.time < world.flashUntil) {
        const t = 1 - (world.flashUntil - world.plane.time) / 0.7;
        ctx.globalAlpha = 1 - t;
        ctx.strokeStyle = '#fff2cf';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(p.x, p.y, rPx * (1 + t * 1.6), 0, TAU);
        ctx.stroke();
        ctx.globalAlpha = 1;
      }
    }
  }

  function drawPlane(view, world) {
    const plane = world.plane;
    const px = W / 2 + plane.heading * W * 0.05;
    const py = H * 0.52 - plane.pitch * H * 0.05;
    const size = clamp(W * 0.17, 130, 230);
    const t = plane.time;
    ctx.save();
    ctx.translate(px, py + Math.sin(t * 2.2) * 1.5);
    ctx.rotate(plane.bank * 0.55);
    ctx.scale(size / 200, size / 200);
    // Landing light cone on the final leg.
    if (world.state.phase === 'land') {
      const lg = ctx.createLinearGradient(0, 20, 0, 190);
      lg.addColorStop(0, 'rgba(255, 220, 150, 0.30)');
      lg.addColorStop(1, 'rgba(255, 220, 150, 0)');
      ctx.fillStyle = lg;
      ctx.beginPath();
      ctx.moveTo(-8, 18);
      ctx.lineTo(8, 18);
      ctx.lineTo(52, 190);
      ctx.lineTo(-52, 190);
      ctx.closePath();
      ctx.fill();
    }
    // Tailplane and fin.
    ctx.fillStyle = PALETTE.planeCream;
    ctx.beginPath();
    ctx.moveTo(-52, 26); ctx.lineTo(52, 26); ctx.lineTo(44, 34); ctx.lineTo(-44, 34); ctx.closePath();
    ctx.fill();
    ctx.fillStyle = PALETTE.planeRed;
    ctx.beginPath();
    ctx.moveTo(-6, 28); ctx.lineTo(6, 28); ctx.lineTo(10, 62); ctx.lineTo(-10, 62); ctx.closePath();
    ctx.fill();
    // Main wing, three engines, spinning props.
    ctx.fillStyle = PALETTE.planeCream;
    ctx.beginPath();
    ctx.moveTo(-100, 6); ctx.lineTo(100, 6); ctx.lineTo(88, 18); ctx.lineTo(-88, 18); ctx.closePath();
    ctx.fill();
    ctx.fillStyle = PALETTE.planeRed;
    ctx.fillRect(-100, 10, 200, 3);
    for (const ex of [-62, 0, 62]) {
      ctx.fillStyle = PALETTE.planeDark;
      ctx.beginPath();
      ctx.arc(ex, 12, 9, 0, TAU);
      ctx.fill();
      ctx.save();
      ctx.translate(ex, 12);
      ctx.rotate(t * 22 + ex);
      ctx.strokeStyle = 'rgba(42, 33, 24, 0.55)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.ellipse(0, 0, 3, 17, 0, 0, TAU);
      ctx.stroke();
      ctx.restore();
      ctx.fillStyle = 'rgba(255, 242, 207, 0.85)';
      ctx.beginPath();
      ctx.arc(ex, 12, 2.5, 0, TAU);
      ctx.fill();
    }
    // Fuselage: cream body, red cheatline, lit windows.
    ctx.fillStyle = PALETTE.planeCream;
    ctx.beginPath();
    ctx.moveTo(0, -58);
    ctx.quadraticCurveTo(16, -30, 13, 8);
    ctx.quadraticCurveTo(11, 34, 0, 40);
    ctx.quadraticCurveTo(-11, 34, -13, 8);
    ctx.quadraticCurveTo(-16, -30, 0, -58);
    ctx.fill();
    ctx.fillStyle = PALETTE.planeRed;
    ctx.beginPath();
    ctx.moveTo(-13, -6); ctx.lineTo(13, -6); ctx.lineTo(12, 2); ctx.lineTo(-12, 2); ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#ffcf7a';
    ctx.beginPath();
    ctx.moveTo(-7, -52); ctx.lineTo(7, -52); ctx.lineTo(9, -38); ctx.lineTo(-9, -38); ctx.closePath();
    ctx.fill();
    ctx.fillStyle = 'rgba(255, 207, 122, 0.9)';
    for (let i = 0; i < 3; i += 1) {
      ctx.fillRect(-8, -26 + i * 9, 16, 4);
    }
    // Navigation lights: red port, green starboard, white tail.
    ctx.fillStyle = '#ff4a3c';
    ctx.beginPath(); ctx.arc(-100, 12, 3.5, 0, TAU); ctx.fill();
    ctx.fillStyle = '#4dff88';
    ctx.beginPath(); ctx.arc(100, 12, 3.5, 0, TAU); ctx.fill();
    ctx.fillStyle = '#fff2cf';
    ctx.beginPath(); ctx.arc(0, 62, 2.5, 0, TAU); ctx.fill();
    ctx.restore();
  }

  function drawHudTop(world) {
    const state = world.state;
    const plane = world.plane;
    ctx.textBaseline = 'alphabetic';
    // Left: the sortie.
    ctx.fillStyle = PALETTE.text;
    ctx.font = '600 15px Georgia, serif';
    ctx.textAlign = 'left';
    ctx.fillText('NIGHT MAIL', 16, 30);
    ctx.fillStyle = PALETTE.textDim;
    ctx.font = '12px system-ui, sans-serif';
    ctx.fillText('Beacon Hop · Lembah Barisan · 1934', 16, 48);
    // Centre: the next thing to fly to.
    const target = nextTarget(world);
    const dist = distanceToTarget(world);
    ctx.textAlign = 'center';
    ctx.fillStyle = PALETTE.brass;
    ctx.font = '600 14px system-ui, sans-serif';
    ctx.fillText(`${target.label} — ${dist} m`, W / 2, 30);
    // Right: score and the dawn clock.
    const dawnLeft = Math.max(0, 240 - Math.floor(state.elapsed));
    const mm = String(Math.floor(dawnLeft / 60)).padStart(2, '0');
    const ss = String(dawnLeft % 60).padStart(2, '0');
    ctx.textAlign = 'right';
    ctx.fillStyle = PALETTE.text;
    ctx.font = '600 15px ui-monospace, monospace';
    ctx.fillText(`SCORE ${state.score}`, W - 16, 30);
    ctx.fillStyle = dawnLeft < 45 ? PALETTE.danger : PALETTE.textDim;
    ctx.font = '12px system-ui, sans-serif';
    ctx.fillText(`DAWN IN ${mm}:${ss}`, W - 16, 48);
    // Ring dots under the centre label.
    const dotY = 52;
    for (let i = 0; i < RINGS.length; i += 1) {
      const dx = W / 2 + (i - 3.5) * 22;
      ctx.beginPath();
      ctx.arc(dx, dotY, 4.5, 0, TAU);
      ctx.fillStyle = i < state.ringsTaken ? PALETTE.ring : 'rgba(242, 232, 213, 0.25)';
      ctx.fill();
    }
    // Centre message.
    if (world.message && plane.time < world.messageUntil) {
      ctx.textAlign = 'center';
      ctx.font = '600 17px Georgia, serif';
      ctx.fillStyle = 'rgba(20, 16, 8, 0.55)';
      const mw = ctx.measureText(world.message).width + 28;
      ctx.fillRect(W / 2 - mw / 2, H * 0.16 - 24, mw, 34);
      ctx.fillStyle = '#ffe9b8';
      ctx.fillText(world.message, W / 2, H * 0.16);
    }
    // Stall and fuel warnings.
    if (plane.stalled && !state.landed && !state.crashed) {
      ctx.textAlign = 'center';
      ctx.fillStyle = PALETTE.danger;
      ctx.font = '700 15px system-ui, sans-serif';
      ctx.fillText('STALL — NOSE DOWN, THROTTLE UP', W / 2, H * 0.22);
    }
    if (plane.fuel < 20 && plane.fuel > 0 && !state.landed) {
      ctx.textAlign = 'center';
      ctx.fillStyle = PALETTE.danger;
      ctx.font = '700 15px system-ui, sans-serif';
      ctx.fillText('FUEL LOW — FIND A RING', W / 2, H * 0.22 + 22);
    }
  }

  function gauge(cx, cy, r, label, valueText, frac, danger) {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.fillStyle = '#0d0a06';
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, TAU);
    ctx.fill();
    ctx.strokeStyle = PALETTE.panelEdge;
    ctx.lineWidth = 2;
    ctx.stroke();
    // Tick ring.
    ctx.strokeStyle = PALETTE.brassDim;
    ctx.lineWidth = 1;
    for (let a = 0; a < 12; a += 1) {
      const ang = (a / 12) * TAU;
      ctx.beginPath();
      ctx.moveTo(Math.cos(ang) * (r - 5), Math.sin(ang) * (r - 5));
      ctx.lineTo(Math.cos(ang) * (r - 1), Math.sin(ang) * (r - 1));
      ctx.stroke();
    }
    // Needle.
    const ang = -Math.PI * 0.75 + clamp(frac, 0, 1) * Math.PI * 1.5;
    ctx.strokeStyle = danger ? PALETTE.danger : PALETTE.brass;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(Math.cos(ang) * (r - 8), Math.sin(ang) * (r - 8));
    ctx.stroke();
    ctx.fillStyle = PALETTE.text;
    ctx.font = '700 13px ui-monospace, monospace';
    ctx.textAlign = 'center';
    ctx.fillText(valueText, 0, r * 0.42);
    ctx.fillStyle = PALETTE.textDim;
    ctx.font = '10px system-ui, sans-serif';
    ctx.fillText(label, 0, r + 16);
    ctx.restore();
  }

  function drawPanel(world) {
    const state = world.state;
    const plane = world.plane;
    const ph = Math.max(96, H * PANEL.heightFrac);
    const py = H - ph;
    ctx.fillStyle = PALETTE.panel;
    ctx.fillRect(0, py, W, ph);
    ctx.fillStyle = PALETTE.panelEdge;
    ctx.fillRect(0, py, W, 2);
    const cy = py + ph / 2 - 6;
    const r = Math.min(42, ph * 0.36);

    // Artificial horizon.
    const hx = W * 0.09;
    ctx.save();
    ctx.beginPath();
    ctx.arc(hx, cy, r, 0, TAU);
    ctx.clip();
    ctx.translate(hx, cy);
    ctx.rotate(-plane.bank * 0.6);
    ctx.translate(0, plane.pitch * r * 0.5);
    ctx.fillStyle = '#2a3a6e';
    ctx.fillRect(-r, -r, r * 2, r);
    ctx.fillStyle = '#4a3220';
    ctx.fillRect(-r, 0, r * 2, r);
    ctx.fillStyle = '#e8a04c';
    ctx.fillRect(-r, -1, r * 2, 2);
    ctx.restore();
    ctx.strokeStyle = PALETTE.panelEdge;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(hx, cy, r, 0, TAU);
    ctx.stroke();
    ctx.strokeStyle = PALETTE.brass;
    ctx.beginPath();
    ctx.moveTo(hx - 14, cy); ctx.lineTo(hx - 4, cy);
    ctx.moveTo(hx + 4, cy); ctx.lineTo(hx + 14, cy);
    ctx.moveTo(hx, cy - 4); ctx.lineTo(hx, cy + 2);
    ctx.stroke();
    ctx.fillStyle = PALETTE.textDim;
    ctx.font = '10px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('HORIZON', hx, cy + r + 16);

    // Airspeed, altitude.
    gauge(W * 0.22, cy, r, 'AIRSPEED KT', String(Math.round(knots(plane))), plane.speed / 62, plane.stalled);
    gauge(W * 0.34, cy, r, 'ALTITUDE FT', String(Math.round(feet(plane))), clamp(plane.y / 220, 0, 1), false);

    // Heading tape.
    const tx = W * 0.52;
    const tw = Math.min(300, W * 0.24);
    ctx.fillStyle = '#0d0a06';
    ctx.fillRect(tx - tw / 2, cy - r + 4, tw, r * 2 - 8);
    ctx.strokeStyle = PALETTE.panelEdge;
    ctx.strokeRect(tx - tw / 2, cy - r + 4, tw, r * 2 - 8);
    const hdg = headingDegrees(plane);
    ctx.save();
    ctx.beginPath();
    ctx.rect(tx - tw / 2, cy - r + 4, tw, r * 2 - 8);
    ctx.clip();
    ctx.textAlign = 'center';
    for (let d = -60; d <= 60; d += 15) {
      const deg = Math.round(((hdg + d) % 360 + 360) % 360);
      const x = tx + (d / 60) * (tw / 2);
      const major = deg % 90 === 0;
      ctx.strokeStyle = major ? PALETTE.brass : PALETTE.brassDim;
      ctx.beginPath();
      ctx.moveTo(x, cy + r - 14);
      ctx.lineTo(x, cy + r - (major ? 26 : 20));
      ctx.stroke();
      if (major) {
        ctx.fillStyle = PALETTE.text;
        ctx.font = '700 11px ui-monospace, monospace';
        const label = deg === 0 ? 'N' : deg === 90 ? 'E' : deg === 180 ? 'S' : 'W';
        ctx.fillText(label, x, cy - r + 22);
      }
    }
    ctx.restore();
    ctx.fillStyle = PALETTE.brass;
    ctx.beginPath();
    ctx.moveTo(tx, cy - r + 4);
    ctx.lineTo(tx - 5, cy - r + 12);
    ctx.lineTo(tx + 5, cy - r + 12);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = PALETTE.text;
    ctx.font = '700 13px ui-monospace, monospace';
    ctx.fillText(`${String(Math.round(hdg)).padStart(3, '0')}°`, tx, cy + r * 0.42);
    ctx.fillStyle = PALETTE.textDim;
    ctx.font = '10px system-ui, sans-serif';
    ctx.fillText('HEADING', tx, cy + r + 16);

    // Fuel bar.
    const fx = W * 0.72;
    const fh = r * 2 - 8;
    ctx.fillStyle = '#0d0a06';
    ctx.fillRect(fx - 10, cy - r + 4, 20, fh);
    ctx.strokeStyle = PALETTE.panelEdge;
    ctx.strokeRect(fx - 10, cy - r + 4, 20, fh);
    const fuelH = fh * clamp(plane.fuel / 100, 0, 1);
    ctx.fillStyle = plane.fuel < 20 ? PALETTE.danger : PALETTE.brass;
    ctx.fillRect(fx - 8, cy - r + 4 + (fh - fuelH), 16, fuelH);
    ctx.fillStyle = PALETTE.text;
    ctx.font = '700 12px ui-monospace, monospace';
    ctx.fillText(`${Math.round(plane.fuel)}%`, fx, cy + r * 0.42);
    ctx.fillStyle = PALETTE.textDim;
    ctx.font = '10px system-ui, sans-serif';
    ctx.fillText('FUEL', fx, cy + r + 16);

    // Throttle lever.
    const thx = W * 0.80;
    ctx.fillStyle = '#0d0a06';
    ctx.fillRect(thx - 5, cy - r + 4, 10, fh);
    ctx.strokeStyle = PALETTE.panelEdge;
    ctx.strokeRect(thx - 5, cy - r + 4, 10, fh);
    const ty = cy + r - 4 - plane.throttle * fh;
    ctx.fillStyle = PALETTE.brass;
    ctx.fillRect(thx - 12, ty - 3, 24, 6);
    ctx.fillStyle = PALETTE.text;
    ctx.font = '700 12px ui-monospace, monospace';
    ctx.fillText(`${Math.round(plane.throttle * 100)}%`, thx, cy + r * 0.42);
    ctx.fillStyle = PALETTE.textDim;
    ctx.font = '10px system-ui, sans-serif';
    ctx.fillText('THROTTLE', thx, cy + r + 16);

    // Damage + controls reminder.
    const dx = W * 0.90;
    ctx.textAlign = 'left';
    ctx.fillStyle = plane.damage > 50 ? PALETTE.danger : PALETTE.textDim;
    ctx.font = '700 12px ui-monospace, monospace';
    ctx.fillText(`DAMAGE ${Math.round(plane.damage)}%`, dx, cy - 8);
    ctx.fillStyle = PALETTE.textDim;
    ctx.font = '11px system-ui, sans-serif';
    ctx.fillText('← → bank · ↑ ↓ pitch', dx, cy + 10);
    ctx.fillText('W/S throttle · P pause', dx, cy + 26);
  }

  function overlayPanel(lines, title) {
    const bw = Math.min(620, W * 0.86);
    const bh = 90 + lines.length * 26;
    const bx = (W - bw) / 2;
    const by = H * 0.30;
    ctx.fillStyle = 'rgba(16, 12, 6, 0.88)';
    ctx.fillRect(bx, by, bw, bh);
    ctx.strokeStyle = PALETTE.brassDim;
    ctx.lineWidth = 1.5;
    ctx.strokeRect(bx, by, bw, bh);
    ctx.textAlign = 'center';
    ctx.fillStyle = PALETTE.brass;
    ctx.font = '600 15px Georgia, serif';
    ctx.fillText(title, W / 2, by + 38);
    ctx.fillStyle = PALETTE.text;
    ctx.font = '15px system-ui, sans-serif';
    lines.forEach((line, i) => {
      ctx.fillText(line, W / 2, by + 70 + i * 26);
    });
  }

  function drawTitle(world, best) {
    ctx.fillStyle = 'rgba(10, 8, 20, 0.42)';
    ctx.fillRect(0, 0, W, H);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffe9b8';
    ctx.font = '700 64px Georgia, serif';
    ctx.fillText('NIGHT MAIL', W / 2, H * 0.26);
    ctx.fillStyle = PALETTE.text;
    ctx.font = 'italic 22px Georgia, serif';
    ctx.fillText('Beacon Hop over Lembah Barisan — 1934', W / 2, H * 0.26 + 36);
    overlayPanel(
      [
        'Eight beacon rings light the valley to the mail strip. Fly through them all,',
        'mind the fuel, thread the windy pass — then set the old trimotor down gently.',
        'Arrows or mouse steer · W / S throttle · P pause · M sound',
        best > 0 ? `Best sortie so far: ${best}` : 'First flight tonight: the mail must go through.',
        'PRESS SPACE TO FLY',
      ],
      'THE MAIL MUST GO THROUGH',
    );
  }

  function drawOver(world, best) {
    const state = world.state;
    ctx.fillStyle = 'rgba(10, 8, 20, 0.5)';
    ctx.fillRect(0, 0, W, H);
    if (state.landed) {
      const l = state.landing || { fuelBonus: 0, timeBonus: 0 };
      overlayPanel(
        [
          `Rings flown: ${state.ringsTaken} of 8`,
          `Landing: +${LAND_POINTS} · Fuel left: +${l.fuelBonus} · Against the dawn: +${l.timeBonus}`,
          `TOTAL SCORE ${state.score}   ·   BEST ${Math.max(best, state.score)}`,
          'PRESS SPACE TO FLY AGAIN',
        ],
        'SHE IS DOWN — THE MAIL IS DELIVERED',
      );
    } else {
      overlayPanel(
        [
          state.crashReason || 'The sortie is over.',
          `Score ${state.score} · Rings ${state.ringsTaken} of 8`,
          best > 0 ? `Best sortie: ${best}` : '',
          'PRESS SPACE TO FLY AGAIN',
        ].filter(Boolean),
        'DOWN IN THE VALLEY',
      );
    }
  }

  function drawPaused() {
    ctx.fillStyle = 'rgba(10, 8, 20, 0.55)';
    ctx.fillRect(0, 0, W, H);
    ctx.textAlign = 'center';
    ctx.fillStyle = PALETTE.text;
    ctx.font = '700 34px Georgia, serif';
    ctx.fillText('PAUSED', W / 2, H * 0.42);
    ctx.font = '16px system-ui, sans-serif';
    ctx.fillText('Press P or Space to keep flying', W / 2, H * 0.42 + 32);
  }

  return {
    draw(world, screen, best) {
      resize();
      const plane = world.plane;
      const view = {
        camX: plane.x * 0.92,
        camY: plane.y + 7,
        camZ: plane.z - 26,
        focal: H * 1.02,
        horizonY: H * 0.40 - plane.pitch * H * 0.08,
        cosH: Math.cos(plane.heading),
        sinH: Math.sin(plane.heading),
      };
      drawSky(view, plane.time);
      drawRidges(view);
      drawTerrain(view);
      drawRings(view, world);
      if (screen !== SCREEN_TITLE) drawPlane(view, world);
      else drawPlane(view, world);
      drawHudTop(world);
      drawPanel(world);
      if (screen === SCREEN_TITLE) drawTitle(world, best);
      else if (screen === SCREEN_PAUSED) drawPaused();
      else if (screen === SCREEN_OVER) drawOver(world, best);
    },
  };
}

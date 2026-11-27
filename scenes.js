import { LAND } from "./land.js";
import { PyRandom } from "./gen.js";

export const EARTH = { R: 6, z0: 2.52, nyc: { lat: 40.7128, lon: -74.006 } };

const bits = Uint8Array.from(atob(LAND.bits), (c) => c.charCodeAt(0));
const DEG = Math.PI / 180;
const COLS = LAND.cols, ROWS = LAND.rows;

const landAt = (r, c) => {
  const i = r * COLS + (((c % COLS) + COLS) % COLS);
  return (bits[i >> 3] >> (i & 7)) & 1;
};

const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const mul = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
const len = (a) => Math.hypot(a[0], a[1], a[2]);
const norm = (a) => mul(a, 1 / (len(a) || 1));
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

export function sphere(lat, lon, r) {
  const la = lat * DEG, lo = lon * DEG;
  return [r * Math.cos(la) * Math.sin(lo), r * Math.sin(la), r * Math.cos(la) * Math.cos(lo)];
}

class Part {
  constructor() {
    this.faces = [];
    this.edges = [];
    this.seen = new Set();
  }

  face(pts, n, fam = 4, mode = 2, alpha = 1) {
    this.faces.push({ pts, n, fam, mode, a: pts.map(() => alpha) });
  }

  edge(a, b) {
    const ka = a.map((v) => Math.round(v * 1e5)).join(",");
    const kb = b.map((v) => Math.round(v * 1e5)).join(",");
    const key = ka < kb ? ka + "|" + kb : kb + "|" + ka;
    if (this.seen.has(key)) return;
    this.seen.add(key);
    this.edges.push(a, b);
  }

  quad(a, b, c, d, n, fam = 4, ink = true) {
    this.face([a, b, c, d], n, fam, 2);
    if (ink) { this.edge(a, b); this.edge(b, c); this.edge(c, d); this.edge(d, a); }
  }

  box(c, s, fam = 4, opts = {}) {
    const [hx, hy, hz] = mul(s, 0.5);
    const P = (x, y, z) => [c[0] + x * hx, c[1] + y * hy, c[2] + z * hz];
    const v = [P(-1, -1, -1), P(1, -1, -1), P(1, 1, -1), P(-1, 1, -1), P(-1, -1, 1), P(1, -1, 1), P(1, 1, 1), P(-1, 1, 1)];
    const F = [[[0, 3, 2, 1], [0, 0, -1]], [[4, 5, 6, 7], [0, 0, 1]], [[0, 1, 5, 4], [0, -1, 0]], [[2, 3, 7, 6], [0, 1, 0]], [[1, 2, 6, 5], [1, 0, 0]], [[3, 0, 4, 7], [-1, 0, 0]]];
    for (const [idx, n] of F) if (!opts.wire) this.face(idx.map((i) => v[i]), n, fam, 2);
    if (opts.noInk) return v;
    for (const [a, b] of [[0, 1], [1, 2], [2, 3], [3, 0], [4, 5], [5, 6], [6, 7], [7, 4], [0, 4], [1, 5], [2, 6], [3, 7]]) this.edge(v[a], v[b]);
    if (opts.slices) {
      for (let z = c[2] - hz + opts.slices; z < c[2] + hz - 1e-4; z += opts.slices) {
        const q = [[c[0] - hx, c[1] - hy, z], [c[0] + hx, c[1] - hy, z], [c[0] + hx, c[1] + hy, z], [c[0] - hx, c[1] + hy, z]];
        for (let i = 0; i < 4; i++) this.edge(q[i], q[(i + 1) % 4]);
      }
    }
    return v;
  }
}

function icosphere(level) {
  const t = (1 + Math.sqrt(5)) / 2;
  const verts = [[-1, t, 0], [1, t, 0], [-1, -t, 0], [1, -t, 0], [0, -1, t], [0, 1, t], [0, -1, -t], [0, 1, -t], [t, 0, -1], [t, 0, 1], [-t, 0, -1], [-t, 0, 1]].map(norm);
  let faces = [[0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11], [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8], [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9], [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1]];
  for (let l = 0; l < level; l++) {
    const cache = new Map();
    const mid = (a, b) => {
      const k = a < b ? a + "_" + b : b + "_" + a;
      if (!cache.has(k)) { verts.push(norm(mul(add(verts[a], verts[b]), 0.5))); cache.set(k, verts.length - 1); }
      return cache.get(k);
    };
    const next = [];
    for (const [a, b, c] of faces) {
      const ab = mid(a, b), bc = mid(b, c), ca = mid(c, a);
      next.push([a, ab, ca], [b, bc, ab], [c, ca, bc], [ab, bc, ca]);
    }
    faces = next;
  }
  return { verts, faces };
}

function signedField() {
  const N = ROWS * COLS;
  const INF = 1e9;
  const dist = new Float32Array(N).fill(INF);
  for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
    const v = landAt(r, c);
    for (const [dr, dc] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const rr = r + dr;
      if (rr < 0 || rr >= ROWS) continue;
      if (landAt(rr, c + dc) !== v) { dist[r * COLS + c] = 0.5; break; }
    }
  }
  const W = [[-1, -1, 1.414], [-1, 0, 1], [-1, 1, 1.414], [0, -1, 1]];
  for (let pass = 0; pass < 3; pass++) {
    for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
      let d = dist[r * COLS + c];
      for (const [dr, dc, w] of W) {
        const rr = r + dr;
        if (rr < 0) continue;
        d = Math.min(d, dist[rr * COLS + ((c + dc + COLS) % COLS)] + w);
      }
      dist[r * COLS + c] = d;
    }
    for (let r = ROWS - 1; r >= 0; r--) for (let c = COLS - 1; c >= 0; c--) {
      let d = dist[r * COLS + c];
      for (const [dr, dc, w] of W) {
        const rr = r - dr;
        if (rr >= ROWS) continue;
        d = Math.min(d, dist[rr * COLS + ((c - dc + COLS) % COLS)] + w);
      }
      dist[r * COLS + c] = d;
    }
  }
  let f = new Float32Array(N);
  for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) f[r * COLS + c] = landAt(r, c) ? dist[r * COLS + c] : -dist[r * COLS + c];
  for (let pass = 0; pass < 2; pass++) {
    const g = new Float32Array(N);
    for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
      let s = 0, n = 0;
      for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) {
        const rr = r + dr;
        if (rr < 0 || rr >= ROWS) continue;
        s += f[rr * COLS + ((c + dc + COLS) % COLS)];
        n++;
      }
      g[r * COLS + c] = s / n;
    }
    f = g;
  }
  return f;
}

function contours(f, level, radius, out) {
  const at = (r, c) => f[r * COLS + ((c + COLS) % COLS)];
  const P = (rf, cf) => sphere(89.5 - rf, -179.5 + cf, radius);
  for (let r = 4; r < ROWS - 5; r++) {
    for (let c = 0; c < COLS; c++) {
      const a = at(r, c), b = at(r, c + 1), cc = at(r + 1, c + 1), d = at(r + 1, c);
      const hits = [];
      const cross2 = (p, q, A, B) => { if ((p > level) !== (q > level)) { const t = (level - p) / (q - p); hits.push([A[0] + (B[0] - A[0]) * t, A[1] + (B[1] - A[1]) * t]); } };
      cross2(a, b, [r, c], [r, c + 1]);
      cross2(b, cc, [r, c + 1], [r + 1, c + 1]);
      cross2(d, cc, [r + 1, c], [r + 1, c + 1]);
      cross2(a, d, [r, c], [r + 1, c]);
      if (hits.length === 2) out.push(P(...hits[0]), P(...hits[1]));
      else if (hits.length === 4) {
        const center = (a + b + cc + d) / 4 > level;
        const aAbove = a > level;
        if (center === aAbove) { out.push(P(...hits[0]), P(...hits[1]), P(...hits[2]), P(...hits[3])); }
        else { out.push(P(...hits[0]), P(...hits[3]), P(...hits[1]), P(...hits[2])); }
      }
    }
  }
}

export function globeTopo() {
  const { R } = EARTH;
  const { verts, faces } = icosphere(4);
  const fill = [];
  for (const [a, b, c] of faces) fill.push(mul(verts[a], R), mul(verts[b], R), mul(verts[c], R));
  const f = signedField();
  const lines = { coast: [], land: [], ocean: [], grid: [], marker: [] };
  contours(f, 0, R * 1.003, lines.coast);
  for (const L of [1.6, 3.6, 6.2, 10, 15]) contours(f, L, R * 1.002, lines.land);
  for (const L of [-2.8, -6.5, -12]) contours(f, L, R * 1.0015, lines.ocean);
  const gr = R * 1.001;
  for (let lat = -75; lat <= 75; lat += 15) for (let i = 0; i < 120; i++) lines.grid.push(sphere(lat, (i / 120) * 360, gr), sphere(lat, ((i + 1) / 120) * 360, gr));
  for (let lon = -180; lon < 180; lon += 15) for (let i = 0; i < 60; i++) lines.grid.push(sphere(-85 + (i / 60) * 170, lon, gr), sphere(-85 + ((i + 1) / 60) * 170, lon, gr));
  const { lat, lon } = EARTH.nyc;
  const n = norm(sphere(lat, lon, 1));
  const base = mul(n, R * 1.004);
  const u = norm(cross([0, 1, 0], n));
  const v = cross(n, u);
  const ring = (rad, segs) => { for (let i = 0; i < segs; i++) { const a0 = (i / segs) * Math.PI * 2, a1 = ((i + 1) / segs) * Math.PI * 2; lines.marker.push(add(base, add(mul(u, Math.cos(a0) * rad), mul(v, Math.sin(a0) * rad))), add(base, add(mul(u, Math.cos(a1) * rad), mul(v, Math.sin(a1) * rad)))); } };
  ring(0.12, 32);
  ring(0.3, 48);
  ring(0.52, 64);
  for (const [d, s] of [[u, 1], [u, -1], [v, 1], [v, -1]]) lines.marker.push(add(base, mul(d, s * 0.58)), add(base, mul(d, s * 0.82)));
  const tip = add(base, mul(n, 0.7));
  for (const [d, s] of [[u, 1], [u, -1], [v, 1], [v, -1]]) lines.marker.push(add(base, mul(d, s * 0.05)), tip);
  return { fill, lines };
}

export function interiorParts() {
  const { z0 } = EARTH;
  const city = new Part();
  const rng = new PyRandom(4071);
  const S = 2.6;
  city.face([[-S, -S, z0], [S, -S, z0], [S, S, z0], [-S, S, z0]], [0, 0, 1], 4, 2);
  for (let t = -S; t <= S + 1e-6; t += 0.26) {
    city.edge([t, -S, z0 + 0.001], [t, S, z0 + 0.001]);
    city.edge([-S, t, z0 + 0.001], [S, t, z0 + 0.001]);
  }
  for (let gx = -4; gx <= 4; gx++) {
    for (let gy = -4; gy <= 4; gy++) {
      if (Math.abs(gx) <= 1 && Math.abs(gy) <= 1) continue;
      if (gx === 0 && gy < 0) continue;
      const fx = rng.uniform(0.22, 0.36), fy = rng.uniform(0.22, 0.36);
      const h = rng.uniform(0.2, 1.25) * (1 - 0.06 * Math.max(Math.abs(gx), Math.abs(gy)));
      city.box([gx * 0.52, gy * 0.52, z0 + h / 2], [fx, fy, h], 4, { slices: 0.1 });
    }
  }
  const tower = new Part();
  const W = 0.55, FL = 0.34, NF = 5, BAYS = 5, bw = (2 * W) / BAYS;
  const sides = [
    { o: (s, z) => [s, -W, z], n: [0, -1, 0] },
    { o: (s, z) => [W, s, z], n: [1, 0, 0] },
    { o: (s, z) => [-s, W, z], n: [0, 1, 0] },
    { o: (s, z) => [-W, -s, z], n: [-1, 0, 0] },
  ];
  for (const side of sides) {
    for (let fl = 0; fl < NF; fl++) {
      for (let b = 0; b < BAYS; b++) {
        const s0 = -W + b * bw, s1 = s0 + bw;
        const zb = z0 + fl * FL, zt = zb + FL;
        const wx0 = s0 + 0.035, wx1 = s1 - 0.035, wz0 = zb + 0.08, wz1 = zt - 0.06;
        const P = side.o;
        tower.quad(P(s0, zb), P(s1, zb), P(s1, wz0), P(s0, wz0), side.n, 4, false);
        tower.quad(P(s0, wz1), P(s1, wz1), P(s1, zt), P(s0, zt), side.n, 4, false);
        tower.quad(P(s0, wz0), P(wx0, wz0), P(wx0, wz1), P(s0, wz1), side.n, 4, false);
        tower.quad(P(wx1, wz0), P(s1, wz0), P(s1, wz1), P(wx1, wz1), side.n, 4, false);
        tower.edge(P(wx0, wz0), P(wx1, wz0));
        tower.edge(P(wx1, wz0), P(wx1, wz1));
        tower.edge(P(wx1, wz1), P(wx0, wz1));
        tower.edge(P(wx0, wz1), P(wx0, wz0));
        tower.edge(P(s0, zb), P(s1, zb));
        tower.edge(P(s0, zb), P(s0, zt));
      }
    }
    tower.edge(side.o(-W, z0 + NF * FL), side.o(W, z0 + NF * FL));
  }
  const roof = z0 + NF * FL;
  tower.face([[-W, -W, roof], [W, -W, roof], [W, W, roof], [-W, W, roof]], [0, 0, 1], 4, 2);
  tower.face([[-W, -W, z0 + FL], [W, -W, z0 + FL], [W, W, z0 + FL], [-W, W, z0 + FL]], [0, 0, -1], 4, 2);
  tower.box([0, 0, roof + 0.06], [0.3, 0.3, 0.12], 4);
  const office = new Part();
  const f0 = z0 + 0.0015;
  for (let t = -W; t <= W + 1e-6; t += 0.055) {
    office.edge([t, -W, f0], [t, W, f0]);
    office.edge([-W, t, f0], [W, t, f0]);
  }
  const ph = 0.14, pt = 0.006;
  office.box([-0.06, 0.22, z0 + ph / 2], [0.2, pt, ph], 4);
  office.box([-0.16, 0.12, z0 + ph / 2], [pt, 0.2, ph], 4);
  office.box([0.04, 0.15, z0 + ph / 2], [pt, 0.14, ph], 4);
  const dz = z0 + 0.072;
  office.box([-0.06, 0.18, dz], [0.19, 0.075, 0.006], 4);
  office.box([-0.145, 0.18, z0 + 0.035], [0.006, 0.07, 0.07], 4);
  office.box([0.025, 0.18, z0 + 0.035], [0.006, 0.07, 0.07], 4);
  const top = dz + 0.003;
  office.box([-0.07, 0.19, top + 0.021], [0.046, 0.042, 0.042], 4);
  office.box([-0.07, 0.212, top + 0.019], [0.032, 0.02, 0.03], 4);
  office.box([-0.07, 0.19, top + 0.002], [0.026, 0.024, 0.004], 4);
  office.box([-0.075, 0.152, top + 0.0015], [0.05, 0.016, 0.003], 4);
  office.box([0.016, 0.156, top + 0.0015], [0.008, 0.011, 0.003], 4);
  office.box([-0.125, 0.19, top + 0.022], [0.018, 0.04, 0.044], 4);
  office.box([-0.06, 0.105, z0 + 0.045], [0.042, 0.04, 0.005], 4);
  office.box([-0.06, 0.085, z0 + 0.07], [0.042, 0.004, 0.045], 4);
  office.box([-0.06, 0.105, z0 + 0.022], [0.005, 0.005, 0.044], 4);
  const px = -0.021, pw = 0.044, pd = 0.046, ph2 = 0.036;
  const pf = 0.1435;
  const py = pf + pd / 2;
  office.box([px, py, top + ph2 / 2], [pw, pd, ph2], 4);
  office.box([px, py + 0.012, top + ph2 + 0.004], [pw * 0.82, 0.02, 0.008], 4);
  office.box([px, py + 0.024, top + ph2 + 0.016], [pw * 0.7, 0.003, 0.022], 4);
  const sz = top + ph2 - 0.006;
  office.box([px, pf - 0.0012, sz], [0.03, 0.0024, 0.0028], 4);
  office.box([px + 0.015, pf - 0.0008, top + 0.009], [0.006, 0.0016, 0.004], 4);
  office.box([px - 0.012, pf - 0.0008, top + 0.009], [0.012, 0.0016, 0.0016], 4);
  return {
    parts: { city, tower, office },
    anchors: {
      screen: { pos: [-0.07, 0.19 - 0.0215, top + 0.023], size: [0.034, 0.026] },
      slot: [px, pf - 0.0026, sz],
      deskTop: top,
      paper: [0.0216, 0.0279],
    },
    focus: [0, 0, 0], W: 10, H: 10, camD: 10,
  };
}

export function drawScreen(ctx, w, h, progress, t) {
  ctx.fillStyle = "#000000";
  ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = "#660000";
  ctx.lineWidth = 1;
  for (let y = 0; y < h; y += 4) { ctx.beginPath(); ctx.moveTo(0, y + 0.5); ctx.lineTo(w, y + 0.5); ctx.stroke(); }
  ctx.fillStyle = "#FF3333";
  ctx.font = "bold 18px 'Courier New', monospace";
  ctx.fillText("C:\\SAM>PRINT RESUME.OBJ", 14, 32);
  ctx.font = "16px 'Courier New', monospace";
  const lines = progress <= 0 ? ["Ready.", "C:\\SAM>"] : progress < 1 ? ["Spooling page 1 of 1", "LPT1: online"] : ["Page 1 of 1 printed.", "Done.", "C:\\SAM>"];
  lines.forEach((l, i) => ctx.fillText(l, 14, 64 + i * 22));
  ctx.strokeStyle = "#FF3333";
  ctx.lineWidth = 2;
  ctx.strokeRect(14, h - 66, w - 28, 22);
  const cells = 20;
  const filled = Math.round(Math.min(1, Math.max(0, progress)) * cells);
  for (let i = 0; i < filled; i++) ctx.fillRect(18 + i * ((w - 36) / cells), h - 62, (w - 36) / cells - 3, 14);
  ctx.fillText(`${Math.round(Math.min(1, Math.max(0, progress)) * 100)}%`, 14, h - 18);
  if (Math.floor(t * 2) % 2) {
    ctx.font = "16px 'Courier New', monospace";
    const last = lines[lines.length - 1];
    ctx.fillRect(14 + ctx.measureText(last).width + 2, 64 + (lines.length - 1) * 22 - 13, 10, 16);
  }
}

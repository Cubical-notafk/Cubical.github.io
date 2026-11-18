export class PyRandom {
  constructor(seed) {
    this.mt = new Uint32Array(624);
    this.mti = 625;
    this.gaussNext = null;
    this.seed(seed);
  }

  initGenrand(s) {
    const mt = this.mt;
    mt[0] = s >>> 0;
    for (let i = 1; i < 624; i++) {
      const prev = mt[i - 1] ^ (mt[i - 1] >>> 30);
      mt[i] = (Math.imul(1812433253, prev) + i) >>> 0;
    }
    this.mti = 624;
  }

  seed(n) {
    n = Math.abs(Math.floor(n));
    const key = [];
    if (n === 0) key.push(0);
    while (n > 0) {
      key.push(n % 4294967296);
      n = Math.floor(n / 4294967296);
    }
    this.initGenrand(19650218);
    const mt = this.mt;
    let i = 1;
    let j = 0;
    for (let k = Math.max(624, key.length); k; k--) {
      const prev = mt[i - 1] ^ (mt[i - 1] >>> 30);
      mt[i] = ((mt[i] ^ Math.imul(prev, 1664525)) + key[j] + j) >>> 0;
      i++;
      j++;
      if (i >= 624) { mt[0] = mt[623]; i = 1; }
      if (j >= key.length) j = 0;
    }
    for (let k = 623; k; k--) {
      const prev = mt[i - 1] ^ (mt[i - 1] >>> 30);
      mt[i] = ((mt[i] ^ Math.imul(prev, 1566083941)) - i) >>> 0;
      i++;
      if (i >= 624) { mt[0] = mt[623]; i = 1; }
    }
    mt[0] = 0x80000000;
    this.mti = 624;
    this.gaussNext = null;
  }

  int32() {
    const mt = this.mt;
    let y;
    if (this.mti >= 624) {
      for (let kk = 0; kk < 624; kk++) {
        y = (mt[kk] & 0x80000000) | (mt[(kk + 1) % 624] & 0x7fffffff);
        mt[kk] = mt[(kk + 397) % 624] ^ (y >>> 1) ^ ((y & 1) ? 0x9908b0df : 0);
      }
      this.mti = 0;
    }
    y = mt[this.mti++];
    y ^= y >>> 11;
    y ^= (y << 7) & 0x9d2c5680;
    y ^= (y << 15) & 0xefc60000;
    y ^= y >>> 18;
    return y >>> 0;
  }

  random() {
    const a = this.int32() >>> 5;
    const b = this.int32() >>> 6;
    return (a * 67108864 + b) / 9007199254740992;
  }

  getrandbits(k) {
    return this.int32() >>> (32 - k);
  }

  randbelow(n) {
    const k = 32 - Math.clz32(n);
    let r = this.getrandbits(k);
    while (r >= n) r = this.getrandbits(k);
    return r;
  }

  randint(a, b) {
    return a + this.randbelow(b - a + 1);
  }

  uniform(a, b) {
    return a + (b - a) * this.random();
  }

  gauss(mu, sigma) {
    let z = this.gaussNext;
    this.gaussNext = null;
    if (z === null) {
      const x2pi = this.random() * Math.PI * 2;
      const g2rad = Math.sqrt(-2.0 * Math.log(1.0 - this.random()));
      z = Math.cos(x2pi) * g2rad;
      this.gaussNext = Math.sin(x2pi) * g2rad;
    }
    return mu + z * sigma;
  }
}

const TAU = Math.PI * 2;
const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const mul = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const len = (a) => Math.hypot(a[0], a[1], a[2]);
const norm = (a) => { const l = len(a); return l > 0 ? mul(a, 1 / l) : [0, 0, 0]; };
const centroid = (pts) => mul(pts.reduce(add, [0, 0, 0]), 1 / pts.length);

export const FAMILY = ["accent_1", "accent_2", "accent_3", "accent_4", "dark", "pale"];
export const PALE = 5;
export const DARK = 4;

function newell(pts) {
  const n = [0, 0, 0];
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i];
    const b = pts[(i + 1) % pts.length];
    n[0] += (a[1] - b[1]) * (a[2] + b[2]);
    n[1] += (a[2] - b[2]) * (a[0] + b[0]);
    n[2] += (a[0] - b[0]) * (a[1] + b[1]);
  }
  return n;
}

class Out {
  constructor() {
    this.faces = [];
    this.edges = [];
    this.seen = new Set();
  }

  face(pts, n, fam, mode, alphas) {
    this.faces.push({ pts, n, fam, mode, a: alphas });
  }

  edge(a, b) {
    const ka = a.map((v) => Math.round(v * 1e4)).join(",");
    const kb = b.map((v) => Math.round(v * 1e4)).join(",");
    const key = ka < kb ? ka + "|" + kb : kb + "|" + ka;
    if (this.seen.has(key)) return;
    this.seen.add(key);
    this.edges.push(a, b);
  }
}

function pick(rng, P) {
  const r = rng.random();
  if (r < P.dark_ratio) return DARK;
  if (r < P.dark_ratio + P.pale_ratio) return PALE;
  return rng.randbelow(4);
}

function look(rng, P) {
  const fam = pick(rng, P);
  const solid = rng.random() < P.solid_ratio;
  const ghost = rng.random() < P.ghost_ratio;
  return { fam, solid, alpha: ghost ? P.ghost_alpha : 1.0, ghost };
}

function solid(out, faces, fam, isSolid, alpha, ink, inkEdges) {
  const cen = centroid(faces.flat());
  for (const pts of faces) {
    let n = newell(pts);
    if (len(n) < 1e-12) continue;
    n = norm(n);
    if (dot(n, sub(centroid(pts), cen)) < 0) n = mul(n, -1);
    out.face(pts, n, fam, isSolid ? 1 : 0, pts.map(() => alpha));
  }
  if (!ink) return;
  const edges = inkEdges || faces.flatMap((f) => f.map((p, i) => [p, f[(i + 1) % f.length]]));
  for (const [a, b] of edges) out.edge(a, b);
}

function solidN(out, faces, fam, isSolid, alpha) {
  for (const [pts, n] of faces) out.face(pts, n, fam, isSolid ? 1 : 0, pts.map(() => alpha));
}

function frame3(d, roll) {
  const up = Math.abs(d[2]) < 0.9 ? [0, 0, 1] : [1, 0, 0];
  const s1 = norm(cross(d, up));
  const s2 = norm(cross(d, s1));
  const u = add(mul(s1, Math.cos(roll)), mul(s2, Math.sin(roll)));
  return [u, cross(d, u)];
}

function eulerXYZ(x, y, z) {
  const cx = Math.cos(x), sx = Math.sin(x), cy = Math.cos(y), sy = Math.sin(y), cz = Math.cos(z), sz = Math.sin(z);
  return [
    [cy * cz, sx * sy * cz - cx * sz, cx * sy * cz + sx * sz],
    [cy * sz, sx * sy * sz + cx * cz, cx * sy * sz - sx * cz],
    [-sy, sx * cy, cx * cy],
  ];
}

const mv = (m, v) => [dot(m[0], v), dot(m[1], v), dot(m[2], v)];

export function frameSize(P) {
  return [10.0, (10.0 * P.res_y) / P.res_x];
}

export function camDistance(P) {
  const [W, H] = frameSize(P);
  return (P.focal_length / 36.0) * Math.max(W, H);
}

function burst(P) {
  return [(P.burst_angle * Math.PI) / 180, (P.burst_spread * Math.PI) / 180];
}

function streaks(P, rng, fx, fy, W, H, out) {
  for (let i = 0; i < P.streak_count; i++) {
    const cx = (P.streak_x * W) / 2 + rng.gauss(0, P.streak_band / 2);
    const w = P.streak_width * rng.random() ** 2 + 0.02;
    const top = fy + rng.uniform(0.0, H * 0.45);
    const bot = top - P.streak_height * rng.uniform(0.4, 1.0);
    const fam = rng.random() < 0.7 ? PALE : 1 + rng.randbelow(2);
    const a = P.streak_alpha * rng.uniform(0.3, 1.0);
    const [at, ab] = rng.random() < 0.5 ? [a, a * 0.08] : [a * 0.08, a];
    const z = rng.uniform(-1.5, 0.5);
    out.face([[cx - w / 2, bot, z], [cx + w / 2, bot, z], [cx + w / 2, top, z], [cx - w / 2, top, z]], null, fam, 2, [ab, ab, at, at]);
  }
}

function lines(P, rng, fx, fy, fz, out) {
  const [a0, sp] = burst(P);
  const seg = 40;
  for (let n = 0; n < P.line_count; n++) {
    let h = a0 + (rng.random() - 0.5) * sp * 1.2;
    const length = P.line_length * rng.uniform(0.35, 1.0);
    const k = (rng.uniform(-1, 1) * P.line_curl) / Math.max(length, 1e-3);
    let x = fx + rng.gauss(0, 0.25);
    let y = fy + rng.gauss(0, 0.25);
    const z = fz + rng.uniform(-1.0, 1.5);
    const w0 = P.line_width * rng.uniform(0.5, 1.6);
    const fam = pick(rng, P);
    const ds = length / seg;
    const pts = [];
    for (let i = 0; i <= seg; i++) {
      pts.push([x, y, h]);
      x += Math.cos(h) * ds;
      y += Math.sin(h) * ds;
      h += k * ds;
    }
    for (let i = 0; i < seg; i++) {
      const u0 = i / seg, u1 = (i + 1) / seg;
      const [x0, y0, h0] = pts[i];
      const [x1, y1, h1] = pts[i + 1];
      const r0 = w0 * Math.sin(Math.PI * u0) ** 0.5;
      const r1 = w0 * Math.sin(Math.PI * u1) ** 0.5;
      const n0 = [-Math.sin(h0), Math.cos(h0)];
      const n1 = [-Math.sin(h1), Math.cos(h1)];
      const al0 = P.line_alpha * (1 - 0.7 * u0);
      const al1 = P.line_alpha * (1 - 0.7 * u1);
      out.face(
        [[x0 + n0[0] * r0, y0 + n0[1] * r0, z], [x1 + n1[0] * r1, y1 + n1[1] * r1, z], [x1 - n1[0] * r1, y1 - n1[1] * r1, z], [x0 - n0[0] * r0, y0 - n0[1] * r0, z]],
        null, fam, 2, [al0, al1, al1, al0]
      );
    }
  }
}

function bands(P, rng, fx, fy, fz, out) {
  const [a0, sp] = burst(P);
  const ea = (P.extrude_angle * Math.PI) / 180;
  const ext = mul([Math.cos(ea) * 0.6, Math.sin(ea) * 0.6, -1.0], P.band_depth);
  const seg = 32;
  for (let b = 0; b < P.band_count; b++) {
    let h = a0 + (rng.random() - 0.5) * sp;
    const length = P.band_length * rng.uniform(0.5, 1.0);
    const k = (rng.uniform(-1, 1) * P.band_curl) / Math.max(length, 1e-3);
    const back = length * rng.uniform(0.1, 0.4);
    let x = fx - Math.cos(h) * back;
    let y = fy - Math.sin(h) * back;
    const z = fz + rng.uniform(-0.8, 0.8);
    const w0 = P.band_width * rng.uniform(0.4, 1.0) * 0.5;
    const lk = look(rng, P);
    const ds = length / seg;
    const rails = [];
    for (let i = 0; i <= seg; i++) {
      const r = w0 * Math.max(Math.sin((Math.PI * i) / seg), 0.0) ** 0.35;
      const n = [-Math.sin(h), Math.cos(h), 0];
      const c = [x, y, z];
      rails.push([add(c, mul(n, r)), sub(c, mul(n, r))]);
      x += Math.cos(h) * ds;
      y += Math.sin(h) * ds;
      h += k * ds;
    }
    for (let i = 0; i < seg; i++) {
      const [A0, B0] = rails[i];
      const [A1, B1] = rails[i + 1];
      const faces = [[A0, A1, B1, B0], [A0, A1, add(A1, ext), add(A0, ext)], [B0, B1, add(B1, ext), add(B0, ext)]];
      const edges = [[A0, A1], [B0, B1], [add(A0, ext), add(A1, ext)], [add(B0, ext), add(B1, ext)]];
      solid(out, faces, lk.fam, true, lk.alpha, !lk.ghost, edges);
    }
  }
}

function spikes(P, rng, fx, fy, fz, zmax, out) {
  const [a0, sp] = burst(P);
  const elMax = (P.spike_elev * Math.PI) / 180;
  const corners = [[1, 1], [1, -1], [-1, -1], [-1, 1]];
  for (let n = 0; n < P.spike_count; n++) {
    const az = a0 + (rng.random() - 0.5) * sp;
    const el = elMax * Math.max(-1, Math.min(1, P.depth_bias + rng.uniform(-1, 1) * (1 - Math.abs(P.depth_bias))));
    const d = [Math.cos(el) * Math.cos(az), Math.cos(el) * Math.sin(az), Math.sin(el)];
    let length = P.spike_length * (1 - P.spike_len_var * rng.random());
    const g = [fx + rng.gauss(0, 0.15), fy + rng.gauss(0, 0.15), fz + rng.gauss(0, 0.15)];
    const start = add(g, mul(d, P.spike_offset * rng.random()));
    if (zmax !== null) {
      if (start[2] > zmax) continue;
      if (d[2] > 1e-4) length = Math.min(length, (zmax - start[2]) / d[2]);
    }
    const [u, v] = frame3(d, rng.random() * TAU);
    const w = P.spike_width * rng.uniform(0.3, 1.0) * 0.5;
    const t = P.spike_thick * rng.uniform(0.5, 1.5) * 0.5;
    const k = Math.max(P.spike_taper, 0.01);
    const tip = add(start, mul(d, length));
    const base = corners.map(([a, b]) => add(add(start, mul(u, w * a)), mul(v, t * b)));
    const top = corners.map(([a, b]) => add(tip, mul(add(mul(u, w * a), mul(v, t * b)), k)));
    const faces = [[...base].reverse(), top];
    for (let i = 0; i < 4; i++) faces.push([base[i], base[(i + 1) % 4], top[(i + 1) % 4], top[i]]);
    const lk = look(rng, P);
    solid(out, faces, lk.fam, lk.solid, lk.alpha, !lk.ghost);
  }
}

const BOX = [[0, 1, 3, 2], [4, 5, 7, 6], [0, 1, 5, 4], [2, 3, 7, 6], [0, 2, 6, 4], [1, 3, 7, 5]];

function blocks(P, rng, fx, fy, fz, out) {
  const [a0, sp] = burst(P);
  for (let n = 0; n < P.block_count; n++) {
    const a = a0 + (rng.random() - 0.5) * sp;
    const dist = P.burst_length * P.block_dist * rng.uniform(0.4, 1.2);
    const c = [fx + Math.cos(a) * dist, fy + Math.sin(a) * dist, fz + rng.uniform(-0.5, 0.5)];
    const s = P.block_size * rng.uniform(0.4, 1.0) * 0.5;
    const dims = [s * rng.uniform(0.5, 1.5), s * rng.uniform(0.5, 1.5), s * rng.uniform(0.3, 1.2)];
    const m = eulerXYZ(rng.uniform(0, TAU), rng.uniform(0, TAU), rng.uniform(0, TAU));
    const pts = [];
    for (const x of [-1, 1]) for (const y of [-1, 1]) for (const z of [-1, 1]) pts.push(add(c, mv(m, [dims[0] * x, dims[1] * y, dims[2] * z])));
    const lk = look(rng, P);
    solid(out, BOX.map((f) => f.map((i) => pts[i])), lk.fam, lk.solid, lk.alpha, !lk.ghost);
  }
}

function prism(out, outline, depth, m, origin, fam, isSolid, alpha, ink, tops) {
  const T = (p) => add(origin, mv(m, p));
  const zN = norm(mv(m, [0, 0, 1]));
  const top = outline.map(([x, y]) => T([x, y, depth / 2]));
  const bot = outline.map(([x, y]) => T([x, y, -depth / 2]));
  const faces = [];
  for (const idx of tops) {
    faces.push([idx.map((i) => top[i]), zN]);
    faces.push([idx.map((i) => bot[i]).reverse(), mul(zN, -1)]);
  }
  const n = outline.length;
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    const ex = outline[j][0] - outline[i][0];
    const ey = outline[j][1] - outline[i][1];
    const wn = norm(mv(m, [ey, -ex, 0]));
    faces.push([[bot[i], bot[j], top[j], top[i]], wn]);
  }
  solidN(out, faces, fam, isSolid, alpha);
  if (!ink) return;
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    out.edge(top[i], top[j]);
    out.edge(bot[i], bot[j]);
    out.edge(top[i], bot[i]);
  }
}

function arrowOutline(L, shaft, head, headLen, notch) {
  const s = shaft / 2, h = head / 2, x0 = -L / 2, xh = L / 2 - headLen;
  return [[x0 + notch, 0], [x0, -s], [xh, -s], [xh, -h], [L / 2, 0], [xh, h], [xh, s], [x0, s]];
}

function chevronOutline(L, thick, spread) {
  const t = thick, a = L / 2;
  return [[-a, -spread], [-a + t, -spread], [a, 0], [-a + t, spread], [-a, spread], [a - t, 0]];
}

function arrows(P, rng, fx, fy, fz, zmax, out) {
  const [a0, sp] = burst(P);
  for (let n = 0; n < P.arrow_count; n++) {
    const a = a0 + (rng.random() - 0.5) * sp;
    const dist = P.burst_length * P.arrow_dist * rng.uniform(0.25, 1.0);
    let cz = fz + rng.uniform(-1.0, 1.0) + P.arrow_lift * rng.random();
    if (zmax !== null) cz = Math.min(cz, zmax - P.arrow_size);
    const c = [fx + Math.cos(a) * dist, fy + Math.sin(a) * dist, cz];
    const L = P.arrow_size * rng.uniform(0.6, 1.4);
    const m = eulerXYZ(rng.uniform(-1, 1) * P.arrow_tilt, rng.uniform(-1, 1) * P.arrow_tilt, a + rng.gauss(0, 0.25) + (P.arrow_inward ? Math.PI : 0));
    const lk = look(rng, P);
    const kind = rng.random();
    if (kind < P.arrow_chevron_ratio) {
      const ol = chevronOutline(L * 0.55, L * 0.16, L * 0.3);
      prism(out, ol, P.arrow_depth * L, m, c, lk.fam, lk.solid, lk.alpha, !lk.ghost, [[0, 1, 2, 5], [5, 2, 3, 4]]);
      const back = mv(m, [-L * 0.32, 0, 0]);
      prism(out, ol, P.arrow_depth * L, m, add(c, back), lk.fam, lk.solid, lk.alpha, !lk.ghost, [[0, 1, 2, 5], [5, 2, 3, 4]]);
    } else if (kind < P.arrow_chevron_ratio + P.arrow_curve_ratio) {
      curvedArrow(out, rng, P, c, m, L, lk);
    } else {
      const ol = arrowOutline(L, L * 0.18, L * 0.46, L * 0.34, L * 0.08);
      prism(out, ol, P.arrow_depth * L, m, c, lk.fam, lk.solid, lk.alpha, !lk.ghost, [[0, 1, 2, 7], [7, 2, 6], [2, 3, 4, 5, 6]]);
    }
  }
}

function curvedArrow(out, rng, P, c, m, L, lk) {
  const R = L * 0.55;
  const sweep = rng.uniform(1.6, 3.2);
  const wid = L * 0.16;
  const seg = 18;
  const depth = P.arrow_depth * L;
  const ring = [];
  for (let i = 0; i <= seg; i++) {
    const t = (i / seg) * sweep;
    ring.push([[Math.cos(t) * (R + wid / 2), Math.sin(t) * (R + wid / 2)], [Math.cos(t) * (R - wid / 2), Math.sin(t) * (R - wid / 2)]]);
  }
  for (let i = 0; i < seg; i++) {
    const ol = [ring[i][1], ring[i][0], ring[i + 1][0], ring[i + 1][1]];
    prismSeg(out, ol, depth, m, c, lk, i === 0, false);
  }
  const t = sweep;
  const tang = [-Math.sin(t), Math.cos(t)];
  const rad = [Math.cos(t), Math.sin(t)];
  const hw = wid * 1.6, hl = wid * 2.2;
  const p0 = [rad[0] * (R + hw), rad[1] * (R + hw)];
  const p1 = [rad[0] * (R - hw), rad[1] * (R - hw)];
  const tipP = [rad[0] * R + tang[0] * hl, rad[1] * R + tang[1] * hl];
  prismSeg(out, [p1, p0, tipP], depth, m, c, lk, true, true);
}

function prismSeg(out, ol, depth, m, origin, lk, capStart, closed) {
  const T = (p) => add(origin, mv(m, p));
  const zN = norm(mv(m, [0, 0, 1]));
  const top = ol.map(([x, y]) => T([x, y, depth / 2]));
  const bot = ol.map(([x, y]) => T([x, y, -depth / 2]));
  let area = 0;
  for (let i = 0; i < ol.length; i++) {
    const j = (i + 1) % ol.length;
    area += ol[i][0] * ol[j][1] - ol[j][0] * ol[i][1];
  }
  const sgn = area >= 0 ? 1 : -1;
  const faces = [[top, zN], [[...bot].reverse(), mul(zN, -1)]];
  const n = ol.length;
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    const wn = norm(mv(m, [(ol[j][1] - ol[i][1]) * sgn, -(ol[j][0] - ol[i][0]) * sgn, 0]));
    faces.push([[bot[i], bot[j], top[j], top[i]], wn]);
  }
  solidN(out, faces, lk.fam, lk.solid, lk.alpha);
  if (lk.ghost) return;
  if (closed) {
    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      out.edge(top[i], top[j]);
      out.edge(bot[i], bot[j]);
      out.edge(top[i], bot[i]);
    }
    return;
  }
  out.edge(top[1], top[2]);
  out.edge(top[3], top[0]);
  out.edge(bot[1], bot[2]);
  out.edge(bot[3], bot[0]);
  if (capStart) {
    out.edge(top[0], top[1]);
    out.edge(bot[0], bot[1]);
    out.edge(top[0], bot[0]);
    out.edge(top[1], bot[1]);
  }
}

export const DEFAULTS = {
  seed: 7, res_x: 1980, res_y: 1300, focal_length: 24, focus_x: -0.6, focus_y: 0.4, focus_z: -3,
  burst_angle: -25, burst_spread: 320, burst_length: 6, falloff: 1.2,
  pale_ratio: 0, dark_ratio: 0.12, solid_ratio: 0.3, ghost_ratio: 0.12, ghost_alpha: 0.35,
  line_count: 70, line_length: 12, line_curl: 0.05, line_width: 0.006, line_alpha: 0.9,
  streak_count: 0, streak_x: 0.12, streak_band: 2.4, streak_height: 6, streak_width: 1.1, streak_alpha: 0.45,
  spike_count: 150, spike_length: 5, spike_len_var: 0.85, spike_width: 0.5, spike_thick: 0.14, spike_taper: 0.03,
  spike_elev: 80, spike_offset: 0.6, depth_bias: 0.55,
  block_count: 5, block_size: 0.7, block_dist: 0.8,
  band_count: 4, band_width: 1, band_length: 11, band_curl: 0.5, band_depth: 0.3, extrude_angle: -60,
  arrow_count: 0, arrow_size: 1.4, arrow_dist: 0.6, arrow_depth: 0.18, arrow_tilt: 0.6, arrow_lift: 1.5,
  arrow_chevron_ratio: 0.3, arrow_curve_ratio: 0.3, arrow_inward: false,
};

export function generate(params) {
  const P = { ...DEFAULTS, ...params };
  const [W, H] = frameSize(P);
  const fx = (P.focus_x * W) / 2;
  const fy = (P.focus_y * H) / 2;
  const fz = P.focus_z;
  const zmax = camDistance(P) * 0.85;
  const s = P.seed * 7;
  const parts = {
    streaks: new Out(), lines: new Out(), bands: new Out(), spikes: new Out(), blocks: new Out(), arrows: new Out(),
  };
  streaks(P, new PyRandom(s + 1), fx, fy, W, H, parts.streaks);
  lines(P, new PyRandom(s + 3), fx, fy, fz, parts.lines);
  bands(P, new PyRandom(s + 6), fx, fy, fz, parts.bands);
  spikes(P, new PyRandom(s + 7), fx, fy, fz, zmax, parts.spikes);
  blocks(P, new PyRandom(s + 8), fx, fy, fz, parts.blocks);
  arrows(P, new PyRandom(s + 9), fx, fy, fz, zmax, parts.arrows);
  return { parts, W, H, focus: [fx, fy, fz], camD: camDistance(P), P };
}

export function toneCPU(n, fam, mode, pal, P) {
  const az = (P.light_azimuth * Math.PI) / 180;
  const el = (P.light_elevation * Math.PI) / 180;
  const L = [Math.cos(el) * Math.cos(az), Math.cos(el) * Math.sin(az), Math.sin(el)];
  const base = pal[fam];
  if (mode === 2) return base;
  const d = dot(n, L);
  if (d > P.band_lit) return mode === 1 ? base.map((c, i) => c + (pal[PALE][i] - c) * P.solid_lift) : pal[PALE];
  if (d > P.band_shadow) return base;
  return base.map((c) => c * P.shadow_value);
}

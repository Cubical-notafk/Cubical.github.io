import * as THREE from "three";
import { LineSegments2 } from "three/addons/lines/LineSegments2.js";
import { LineSegmentsGeometry } from "three/addons/lines/LineSegmentsGeometry.js";
import { LineMaterial } from "three/addons/lines/LineMaterial.js";
import { generate, DEFAULTS, PyRandom } from "./gen.js";
import { interiorParts, globeTopo, drawScreen, EARTH } from "./scenes.js";
import { CONFIG } from "./config.js";
import { Sound } from "./audio.js";

const $ = (s, r = document) => r.querySelector(s);
const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
const mobileQ = matchMedia("(max-width: 860px)");
const DEG = Math.PI / 180;
const FAM = ["accent_1", "accent_2", "accent_3", "accent_4", "dark", "pale"];
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const srgbToLin = (c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const hexRGB = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);
const hexLin = (h) => hexRGB(h).map(srgbToLin);
const rgbHex = (c) => "#" + c.map((v) => Math.round(Math.max(0, Math.min(1, v)) * 255).toString(16).padStart(2, "0")).join("").toUpperCase();
const lum = (rgb) => { const [r, g, b] = rgb.map(srgbToLin); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
const damp = (rate, dt) => 1 - Math.exp(-rate * dt);
const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);
const easeOut = (t) => 1 - (1 - t) ** 3;
const smooth = (t) => t * t * (3 - 2 * t);
const clamp01 = (t) => Math.max(0, Math.min(1, t));
const clamp = (t, a, b) => Math.max(a, Math.min(b, t));
const lerp = (a, b, t) => a + (b - a) * t;
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const pad2 = (n) => String(n).padStart(2, "0");

const VERT = `
attribute vec3 fnormal;
attribute float fam;
attribute float fmode;
attribute float alpha;
varying vec3 vN;
varying float vFam;
varying float vMode;
varying float vAlpha;
void main() {
  vN = mat3(modelMatrix) * fnormal;
  vFam = fam;
  vMode = fmode;
  vAlpha = alpha;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;

const FRAG = `
uniform vec3 uPal[6];
uniform vec3 uLight;
uniform float uLit;
uniform float uShadow;
uniform float uShadowVal;
uniform float uSolidLift;
uniform float uOpacity;
varying vec3 vN;
varying float vFam;
varying float vMode;
varying float vAlpha;
vec3 pal(int i) {
  if (i == 0) return uPal[0];
  if (i == 1) return uPal[1];
  if (i == 2) return uPal[2];
  if (i == 3) return uPal[3];
  if (i == 4) return uPal[4];
  return uPal[5];
}
void main() {
  vec3 base = pal(int(vFam + 0.5));
  vec3 col = base;
  if (vMode < 1.5) {
    float d = dot(normalize(vN), uLight);
    if (d > uLit) col = vMode > 0.5 ? mix(base, uPal[5], uSolidLift) : uPal[5];
    else if (d <= uShadow) col = base * uShadowVal;
  }
  gl_FragColor = vec4(col, vAlpha * uOpacity);
  #include <colorspace_fragment>
}`;

const canvas = $("#gl");
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
renderer.setClearColor(0x000000, 0);
renderer.outputColorSpace = THREE.SRGBColorSpace;
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(50, 1, 0.01, 900);
let vw = innerWidth;
let vh = innerHeight;
const SG = { x: 0, y: 0, w: innerWidth, h: innerHeight };
const graphics = new Map();
const IDQ = new THREE.Quaternion();

function lightVec(tone) {
  const az = tone.light_azimuth * DEG;
  const el = tone.light_elevation * DEG;
  return new THREE.Vector3(Math.cos(el) * Math.cos(az), Math.cos(el) * Math.sin(az), Math.sin(el));
}

class Graphic {
  constructor(id, genFn, toneKey, paletteKey, pos = [0, 0, 0], quat = null) {
    this.id = id;
    this.genFn = genFn;
    this.toneKey = toneKey;
    this.root = new THREE.Group();
    this.pivot = new THREE.Group();
    this.content = new THREE.Group();
    this.root.add(this.pivot);
    this.pivot.add(this.content);
    this.root.position.set(...pos);
    if (quat) this.root.quaternion.copy(quat);
    this.root.updateMatrixWorld(true);
    scene.add(this.root);
    this.uniforms = {
      uPal: { value: FAM.map(() => new THREE.Vector3()) },
      uLight: { value: new THREE.Vector3(0, 0, 1) },
      uLit: { value: 0.5 }, uShadow: { value: 0.1 }, uShadowVal: { value: 0.6 }, uSolidLift: { value: 0.2 }, uOpacity: { value: 1 },
    };
    const base = { vertexShader: VERT, fragmentShader: FRAG, uniforms: this.uniforms, side: THREE.DoubleSide };
    this.opaqueMat = new THREE.ShaderMaterial({ ...base, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 });
    this.transMat = new THREE.ShaderMaterial({ ...base, transparent: true, depthWrite: false });
    this.inkMat = new LineMaterial({ color: 0x000000, linewidth: CONFIG.outline.widthPx, worldUnits: false });
    this.inkMat.resolution.set(vw, vh);
    this.pal = {};
    this.palTarget = {};
    for (const k of [...FAM, "ink"]) { this.pal[k] = [0, 0, 0]; this.palTarget[k] = [0, 0, 0]; }
    this.rot = new THREE.Vector3();
    this.rotTarget = new THREE.Vector3();
    this.groups = {};
    this.build();
    this.setPalette(paletteKey, true);
  }

  build() {
    for (const g of Object.values(this.groups)) {
      g.traverse((o) => o.geometry && o.geometry.dispose());
      g.parent && g.parent.remove(g);
    }
    this.groups = {};
    const g = this.genFn();
    this.info = g;
    for (const [name, part] of Object.entries(g.parts)) {
      const grp = new THREE.Group();
      grp.name = name;
      this.groups[name] = grp;
      this.content.add(grp);
      this.addMeshes(part, grp);
    }
    const [fx, fy, fz] = g.focus;
    this.pivot.position.set(fx, fy, fz);
    this.content.position.set(-fx, -fy, -fz);
    if (this.onBuild) this.onBuild(this);
  }

  addMeshes(part, grp) {
    const buckets = { opaque: [], trans: [] };
    for (const f of part.faces) {
      const solid = f.a.every((a) => a >= 0.999);
      const b = solid ? buckets.opaque : buckets.trans;
      const n = f.n || [0, 0, 1];
      for (let i = 1; i < f.pts.length - 1; i++) for (const j of [0, i, i + 1]) b.push(f.pts[j], n, f.fam, f.mode, f.a[j]);
    }
    for (const [key, arr] of Object.entries(buckets)) {
      const count = arr.length / 5;
      if (!count) continue;
      const pos = new Float32Array(count * 3), nor = new Float32Array(count * 3), fam = new Float32Array(count), mode = new Float32Array(count), al = new Float32Array(count);
      for (let v = 0; v < count; v++) {
        const o = v * 5;
        pos.set(arr[o], v * 3);
        nor.set(arr[o + 1], v * 3);
        fam[v] = arr[o + 2];
        mode[v] = arr[o + 3];
        al[v] = arr[o + 4];
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
      geo.setAttribute("fnormal", new THREE.BufferAttribute(nor, 3));
      geo.setAttribute("fam", new THREE.BufferAttribute(fam, 1));
      geo.setAttribute("fmode", new THREE.BufferAttribute(mode, 1));
      geo.setAttribute("alpha", new THREE.BufferAttribute(al, 1));
      const mesh = new THREE.Mesh(geo, key === "opaque" ? this.opaqueMat : this.transMat);
      mesh.renderOrder = key === "opaque" ? 0 : 2;
      grp.add(mesh);
    }
    if (part.edges.length) {
      const flat = new Float32Array(part.edges.length * 3);
      part.edges.forEach((p, i) => flat.set(p, i * 3));
      const lg = new LineSegmentsGeometry();
      lg.setPositions(flat);
      const lines = new LineSegments2(lg, this.inkMat);
      lines.renderOrder = 1;
      grp.add(lines);
    }
  }

  setPalette(key, instant = false) {
    this.palKey = key;
    const p = CONFIG.palettes[key];
    for (const k of [...FAM, "ink"]) {
      this.palTarget[k] = hexLin(p[k]);
      if (instant) this.pal[k] = [...this.palTarget[k]];
    }
  }

  update(dt) {
    const k = damp(CONFIG.motion.paletteEase, dt);
    for (const key of [...FAM, "ink"]) {
      const c = this.pal[key], t = this.palTarget[key];
      for (let i = 0; i < 3; i++) c[i] += (t[i] - c[i]) * k;
    }
    FAM.forEach((key, i) => this.uniforms.uPal.value[i].set(...this.pal[key]));
    this.inkMat.color.setRGB(...this.pal.ink);
    this.inkMat.linewidth = CONFIG.outline.widthPx;
    this.inkMat.resolution.set(vw, vh);
    const tone = CONFIG.tone[this.toneKey] || CONFIG.tone.default;
    this.uniforms.uLight.value.copy(lightVec(tone));
    this.uniforms.uLit.value = tone.band_lit;
    this.uniforms.uShadow.value = tone.band_shadow;
    this.uniforms.uShadowVal.value = tone.shadow_value;
    this.uniforms.uSolidLift.value = tone.solid_lift;
    this.rot.lerp(this.rotTarget, damp(CONFIG.motion.rotateEase, dt));
    this.pivot.rotation.set(this.rot.x * DEG, this.rot.y * DEG, this.rot.z * DEG);
  }
}

const V3 = (a) => new THREE.Vector3(...a);
const UP = new THREE.Vector3(0, 1, 0);

function frustumFor(rect, H, d) {
  const s = (rect.h * SG.h) / H;
  const fcx = SG.x + rect.cx * SG.w, fcy = SG.y + rect.cy * SG.h;
  return { l: (-fcx / s) / d, r: ((vw - fcx) / s) / d, t: (fcy / s) / d, b: ((fcy - vh) / s) / d };
}

function planeViewLocal(point, H, d, rect, near = 0.05) {
  return { pos: V3([point[0], point[1], point[2] + d]), quat: IDQ.clone(), near, ...frustumFor(rect, H, d) };
}

function lookViewLocal(eye, target, up, fov, rect, near = 0.05) {
  const m = new THREE.Matrix4().lookAt(V3(eye), V3(target), V3(up));
  const q = new THREE.Quaternion().setFromRotationMatrix(m);
  const t = Math.tan((fov * DEG) / 2);
  const p = SG.h / (2 * t);
  const fcx = SG.x + rect.cx * SG.w, fcy = SG.y + rect.cy * SG.h;
  return { pos: V3(eye), quat: q, near, l: -fcx / p, r: (vw - fcx) / p, t: fcy / p, b: (fcy - vh) / p };
}

function toWorld(v, root) {
  root.updateMatrixWorld(true);
  return { ...v, pos: root.localToWorld(v.pos.clone()), quat: root.quaternion.clone().multiply(v.quat || IDQ) };
}

function lookAtQuat(from, to) {
  const dir = to.clone().sub(from).normalize();
  const k = smooth(clamp01((Math.abs(dir.y) - 0.55) / 0.4));
  const up = UP.clone().multiplyScalar(1 - k).add(new THREE.Vector3(0, 0, Math.sign(dir.y) || 1).multiplyScalar(k)).normalize();
  const m = new THREE.Matrix4().lookAt(from, to, up);
  return new THREE.Quaternion().setFromRotationMatrix(m);
}

function wideView(pos, quat, fov = 62) {
  const t = Math.tan((fov * DEG) / 2) * (vh / SG.h);
  const r = t * (vw / vh);
  return { pos: pos.clone(), quat: quat.clone(), near: 0.05, l: -r, r, t, b: -t };
}

function graphicView(gr, rect) {
  const { H, camD: d } = gr.info;
  const [ax, ay] = gr.info.focus;
  const f = frustumFor(rect, H, d);
  const v = { pos: V3([ax, ay, d]), quat: IDQ.clone(), near: 0.05, l: f.l - ax / d, r: f.r - ax / d, t: f.t - ay / d, b: f.b - ay / d };
  return toWorld(v, gr.root);
}

function applyView(v, roll = 0, warp = 1) {
  camera.position.copy(v.pos);
  camera.quaternion.copy(v.quat || IDQ);
  if (roll) camera.quaternion.multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), roll));
  camera.updateMatrixWorld();
  const n = v.near || 0.05;
  camera.near = n;
  camera.projectionMatrix.makePerspective(v.l * n * warp, v.r * n * warp, v.t * n * warp, v.b * n * warp, n, camera.far);
  camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
}

const SPACE = {};

function flattenIds(f) {
  return f.children.flatMap((c) => (typeof c === "string" ? [c] : flattenIds(c)));
}

function hashStr(t) {
  let h = 2166136261;
  for (const ch of t) h = Math.imul(h ^ ch.charCodeAt(0), 16777619) >>> 0;
  return h;
}

function layoutSpace() {
  for (const f of CONFIG.tree) {
    const sp = f.space;
    const J = sp.jitter || {};
    const ids = flattenIds(f);
    const slots = [];
    for (const id of ids) {
      const st = CONFIG.stations[id];
      const key = st.scene || id;
      if (!slots.includes(key)) slots.push(key);
    }
    const center = V3(sp.center);
    SPACE[f.id] = { center, ids, slots, sp };
    slots.forEach((key, i) => {
      const rng = new PyRandom(hashStr(f.id + ":" + key));
      const j = (amt) => (rng.random() * 2 - 1) * (amt || 0);
      const st0 = CONFIG.stations[ids.find((id) => (CONFIG.stations[id].scene || id) === key)];
      const o = st0.offset || {};
      const yaw = (sp.heading + (i - (slots.length - 1) / 2) * sp.spread + j(J.angle) + (o.angle || 0)) * DEG;
      const tq = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), (sp.tilt || 0) * DEG);
      const dir = new THREE.Vector3(-Math.sin(yaw), 0, -Math.cos(yaw)).applyQuaternion(tq);
      const radius = sp.ring * (1 + j(J.radius)) * (o.radius || 1);
      const pos = center.clone().addScaledVector(dir, radius).add(new THREE.Vector3(0, j(J.height) + (o.height || 0), 0).applyQuaternion(tq));
      const face = yaw + (j(J.face) + (o.face || 0)) * DEG;
      const quat = tq.clone().multiply(new THREE.Quaternion().setFromAxisAngle(UP, face));
      for (const id of ids) {
        const st = CONFIG.stations[id];
        if ((st.scene || id) !== key) continue;
        Object.assign(st, { _top: f.id, _dir: dir, _quat: quat, _pos: pos });
      }
    });
  }
}

const add3 = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];

function lineSet(points, colorKey) {
  const flat = new Float32Array(points.length * 3);
  points.forEach((p, i) => flat.set(p, i * 3));
  const g = new LineSegmentsGeometry();
  g.setPositions(flat);
  const m = new LineMaterial({ color: 0xffffff, linewidth: 1, worldUnits: false, transparent: true });
  m.resolution.set(vw, vh);
  const l = new LineSegments2(g, m);
  l.userData.colorKey = colorKey;
  return l;
}

class Earth {
  constructor() {
    const st = CONFIG.stations.location;
    this.g = new Graphic("earth", () => interiorParts(), "earth", "earth", st._pos.toArray(), st._quat);
    this.root = this.g.root;
    this.tilt = new THREE.Group();
    this.spin = new THREE.Group();
    this.tilt.add(this.spin);
    this.g.content.add(this.tilt);
    const topo = globeTopo();
    const fillGeo = new THREE.BufferGeometry();
    fillGeo.setAttribute("position", new THREE.BufferAttribute(new Float32Array(topo.fill.flat()), 3));
    this.fillMat = new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 1 });
    this.fill = new THREE.Mesh(fillGeo, this.fillMat);
    this.spin.add(this.fill);
    this.lines = [lineSet(topo.lines.grid, "grid"), lineSet(topo.lines.ocean, "ocean"), lineSet(topo.lines.land, "land"), lineSet(topo.lines.coast, "coast"), lineSet(topo.lines.marker, "marker")];
    for (const l of this.lines) this.spin.add(l);
    this.offset = 9 * DEG;
    this.final = { spin: -EARTH.nyc.lon * DEG, tilt: EARTH.nyc.lat * DEG - this.offset };
    this.spinA = this.final.spin;
    this.tiltA = this.final.tilt;
    this.zoom = 1;
    this.intro = null;
    this.print = null;
    this.globeAlpha = 1;
    const a = this.g.info.anchors;
    this.screenCanvas = Object.assign(document.createElement("canvas"), { width: 320, height: 240 });
    this.screenTex = new THREE.CanvasTexture(this.screenCanvas);
    this.screenTex.colorSpace = THREE.SRGBColorSpace;
    const screen = new THREE.Mesh(new THREE.PlaneGeometry(...a.screen.size), new THREE.MeshBasicMaterial({ map: this.screenTex }));
    screen.position.set(...a.screen.pos);
    screen.rotation.x = Math.PI / 2;
    this.g.content.add(screen);
    const tex = new THREE.TextureLoader().load(CONFIG.resume.image);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = renderer.capabilities.getMaxAnisotropy();
    this.paperW = a.paper[0];
    this.paperH = a.paper[1];
    this.slot = V3(a.slot);
    this.sheetGeo = new THREE.PlaneGeometry(this.paperW, this.paperH, 12, 90);
    this.sheetBase = this.sheetGeo.attributes.position.array.slice();
    this.paper = new THREE.Mesh(this.sheetGeo, new THREE.MeshBasicMaterial({ map: tex, side: THREE.DoubleSide }));
    this.paper.frustumCulled = false;
    this.g.content.add(this.paper);
    this.droop = this.buildDroop();
    this.full = 0;
    this.fullTarget = 0;
    this.printedL = 0;
    this.resetPaper();
    this.drawScreen(0, 0);
  }

  buildDroop() {
    const lam = CONFIG.motion.paperStiffness, maxA = 0.93 * Math.PI / 2, step = 0.0001, N = 900;
    const ys = new Float32Array(N + 1), zs = new Float32Array(N + 1);
    let y = 0, z = 0;
    for (let i = 1; i <= N; i++) {
      const sMid = (i - 0.5) * step;
      const th = maxA * (1 - Math.exp(-sMid / lam));
      y += Math.cos(th) * step;
      z += Math.sin(th) * step;
      ys[i] = y;
      zs[i] = z;
    }
    return { ys, zs, step, N };
  }

  droopAt(sv) {
    const d = this.droop;
    if (sv <= 0) return [-sv, 0];
    const end = d.N * d.step;
    if (sv >= end) { const a = 0.93 * Math.PI / 2; return [d.ys[d.N] + (sv - end) * Math.cos(a), d.zs[d.N] + (sv - end) * Math.sin(a)]; }
    const f = sv / d.step;
    const i = Math.floor(f), k = f - i;
    return [lerp(d.ys[i], d.ys[i + 1], k), lerp(d.zs[i], d.zs[i + 1], k)];
  }

  shapeSheet(now) {
    const H = this.paperH, W = this.paperW, S = this.slot;
    const pos = this.sheetGeo.attributes.position, base = this.sheetBase;
    const k = smooth(this.full);
    const goal = k > 0.001 ? this.fullFrame() : null;
    const sway = Math.sin(now / 1000 * 1.1) * 0.0012 + Math.sin(now / 1000 * 2.3) * 0.0004;
    const _p = new THREE.Vector3();
    for (let i = 0; i < pos.count; i++) {
      const x = base[i * 3], yb = base[i * 3 + 1];
      const v = (yb + H / 2) / H;
      const sv = this.printedL - v * H;
      let px, py, pz;
      if (sv <= 0) { px = S.x + x; py = S.y - sv; pz = S.z; }
      else {
        const [dy, dz] = this.droopAt(sv);
        const hang = clamp01(dz / 0.01);
        const cup = (x / (W / 2)) ** 2 * 0.0011 * hang;
        px = S.x + x * (1 - 0.02 * hang);
        py = S.y - dy - cup - sway * hang * (dz / H);
        pz = S.z - dz;
      }
      if (goal) {
        _p.set(x, (v - 0.5) * H, 0).applyQuaternion(goal.quat).add(goal.pos);
        px = lerp(px, _p.x, k);
        py = lerp(py, _p.y, k);
        pz = lerp(pz, _p.z, k);
      }
      pos.setXYZ(i, px, py, pz);
    }
    pos.needsUpdate = true;
  }

  palette() {
    const p = CONFIG.palettes.earth;
    this.fillMat.color.set(p.dark);
    const map = { grid: p.accent_3, ocean: p.accent_4, land: p.accent_2, coast: p.accent_1, marker: p.pale };
    const widths = { grid: 0.8, ocean: 0.9, land: 1, coast: 1.6, marker: 1.4 };
    for (const l of this.lines) {
      l.material.color.set(map[l.userData.colorKey]);
      l.material.linewidth = widths[l.userData.colorKey] * CONFIG.outline.widthPx;
      l.material.resolution.set(vw, vh);
      l.material.opacity = this.globeAlpha;
    }
    this.fillMat.opacity = this.globeAlpha;
    this.fillMat.depthWrite = this.globeAlpha > 0.98;
  }

  resetPaper() {
    this.print = null;
    this.printedL = 0;
    this.full = 0;
    this.fullTarget = 0;
    this.paper.visible = false;
  }

  drawScreen(p, t) {
    drawScreen(this.screenCanvas.getContext("2d"), 320, 240, p, t);
    this.screenTex.needsUpdate = true;
  }

  prepIntro() {
    this.zoom = 0;
    this.spinA = this.final.spin - Math.PI * 2.2;
    this.tiltA = 0.12;
    this.needsIntro = true;
  }

  playIntro() {
    this.needsIntro = false;
    this.intro = { t0: performance.now(), s0: this.spinA, k0: this.tiltA };
  }

  snapFinal() {
    this.intro = null;
    this.needsIntro = false;
    this.spinA = this.final.spin;
    this.tiltA = this.final.tilt;
    this.zoom = 1;
  }

  startPrint() {
    this.resetPaper();
    this.print = { t0: performance.now() + 400, last: 0 };
  }

  local(v) {
    return toWorld(v, this.root);
  }

  locationView(zoom = this.zoom) {
    const R = EARTH.R;
    const H = lerp(2.75 * R, 1.25 * R, zoom);
    const rect = mobileQ.matches ? { cx: 0.5, cy: 0.32, h: 0.7 } : { cx: lerp(0.4, 0.36, zoom), cy: lerp(0.54, 0.57, zoom), h: 1 };
    const py = R * Math.sin(this.offset) * zoom;
    return this.local(planeViewLocal([0, py, R * Math.cos(this.offset * zoom)], H, H * 1.15, rect));
  }

  interior() {
    const { R, z0 } = EARTH;
    const nyc = [0, R * Math.sin(this.offset), R * Math.cos(this.offset)];
    const c = { cx: 0.5, cy: 0.5 };
    return [
      this.locationView(1),
      this.local(planeViewLocal(nyc, 2.2, 2.6, { ...c, h: 1 }, 0.02)),
      this.local(lookViewLocal([0, -0.25, z0 + 2.7], [0, 0.1, z0], [0, 1, 0], 60, c, 0.01)),
      this.local(lookViewLocal([0, -2.3, z0 + 0.95], [0, 0, z0 + 0.45], [0, 0, 1], 54, c, 0.01)),
      this.local(lookViewLocal([0, -0.95, z0 + 0.18], [0, 0, z0 + 0.16], [0, 0, 1], 52, c, 0.004)),
      this.local(lookViewLocal([0, -0.4, z0 + 0.15], [0.01, 0.1, z0 + 0.085], [0, 0, 1], 50, c, 0.003)),
      this.finalView(),
    ];
  }

  finalView() {
    const F = CONFIG.resume.frame;
    const a = this.g.info.anchors;
    const m = mobileQ.matches;
    const f = m ? F.mobile : F.desktop;
    const T = [a.slot[0] + F.target[0], a.slot[1] + F.target[1], a.deskTop + F.target[2]];
    const el = f.elev * DEG, az = f.azim * DEG;
    const eye = [T[0] + f.dist * Math.sin(az), T[1] - f.dist * Math.cos(el) * Math.cos(az), T[2] + f.dist * Math.sin(el)];
    return this.local(lookViewLocal(eye, T, [0, 0, 1], f.fov, { cx: f.cx, cy: f.cy }, 0.002));
  }

  update(dt, now) {
    if (this.intro) {
      const p = clamp01((now - this.intro.t0) / CONFIG.motion.globeSpinMs);
      this.spinA = lerp(this.intro.s0, this.final.spin, easeOut(p));
      this.tiltA = lerp(this.intro.k0, this.final.tilt, ease(clamp01(p * 1.3)));
      this.zoom = ease(clamp01((p - 0.3) / 0.7));
      if (p >= 1) this.intro = null;
    }
    this.spin.rotation.y = this.spinA;
    this.tilt.rotation.x = this.tiltA;
    const dist = camera.position.distanceTo(this.root.position);
    this.globeAlpha = clamp01((dist - EARTH.R * 1.03) / (EARTH.R * 0.28));
    this.tilt.visible = this.globeAlpha > 0.01;
    this.inside = dist < EARTH.R * 1.02;
    this.palette();
    if (this.print) {
      const t = (now - this.print.t0) / 1000;
      const P = CONFIG.motion.printMs / 1000;
      const p = clamp01(t / P);
      if (now - this.print.last > 120) { this.print.last = now; this.drawScreen(t < 0 ? 0.001 : p, now / 1000); }
      this.paper.visible = t > 0;
      this.printedL = (this.paperH + 0.004) * smooth(p);
    }
    this.full += (this.fullTarget - this.full) * damp(4, dt);
    if (this.paper.visible) this.shapeSheet(now);
  }

  fullFrame() {
    const v = this.finalView();
    const fill = mobileQ.matches ? 0.7 : 0.86;
    const D = this.paperH / (fill * (v.t - v.b) * (SG.h / vh));
    const cx = ((v.l + v.r) / 2) * D;
    const cy = ((v.t + v.b) / 2) * D - (mobileQ.matches ? 0 : 0.015 * D);
    const posW = new THREE.Vector3(cx, cy, -D).applyQuaternion(v.quat).add(v.pos);
    this.root.updateMatrixWorld(true);
    const posL = this.g.content.worldToLocal(posW);
    const rootQ = this.root.quaternion.clone().invert();
    return { pos: posL, quat: rootQ.multiply(v.quat) };
  }
}

const isEarth = (id) => !!(id && CONFIG.stations[id] && CONFIG.stations[id].scene === "earth");

const stationParams = (id) => () => {
  const st = CONFIG.stations[id];
  return { ...DEFAULTS, ...(CONFIG.archetypes[st.archetype] || {}), seed: st.seed, ...(st.params || {}) };
};

const home = new Graphic("home", () => generate({ ...DEFAULTS, ...CONFIG.home.graphic }), CONFIG.home.tone, CONFIG.home.states.idle.palette);
graphics.set("home", home);
let earth = null;

function getEarth() {
  if (!earth) {
    earth = new Earth();
    graphics.set("earth", earth.g);
  }
  return earth;
}

function stationPalette(id) {
  const st = CONFIG.stations[id];
  return st._auto || st.palette;
}

function stationGraphic(id) {
  if (isEarth(id)) return getEarth().g;
  if (!graphics.has(id)) {
    const st = CONFIG.stations[id];
    graphics.set(id, new Graphic(id, () => generate(stationParams(id)()), st.tone || "default", stationPalette(id), st._pos.toArray(), st._quat));
  }
  return graphics.get(id);
}

function ensureFolder(top) {
  if (!top || !SPACE[top]) return;
  for (const id of SPACE[top].ids) stationGraphic(id);
}

function variantOf(id) {
  const st = CONFIG.stations[id];
  if (st.layout !== "project") return null;
  if (st.variant) return st.variant;
  const keys = Object.keys(CONFIG.projectVariants);
  const sib = INDEX[id] ? INDEX[id].siblings : [id];
  return keys[Math.max(0, sib.indexOf(id)) % keys.length];
}

function stationFrame(id) {
  const st = CONFIG.stations[id];
  const v = variantOf(id);
  const def = st.frame || (v && CONFIG.projectVariants[v].frame) || { cx: 0.6, cy: 0.5, h: 1 };
  if (mobileQ.matches) return st.frameMobile || { cx: 0.5, cy: 0.27, h: 0.55 };
  return def;
}

function stationSplit(id) {
  const st = CONFIG.stations[id];
  if (st.split !== undefined) return st.split;
  const v = variantOf(id);
  return v ? CONFIG.projectVariants[v].split : 0;
}

const homeView = () => graphicView(home, mobileQ.matches ? CONFIG.home.frameMobile : CONFIG.home.frame);

function viewFor(id) {
  if (!id) return homeView();
  if (id === "location") return getEarth().locationView();
  if (id === "resume") return getEarth().finalView();
  return graphicView(stationGraphic(id), stationFrame(id));
}

const nav = { mode: "home", station: null, hover: null, hoverT: 0, lockState: null, pinState: null, flight: null, busy: false, flightTo: undefined, flightFrom: undefined };

function homeStateKey() {
  if (nav.lockState) return nav.lockState;
  if (nav.pinState) return nav.pinState;
  if (nav.busy) return lastHomeState || "idle";
  if (nav.hover) return nav.hover;
  const open = document.querySelector(".node.top.open");
  return open ? open.dataset.node : "idle";
}

function currentView() {
  return nav.mode === "station" && nav.station ? viewFor(nav.station) : homeView();
}

function homeBack(towardPos, turn = 0.45) {
  const hv = homeView();
  const pos = hv.pos.clone().add(new THREE.Vector3(0, 0, CONFIG.motion.homeBack));
  const quat = towardPos ? hv.quat.clone().slerp(lookAtQuat(pos, towardPos), turn) : hv.quat.clone();
  const w = wideView(pos, quat, CONFIG.motion.homeBackFov);
  const k = towardPos ? turn : 0;
  return { ...w, l: lerp(hv.l, w.l, k), r: lerp(hv.r, w.r, k), t: lerp(hv.t, w.t, k), b: lerp(hv.b, w.b, k) };
}

function siblingPivot(fromId, toId) {
  const top = CONFIG.stations[toId]._top;
  const c = SPACE[top].center;
  const a = viewFor(fromId).pos, b = viewFor(toId).pos;
  const mid = a.clone().add(b).multiplyScalar(0.5);
  const pos = c.clone().lerp(mid, CONFIG.motion.pivotDepth);
  return wideView(pos, lookAtQuat(pos, stationAnchor(toId)));
}

function centerKey(top, lookAtPos) {
  const c = SPACE[top].center;
  return wideView(c, lookAtQuat(c, lookAtPos));
}

function stationAnchor(id) {
  return CONFIG.stations[id]._pos;
}

function keyOf(v, time) {
  const q = (v.quat || IDQ).clone();
  return {
    pos: v.pos.clone(), quat: q, time,
    fwd: new THREE.Vector3(0, 0, -1).applyQuaternion(q), up: new THREE.Vector3(0, 1, 0).applyQuaternion(q),
    l: v.l, r: v.r, t: v.t, b: v.b, near: v.near || 0.05,
  };
}

class Path {
  constructor(start) {
    this.keys = [keyOf(start, 0)];
  }

  get end() {
    return this.keys[this.keys.length - 1];
  }

  to(view, dt, blend = 1) {
    const v = blend < 1 ? { ...view, quat: this.end.quat.clone().slerp(view.quat || IDQ, blend) } : view;
    this.keys.push(keyOf(v, this.end.time + dt));
    return this;
  }

  spread(views, total) {
    const ks = views.map((v) => keyOf(v, 0));
    const weights = [];
    let prev = this.end;
    for (const k of ks) {
      const scale = 100 * Math.sqrt(prev.near * k.near);
      weights.push(prev.pos.distanceTo(k.pos) / scale + prev.fwd.angleTo(k.fwd) * 0.8 + 0.15);
      prev = k;
    }
    const W = weights.reduce((a, b) => a + b, 0) || 1;
    ks.forEach((k, i) => { k.time = this.end.time + (weights[i] / W) * total; this.keys.push(k); });
    return this;
  }

  finish() {
    const out = [this.keys[0]];
    for (const k of this.keys.slice(1)) {
      const p = out[out.length - 1];
      if (k.pos.distanceTo(p.pos) < 1e-5 && k.fwd.angleTo(p.fwd) < 1e-3) { p.time = Math.max(p.time, k.time); continue; }
      out.push(k);
    }
    const res = [out[0]];
    for (let i = 1; i < out.length; i++) {
      const a = res[res.length - 1], b = out[i];
      const steps = Math.ceil(a.fwd.angleTo(b.fwd) / (75 * DEG));
      for (let s = 1; s < steps; s++) {
        const f = s / steps;
        const q = a.quat.clone().slerp(b.quat, f);
        res.push({
          pos: a.pos.clone().lerp(b.pos, f), quat: q, time: lerp(a.time, b.time, f),
          fwd: new THREE.Vector3(0, 0, -1).applyQuaternion(q), up: new THREE.Vector3(0, 1, 0).applyQuaternion(q),
          l: lerp(a.l, b.l, f), r: lerp(a.r, b.r, f), t: lerp(a.t, b.t, f), b: lerp(a.b, b.b, f), near: Math.exp(lerp(Math.log(a.near), Math.log(b.near), f)),
        });
      }
      res.push(b);
    }
    return res;
  }
}

function mirrorKeys(keys) {
  const T = keys[keys.length - 1].time;
  return keys.slice().reverse().map((k) => ({ ...k, time: T - k.time }));
}

function joinKeys(a, b) {
  const T = a[a.length - 1].time;
  return [...a, ...b.slice(1).map((k) => ({ ...k, time: k.time + T }))];
}

function pathKeys(fromId, toId, start = currentView()) {
  if (toId === "resume" && fromId !== "location") return joinKeys(pathKeys(fromId, "location", start), pathKeys("location", "resume", viewFor("location")));
  if (fromId === "resume" && toId === "location") return mirrorKeys(pathKeys("location", "resume", viewFor("location")));
  if (fromId === "resume") return joinKeys(pathKeys("resume", "location", start), pathKeys("location", toId, viewFor("location")));
  if (fromId && !toId) return mirrorKeys(pathKeys(null, fromId, homeView()));
  const M = CONFIG.motion;
  const S = (ms) => ms / 1000;
  const p = new Path(start);
  const F = fromId ? CONFIG.stations[fromId]._top : null;
  const G = toId ? CONFIG.stations[toId]._top : null;
  if (fromId === "resume") { p.spread(getEarth().interior().reverse().slice(1), S(M.diveInMs)); }
  const sameScene = fromId && toId && isEarth(fromId) && isEarth(toId);
  if (!sameScene) {
    if (!fromId) {
      const c = SPACE[G].center;
      p.to(homeBack(c), S(M.hubMs) * 0.32);
      p.to(centerKey(G, stationAnchor(toId)), S(M.hubMs) * 0.68, 0.85);
    } else if (!toId) {
      p.to(centerKey(F, stationAnchor(fromId)), S(M.enterMs), 1);
      p.to(homeBack(SPACE[F].center), S(M.hubMs) * 0.68, 1);
    } else if (F === G) {
      p.to(siblingPivot(fromId, toId), S(M.fileMs) / 2, 0.5);
    } else {
      p.to(centerKey(F, SPACE[G].center), S(M.enterMs), 0.45);
      const mid = SPACE[F].center.clone().add(SPACE[G].center).multiplyScalar(0.5).add(new THREE.Vector3(0, 0, M.homeBack + 24));
      p.to(wideView(mid, lookAtQuat(mid, SPACE[G].center)), S(M.crossMs) / 2, 0.9);
      p.to(centerKey(G, stationAnchor(toId)), S(M.crossMs) / 2, 0.85);
    }
  }
  const legIn = !fromId ? S(M.enterMs) : !toId ? S(M.hubMs) * 0.32 : F === G && !sameScene ? S(M.fileMs) / 2 : S(M.enterMs);
  if (toId === "resume") {
    const inner = getEarth().interior();
    if (fromId !== "location") p.to(inner[0], legIn);
    p.spread(inner.slice(1), S(M.diveInMs));
  } else p.to(viewFor(toId), legIn);
  return p.finish();
}

const CH = (k) => [k.pos.x, k.pos.y, k.pos.z, k.fwd.x, k.fwd.y, k.fwd.z, k.up.x, k.up.y, k.up.z, k.l, k.r, k.t, k.b, Math.log(k.near)];

function splineCoeffs(x, y) {
  const n = x.length;
  const y2 = new Array(n).fill(0), u = new Array(n).fill(0);
  y2[0] = -0.5;
  u[0] = (3 / (x[1] - x[0])) * ((y[1] - y[0]) / (x[1] - x[0]));
  for (let i = 1; i < n - 1; i++) {
    const sig = (x[i] - x[i - 1]) / (x[i + 1] - x[i - 1]);
    const p = sig * y2[i - 1] + 2;
    y2[i] = (sig - 1) / p;
    const d = (y[i + 1] - y[i]) / (x[i + 1] - x[i]) - (y[i] - y[i - 1]) / (x[i] - x[i - 1]);
    u[i] = ((6 * d) / (x[i + 1] - x[i - 1]) - sig * u[i - 1]) / p;
  }
  const un = (3 / (x[n - 1] - x[n - 2])) * (0 - (y[n - 1] - y[n - 2]) / (x[n - 1] - x[n - 2]));
  y2[n - 1] = (un - 0.5 * u[n - 2]) / (0.5 * y2[n - 2] + 1);
  for (let k = n - 2; k >= 0; k--) y2[k] = y2[k] * y2[k + 1] + u[k];
  return y2;
}

function hermiteSetup(keys) {
  const T = keys.map((k) => k.time);
  const V = keys.map(CH);
  const n = keys.length;
  const C = V[0].length;
  const spl = (c) => c >= 3 && c < 9 && !CONFIG.motion.monoTurns;
  const S2 = [];
  for (let c = 0; c < C; c++) S2.push(spl(c) ? splineCoeffs(T, V.map((v) => v[c])) : null);
  const M = V.map((v, i) => v.map((x, c) => {
    if (i === 0 || i === n - 1 || spl(c)) return 0;
    const t0 = T[i - 1], t1 = T[i], t2 = T[i + 1];
    const d0 = (x - V[i - 1][c]) / Math.max(1e-6, t1 - t0);
    const d1 = (V[i + 1][c] - x) / Math.max(1e-6, t2 - t1);
    if (d0 * d1 <= 0) return 0;
    const m = (d0 * (t2 - t1) + d1 * (t1 - t0)) / Math.max(1e-6, t2 - t0);
    const lim = 3 * Math.min(Math.abs(d0), Math.abs(d1));
    return Math.sign(m) * Math.min(Math.abs(m), lim);
  }));
  return { T, V, M, S2, n, C, spl };
}

function hermiteAt(h, t) {
  const { T, V, M, S2, n, C, spl } = h;
  let i = 0;
  while (i < n - 2 && t > T[i + 1]) i++;
  const dt = Math.max(1e-6, T[i + 1] - T[i]);
  const s = clamp01((t - T[i]) / dt);
  const s2 = s * s, s3 = s2 * s;
  const h00 = 2 * s3 - 3 * s2 + 1, h10 = s3 - 2 * s2 + s, h01 = -2 * s3 + 3 * s2, h11 = s3 - s2;
  const a = 1 - s, b = s;
  const out = new Array(C);
  for (let c = 0; c < C; c++) {
    if (spl(c)) out[c] = a * V[i][c] + b * V[i + 1][c] + ((a * a * a - a) * S2[c][i] + (b * b * b - b) * S2[c][i + 1]) * (dt * dt) / 6;
    else out[c] = h00 * V[i][c] + h10 * dt * M[i][c] + h01 * V[i + 1][c] + h11 * dt * M[i + 1][c];
  }
  return out;
}

const _m4 = new THREE.Matrix4();
const _o = new THREE.Vector3();

function profile(x) {
  const a = clamp(CONFIG.motion.ramp, 0.05, 0.5);
  const half = (y) => (y - (a / Math.PI) * Math.sin((Math.PI * y) / a)) / 2;
  let s;
  if (x <= a) s = half(x);
  else if (x >= 1 - a) s = 1 - a - half(1 - x);
  else s = a / 2 + (x - a);
  return s / (1 - a);
}

function flightTable(h) {
  const T = h.T[h.n - 1];
  const N = 720;
  const dp = new Float64Array(N + 1), da = new Float64Array(N + 1);
  let prev = hermiteAt(h, 0), P = 0, A = 0;
  for (let i = 1; i <= N; i++) {
    const v = hermiteAt(h, (T * i) / N);
    const near = Math.exp((v[13] + prev[13]) / 2);
    dp[i] = Math.hypot(v[0] - prev[0], v[1] - prev[1], v[2] - prev[2]) / near;
    const f1 = Math.hypot(v[3], v[4], v[5]), f0 = Math.hypot(prev[3], prev[4], prev[5]);
    da[i] = Math.acos(clamp((v[3] * prev[3] + v[4] * prev[4] + v[5] * prev[5]) / (f1 * f0), -1, 1));
    P += dp[i];
    A += da[i];
    prev = v;
  }
  const blur = (arr) => {
    const r = Math.round(N * CONFIG.motion.paceBlur), out = new Float64Array(arr.length);
    for (let pass = 0; pass < 2; pass++) {
      const src = pass ? out.slice() : arr;
      for (let i = 1; i <= N; i++) {
        let acc = 0, c = 0;
        for (let j = Math.max(1, i - r); j <= Math.min(N, i + r); j++) { acc += src[j]; c++; }
        out[i] = acc / c;
      }
    }
    return out;
  };
  const sp = blur(dp), sa = blur(da);
  for (let i = 1; i <= N; i++) { dp[i] = sp[i]; da[i] = sa[i]; }
  const wm = A < 1e-4 ? 1 : P < 1e-6 ? 0 : CONFIG.motion.moveWeight;
  const us = new Float64Array(N + 1);
  for (let i = 1; i <= N; i++) us[i] = us[i - 1] + (P > 1e-6 ? (wm * dp[i]) / P : 0) + (A > 1e-4 ? ((1 - wm) * da[i]) / A : 0);
  const end = us[N] || 1;
  for (let i = 0; i <= N; i++) us[i] /= end;
  return { us, N, T };
}

function tauAt(tab, u) {
  const { us, N, T } = tab;
  let lo = 0, hi = N;
  while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (us[mid] < u) lo = mid; else hi = mid; }
  const span = us[hi] - us[lo];
  const f = span > 1e-12 ? (u - us[lo]) / span : 0;
  return (T * (lo + f)) / N;
}

function sampleFlight(h, tab, x) {
  const u = profile(clamp01(x));
  return { u, v: hermiteAt(h, tauAt(tab, u)) };
}

function retime(keys) {
  const n = keys.length;
  if (n < 3) return keys;
  const T = keys[n - 1].time;
  const dp = [0], da = [0];
  let P = 0, A = 0;
  for (let i = 1; i < n; i++) {
    const a = keys[i - 1], b = keys[i];
    dp[i] = a.pos.distanceTo(b.pos) / Math.sqrt(a.near * b.near);
    da[i] = a.fwd.angleTo(b.fwd) + 0.5 * a.up.angleTo(b.up);
    P += dp[i];
    A += da[i];
  }
  const wm = A < 1e-4 ? 1 : P < 1e-6 ? 0 : CONFIG.motion.moveWeight;
  const t = [0];
  for (let i = 1; i < n; i++) {
    const w = (P > 1e-6 ? (wm * dp[i]) / P : 0) + (A > 1e-4 ? ((1 - wm) * da[i]) / A : 0);
    t[i] = t[i - 1] + Math.pow(Math.max(w, 1e-6), CONFIG.motion.knotPower);
  }
  return keys.map((k, i) => ({ ...k, time: (t[i] / t[n - 1]) * T }));
}

function prepFlight(keys) {
  const h = hermiteSetup(retime(keys));
  return { h, tab: flightTable(h) };
}

function flyPath(keys) {
  return new Promise((resolve) => {
    if (keys.length < 2) { resolve(); return; }
    const total = keys[keys.length - 1].time;
    const { h, tab } = prepFlight(keys);
    sound.flightStart();
    nav.flight = { h, tab, total: reduced ? 0 : total, t0: performance.now(), done: resolve, u: 0 };
  });
}

function stepFlight(now) {
  const f = nav.flight;
  const x = f.total ? clamp01((now - f.t0) / 1000 / f.total) : 1;
  const { u, v } = sampleFlight(f.h, f.tab, x);
  const du = (profile(Math.min(1, x + 0.004)) - profile(Math.max(0, x - 0.004))) / 0.008;
  f.u = u;
  const fwd = new THREE.Vector3(v[3], v[4], v[5]).normalize();
  const up = new THREE.Vector3(v[6], v[7], v[8]).normalize();
  const turn = f.prevFwd ? new THREE.Vector3().crossVectors(f.prevFwd, fwd).dot(up) * 60 : 0;
  f.prevFwd = fwd.clone();
  sound.motion(du * (1 - clamp(CONFIG.motion.ramp, 0.05, 0.5)), -turn);
  _m4.lookAt(_o, fwd, up);
  const quat = new THREE.Quaternion().setFromRotationMatrix(_m4);
  applyView({ pos: new THREE.Vector3(v[0], v[1], v[2]), quat, l: v[9], r: v[10], t: v[11], b: v[12], near: Math.exp(v[13]) });
  if (x >= 1) { nav.flight = null; sound.flightEnd(); f.done(); }
}

const css = { field: [0, 0, 0], paper: [0, 0, 0], glow: [0, 0, 0], text: [0, 0, 0], fieldX: 46.3, notch: 1, init: false };

function cssFor(sid) {
  if (sid) {
    const pal = CONFIG.palettes[stationPalette(sid)];
    return { field: hexRGB(pal.field), paper: hexRGB(pal.paper), glow: hexRGB(pal.glow), text: hexRGB(pal.text || pal.glow), fieldX: mobileQ.matches ? 0 : stationSplit(sid) * 100, notch: 0 };
  }
  const state = CONFIG.home.states[homeStateKey()] || CONFIG.home.states.idle;
  const pal = CONFIG.palettes[CONFIG.home.tintField ? state.palette : CONFIG.home.states.idle.palette];
  const g = CONFIG.palettes[state.palette];
  return { field: hexRGB(pal.field), paper: hexRGB(pal.paper), glow: hexRGB(g.glow), text: hexRGB(g.text || g.glow), fieldX: mobileQ.matches ? 0 : 46.3, notch: mobileQ.matches ? 0 : 1 };
}

function cssTargets() {
  if (!nav.flight) return cssFor(nav.mode === "station" ? nav.station : null);
  const a = cssFor(nav.flightFrom || null), b = cssFor(nav.flightTo || null);
  const u = nav.flight.u || 0;
  const w = smooth(clamp01((u - 0.12) / 0.76));
  const wn = b.notch > a.notch ? smooth(clamp01((u - 0.72) / 0.28)) : smooth(clamp01(u / 0.22));
  const mix = (x, y, k) => x.map((c, i) => lerp(c, y[i], k));
  return { field: mix(a.field, b.field, w), paper: mix(a.paper, b.paper, w), glow: mix(a.glow, b.glow, w), text: mix(a.text, b.text, w), fieldX: lerp(a.fieldX, b.fieldX, w), notch: lerp(a.notch, b.notch, wn) };
}

function updateCSS(dt) {
  const t = cssTargets();
  const first = !css.init;
  css.init = true;
  const fl = !!nav.flight;
  const k = first ? 1 : damp(fl ? 12 : CONFIG.motion.paletteEase, dt);
  for (const key of ["field", "paper", "glow", "text"]) for (let i = 0; i < 3; i++) css[key][i] += (t[key][i] - css[key][i]) * k;
  css.fieldX += (t.fieldX - css.fieldX) * (first ? 1 : damp(fl ? 12 : 4.5, dt));
  css.notch += (t.notch - css.notch) * (first ? 1 : damp(fl ? 12 : 6, dt));
  const s = document.documentElement.style;
  s.setProperty("--field", rgbHex(css.field));
  const fieldLum = lum(css.field);
  document.body.classList.toggle("dark-field", fieldLum < 0.03);
  s.setProperty("--paper", rgbHex(css.paper));
  s.setProperty("--glow", rgbHex(css.glow));
  s.setProperty("--text", rgbHex(css.text));
  s.setProperty("--on-field", lum(css.field) > 0.42 ? "#0C1222" : "#FFFFFF");
  if (!mobileQ.matches) {
    s.setProperty("--field-x", css.fieldX.toFixed(2) + "%");
    s.setProperty("--field-l", `calc(${css.fieldX.toFixed(2)}% - ${(SG.x * Math.max(0, 1 - css.fieldX / 3)).toFixed(1)}px)`);
  }
  else s.removeProperty("--field-x");
  s.setProperty("--notch-o", css.notch.toFixed(3));
  s.setProperty("--arm", CONFIG.fx.armMs + "ms");
  s.setProperty("--blink", CONFIG.fx.blinkMs + "ms");
  s.setProperty("--rules-out", CONFIG.fx.rulesOutMs + "ms");
  s.setProperty("--collapse", CONFIG.fx.collapseMs + "ms");
}

function scramble(el, text, delay = 0, ms = 520) {
  if (!el) return;
  if (!CONFIG.fx.scramble || reduced) { el.textContent = text; return; }
  const glyphs = "▮▯/\\<>_-=+*#01";
  el.textContent = text.replace(/\S/g, "▯");
  setTimeout(() => {
    const start = performance.now();
    const step = (now) => {
      const p = Math.min(1, (now - start) / ms);
      const n = Math.floor(p * text.length);
      let s = text.slice(0, n);
      for (let i = n; i < text.length; i++) s += text[i] === " " ? " " : glyphs[(Math.random() * glyphs.length) | 0];
      el.textContent = s;
      if (p < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }, delay);
}

function press(el, ev) {
  sound.click(clickKind(el), panOf(el));
  el.classList.add("pressed");
  setTimeout(() => el.classList.remove("pressed"), 150);
  if (ev && ev.clientX) {
    const r = el.getBoundingClientRect();
    const s = document.createElement("span");
    s.className = "ripple";
    s.style.left = ev.clientX - r.left + "px";
    s.style.top = ev.clientY - r.top + "px";
    el.appendChild(s);
    setTimeout(() => s.remove(), 600);
  }
}

const INDEX = {};
const NODES = {};
const DEV = !CONFIG.site.public || new URLSearchParams(location.search).has("dev");
const sound = new Sound(CONFIG.audio);
const unlockSound = () => { sound.unlock(); setTimeout(sndUI, 250); };
addEventListener("pointerdown", unlockSound, { capture: true });
addEventListener("keydown", unlockSound, { capture: true });
document.addEventListener("visibilitychange", () => sound.visibility(document.hidden));

function audioScene() {
  const sid = nav.flight ? nav.flightTo : nav.mode === "station" ? nav.station : null;
  if (sid) {
    const st = CONFIG.stations[sid];
    return st.audio || (sid === "location" ? "earth" : sid === "resume" ? "office" : st._top);
  }
  return homeStateKey();
}

function hoverIndex(el) {
  const code = el.querySelector(".code");
  if (code) return code.textContent.split(".").reduce((a, n) => a + (parseInt(n, 10) || 0), 0);
  return el.parentElement ? [...el.parentElement.children].indexOf(el) : 0;
}

function panOf(el) {
  const r = el.getBoundingClientRect();
  return (((r.left + r.width / 2) / innerWidth) * 2 - 1) * 0.7;
}

document.addEventListener("pointerover", (e) => {
  const el = e.target.closest("button, a, .dl-item");
  if (!el || (e.relatedTarget && el.contains(e.relatedTarget)) || nav.busy) return;
  sound.hover(hoverIndex(el), panOf(el));
});

function clickKind(el) {
  if (el.matches(".st-back")) return "back";
  if (el.closest("[data-station]") || el.dataset.go || el.matches(".st-prev, .st-next")) return "go";
  const node = el.closest(".node");
  if (node && el.parentElement === node) return node.classList.contains("open") ? "close" : "open";
  return "default";
}

const sndBtn = document.getElementById("snd-btn");

function sndUI() {
  sndBtn.setAttribute("aria-pressed", String(!sound.muted));
  sndBtn.querySelector("b").textContent = sound.muted ? "Off" : "On";
  sndBtn.classList.toggle("live", sound.live);
}

sndBtn.addEventListener("click", (ev) => {
  sound.setMuted(!sound.muted);
  press(sndBtn, ev);
  setTimeout(sndUI, 60);
});
sndUI();

const rulesEl = $("#rules");
const RULES = { v: [], h: [], reg: [] };

function buildRules() {
  const mk = (cls) => { const el = document.createElement("i"); el.className = cls; rulesEl.appendChild(el); return el; };
  for (let i = 0; i < 4; i++) RULES.v.push(mk("rule v"));
  for (let i = 0; i < 3; i++) RULES.h.push(mk("rule h"));
  for (let i = 0; i < 4; i++) {
    const s = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    s.setAttribute("class", "reg");
    s.innerHTML = `<use href="#i-cross"/>`;
    rulesEl.appendChild(s);
    RULES.reg.push(s);
  }
}

function ruleSet(id) {
  const R = CONFIG.rules;
  if (mobileQ.matches) return id === "resume" ? R.resume : id ? R.mobileStation : R.mobileHome;
  if (!id) return R.home;
  const st = CONFIG.stations[id];
  return st.rules || R[variantOf(id)] || R[st.layout] || R.station;
}

function rulesOut() {
  for (const el of [...RULES.v, ...RULES.h]) { el.style.transition = `opacity ${CONFIG.fx.rulesOutMs}ms ease-out`; el.classList.remove("on"); }
  for (const el of RULES.reg) el.classList.remove("on");
}

let lastRuleAnim = "";

function pickRuleAnim() {
  const list = CONFIG.fx.rulesAnims.filter((n) => n !== lastRuleAnim);
  lastRuleAnim = list[Math.floor(Math.random() * list.length)] || "cross";
  return lastRuleAnim;
}

function rulesIn(id, instant = false) {
  const set = ruleSet(id);
  const ms = instant || reduced ? 0 : CONFIG.fx.rulesInMs;
  const anim = ms ? pickRuleAnim() : "none";
  if (ms) sound.scan();
  const stag = CONFIG.fx.staggerMs * (anim === "sweep" ? 1.1 : 0.7);
  const ease = "cubic-bezier(.16,.84,.24,1)";
  const place = (els, list, axis) => els.forEach((el, i) => {
    const pos = list[i];
    el.style.transition = "none";
    el.style.animation = "";
    el.style.transformOrigin = "";
    el.classList.remove("on");
    if (pos === undefined) { el.hidden = true; return; }
    el.hidden = false;
    if (axis === "x") { el.style.left = pos; el.style.top = ""; } else { el.style.top = pos; el.style.left = ""; }
    const px = axis === "x" ? el.offsetLeft : el.offsetTop;
    const span = axis === "x" ? SG.w : SG.h;
    const T = axis === "x" ? "translateX" : "translateY";
    el.dataset.px = px;
    if (anim === "cross") {
      let d = span - 2 * px;
      if (Math.abs(d) < span * 0.2) d = (i % 2 ? -1 : 1) * span * 0.35;
      el.style.transform = `${T}(${d}px)`;
    } else if (anim === "converge") el.style.transform = `${T}(${span / 2 - px}px)`;
    else if (anim === "sweep") el.style.transform = `${T}(${-px - 12}px)`;
    else if (anim === "draw") {
      el.style.transformOrigin = axis === "x" ? (i % 2 ? "50% 100%" : "50% 0") : (i % 2 ? "100% 50%" : "0 50%");
      el.style.transform = axis === "x" ? "scaleY(0)" : "scaleX(0)";
    } else el.style.transform = "none";
  });
  place(RULES.v, set.v, "x");
  place(RULES.h, set.h, "y");
  void rulesEl.offsetWidth;
  let n = 0;
  for (const el of [...RULES.v, ...RULES.h]) {
    if (el.hidden) continue;
    const delay = ms ? n++ * stag : 0;
    if (anim === "blink") {
      el.style.transition = "none";
      el.style.animation = `rblink ${ms * 0.55}ms linear ${delay * 1.6}ms both`;
    } else el.style.transition = ms ? `transform ${ms}ms ${ease} ${delay}ms, opacity ${ms * 0.45}ms ease-out ${delay}ms` : "none";
    el.style.transform = "none";
    el.classList.add("on");
  }
  const y = set.h.length && set.reg ? +RULES.h[0].dataset.px : null;
  RULES.reg.forEach((r, i) => {
    r.classList.remove("on");
    if (y === null || i >= set.v.length) { r.style.display = "none"; return; }
    r.style.display = "";
    r.style.left = RULES.v[i].dataset.px + "px";
    r.style.top = y + "px";
    r.style.setProperty("--reg-delay", (ms ? ms * 0.7 + i * stag : 0) + "ms");
    r.classList.add("on");
  });
}

function rulesRefit() {
  rulesIn(nav.mode === "station" ? nav.station : null, true);
}

const measureCtx = document.createElement("canvas").getContext("2d");

function fitTitle(el, text) {
  if (!el || !el.isConnected) return;
  el.style.fontSize = "";
  const cs = getComputedStyle(el);
  const size = parseFloat(cs.fontSize);
  const avail = el.clientWidth - 2;
  if (!avail || !size) return;
  measureCtx.font = `${cs.fontWeight} ${size}px ${cs.fontFamily}`;
  const track = parseFloat(cs.letterSpacing) || 0;
  const words = (text || el.textContent).toUpperCase().split(/\s+/).filter(Boolean);
  const widest = Math.max(0, ...words.map((w) => measureCtx.measureText(w).width + track * w.length));
  if (widest > avail) el.style.fontSize = Math.floor(size * (avail / widest) * 0.98) + "px";
}

function fitLabels() {
  const groups = new Map();
  document.querySelectorAll(".tree .row .label").forEach((el) => {
    el.style.fontSize = "";
    const key = el.closest(".kids") || el.closest(".tree");
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(el);
  });
  for (const els of groups.values()) {
    let k = 1;
    for (const el of els) if (el.clientWidth && el.scrollWidth > el.clientWidth) k = Math.min(k, el.clientWidth / el.scrollWidth);
    if (k >= 1) continue;
    for (const el of els) {
      const size = parseFloat(getComputedStyle(el).fontSize);
      el.style.fontSize = Math.max(12, Math.floor(size * k * 10) / 10) + "px";
    }
  }
}

function fitTitles() {
  if (nav.mode !== "station" || !nav.station) return;
  const st = CONFIG.stations[nav.station];
  const ready = !document.fonts || document.fonts.check(CONFIG.site.fonts[0]);
  stationEl.querySelectorAll(".st-title").forEach((el) => {
    fitTitle(el, el.classList.contains("cv-name") ? el.textContent : st.title);
    el.style.visibility = ready ? "" : "hidden";
  });
  if (!ready) document.fonts.load(CONFIG.site.fonts[0]).then(fitTitles, () => stationEl.querySelectorAll(".st-title").forEach((el) => { el.style.visibility = ""; }));
}

const mastEl = $("#mast");
const homeEl = $("#home");
const stationEl = $("#station");

function slug(s) {
  return s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
}

const ELBOW = `<span class="elbow" aria-hidden="true"><i class="v"></i><i class="h"></i><svg class="tip"><use href="#i-tip"/></svg></span>`;

function folderEl(f, code, path, top, depth, parentId) {
  const id = f.id || `${parentId}-${slug(f.label)}`;
  const el = document.createElement(depth ? "li" : "div");
  el.className = depth ? "node kid" : "node top";
  el.dataset.node = id;
  if (!depth) {
    const pal = CONFIG.palettes[f.theme];
    el.style.setProperty("--accent", pal.text || pal.glow);
    el.style.setProperty("--glow", pal.glow);
  }
  const here = [...path, f.label.toUpperCase()];
  el.innerHTML = `${depth ? ELBOW : ""}<button type="button" class="row" aria-expanded="false"><span class="plate"></span><span class="face"></span><svg class="ico" aria-hidden="true"><use href="#i-${f.icon || "folder"}"/></svg><span class="code">${esc(code)}</span><span class="label">${esc(f.label)}</span><svg class="caret" aria-hidden="true"><use href="#i-caret"/></svg></button><div class="kids-wrap"><ul class="kids"></ul></div>`;
  const ul = $(".kids", el);
  const files = f.children.filter((c) => typeof c === "string");
  f.children.forEach((c, j) => {
    const childCode = `${code}.${j + 1}`;
    const li = typeof c === "string" ? fileEl(c, childCode, here, top, id, files) : folderEl(c, childCode, here, top, depth + 1, id);
    li.style.setProperty("--i", j);
    ul.appendChild(li);
  });
  el.style.setProperty("--expand", `${f.children.length * CONFIG.fx.armMs + CONFIG.fx.armMs * 1.8}ms`);
  const row = $(".row", el);
  row.addEventListener("click", (ev) => { press(row, ev); toggleNode(id); });
  row.addEventListener("pointerenter", () => setHover(top));
  row.addEventListener("pointerleave", () => clearHover(top));
  row.addEventListener("focus", () => setHover(top));
  row.addEventListener("blur", () => clearHover(top));
  NODES[id] = { el, parentId, top };
  return el;
}

function fileEl(sid, code, path, top, parentId, siblings) {
  const st = CONFIG.stations[sid];
  const ft = CONFIG.fileTypes[st.type] || { icon: "i-proj", label: st.type };
  const li = document.createElement("li");
  li.className = "kid";
  li.dataset.station = sid;
  li.innerHTML = `${ELBOW}<button type="button" class="row"><span class="plate"></span><span class="face"></span><svg class="ico" aria-hidden="true"><use href="#${ft.icon}"/></svg><span class="code">${esc(code)}</span><span class="label">${esc(st.file)}</span><span class="ftype">${esc(ft.label)}</span></button>`;
  const row = $(".row", li);
  row.setAttribute("aria-label", `${st.file}, ${ft.label}`);
  row.addEventListener("click", (ev) => { press(row, ev); setTimeout(() => go(sid), 120); });
  row.addEventListener("pointerenter", () => setHover(top));
  row.addEventListener("pointerleave", () => clearHover(top));
  INDEX[sid] = { code, path: [...path, st.file].join("\\"), top, parentId, siblings };
  return li;
}

function buildTree() {
  const navEl = $(".tree");
  navEl.innerHTML = "";
  CONFIG.tree.forEach((f, i) => navEl.appendChild(folderEl(f, pad2(i + 1), [CONFIG.site.drive], f.id, 0, null)));
  const [first, ...rest] = CONFIG.site.name.split(" ");
  $(".name", mastEl).innerHTML = `<span>${esc(first)}</span> <span>${esc(rest.join(" "))}</span>`;
  const [r1, ...r2] = CONFIG.site.role.split(" ");
  $(".role", mastEl).innerHTML = `<span>${esc(r1)}</span> <span>${esc(r2.join(" "))}</span>`;
}

function openNode(id) {
  const n = NODES[id];
  if (!n || n.el.classList.contains("open")) return;
  n.el.classList.remove("closing");
  n.el.classList.add("open");
  sound.expand($(".kids", n.el)?.children.length || 0, CONFIG.fx.armMs);
  $(".row", n.el).setAttribute("aria-expanded", "true");
}

function closeNode(id) {
  const n = NODES[id];
  if (!n || !n.el.classList.contains("open")) return Promise.resolve();
  n.el.classList.add("closing");
  $(".row", n.el).setAttribute("aria-expanded", "false");
  return wait(190).then(() => { n.el.classList.remove("open", "closing"); });
}

function toggleNode(id) {
  const n = NODES[id];
  if (n.el.classList.contains("open")) {
    closeNode(id);
    if (!n.parentId) setHash("");
  } else {
    openNode(id);
    if (!n.parentId) setHash(id);
  }
}

async function collapseAll() {
  const open = [...document.querySelectorAll(".node.open")].reverse();
  if (!open.length) return;
  const step = Math.max(20, CONFIG.fx.collapseMs / (open.length + 1) / 2);
  for (const el of open) { closeNode(el.dataset.node); await wait(step); }
  await wait(CONFIG.fx.collapseMs);
}

async function expandChain(sid) {
  const chain = [];
  let p = INDEX[sid] && INDEX[sid].parentId;
  while (p) { chain.unshift(p); p = NODES[p].parentId; }
  for (const id of chain) { openNode(id); await wait(CONFIG.fx.armMs * 2); }
}

function setHover(id) {
  if (nav.busy) return;
  clearTimeout(nav.hoverT);
  if (nav.hover && nav.hover !== id) {
    nav.hoverT = setTimeout(() => { if (!nav.busy) nav.hover = id; }, CONFIG.home.switchMs);
    return;
  }
  nav.hover = id;
}

function clearHover(id) {
  if (nav.busy) return;
  clearTimeout(nav.hoverT);
  nav.hoverT = setTimeout(() => { if (nav.hover === id && !nav.busy) nav.hover = null; }, CONFIG.home.returnToIdleMs);
}

function releaseHover() {
  clearTimeout(nav.hoverT);
  nav.hover = null;
}

function blink(els, dir) {
  if (dir === "out") sound.blinkOut();
  else sound.blinkIn();
  return new Promise((resolve) => {
    for (const el of els) {
      el.classList.remove("ui-in", "ui-out", "ui-gone");
      if (dir === "in") el.hidden = false;
      void el.offsetWidth;
      el.classList.add(dir === "out" ? "ui-out" : "ui-in");
    }
    const ms = reduced ? 1 : dir === "out" ? CONFIG.fx.blinkMs : CONFIG.fx.blinkMs * 1.6;
    setTimeout(() => {
      for (const el of els) {
        el.classList.remove("ui-out", "ui-in");
        if (dir === "out") el.classList.add("ui-gone");
      }
      resolve();
    }, ms);
  });
}

function setHash(h) {
  const cur = decodeURIComponent(location.hash.slice(1));
  if (cur === (h || "")) return;
  nav.ownHash = h || "";
  if (h) location.hash = h;
  else history.replaceState(null, "", location.pathname + location.search);
}

async function go(toId, opts = {}) {
  if (nav.busy) return;
  const fromId = nav.mode === "station" ? nav.station : null;
  if (toId === fromId) return;
  if (lightboxOpen()) closeLightbox();
  nav.busy = true;
  document.body.classList.add("busy");
  releaseHover();
  nav.pinState = toId ? CONFIG.stations[toId]._top : CONFIG.stations[fromId]._top;
  rulesOut();
  setHash(toId || (fromId && INDEX[fromId] ? INDEX[fromId].top : ""));
  if (toId) ensureFolder(CONFIG.stations[toId]._top);
  if (toId === "resume" || (fromId === "resume" && toId === "location")) getEarth().snapFinal();
  else if (toId === "location") getEarth().prepIntro();
  if (opts.instant || reduced) {
    if (toId === "location") getEarth().snapFinal();
    nav.mode = toId ? "station" : "home";
    nav.station = toId;
    if (toId) {
      mastEl.classList.add("ui-gone");
      homeEl.classList.add("ui-gone");
      renderStation(toId);
      arrive(toId);
    } else {
      stationEl.hidden = true;
      mastEl.classList.remove("ui-gone");
      homeEl.classList.remove("ui-gone");
    }
    rulesIn(toId, true);
    unlock();
    tuneRefresh();
    return;
  }
  if (!fromId) {
    await collapseAll();
    await blink([mastEl, homeEl], "out");
  } else {
    await blink([stationEl], "out");
    stationEl.hidden = true;
    clearInterval(clockTimer);
    if (fromId === "resume" && toId !== "resume") getEarth().resetPaper();
  }
  nav.flightTo = toId;
  nav.flightFrom = fromId;
  await flyPath(pathKeys(fromId, toId));
  nav.mode = toId ? "station" : "home";
  nav.station = toId;
  nav.flightTo = undefined;
  nav.flightFrom = undefined;
  rulesIn(toId);
  if (toId) {
    renderStation(toId);
    arrive(toId);
    $(".st-back", stationEl)?.focus({ preventScroll: true });
  } else {
    delete document.body.dataset.layout;
    if (fromId) expandChain(fromId);
    await blink([mastEl, homeEl], "in");
  }
  unlock();
  tuneRefresh();
}

function unlock() {
  nav.busy = false;
  document.body.classList.remove("busy");
  nav.hover = hoveredTop();
  nav.pinState = null;
}

function hoveredTop() {
  const row = document.querySelector(".tree .row:hover");
  if (!row) return null;
  const file = row.closest("[data-station]");
  if (file) return INDEX[file.dataset.station].top;
  const node = row.closest("[data-node]");
  return node ? NODES[node.dataset.node].top : null;
}

function arrive(id) {
  if (id === "location" && earth && earth.needsIntro) earth.playIntro();
  if (id === "resume") { getEarth().startPrint(); sound.print(CONFIG.motion.printMs); }
}

function route() {
  const h = decodeURIComponent(location.hash.slice(1));
  if (nav.ownHash === h) { nav.ownHash = null; return; }
  nav.ownHash = null;
  if (nav.busy) return;
  if (CONFIG.stations[h]) { go(h); return; }
  if (nav.mode === "station") { go(null); return; }
  if (NODES[h]) { if (!NODES[h].el.classList.contains("open")) openNode(h); }
  else document.querySelectorAll(".node.top.open").forEach((el) => closeNode(el.dataset.node));
}

let clockTimer = 0;

function stationVars(id) {
  const pal = CONFIG.palettes[stationPalette(id)];
  stationEl.style.setProperty("--glow", pal.glow);
  stationEl.style.setProperty("--text", pal.text || pal.glow);
  for (const k of ["accent_1", "accent_2", "accent_3", "accent_4", "dark", "pale"]) stationEl.style.setProperty("--" + k.replace("_", ""), pal[k]);
  const P = CONFIG.blog.panels;
  stationEl.style.setProperty("--post-title", P.title.bg);
  stationEl.style.setProperty("--post-title-fg", P.title.fg);
  stationEl.style.setProperty("--post-stats", P.stats.bg);
  stationEl.style.setProperty("--post-stats-fg", P.stats.fg);
}

function head(st, i0 = 0, titleTag = true) {
  const ft = CONFIG.fileTypes[st.type] || { icon: "i-proj" };
  const text = `<div class="st-kicker reveal" style="--i:${i0}"><svg aria-hidden="true"><use href="#i-corner"/></svg>${esc(st.kicker || "")}</div>
    ${titleTag ? `<h2 class="st-title reveal" style="--i:${i0 + 1}"></h2>` : ""}
    <div class="st-file reveal" style="--i:${i0 + 2}">${st.icon ? `<img class="proj-icon" src="${esc(st.icon)}" alt="">` : `<svg aria-hidden="true"><use href="#${ft.icon}"/></svg>`}${esc(INDEX[st.id] ? INDEX[st.id].code + "  " : "")}${esc(st.file)}</div>`;
  if (!st.icon || !titleTag) return text;
  return `<div class="st-headrow"><div class="st-headtext">${text}</div><div class="proj-badge reveal" style="--i:${i0 + 1}"><img src="${esc(st.icon)}" alt="${esc(st.title)} icon"></div></div>`;
}

const fmtDur = (s) => `${Math.floor(s / 60)}:${pad2(Math.round(s % 60))}`;

function mediaLook(m) {
  const small = Math.max(m.w || 0, m.h || 0) <= 420;
  const ar = m.w && m.h ? m.w / m.h : 16 / 9;
  return { fit: m.fit || (small || ar < 1.25 || ar > 2.4 ? "contain" : "cover"), pixel: m.pixel ?? small };
}

function slotHTML(st, m, i) {
  const vid = m.type === "video";
  const look = mediaLook(m);
  const cls = ["slot", "filled", `fit-${look.fit}`, look.pixel ? "pixel" : "", vid ? "is-video" : ""].filter(Boolean).join(" ");
  const label = (vid ? "Play video: " : "View image: ") + (m.alt || st.title);
  const ar = m.w && m.h ? m.w / m.h : 16 / 9;
  return `<button type="button" class="${cls}" data-mi="${i}" data-ar="${ar.toFixed(4)}" aria-label="${esc(label)}"><img src="${esc(vid ? m.poster : m.src)}" alt="" decoding="async">${vid ? `<span class="play"><svg aria-hidden="true"><use href="#i-play"/></svg>${m.duration ? fmtDur(m.duration) : ""}</span>` : ""}</button>`;
}

function mediaHTML(st, count, start = 0) {
  if (Array.isArray(st.media)) return st.media.slice(start, count === undefined ? undefined : start + count).map((m, k) => slotHTML(st, m, start + k)).join("");
  const n = count ?? Math.max(0, (st.media ?? 0) - start);
  return Array.from({ length: n }, (_, i) => `<div class="slot">${DEV ? `Media slot ${pad2(start + i + 1)}<br>add images in config.js` : `Media ${pad2(start + i + 1)}<br>coming soon`}</div>`).join("");
}

const chipsHTML = (tags) => `<div class="chips">${(tags || []).map((t) => `<span class="chip">${esc(t)}</span>`).join("")}</div>`;
const pointsHTML = (pts) => (pts && pts.length ? `<ul class="points">${pts.map((p) => `<li>${esc(p)}</li>`).join("")}</ul>` : "");

function mediaBox(st, pattern, maxh, start = 0, cls = "", i = 6, fit = false) {
  return `<div class="media reveal ${cls}" style="--i:${i}" data-jm="pattern" data-pattern="${pattern}" data-maxh="${maxh}"${fit ? ' data-fit="1"' : ""}>${mediaHTML(st, undefined, start)}</div>`;
}

function projectHTML(st, v) {
  const sum = `<p class="st-body">${esc(st.summary || "")}</p>`;
  const L = st.mediaLayout || {};
  const text = `${head(st)}<div class="reveal" style="--i:3">${chipsHTML(st.tags)}</div><div class="reveal" style="--i:4">${sum}</div><div class="reveal" style="--i:5">${pointsHTML(st.points)}</div>`;
  if (v === "band") {
    return `<div class="pnl"><div>${head(st)}<div class="reveal" style="--i:3">${chipsHTML(st.tags)}</div></div>
      <div class="reveal" style="--i:4">${sum}${pointsHTML(st.points)}</div>${mediaBox(st, "2", 200, 0, "m-only")}</div>
      <div class="pnl vbar">${mediaBox(st, L.pattern || "1", L.maxh || 230, 0, "", 2, true)}</div>`;
  }
  if (v === "showcase") {
    const all = Array.isArray(st.media) ? st.media : [];
    const rest = all.map((_, k) => k).slice(1);
    const vi = rest.find((k) => all[k].type === "video");
    const cornerIdx = vi ?? rest[rest.length - 1];
    const others = rest.filter((k) => k !== cornerIdx);
    const slots = (ks) => ks.map((k) => slotHTML(st, all[k], k)).join("");
    const order = [...others, 0, ...(cornerIdx !== undefined ? [cornerIdx] : [])].filter((k) => all[k]);
    return `<div class="pnl side"><div class="side-scroll">${text}${mediaBox(st, "1,2", 240, 0, "m-only")}</div></div>
      <div class="pnl hbar d-only"><div class="media strip jm reveal" style="--i:6">${slots(order)}</div></div>`;
  }
  if (v === "gallery") {
    return `<div class="pnl bar">${head(st)}<div class="reveal" style="--i:3">${chipsHTML(st.tags)}</div></div>
      <div class="pnl side"><div class="reveal" style="--i:5">${sum}</div><div class="reveal" style="--i:6">${pointsHTML(st.points)}</div>${mediaBox(st, L.pattern || "2", L.maxh || 240, 0, "", 7, true)}</div>`;
  }
  return `<div class="pnl">${text}${mediaBox(st, L.pattern || "2", L.maxh || 260)}</div>`;
}

function renderStation(id) {
  const st = CONFIG.stations[id];
  st.id = id;
  const idx = INDEX[id] || { path: `${CONFIG.site.drive}\\${st.file}`, siblings: [id] };
  const sib = idx.siblings;
  const k = sib.indexOf(id);
  clearInterval(clockTimer);
  const v = variantOf(id);
  stationEl.className = `station l-${st.layout}${v ? " v-" + v : ""}`;
  document.body.dataset.layout = st.layout;
  stationVars(id);
  const bar = `<div class="st-bar">
      <button type="button" class="st-back"><svg aria-hidden="true"><use href="#i-back"/></svg>Root</button>
      <span class="st-path">${esc(idx.path)}</span>
      ${sib.length > 1 ? `<div class="st-nav"><span class="st-count">${pad2(k + 1)} / ${pad2(sib.length)}</span>
        <button type="button" class="st-prev" aria-label="Previous file"><svg><use href="#i-prev"/></svg></button>
        <button type="button" class="st-next" aria-label="Next file"><svg><use href="#i-next"/></svg></button></div>` : ""}
    </div>`;
  let body = "";
  if (st.layout === "contact") {
    const ft = CONFIG.fileTypes[st.type] || { icon: "i-proj" };
    body = `<div class="pnl"><div class="head"><div><div class="st-kicker reveal" style="--i:0"><svg aria-hidden="true"><use href="#i-corner"/></svg>${esc(st.kicker || "")}</div><h2 class="st-title reveal" style="--i:1"></h2></div>
      <div class="st-file reveal" style="--i:2"><svg aria-hidden="true"><use href="#${ft.icon}"/></svg>${esc(idx.code ? idx.code + "  " : "")}${esc(st.file)}</div></div>
      <div class="rows reveal" style="--i:3">${(st.rows || []).filter((r) => DEV || r[2] !== "EDIT").map((r, i) => `<div class="row-kv"><span class="n">${pad2(i + 1)}</span><span class="k">${esc(r[0])}</span><span class="v">${esc(r[1])}</span>${r[2] ? `<span class="tag">${esc(r[2])}</span>` : "<span></span>"}</div>`).join("")}</div></div>`;
  } else if (st.layout === "location") {
    const lat = `${Math.abs(st.lat).toFixed(4)}° ${st.lat >= 0 ? "N" : "S"}`;
    const lon = `${Math.abs(st.lon).toFixed(4)}° ${st.lon >= 0 ? "E" : "W"}`;
    body = `<div class="pnl">${head(st)}
      <div class="coords reveal" style="--i:3"><div><small>Latitude</small>${lat}</div><div><small>Longitude</small>${lon}</div></div>
      <div class="clock reveal" style="--i:4"></div>
      <div class="loc-lines reveal" style="--i:5">${(st.lines || []).map((l) => `<span>${esc(l)}</span>`).join("")}</div></div>`;
  } else if (st.layout === "resume") {
    const R = CONFIG.resume;
    body = `<div class="cv-tools reveal" style="--i:1"><button type="button" class="cv-page" aria-pressed="false">View page</button><button type="button" class="cv-toggle" aria-expanded="false" aria-controls="cv-text">Text version</button><a class="cv-open" href="${esc(R.image)}" target="_blank" rel="noopener">Open image</a></div>
      <div class="pnl cv-text" id="cv-text" hidden>
      <div class="st-kicker"><svg aria-hidden="true"><use href="#i-corner"/></svg>${esc(st.file)}</div>
      <div><h2 class="cv-name st-title">${esc(R.name)}</h2><div class="cv-roles">${R.roles.map(esc).join(" · ")}</div><div class="cv-contact">${esc(R.location)} // ${esc(R.email)}</div></div>
      <p class="st-body">${esc(R.summary)}</p>
      <section class="cv-sec"><h3><svg><use href="#i-chev2"/></svg>Selected projects</h3>${R.projects.map((p) => `<button type="button" class="cv-proj" data-go="${esc(p.station || "")}"><span>${esc(p.title)}</span><em>${esc(p.meta)}</em></button>`).join("")}</section>
      <section class="cv-sec"><h3><svg><use href="#i-chev2"/></svg>Technical skills</h3>${R.skills.map(([a, b]) => `<div class="cv-skill"><b>${esc(a)}</b><span>${esc(b)}</span></div>`).join("")}</section>
      <section class="cv-sec"><h3><svg><use href="#i-chev2"/></svg>Education</h3><div class="cv-edu"><b>${esc(R.education.school)}</b><span>${esc(R.education.degree)}</span><span>${esc(R.education.date)} // ${esc(R.education.place)}</span></div></section></div>`;
  } else if (st.layout === "project") {
    body = projectHTML(st, v);
  } else if (st.layout === "devlog") {
    const posts = blogPosts();
    body = `<div class="dl">
      <header class="dl-title"><svg aria-hidden="true"><use href="#i-exe"/></svg><b>${esc(st.file)}</b></header>
      <nav class="dl-list" aria-label="Posts">${posts.map((p, i) => `<button type="button" class="dl-item" data-i="${i}"><small>${esc([p.date, p.time].filter(Boolean).join(" // ") || p.subject)}</small><span>${esc(p.title)}</span></button>`).join("")}</nav>
      <article class="dl-read" aria-live="polite"></article></div>`;
  }
  stationEl.innerHTML = bar + body;
  if (st.layout !== "resume") scramble($(".st-title", stationEl), st.title, CONFIG.fx.blinkMs * 0.5, 640);

  const pageBtn = $(".cv-page", stationEl);
  if (pageBtn) pageBtn.addEventListener("click", (ev) => {
    press(pageBtn, ev);
    const e = getEarth();
    e.fullTarget = e.fullTarget ? 0 : 1;
    pageBtn.setAttribute("aria-pressed", String(!!e.fullTarget));
    pageBtn.textContent = e.fullTarget ? "Back to desk" : "View page";
  });
  const toggle = $(".cv-toggle", stationEl);
  if (toggle) toggle.addEventListener("click", (ev) => {
    press(toggle, ev);
    const panel = $(".cv-text", stationEl);
    panel.hidden = !panel.hidden;
    toggle.setAttribute("aria-expanded", String(!panel.hidden));
    toggle.textContent = panel.hidden ? "Text version" : "Hide text";
  });
  $(".st-back", stationEl).addEventListener("click", (ev) => { press($(".st-back", stationEl), ev); go(null); });
  if (sib.length > 1) {
    $(".st-prev", stationEl).addEventListener("click", (ev) => { press($(".st-prev", stationEl), ev); go(sib[(k - 1 + sib.length) % sib.length]); });
    $(".st-next", stationEl).addEventListener("click", (ev) => { press($(".st-next", stationEl), ev); go(sib[(k + 1) % sib.length]); });
  }
  stationEl.querySelectorAll("[data-go]").forEach((b) => b.dataset.go && CONFIG.stations[b.dataset.go] && b.addEventListener("click", (ev) => { press(b, ev); go(b.dataset.go); }));
  const clock = $(".clock", stationEl);
  if (clock) {
    const fmt = new Intl.DateTimeFormat("en-US", { timeZone: st.timeZone, hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: false, weekday: "short" });
    const tick = () => { clock.textContent = `Local time // ${fmt.format(new Date())}`; };
    tick();
    clockTimer = setInterval(tick, 1000);
  }
  if (st.layout === "devlog") {
    const items = [...stationEl.querySelectorAll(".dl-item")];
    items.forEach((b) => b.addEventListener("click", (ev) => { press(b, ev); selectPost(+b.dataset.i); }));
    selectPost(0, true);
  }
  if (st.layout === "project" && st.autoPalette && Array.isArray(st.media) && st.media.length) autoPalette(id);
  stationEl.hidden = false;
  stationEl.classList.remove("ui-gone", "ui-out", "ui-in", "entering");
  fitTitles();
  layoutMedia();
  void stationEl.offsetWidth;
  stationEl.classList.add("entering");
}

function blogPosts() {
  const list = CONFIG.blog.posts.filter((p) => DEV || !p.template);
  return list.length ? list : [CONFIG.blog.empty];
}

function selectPost(i, first = false) {
  const posts = blogPosts();
  const p = posts[i];
  stationEl.querySelectorAll(".dl-item").forEach((b) => b.setAttribute("aria-current", String(+b.dataset.i === i)));
  const read = $(".dl-read", stationEl);
  const L = CONFIG.blog.labels;
  const stats = [["date", p.date], ["time", p.time], ["subject", p.subject]].filter(([, v]) => v);
  read.innerHTML = `<header class="dl-head"><h2></h2></header>
    ${stats.length ? `<dl class="dl-stats">${stats.map(([k, v]) => `<dt>${esc(L[k])}</dt><dd>${esc(v)}</dd>`).join("")}</dl>` : ""}
    <div class="dl-body">${p.body.map((t) => `<p>${esc(t)}</p>`).join("")}</div>`;
  scramble($("h2", read), p.title, first ? CONFIG.fx.blinkMs : 0, 480);
  read.classList.remove("swap");
  void read.offsetWidth;
  if (!first) read.classList.add("swap");
}

function snap(v) {
  return Math.round(v * 5) / 5;
}

function autoPalette(id) {
  const st = CONFIG.stations[id];
  const img = new Image();
  img.onload = () => {
    const c = Object.assign(document.createElement("canvas"), { width: 48, height: 48 });
    const ctx = c.getContext("2d");
    ctx.drawImage(img, 0, 0, 48, 48);
    let data;
    try { data = ctx.getImageData(0, 0, 48, 48).data; } catch { return; }
    const counts = new Map();
    for (let i = 0; i < data.length; i += 4) {
      if (data[i + 3] < 128) continue;
      const rgb = [data[i], data[i + 1], data[i + 2]].map((v) => snap(v / 255));
      const key = rgbHex(rgb);
      counts.set(key, (counts.get(key) || 0) + 1);
    }
    const list = [...counts.entries()].sort((a, b) => b[1] - a[1]).map(([h]) => h);
    const sat = (h) => { const c = hexRGB(h); return Math.max(...c) - Math.min(...c); };
    const L = (h) => lum(hexRGB(h));
    const vivid = list.filter((h) => sat(h) >= 0.4);
    const field = vivid[0] || list[0];
    const accents = [...vivid, ...list].filter((h, i, a) => h !== field && a.indexOf(h) === i).slice(0, 4);
    while (accents.length < 4) accents.push("#FFFFFF");
    const byL = [...list].sort((a, b) => L(a) - L(b));
    const dark = L(byL[0]) < 0.08 ? byL[0] : "#000000";
    const pale = L(byL[byL.length - 1]) > 0.7 ? byL[byL.length - 1] : "#FFFFFF";
    const glow = vivid[1] || vivid[0] || field;
    const key = `auto-${id}`;
    CONFIG.palettes[key] = { field, paper: "#FFFFFF", accent_1: accents[0], accent_2: accents[1], accent_3: accents[2], accent_4: accents[3], dark, pale, ink: dark, glow, text: L(glow) > 0.35 ? dark : glow };
    st._auto = key;
    stationGraphic(id).setPalette(key);
    if (nav.station === id) stationVars(id);
  };
  img.src = st.media[0].src;
}

addEventListener("hashchange", route);
const lb = { el: null, st: null, i: 0, from: null, closeT: 0 };

function buildLightbox() {
  const el = document.createElement("div");
  el.id = "lightbox";
  el.hidden = true;
  el.setAttribute("role", "dialog");
  el.setAttribute("aria-modal", "true");
  el.innerHTML = `<div class="lb-back"></div>
    <div class="lb-frame"><div class="lb-media"></div></div>
    <button type="button" class="lb-btn lb-prev" aria-label="Previous"><svg aria-hidden="true"><use href="#i-prev"/></svg></button>
    <button type="button" class="lb-btn lb-next" aria-label="Next"><svg aria-hidden="true"><use href="#i-next"/></svg></button>
    <button type="button" class="lb-btn lb-close" aria-label="Close"><svg aria-hidden="true"><use href="#i-close"/></svg></button>`;
  document.body.appendChild(el);
  lb.el = el;
  $(".lb-back", el).addEventListener("click", closeLightbox);
  $(".lb-close", el).addEventListener("click", (ev) => { press(ev.currentTarget, ev); closeLightbox(); });
  $(".lb-prev", el).addEventListener("click", (ev) => { press(ev.currentTarget, ev); showMedia(lb.i - 1); });
  $(".lb-next", el).addEventListener("click", (ev) => { press(ev.currentTarget, ev); showMedia(lb.i + 1); });
  addEventListener("resize", () => { if (lb.st) sizeMedia(); });
}

function frameOf(el) {
  const cs = getComputedStyle(el);
  const n = (k) => parseFloat(cs[k]) || 0;
  return { x: n("paddingLeft") + n("paddingRight") + n("borderLeftWidth") + n("borderRightWidth"), y: n("paddingTop") + n("paddingBottom") + n("borderTopWidth") + n("borderBottomWidth") };
}

function sizeSlot(el, ar, ih, f) {
  el.style.width = Math.floor((ar * ih + f.x) * 10) / 10 + "px";
  el.style.height = Math.floor((ih + f.y) * 10) / 10 + "px";
}

function justifyRows(box, items, W, target, gap, f) {
  const rows = [];
  let row = [], sum = 0;
  const fill = (r, s) => (W - r.length * f.x - (r.length - 1) * gap) / s;
  for (const it of items) {
    row.push(it);
    sum += it.ar;
    if (sum * target + row.length * f.x + (row.length - 1) * gap >= W) {
      rows.push({ row, ih: fill(row, sum) });
      row = [];
      sum = 0;
    }
  }
  if (row.length) rows.push({ row, ih: Math.min(target, fill(row, sum)) });
  return { rows, H: rows.reduce((a, r) => a + r.ih + f.y, 0) + gap * Math.max(0, rows.length - 1) };
}

function fitRoom(box) {
  const pnl = box.closest(".pnl");
  if (!pnl) return 0;
  let top = 0, el = box;
  while (el && el !== pnl) { top += el.offsetTop; el = el.offsetParent; }
  if (el !== pnl) return 0;
  const pcs = getComputedStyle(pnl);
  return pnl.clientHeight - (parseFloat(pcs.paddingBottom) || 0) - top - 2;
}

function layoutMediaBox(box) {
  const els = [...box.children].filter((e) => e.classList.contains("filled"));
  if (!els.length || !box.clientWidth) return;
  const cs = getComputedStyle(box);
  const gap = parseFloat(cs.columnGap) || 0;
  const W = box.clientWidth - (parseFloat(cs.paddingLeft) || 0) - (parseFloat(cs.paddingRight) || 0) - 1.5;
  const f = frameOf(els[0]);
  const items = els.map((el) => ({ el, ar: parseFloat(el.dataset.ar) || 16 / 9 }));
  const mode = box.dataset.jm || "flow";
  box.classList.add("jm");
  if (mode === "single") {
    const H = box.clientHeight;
    const ih = Math.max(20, Math.min(H - f.y, (W - f.x) / items[0].ar));
    sizeSlot(items[0].el, items[0].ar, ih, f);
    return;
  }
  if (mode === "pattern") {
    const counts = (box.dataset.pattern || "2").split(",").map((n) => Math.max(1, parseInt(n, 10) || 1));
    const cap = (parseFloat(box.dataset.maxh) || 1e4) * uiK;
    const rows = [];
    let k = 0, r = 0;
    while (k < items.length) {
      const n = counts[Math.min(r, counts.length - 1)];
      const row = items.slice(k, k + n);
      const sum = row.reduce((a, it) => a + it.ar, 0);
      rows.push({ row, ih: Math.min(cap, (W - row.length * f.x - (row.length - 1) * gap) / sum) });
      k += n;
      r++;
    }
    if (box.dataset.fit && !mobileQ.matches) {
      const avail = fitRoom(box);
      const rg = parseFloat(cs.rowGap) || 0;
      const used = rows.reduce((a, q) => a + q.ih + f.y, 0);
      const free = avail - rg * (rows.length - 1);
      if (avail > 0 && used > free) {
        const s = Math.max(0.05, free / used);
        for (const q of rows) q.ih = Math.max(12, (q.ih + f.y) * s - f.y);
      }
    }
    for (const q of rows) for (const it of q.row) sizeSlot(it.el, it.ar, q.ih, f);
    placeVbar();
    return;
  }
  if (mode === "row") {
    const sum = items.reduce((a, it) => a + it.ar, 0);
    const maxH = parseFloat(box.dataset.maxh) || 160;
    const ih = Math.min(maxH, (W - items.length * f.x - (items.length - 1) * gap) / sum);
    for (const it of items) sizeSlot(it.el, it.ar, ih, f);
    return;
  }
  let target = (parseFloat(box.dataset.rowh) || 110) * uiK;
  let plan = justifyRows(box, items, W, target, gap, f);
  if (mode === "fit") {
    const H = box.clientHeight - (parseFloat(cs.paddingTop) || 0) - (parseFloat(cs.paddingBottom) || 0);
    target = H;
    plan = justifyRows(box, items, W, target, gap, f);
    for (let n = 0; n < 80 && plan.H > H && target > 30; n++) {
      target *= 0.96;
      plan = justifyRows(box, items, W, target, gap, f);
    }
    if (plan.H > H) {
      const k = H / plan.H;
      for (const r of plan.rows) r.ih = (r.ih + f.y) * k - f.y;
    }
  }
  for (const r of plan.rows) for (const it of r.row) sizeSlot(it.el, it.ar, r.ih, f);
}

const mediaRO = typeof ResizeObserver === "function" ? new ResizeObserver((entries) => {
  const boxes = new Set(entries.map((e) => e.target));
  requestAnimationFrame(() => {
    for (const b of boxes) if (b.isConnected) layoutMediaBox(b);
    stationEl.querySelectorAll('[data-jm="single"]').forEach((b) => { if (b.isConnected) layoutMediaBox(b); });
    hugHbar();
  });
}) : null;

function placeVbar() {
  const vbar = stationEl.querySelector(".v-band .pnl.vbar");
  const base = stationEl.querySelector(".v-band .pnl:not(.vbar)");
  if (!vbar || !base || mobileQ.matches) return;
  vbar.style.setProperty("--join", `${Math.max(0, base.offsetTop - vbar.offsetTop)}px`);
  if (baseRO && !base.dataset.watched) {
    base.dataset.watched = "1";
    baseRO.observe(base);
  }
}

const baseRO = typeof ResizeObserver === "function" ? new ResizeObserver(() => requestAnimationFrame(placeVbar)) : null;

function layoutMedia() {
  if (nav.mode !== "station" || !nav.station) return;
  if (mediaRO) {
    mediaRO.disconnect();
    stationEl.querySelectorAll("[data-jm]").forEach((b) => mediaRO.observe(b));
    const hb = stationEl.querySelector(".v-showcase .pnl.hbar");
    if (hb) mediaRO.observe(hb);
  }
  stationEl.querySelectorAll("[data-jm]").forEach((box) => { if (box.dataset.jm !== "single") layoutMediaBox(box); });
  stationEl.querySelectorAll('[data-jm="single"]').forEach(layoutMediaBox);
  placeVbar();
  hugHbar();
}

function hugHbar() {
  const hb = stationEl.querySelector(".v-showcase .pnl.hbar");
  const box = hb && hb.querySelector(".strip");
  const side = stationEl.querySelector(".v-showcase .pnl.side");
  if (!hb || !box || !side || mobileQ.matches) return;
  const els = [...box.children].filter((e) => e.classList.contains("filled"));
  if (!els.length) return;
  hb.style.top = "";
  side.style.bottom = "";
  const cs = getComputedStyle(hb);
  const scs = getComputedStyle(side);
  const padX = (parseFloat(cs.paddingLeft) || 0) + (parseFloat(cs.paddingRight) || 0);
  const padY = (parseFloat(cs.paddingTop) || 0) + (parseFloat(cs.paddingBottom) || 0);
  const gap = parseFloat(getComputedStyle(box).columnGap) || 0;
  const f = frameOf(els[0]);
  const ars = els.map((e) => parseFloat(e.dataset.ar) || 16 / 9);
  const sum = ars.reduce((a, v) => a + v, 0);
  const W = hb.clientWidth - padX - 2;
  const H = stationEl.clientHeight;
  const bottomY = H - (parseFloat(cs.bottom) || 0);
  const inner = side.querySelector(".side-scroll");
  const textBottom = side.offsetTop + (inner ? inner.offsetTop + inner.offsetHeight : 0) + (parseFloat(scs.paddingBottom) || 0);
  const maxIH = bottomY - textBottom - 4 - padY - f.y;
  const ih = Math.max(24, Math.min(maxIH, (W - els.length * f.x - (els.length - 1) * gap) / sum));
  els.forEach((e, i) => sizeSlot(e, ars[i], ih, f));
  const top = Math.round(bottomY - (ih + f.y + padY + 2));
  hb.style.top = top + "px";
  side.style.bottom = `${H - top - 1.5}px`;
}

function lightboxOpen() {
  return !!lb.st;
}

function openLightbox(st, i, fromEl) {
  if (!lb.el) buildLightbox();
  clearTimeout(lb.closeT);
  lb.st = st;
  lb.from = fromEl;
  for (const k of ["--glow", "--text"]) lb.el.style.setProperty(k, stationEl.style.getPropertyValue(k));
  lb.el.hidden = false;
  document.body.classList.add("lb-open");
  showMedia(i, true);
  void lb.el.offsetWidth;
  lb.el.classList.add("open");
  $(".lb-close", lb.el).focus({ preventScroll: true });
}

function stopLightboxMedia() {
  const v = lb.el && $("video", lb.el);
  if (v) { v.pause(); v.removeAttribute("src"); v.load(); }
}

function showMedia(i, first = false) {
  const list = lb.st.media, n = list.length;
  lb.i = ((i % n) + n) % n;
  const m = list[lb.i];
  const box = $(".lb-media", lb.el);
  stopLightboxMedia();
  const look = mediaLook(m);
  box.classList.toggle("pixel", look.pixel && m.type !== "video");
  box.innerHTML = m.type === "video"
    ? `<video src="${esc(m.src)}" poster="${esc(m.poster)}" controls autoplay playsinline preload="auto" aria-label="${esc(m.alt || "")}"></video>`
    : `<img src="${esc(m.src)}" alt="${esc(m.alt || "")}">`;
  for (const b of [".lb-prev", ".lb-next"]) $(b, lb.el).hidden = n < 2;
  sizeMedia();
  if (!first) {
    const f = $(".lb-frame", lb.el);
    f.classList.remove("swap");
    void f.offsetWidth;
    f.classList.add("swap");
  }
}

function sizeMedia() {
  const m = lb.st.media[lb.i];
  const box = $(".lb-media", lb.el);
  const w = m.w || 1280, h = m.h || 720;
  const maxW = innerWidth * (mobileQ.matches ? 0.94 : 0.8), maxH = innerHeight * (mobileQ.matches ? 0.7 : 0.84);
  let k = Math.min(maxW / w, maxH / h);
  const look = mediaLook(m);
  if (m.type !== "video") k = look.pixel && k >= 2 && Math.max(w, h) <= 420 ? Math.floor(k) : Math.min(k, 3);
  box.style.width = Math.round(w * k) + "px";
  box.style.height = Math.round(h * k) + "px";
}

function closeLightbox() {
  if (!lb.st) return;
  stopLightboxMedia();
  lb.el.classList.remove("open");
  document.body.classList.remove("lb-open");
  const from = lb.from;
  lb.st = null;
  lb.closeT = setTimeout(() => { lb.el.hidden = true; $(".lb-media", lb.el).innerHTML = ""; }, 260);
  if (from && from.isConnected) from.focus({ preventScroll: true });
}

stationEl.addEventListener("click", (ev) => {
  const slot = ev.target.closest(".slot.filled");
  if (!slot || nav.busy) return;
  const st = CONFIG.stations[nav.station];
  if (!st || !Array.isArray(st.media)) return;
  press(slot, ev);
  openLightbox(st, +slot.dataset.mi, slot);
});

addEventListener("keydown", (e) => {
  if (!lightboxOpen()) return;
  if (e.key === "Escape") closeLightbox();
  else if (e.key === "ArrowLeft") showMedia(lb.i - 1);
  else if (e.key === "ArrowRight") showMedia(lb.i + 1);
  else if (e.key === "Tab") {
    const f = [...lb.el.querySelectorAll("button:not([hidden]), video")];
    const k = f.indexOf(document.activeElement);
    const next = f[(k + (e.shiftKey ? -1 : 1) + f.length) % f.length];
    if (next) { next.focus(); e.preventDefault(); }
  } else return;
  e.stopImmediatePropagation();
}, { capture: true });

addEventListener("keydown", (e) => {
  if (e.key === "Escape") {
    if (nav.mode === "station") go(null);
    else collapseAll();
  }
  if (e.key === "`" && DEV) toggleTune();
});

const G_KEYS = [
  ["seed", 0, 999999, 1], ["focal_length", 4, 80, 0.1], ["focus_x", -1.5, 1.5, 0.01], ["focus_y", -1.5, 1.5, 0.01], ["focus_z", -30, 5, 0.05],
  ["burst_angle", -180, 180, 1], ["burst_spread", 0, 360, 1], ["burst_length", 0, 30, 0.1], ["falloff", 0.2, 5, 0.05],
  ["spike_count", 0, 600, 1], ["spike_length", 0, 30, 0.05], ["spike_len_var", 0, 1, 0.01], ["spike_width", 0.01, 3, 0.01], ["spike_thick", 0.005, 2, 0.005],
  ["spike_taper", 0, 1, 0.01], ["spike_elev", 0, 90, 0.5], ["depth_bias", -1, 1, 0.01], ["spike_offset", 0, 8, 0.05],
  ["block_count", 0, 150, 1], ["block_size", 0.05, 4, 0.05], ["block_dist", 0, 2, 0.01],
  ["band_count", 0, 40, 1], ["band_width", 0.05, 5, 0.05], ["band_length", 0.5, 40, 0.1], ["band_curl", 0, 6, 0.05], ["band_depth", 0, 4, 0.05], ["extrude_angle", -180, 180, 1],
  ["arrow_count", 0, 60, 1], ["arrow_size", 0.1, 5, 0.05], ["arrow_dist", 0, 2, 0.01], ["arrow_depth", 0.02, 1, 0.01], ["arrow_tilt", 0, 1.6, 0.01], ["arrow_lift", 0, 8, 0.1],
  ["arrow_chevron_ratio", 0, 1, 0.01], ["arrow_curve_ratio", 0, 1, 0.01],
  ["line_count", 0, 300, 1], ["line_length", 0, 40, 0.1], ["line_curl", 0, 8, 0.05], ["line_width", 0.001, 1, 0.001], ["line_alpha", 0, 1, 0.01],
  ["streak_count", 0, 200, 1], ["streak_height", 0, 40, 0.1], ["streak_width", 0.001, 3, 0.01], ["streak_alpha", 0, 1, 0.01],
  ["dark_ratio", 0, 1, 0.01], ["pale_ratio", 0, 1, 0.01], ["solid_ratio", 0, 1, 0.01], ["ghost_ratio", 0, 1, 0.01], ["ghost_alpha", 0, 1, 0.01],
];
const T_KEYS = [["light_azimuth", -180, 180, 0.5], ["light_elevation", -90, 90, 0.5], ["band_lit", -1, 1, 0.01], ["band_shadow", -1, 1, 0.01], ["shadow_value", 0, 1, 0.01], ["solid_lift", 0, 1, 0.01]];
const PAL_KEYS = ["field", "paper", "glow", "text", ...FAM, "ink"];
const tune = $("#tune");
const tuneBtn = $("#tune-btn");
let rebuildT = 0;

function toggleTune() {
  const open = tune.hidden;
  tune.hidden = !open;
  tuneBtn.setAttribute("aria-expanded", String(open));
  if (open) tuneRefresh();
}
tuneBtn.addEventListener("click", (ev) => { press(tuneBtn, ev); toggleTune(); });
if (!DEV) tuneBtn.remove();

function tuneTarget() {
  if (nav.mode === "station" && nav.station) {
    const id = nav.station;
    const st = CONFIG.stations[id];
    const scene = isEarth(id);
    st.params = st.params || {};
    return {
      label: `Station: ${id}`, graphic: stationGraphic(id), scene,
      params: () => stationParams(id)(), set: (k, v) => { st.params[k] = v; },
      toneKey: scene ? "earth" : st.tone || "default", paletteKey: stationPalette(id), frame: scene ? null : (st.frame = st.frame || { ...stationFrame(id) }), state: null,
    };
  }
  const stateKey = homeStateKey();
  return {
    label: `Home, state: ${stateKey}`, graphic: home, scene: false,
    params: () => ({ ...DEFAULTS, ...CONFIG.home.graphic }), set: (k, v) => { CONFIG.home.graphic[k] = v; },
    toneKey: CONFIG.home.tone, paletteKey: CONFIG.home.states[stateKey].palette, frame: CONFIG.home.frame, state: CONFIG.home.states[stateKey], stateKey,
  };
}

function row(label, value, min, max, step, onInput) {
  const id = "tn-" + label.replace(/\W+/g, "-") + "-" + Math.random().toString(36).slice(2, 6);
  const l = document.createElement("label");
  l.htmlFor = id;
  l.innerHTML = `<span title="${esc(label)}">${esc(label)}</span><input type="range" id="${id}" min="${min}" max="${max}" step="${step}" value="${value}"><input type="number" min="${min}" max="${max}" step="${step}" value="${value}" aria-label="${esc(label)} value">`;
  const [range, num] = l.querySelectorAll("input");
  const fire = (src) => { const v = parseFloat(src.value); if (Number.isNaN(v)) return; range.value = v; num.value = v; onInput(v); };
  range.addEventListener("input", () => fire(range));
  num.addEventListener("change", () => fire(num));
  return l;
}

function colorRow(label, value, onInput) {
  const id = "tc-" + label + "-" + Math.random().toString(36).slice(2, 6);
  const l = document.createElement("label");
  l.htmlFor = id;
  l.innerHTML = `<span>${esc(label)}</span><input type="color" id="${id}" value="${value}"><span>${value}</span>`;
  const [inp] = l.querySelectorAll("input");
  const out = l.lastElementChild;
  inp.addEventListener("input", () => { const v = inp.value.toUpperCase(); out.textContent = v; onInput(v); });
  return l;
}

function heading(text) {
  const h = document.createElement("h4");
  h.textContent = text;
  return h;
}

function tuneRefresh() {
  if (tune.hidden) return;
  const T = tuneTarget();
  tune.innerHTML = "";
  const tgt = document.createElement("div");
  tgt.className = "tgt";
  tgt.textContent = T.label;
  tune.appendChild(tgt);
  if (nav.mode !== "station") {
    const l = document.createElement("label");
    l.htmlFor = "tn-state";
    l.innerHTML = `<span>Preview state</span><select id="tn-state">${["auto", ...Object.keys(CONFIG.home.states)].map((k) => `<option ${(nav.lockState || "auto") === k ? "selected" : ""}>${k}</option>`).join("")}</select><span></span>`;
    $("select", l).addEventListener("change", (e) => { nav.lockState = e.target.value === "auto" ? null : e.target.value; tuneRefresh(); });
    tune.appendChild(l);
    const p = document.createElement("p");
    p.className = "hint";
    p.textContent = "Lock a state so hovering does not change what you are tuning. Changes last until reload; use Copy config.js to keep them.";
    tune.appendChild(p);
  }
  const btns = document.createElement("div");
  btns.className = "btns";
  btns.innerHTML = `${T.scene ? "" : '<button type="button" data-a="reseed">Reseed</button>'}<button type="button" data-a="copy">Copy config.js</button>`;
  tune.appendChild(btns);
  const ta = document.createElement("textarea");
  ta.hidden = true;
  ta.setAttribute("aria-label", "Config output");
  tune.appendChild(ta);
  btns.addEventListener("click", async (e) => {
    const a = e.target.dataset.a;
    if (a === "reseed") { T.set("seed", (Math.random() * 999999) | 0); T.graphic.build(); tuneRefresh(); }
    if (a === "copy") {
      ta.hidden = false;
      const clean = JSON.parse(JSON.stringify(CONFIG, (k, v) => (k === "_auto" || k === "id" ? undefined : v)));
      ta.value = "export const CONFIG = " + JSON.stringify(clean, null, 2) + ";\n";
      ta.select();
      try { await navigator.clipboard.writeText(ta.value); e.target.textContent = "Copied"; }
      catch { e.target.textContent = "Select + copy below"; }
    }
  });
  if (T.state) {
    tune.appendChild(heading(`Hover pose: ${T.stateKey}`));
    ["x", "y", "z"].forEach((ax, i) => tune.appendChild(row(`rot ${ax} (deg)`, T.state.rot[i], -60, 60, 0.5, (v) => { T.state.rot[i] = v; })));
    ["x", "y", "z"].forEach((ax, i) => tune.appendChild(row(`drift amp ${ax}`, T.state.drift.amp[i], 0, 20, 0.1, (v) => { T.state.drift.amp[i] = v; })));
    ["x", "y", "z"].forEach((ax, i) => tune.appendChild(row(`drift speed ${ax}`, T.state.drift.speed[i], 0, 1, 0.005, (v) => { T.state.drift.speed[i] = v; })));
  }
  tune.appendChild(heading(`Palette: ${T.paletteKey}`));
  const pal = CONFIG.palettes[T.paletteKey];
  for (const k of PAL_KEYS) tune.appendChild(colorRow(k, pal[k] || "#000000", (v) => { pal[k] = v; T.graphic.setPalette(T.graphic.palKey); if (nav.station) stationVars(nav.station); }));
  tune.appendChild(heading(`Light + tone: ${T.toneKey}`));
  const tone = CONFIG.tone[T.toneKey] || CONFIG.tone.default;
  for (const [k, mn, mx, st] of T_KEYS) tune.appendChild(row(k, tone[k], mn, mx, st, (v) => { tone[k] = v; }));
  if (T.frame) {
    tune.appendChild(heading("Frame on screen"));
    for (const k of ["cx", "cy", "h"]) tune.appendChild(row(`frame ${k}`, T.frame[k], k === "h" ? 0.2 : -0.5, k === "h" ? 3 : 1.5, 0.01, (v) => { T.frame[k] = v; }));
  }
  tune.appendChild(row("outline px", CONFIG.outline.widthPx, 0, 6, 0.05, (v) => { CONFIG.outline.widthPx = v; }));
  if (!T.scene) {
    tune.appendChild(heading("Graphic"));
    const cur = T.params();
    for (const [k, mn, mx, st] of G_KEYS) {
      tune.appendChild(row(k, cur[k], mn, mx, st, (v) => {
        T.set(k, v);
        clearTimeout(rebuildT);
        rebuildT = setTimeout(() => T.graphic.build(), 90);
      }));
    }
  }
  tune.appendChild(heading("Motion + effects"));
  for (const [k, mn, mx, st] of [["ramp", 0.05, 0.5, 0.01], ["moveWeight", 0, 1, 0.05], ["hubMs", 300, 8000, 50], ["enterMs", 200, 4000, 50], ["fileMs", 200, 4000, 50], ["crossMs", 500, 9000, 50], ["diveInMs", 1000, 15000, 100], ["rotateEase", 0.2, 10, 0.1], ["paletteEase", 0.2, 10, 0.1], ["globeSpinMs", 500, 9000, 50], ["printMs", 500, 9000, 50], ["paperStiffness", 0.003, 0.04, 0.0005]]) {
    tune.appendChild(row(k, CONFIG.motion[k], mn, mx, st, (v) => { CONFIG.motion[k] = v; if (k === "paperStiffness" && earth) earth.droop = earth.buildDroop(); }));
  }
  tune.appendChild(heading(`Audio: ${sound.sceneKey}`));
  for (const [k, mn, mx, st] of [["master", 0, 1, 0.01], ["ambient", 0, 1, 0.01], ["ui", 0, 1, 0.01], ["arp", 0, 2, 0.05]]) {
    tune.appendChild(row(k, CONFIG.audio[k], mn, mx, st, (v) => { CONFIG.audio[k] = v; sound.levels(); }));
  }
  tune.appendChild(row("whoosh", CONFIG.audio.whoosh.level, 0, 1, 0.01, (v) => { CONFIG.audio.whoosh.level = v; }));
  for (const [k, mn, mx, st] of [["collapseMs", 100, 1500, 10], ["blinkMs", 100, 1500, 10], ["armMs", 40, 600, 5]]) {
    tune.appendChild(row(k, CONFIG.fx[k], mn, mx, st, (v) => { CONFIG.fx[k] = v; }));
  }
  tune.appendChild(row("returnToIdleMs", CONFIG.home.returnToIdleMs, 0, 3000, 10, (v) => { CONFIG.home.returnToIdleMs = v; }));
}

let lastHomeState = "";

function homeUpdate(t) {
  const key = homeStateKey();
  const state = CONFIG.home.states[key] || CONFIG.home.states.idle;
  if (key !== lastHomeState) {
    lastHomeState = key;
    home.setPalette(state.palette);
    if (!tune.hidden && nav.mode === "home" && !nav.flight) tuneRefresh();
  }
  const amp = reduced ? [0, 0, 0] : state.drift.amp;
  const sp = state.drift.speed;
  home.rotTarget.set(
    state.rot[0] + amp[0] * Math.sin(t * sp[0] * Math.PI * 2),
    state.rot[1] + amp[1] * Math.sin(t * sp[1] * Math.PI * 2 + 1.7),
    state.rot[2] + amp[2] * Math.sin(t * sp[2] * Math.PI * 2 + 3.1)
  );
}

function stationDrift(t) {
  for (const [id, g] of graphics) {
    if (id === "home" || id === "earth") continue;
    const k = reduced ? 0 : 1;
    g.rotTarget.set(k * 2.2 * Math.sin(t * 0.08 * Math.PI * 2), k * 3 * Math.sin(t * 0.06 * Math.PI * 2 + 1), k * 1.2 * Math.sin(t * 0.05 * Math.PI * 2 + 2));
  }
}

const gkey = (id) => (!id ? "home" : isEarth(id) ? "earth" : id);

function visibility() {
  const show = new Set();
  const addCluster = (id) => {
    if (!id) { show.add("home"); return; }
    const top = CONFIG.stations[id]._top;
    for (const sid of SPACE[top].ids) show.add(gkey(sid));
  };
  if (nav.flight) { addCluster(nav.flightTo); addCluster(nav.flightFrom); }
  else addCluster(nav.mode === "station" ? nav.station : null);
  if (earth && earth.inside) for (const k of [...show]) if (k !== "earth") show.delete(k);
  for (const [id, g] of graphics) g.root.visible = show.has(id);
}

let uiK = 1;

function uiScale() {
  const U = CONFIG.ui;
  const W = innerWidth, H = innerHeight;
  const m = mobileQ.matches;
  const k = m ? 1 : Math.max(0.2, Math.min(W / U.refW, H / U.refH));
  SG.w = m ? W : Math.round(U.refW * k);
  SG.h = m ? H : Math.round(U.refH * k);
  SG.x = Math.round((W - SG.w) / 2);
  SG.y = Math.round((H - SG.h) / 2);
  const st = document.documentElement.style;
  st.setProperty("--s", k.toFixed(4));
  st.setProperty("--sx", SG.x + "px");
  st.setProperty("--sy", SG.y + "px");
  st.setProperty("--sw", m ? "100vw" : SG.w + "px");
  st.setProperty("--sh", m ? "100vh" : SG.h + "px");
  st.setProperty("--cw", m ? "1vw" : SG.w / 100 + "px");
  st.setProperty("--ch", m ? "1vh" : SG.h / 100 + "px");
  uiK = k;
  return k;
}

function resize() {
  vw = innerWidth;
  vh = innerHeight;
  uiScale();
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.setSize(vw, vh, false);
}
addEventListener("resize", resize);

let last = performance.now();
let clockT = 0;

function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  clockT += dt;
  homeUpdate(clockT);
  stationDrift(clockT);
  sound.setScene(audioScene());
  if (earth) earth.update(dt, now);
  for (const g of graphics.values()) g.update(dt);
  updateCSS(dt);
  visibility();
  if (nav.flight) stepFlight(now);
  else applyView(currentView());
  renderer.render(scene, camera);
  requestAnimationFrame(frame);
}

layoutSpace();
buildTree();
buildRules();
resize();
fitLabels();
if (document.fonts) {
  const refit = () => { fitLabels(); fitTitles(); };
  document.fonts.addEventListener("loadingdone", refit);
  Promise.all(CONFIG.site.fonts.map((f) => document.fonts.load(f))).then(refit, refit);
}
addEventListener("resize", () => { if (!nav.busy) rulesRefit(); fitTitles(); fitLabels(); layoutMedia(); });
const startHash = decodeURIComponent(location.hash.slice(1));
if (CONFIG.stations[startHash]) go(startHash, { instant: true });
else if (NODES[startHash]) openNode(startHash);
if (!CONFIG.stations[startHash]) rulesIn(null);
requestAnimationFrame(frame);
if (DEV) window.__site = { CONFIG, nav, graphics, go, pathKeys, getEarth, hermiteSetup, hermiteAt, camera, THREE, flightTable, sampleFlight, prepFlight, sound };

const mtof = (m) => 440 * Math.pow(2, (m - 69) / 12);
const STORE = "sm-sound";

function loadMuted() {
  try { return localStorage.getItem(STORE) === "off"; } catch { return false; }
}

function saveMuted(m) {
  try { localStorage.setItem(STORE, m ? "off" : "on"); } catch {}
}

export class Sound {
  constructor(cfg) {
    this.cfg = cfg;
    this.ctx = null;
    this.muted = loadMuted();
    this.sceneKey = "idle";
    this.preset = null;
    this.lastHover = 0;
    this.flying = false;
  }

  get live() {
    return !!this.ctx && this.ctx.state === "running" && !this.muted;
  }

  unlock() {
    if (this.muted) return;
    if (!this.ctx) this.build();
    if (this.ctx && this.ctx.state !== "running") this.ctx.resume();
  }

  setMuted(m) {
    this.muted = m;
    saveMuted(m);
    if (m) {
      if (!this.ctx) return;
      this.out.gain.setTargetAtTime(0, this.ctx.currentTime, 0.08);
      clearTimeout(this.suspendT);
      this.suspendT = setTimeout(() => { if (this.muted) this.ctx.suspend(); }, 400);
    } else {
      clearTimeout(this.suspendT);
      this.unlock();
      if (this.ctx) this.out.gain.setTargetAtTime(this.cfg.master, this.ctx.currentTime, 0.4);
    }
  }

  visibility(hidden) {
    if (!this.ctx) return;
    if (hidden) this.ctx.suspend();
    else if (!this.muted) this.ctx.resume();
  }

  noiseBuffer(sec) {
    const c = this.ctx;
    const b = c.createBuffer(1, Math.floor(c.sampleRate * sec), c.sampleRate);
    const d = b.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    return b;
  }

  impulse(sec, decay) {
    const c = this.ctx;
    const n = Math.floor(c.sampleRate * sec);
    const b = c.createBuffer(2, n, c.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const d = b.getChannelData(ch);
      for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, decay);
    }
    return b;
  }

  gain(v, to) {
    const g = this.ctx.createGain();
    g.gain.value = v;
    if (to) g.connect(to);
    return g;
  }

  osc(type, f, to) {
    const o = this.ctx.createOscillator();
    o.type = type;
    o.frequency.value = f;
    if (to) o.connect(to);
    o.start();
    return o;
  }

  build() {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    const c = (this.ctx = new AC());
    const C = this.cfg;

    this.out = this.gain(0);
    const comp = c.createDynamicsCompressor();
    comp.threshold.value = -16;
    comp.ratio.value = 3;
    comp.attack.value = 0.01;
    comp.release.value = 0.35;
    this.out.connect(comp).connect(c.destination);
    this.out.gain.setTargetAtTime(this.muted ? 0 : C.master, c.currentTime, 0.9);

    this.rev = c.createConvolver();
    this.rev.buffer = this.impulse(C.reverbSec, 2.4);
    this.revIn = this.gain(1);
    this.revIn.connect(this.rev);
    this.rev.connect(this.gain(0.85, this.out));

    this.dly = c.createDelay(2);
    this.dly.delayTime.value = C.delaySec;
    const fb = this.gain(0.36);
    const dlp = c.createBiquadFilter();
    dlp.type = "lowpass";
    dlp.frequency.value = 2400;
    this.dlyIn = this.gain(1, this.dly);
    this.dly.connect(dlp);
    dlp.connect(fb).connect(this.dly);
    dlp.connect(this.gain(0.8, this.out));
    dlp.connect(this.gain(0.3, this.revIn));

    this.ui = this.gain(C.ui, this.out);
    this.ui.connect(this.gain(0.32, this.revIn));
    this.ui.connect(this.gain(0.18, this.dlyIn));

    this.amb = this.gain(0, this.out);
    this.ambSend = this.gain(0.5, this.revIn);
    this.amb.connect(this.ambSend);
    this.trem = this.gain(1, this.amb);
    this.filt = c.createBiquadFilter();
    this.filt.type = "lowpass";
    this.filt.frequency.value = 600;
    this.filt.Q.value = 2;
    this.filt.connect(this.trem);
    this.bus = this.gain(1, this.filt);

    this.lfo = this.osc("sine", 0.05);
    this.lfoAmt = this.gain(120, this.filt.frequency);
    this.lfo.connect(this.lfoAmt);
    this.tremLfo = this.osc("sine", 4);
    this.tremAmt = this.gain(0, this.trem.gain);
    this.tremLfo.connect(this.tremAmt);

    this.voices = [];
    for (let i = 0; i < C.voices; i++) {
      const vg = this.gain(0.7 / C.voices, this.bus);
      const swell = this.osc("sine", 0.025 + i * 0.013);
      swell.connect(this.gain(0.22 / C.voices, vg.gain));
      const ga = this.gain(0, vg), gb = this.gain(1, vg);
      const a = this.osc("sawtooth", 110, ga), b = this.osc("triangle", 110, gb);
      this.voices.push({ a, b, ga, gb });
    }
    this.subG = this.gain(0, this.filt);
    this.sub = this.osc("sine", 55, this.subG);

    const nb = this.noiseBuffer(3);
    this.hiss = c.createBufferSource();
    this.hiss.buffer = nb;
    this.hiss.loop = true;
    this.hissBp = c.createBiquadFilter();
    this.hissBp.type = "bandpass";
    this.hissBp.Q.value = 0.7;
    this.hissG = this.gain(0, this.amb);
    this.hiss.connect(this.hissBp).connect(this.hissG);
    this.hiss.start();

    this.wSrc = c.createBufferSource();
    this.wSrc.buffer = nb;
    this.wSrc.loop = true;
    this.wBp = c.createBiquadFilter();
    this.wBp.type = "bandpass";
    this.wBp.frequency.value = 300;
    this.wBp.Q.value = 0.5;
    this.wLp = c.createBiquadFilter();
    this.wLp.type = "lowpass";
    this.wLp.frequency.value = C.whoosh.tone;
    this.wLp.Q.value = 0.3;
    this.wG = this.gain(0);
    this.wPan = c.createStereoPanner ? c.createStereoPanner() : this.gain(1);
    this.wSrc.connect(this.wBp).connect(this.wLp).connect(this.wG).connect(this.wPan).connect(this.out);
    this.wG.connect(this.gain(0.35, this.revIn));
    this.wSrc.start();

    this.arpBus = this.gain(C.arp, this.out);
    this.arpBus.connect(this.gain(0.6, this.dlyIn));
    this.arpBus.connect(this.gain(0.4, this.revIn));

    this.chordIdx = 0;
    this.nextChord = c.currentTime + 1;
    this.nextArp = c.currentTime + 0.5;
    this.arpStep = 0;
    this.applyScene(this.sceneKey, true);
    this.timer = setInterval(() => this.tick(), 50);
  }

  presetFor(key) {
    const S = this.cfg.scenes;
    return { ...S.base, ...(S[key] || {}), arp: { ...S.base.arp, ...((S[key] || {}).arp || {}) } };
  }

  setScene(key) {
    if (key === this.sceneKey && this.preset) return;
    this.sceneKey = key;
    if (this.ctx) this.applyScene(key, false);
  }

  applyScene(key, first) {
    const c = this.ctx, C = this.cfg, P = (this.preset = this.presetFor(key));
    const t = c.currentTime, tc = first ? 0.01 : C.morphSec / 3;
    const to = (param, v) => param.setTargetAtTime(v, t, tc);
    to(this.amb.gain, C.ambient * P.level);
    to(this.filt.frequency, P.cutoff);
    to(this.filt.Q, P.q);
    to(this.lfo.frequency, P.lfoRate);
    to(this.lfoAmt.gain, P.lfoDepth);
    to(this.tremLfo.frequency, P.tremRate);
    to(this.tremAmt.gain, P.tremDepth);
    to(this.ambSend.gain, P.reverb);
    to(this.subG.gain, P.sub * 0.35);
    to(this.hissG.gain, P.hiss);
    to(this.hissBp.frequency, P.hissFreq);
    this.voices.forEach((v, i) => {
      to(v.ga.gain, P.saw);
      to(v.gb.gain, 1 - P.saw * 0.6);
      to(v.b.detune, (i % 2 ? 1 : -1) * P.detune);
      to(v.a.detune, (i % 2 ? -1 : 1) * P.detune * 0.6);
    });
    this.chordIdx = 0;
    this.glideTo(P.chords[0], first ? 0.01 : C.morphSec / 2.5);
    this.nextChord = t + P.chordSec;
  }

  chordNotes(chord) {
    const C = this.cfg, n = this.voices.length;
    return Array.from({ length: n }, (_, i) => C.root + this.preset.octave * 12 + chord[i % chord.length] + 12 * Math.floor(i / chord.length));
  }

  glideTo(chord, tc) {
    const t = this.ctx.currentTime;
    this.chord = chord;
    this.chordNotes(chord).forEach((m, i) => {
      const f = mtof(m);
      this.voices[i].a.frequency.setTargetAtTime(f, t, tc);
      this.voices[i].b.frequency.setTargetAtTime(f, t, tc);
    });
    this.sub.frequency.setTargetAtTime(mtof(this.cfg.root - 12 + chord[0]), t, tc);
  }

  tick() {
    if (!this.ctx || this.ctx.state !== "running") return;
    const c = this.ctx, P = this.preset, C = this.cfg;
    const now = c.currentTime;
    if (now >= this.nextChord) {
      this.chordIdx = (this.chordIdx + 1) % P.chords.length;
      this.glideTo(P.chords[this.chordIdx], C.chordGlide);
      this.nextChord = now + P.chordSec;
    }
    const A = P.arp;
    const step = 60 / A.bpm / A.div;
    if (this.nextArp < now) this.nextArp = now + 0.05;
    while (this.nextArp < now + 0.2) {
      if (A.density > 0 && Math.random() < A.density) {
        const notes = this.chord;
        const k = A.pattern === "down" ? notes.length - 1 - (this.arpStep % notes.length) : A.pattern === "random" ? Math.floor(Math.random() * notes.length) : this.arpStep % notes.length;
        this.pluck(C.root + A.octave * 12 + notes[k], this.nextArp, A);
      }
      this.arpStep++;
      this.nextArp += step;
    }
  }

  pluck(m, at, A) {
    const c = this.ctx;
    const o = c.createOscillator();
    o.type = A.wave;
    o.frequency.value = mtof(m);
    const f = c.createBiquadFilter();
    f.type = "lowpass";
    f.Q.value = 4;
    f.frequency.setValueAtTime(A.bright, at);
    f.frequency.exponentialRampToValueAtTime(220, at + A.decay);
    const g = c.createGain();
    g.gain.setValueAtTime(0, at);
    g.gain.linearRampToValueAtTime(A.level, at + 0.005);
    g.gain.exponentialRampToValueAtTime(0.0001, at + A.decay);
    o.connect(f).connect(g).connect(this.arpBus);
    o.start(at);
    o.stop(at + A.decay + 0.05);
  }

  env(node, at, peak, attack, decay) {
    node.gain.setValueAtTime(0, at);
    node.gain.linearRampToValueAtTime(peak, at + attack);
    node.gain.exponentialRampToValueAtTime(0.0001, at + attack + decay);
  }

  pan(x) {
    const p = this.ctx.createStereoPanner ? this.ctx.createStereoPanner() : this.ctx.createGain();
    if (p.pan) p.pan.value = Math.max(-1, Math.min(1, x));
    p.connect(this.ui);
    return p;
  }

  tone({ freq, type = "sine", at = 0, peak = 0.3, attack = 0.004, decay = 0.2, glideTo, glideSec, fm = 0, fmRatio = 2, lp = 6000, pan = 0 }) {
    const c = this.ctx, t = c.currentTime + at;
    const o = c.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    if (glideTo) o.frequency.exponentialRampToValueAtTime(glideTo, t + (glideSec || decay));
    if (fm) {
      const m = c.createOscillator();
      m.frequency.value = freq * fmRatio;
      const mg = c.createGain();
      mg.gain.setValueAtTime(freq * fm, t);
      mg.gain.exponentialRampToValueAtTime(1, t + decay);
      m.connect(mg).connect(o.frequency);
      m.start(t);
      m.stop(t + attack + decay + 0.05);
    }
    const f = c.createBiquadFilter();
    f.type = "lowpass";
    f.frequency.value = lp;
    const g = c.createGain();
    this.env(g, t, peak, attack, decay);
    o.connect(f).connect(g).connect(this.pan(pan));
    o.start(t);
    o.stop(t + attack + decay + 0.05);
  }

  noise({ at = 0, peak = 0.2, attack = 0.002, decay = 0.05, freq = 3000, q = 1, sweepTo, pan = 0 }) {
    const c = this.ctx, t = c.currentTime + at;
    const s = c.createBufferSource();
    s.buffer = this.hiss.buffer;
    const f = c.createBiquadFilter();
    f.type = "bandpass";
    f.Q.value = q;
    f.frequency.setValueAtTime(freq, t);
    if (sweepTo) f.frequency.exponentialRampToValueAtTime(sweepTo, t + attack + decay);
    const g = c.createGain();
    this.env(g, t, peak, attack, decay);
    s.connect(f).connect(g).connect(this.pan(pan));
    s.start(t, Math.random() * 2);
    s.stop(t + attack + decay + 0.05);
  }

  note(i, oct = 0) {
    const ch = this.chord || this.preset.chords[0];
    const k = ((i % ch.length) + ch.length) % ch.length;
    return mtof(this.cfg.root + 24 + oct * 12 + ch[k] + 12 * Math.floor(i / ch.length));
  }

  hover(index = 0, x = 0) {
    if (!this.live) return;
    const now = performance.now();
    if (now - this.lastHover < this.cfg.hoverGapMs) return;
    this.lastHover = now;
    const U = this.cfg.sfx;
    this.tone({ freq: this.note(index, 0), fm: 1.4, fmRatio: 3.01, peak: U.hover, decay: 0.28, lp: 5200, pan: x });
  }

  click(kind = "default", x = 0) {
    if (!this.live) return;
    const U = this.cfg.sfx;
    if (kind === "open") {
      this.tone({ freq: this.note(0), type: "square", peak: U.click * 0.5, decay: 0.12, lp: 2800, pan: x });
      this.tone({ freq: this.note(2), type: "square", at: 0.06, peak: U.click * 0.5, decay: 0.2, lp: 3200, pan: x });
    } else if (kind === "close" || kind === "back") {
      this.tone({ freq: this.note(2), type: "square", peak: U.click * 0.5, decay: 0.1, lp: 2600, pan: x });
      this.tone({ freq: this.note(0, -1), type: "square", at: 0.06, peak: U.click * 0.5, decay: 0.22, lp: 2000, pan: x });
    } else if (kind === "go") {
      [0, 1, 2, 3].forEach((n, i) => this.tone({ freq: this.note(n), type: "triangle", at: i * 0.045, peak: U.click * 0.55, decay: 0.24, fm: 0.6, fmRatio: 2, pan: x }));
    } else {
      this.tone({ freq: this.note(1, 1), type: "square", peak: U.click * 0.4, decay: 0.08, lp: 3600, pan: x });
    }
    this.noise({ peak: U.click * 0.35, decay: 0.03, freq: 4200, q: 2, pan: x });
  }

  blinkOut() {
    if (!this.live) return;
    const U = this.cfg.sfx;
    this.tone({ freq: 1400, type: "sawtooth", peak: U.blink, decay: 0.2, glideTo: 90, glideSec: 0.2, lp: 3000 });
    [0, 0.05, 0.1].forEach((d) => this.noise({ at: d, peak: U.blink * 0.6, decay: 0.025, freq: 2400 - d * 8000, q: 3 }));
  }

  blinkIn() {
    if (!this.live) return;
    const U = this.cfg.sfx;
    this.tone({ freq: 160, type: "sawtooth", peak: U.blink * 0.8, decay: 0.26, glideTo: 1800, glideSec: 0.24, lp: 3600 });
    this.tone({ freq: this.note(2, 1), at: 0.2, peak: U.blink * 0.7, decay: 0.4, fm: 0.8, fmRatio: 2.5 });
    this.tone({ freq: this.note(4, 1), at: 0.27, peak: U.blink * 0.5, decay: 0.5, fm: 0.8, fmRatio: 2.5 });
  }

  expand(count, stepMs) {
    if (!this.live) return;
    const U = this.cfg.sfx;
    for (let i = 0; i < count; i++) this.tone({ freq: this.note(i, 1), at: (stepMs / 1000) * (i + 1), peak: U.tick, decay: 0.09, type: "triangle", lp: 4000, pan: -0.4 });
  }

  scan() {
    if (!this.live) return;
    this.noise({ peak: this.cfg.sfx.scan, attack: 0.25, decay: 0.5, freq: 600, sweepTo: 6000, q: 4 });
  }

  flightStart() {
    if (!this.live) return;
    this.flying = true;
  }

  motion(speed, turn) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime, W = this.cfg.whoosh;
    const s = this.flying && !this.muted ? Math.max(0, Math.min(1, speed)) : 0;
    this.wG.gain.setTargetAtTime(W.level * Math.pow(s, 1.8), t, W.smooth);
    this.wBp.frequency.setTargetAtTime(W.low + (W.high - W.low) * s * s, t, W.smooth * 1.5);
    if (this.wPan.pan) this.wPan.pan.setTargetAtTime(Math.max(-0.6, Math.min(0.6, turn * W.pan)), t, W.smooth * 2);
  }

  flightEnd() {
    this.flying = false;
    this.motion(0, 0);
  }

  print(ms) {
    if (!this.live) return;
    const c = this.ctx, P = this.cfg.printer;
    const t0 = c.currentTime + 0.1, end = t0 + ms / 1000;
    for (let t = t0; t < end; t += P.line) {
      const dur = P.line * 0.72;
      const o = c.createOscillator();
      o.type = "square";
      o.frequency.value = P.pitch * (0.9 + Math.random() * 0.2);
      const am = c.createOscillator();
      am.type = "square";
      am.frequency.value = P.rate;
      const amg = c.createGain();
      amg.gain.value = 0.5;
      const g = c.createGain();
      g.gain.value = 0.5;
      am.connect(amg).connect(g.gain);
      const f = c.createBiquadFilter();
      f.type = "bandpass";
      f.frequency.value = 1800;
      f.Q.value = 1.4;
      const env = c.createGain();
      env.gain.setValueAtTime(0, t);
      env.gain.linearRampToValueAtTime(P.level, t + 0.01);
      env.gain.setValueAtTime(P.level, t + dur - 0.02);
      env.gain.linearRampToValueAtTime(0, t + dur);
      o.connect(g).connect(f).connect(env).connect(this.ui);
      o.start(t); am.start(t);
      o.stop(t + dur + 0.02); am.stop(t + dur + 0.02);
      this.noise({ at: t + dur - c.currentTime, peak: P.level * 0.8, decay: 0.04, freq: 900, q: 2 });
    }
  }
}

Sound.prototype.levels = function () {
  if (!this.ctx) return;
  const t = this.ctx.currentTime, C = this.cfg;
  this.out.gain.setTargetAtTime(this.muted ? 0 : C.master, t, 0.05);
  this.ui.gain.setTargetAtTime(C.ui, t, 0.05);
  this.arpBus.gain.setTargetAtTime(C.arp, t, 0.05);
  this.amb.gain.setTargetAtTime(C.ambient * this.preset.level, t, 0.05);
};

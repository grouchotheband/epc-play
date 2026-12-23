// Beam voices for the web taste of Scope & Sound: four voices and the camera light reader.
// The other voices, the effects and MIDI out live in the apps, not here.
// Sets window.ThereminKit = { ThereminEngine, LightSensor, PRESETS, noteName, hz }.
(function () {
  const NOTES = ['C', 'C♯', 'D', 'D♯', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'A♯', 'B'];
  // Each voice: two oscillators (w1, w2; the second sits iv2 cents above), a low-pass filter (cutoff, q),
  // glide time, vibrato depth (vib) and speed (rate). grow: vibrato swells in over that many seconds.
  // att / rel: how gently the voice fades in and out (seconds, the time it takes to get most of the way there). lvl: loudness trim.
  // air: how much of the voice goes into the soft room around it (0 = none). Only the voices below that set it have one.
  const PRESETS = [
    // Feather: thin and high, a soft octave floating on top.
    { id: 'feather', name: 'Feather', w1: 'sine', w2: 'sine', iv2: 1200, mix2: 0.5, cutoff: 3200, q: 0.3, detune: 4, glide: 0.16, vib: 0.08, rate: 4.2, grow: 1.2, att: 0.28, rel: 0.5, lvl: 0.95, air: 0.65 },
    // Cloud: two pure tones a hair apart, drifting against each other. Slow in, slow out, nothing bright.
    { id: 'cloud', name: 'Cloud', w1: 'sine', w2: 'sine', iv2: 0, mix2: 0.28, cutoff: 1800, q: 0.3, detune: 5, glide: 0.2, vib: 0.05, rate: 3.6, grow: 1.5, att: 0.4, rel: 0.6, lvl: 0.75, air: 0.55 },
    // Halo: a round tone with a quiet fifth above the octave, like light coming off a bowl.
    { id: 'halo', name: 'Halo', w1: 'triangle', w2: 'sine', iv2: 1902, mix2: 0.22, cutoff: 1500, q: 0.3, detune: 3, glide: 0.22, vib: 0.06, rate: 3.2, grow: 1.5, att: 0.5, rel: 0.7, lvl: 0.8, air: 0.6 },
    { id: 'classic', name: 'Classic Theremin', w1: 'sine', w2: 'sine', iv2: 1200, mix2: 0.12, cutoff: 6000, q: 0.5, detune: 0, glide: 0.12, vib: 0.28, rate: 5.5 },
    { id: 'glass', name: 'Glass Bowl', w1: 'sine', w2: 'sine', iv2: 1757, mix2: 0.32, cutoff: 9000, q: 0.4, detune: 5, glide: 0.1, vib: 0.05, rate: 3.2 },
    { id: 'saw', name: 'Singing Saw', w1: 'sine', w2: 'triangle', iv2: 1200, mix2: 0.06, cutoff: 4000, q: 0.5, detune: 0, glide: 0.18, vib: 0.55, rate: 5.8, grow: 1.6 },
    // Ocarina of Mine: a soft triangle wave, round like a flute. Slow fade in, a little vibrato that swells in, low-pass so nothing buzzes.
    { id: 'ocarina', name: 'Ocarina of Mine', w1: 'triangle', w2: 'sine', iv2: 1200, mix2: 0.08, cutoff: 2200, q: 0.3, detune: 0, glide: 0.14, vib: 0.18, rate: 5, grow: 0.8, att: 0.22, rel: 0.35, lvl: 1.15 }
  ];
  const DEFAULT = 'feather';
  const hz = m => 440 * Math.pow(2, (m - 69) / 12);
  const noteName = m => NOTES[((Math.round(m) % 12) + 12) % 12] + (Math.floor(Math.round(m) / 12) - 1);
  const clamp = v => Math.max(0, Math.min(1, v));

  class ThereminEngine {
    // opts: low/high (MIDI note numbers for the ends of the range), volume (0-1), ctx (shared AudioContext)
    constructor(opts) {
      opts = opts || {};
      this.o = Object.assign({ preset: 'feather', low: 48, high: 84, volume: 0.8 }, opts);
      this.ctx = opts.ctx || null; this.oscs = null; this.smP = null;
      this.last = { play: this.o.low, amp: 0, pos: 0, name: noteName(this.o.low), freq: hz(this.o.low) };
    }
    set(p) { Object.assign(this.o, p || {}); return this; }
    get P() { return PRESETS.find(p => p.id === this.o.preset) || PRESETS[0]; }
    get playing() { return !!this.oscs; }
    // iPhone silent switch: a looping silent <audio> keeps Web Audio playing with the ringer off.
    unmuteIOS() {
      if (this.unmuteEl || !/iPhone|iPad|iPod/.test(navigator.userAgent)) return;
      const sr = 8000, n = 800, buf = new ArrayBuffer(44 + n * 2), d = new DataView(buf), w = (o, s) => { for (let i = 0; i < s.length; i++) d.setUint8(o + i, s.charCodeAt(i)); };
      w(0, 'RIFF'); d.setUint32(4, 36 + n * 2, true); w(8, 'WAVE'); w(12, 'fmt '); d.setUint32(16, 16, true); d.setUint16(20, 1, true); d.setUint16(22, 1, true); d.setUint32(24, sr, true); d.setUint32(28, sr * 2, true); d.setUint16(32, 2, true); d.setUint16(34, 16, true); w(36, 'data'); d.setUint32(40, n * 2, true);
      const a = document.createElement('audio'); a.setAttribute('playsinline', ''); a.loop = true; a.preload = 'auto'; a.src = URL.createObjectURL(new Blob([buf], { type: 'audio/wav' }));
      this.unmuteEl = a; const p = a.play(); if (p && p.catch) p.catch(() => { this.unmuteEl = null; });
    }
    start() {
      if (this.oscs) return;
      const c = this.ctx;
      this.master = c.createGain(); this.master.connect(c.destination);
      this.analyser = c.createAnalyser(); this.analyser.fftSize = 2048;
      this.gain = c.createGain(); this.gain.gain.value = 0;                 // silent until a hand or a finger plays
      const V = this.P;
      this.filter = c.createBiquadFilter(); this.filter.type = 'lowpass'; this.filter.frequency.value = V.cutoff; this.filter.Q.value = V.q;
      this.filter.connect(this.gain); this.gain.connect(this.master);
      // The room: about two seconds of soft, dark echo, made here instead of loaded from a file.
      const sr = c.sampleRate, len = Math.round(sr * 2.2), ir = c.createBuffer(2, len, sr);
      for (let ch = 0; ch < 2; ch++) { const d = ir.getChannelData(ch); let lp = 0; for (let i = 0; i < len; i++) { const u = i / len, k = 0.35 - 0.27 * u; lp += ((Math.random() * 2 - 1) - lp) * k; d[i] = lp * Math.pow(1 - u, 3.2) * Math.min(1, i / (sr * 0.03)); } }
      this.room = c.createConvolver(); this.room.buffer = ir;
      this.air = c.createGain(); this.air.gain.value = V.air || 0;
      this.gain.connect(this.air); this.air.connect(this.room); this.room.connect(this.master);
      this.lfo = c.createOscillator(); this.lfo.frequency.value = V.rate;
      this.lfoGain = c.createGain(); this.lfoGain.gain.value = V.vib * 100;  // vibrato depth in cents
      this.lfo.connect(this.lfoGain);
      this.oscG = [];
      this.oscs = [0, 1].map(i => {
        const o = c.createOscillator(); o.type = i ? V.w2 : V.w1; o.detune.value = i ? V.iv2 + V.detune : 0;
        this.lfoGain.connect(o.detune);
        const g = c.createGain(); g.gain.value = i ? V.mix2 : 1 - V.mix2 * 0.5; this.oscG.push(g);
        o.connect(g); g.connect(this.filter); o.start(); return o;
      });
      this.lfo.start();
    }
    // Call every animation frame. pos: 0 (low end) to 1 (high end). amp: 0 (silent) to 1 (full).
    update(pos, amp) {
      const s = this.o; if (amp == null) amp = 1;
      pos = isFinite(pos) ? clamp(pos) : 0;
      if (this.smP == null || !isFinite(this.smP)) this.smP = pos;
      this.smP += (pos - this.smP) * 0.45;
      const play = s.low + this.smP * (s.high - s.low), a = clamp(amp) * s.volume, V = this.P, tn = performance.now();
      if (a > 0 && !this.wasOn) this.noteT = tn;                    // a new phrase: Singing Saw's wobble starts small again
      this.wasOn = a > 0;
      this.last = { play, amp: a, pos: this.smP, name: noteName(play), freq: hz(play) };
      if (this.oscs) {
        const t = this.ctx.currentTime;
        this.oscs.forEach((o, i) => { const ty = i ? V.w2 : V.w1; if (o.type !== ty) o.type = ty; o.frequency.setTargetAtTime(hz(play), t, Math.max(V.glide, 0.06)); o.detune.setTargetAtTime(i ? V.iv2 + V.detune : 0, t, 0.05); this.oscG[i].gain.setTargetAtTime(i ? V.mix2 : 1 - V.mix2 * 0.5, t, 0.05); });
        this.filter.frequency.setTargetAtTime(V.cutoff, t, 0.05); this.filter.Q.setTargetAtTime(V.q, t, 0.05);
        this.lfo.frequency.setTargetAtTime(V.rate, t, 0.1);
        this.air.gain.setTargetAtTime(V.air || 0, t, 0.05);
        this.lfoGain.gain.setTargetAtTime(V.vib * 100 * (V.grow ? Math.min(1, (tn - (this.noteT || tn)) / 1000 / V.grow) : 1), t, 0.1);
        // Fade in over att seconds and out over rel seconds (most voices: about a tenth of a second). setTargetAtTime's last number is a third of that time.
        const fade = (a > 0 ? (V.att || 0.09) : (V.rel || 0.09)) / 3;
        this.gain.gain.setTargetAtTime(Math.pow(a, 1.4) * 0.09 * (V.lvl || 1), t, fade);
      }
      return this.last;
    }
  }

  // Reads a hand's shadow from the camera (one zone). Nothing is recorded or sent anywhere.
  class LightSensor {
    constructor(o) { this.o = Object.assign({ facingMode: 'user', gw: 24, gh: 18, dir: 'high', sens: 1 }, o || {}); this.far = 0; this.shadow = 0.3; this.base = null; this.frames = 0; this.prev = null; this.lastChange = 0; this.sig = 0; }
    async start(video) {
      const v = this.video = video || document.createElement('video'); v.muted = true; v.setAttribute('playsinline', ''); v.setAttribute('muted', '');
      this.stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: this.o.facingMode, width: { ideal: 320 }, height: { ideal: 240 } }, audio: false });
      v.srcObject = this.stream; try { await v.play(); } catch (e) {}
      this.c = document.createElement('canvas'); this.c.width = this.o.gw; this.c.height = this.o.gh; this.base = null; this.frames = 0; this.prev = null;
      return v;
    }
    stop() { if (this.stream) this.stream.getTracks().forEach(t => t.stop()); this.stream = null; }
    rebase() { this.base = null; this.frames = 0; }
    read() {
      const v = this.video, GW = this.o.gw, GH = this.o.gh; if (!v || !v.videoWidth || v.readyState < 2) return null;
      const g = this.c.getContext('2d', { willReadFrequently: true }); g.drawImage(v, 0, 0, GW, GH);
      const d = g.getImageData(0, 0, GW, GH).data, N = GW * GH, raw = new Float32Array(N); let diff = 0;
      for (let i = 0; i < N; i++) { raw[i] = (0.2126 * d[i * 4] + 0.7152 * d[i * 4 + 1] + 0.0722 * d[i * 4 + 2]) / 255; if (this.prev) diff += Math.abs(raw[i] - this.prev[i]); }
      this.prev = raw; const now = performance.now(); if (diff > 0.02) this.lastChange = now;
      const sorted = Array.from(raw).sort((a, b) => a - b), ref = Math.max(0.03, sorted[Math.floor(N * 0.9)]);
      const cells = raw.map(l => l / ref); this.frames++;
      if (!this.base && this.frames === 15) this.base = cells.slice();
      let sig = 0;
      if (this.base) { const dark = []; for (let i = 0; i < N; i++) { const b = this.base[i]; dark.push(clamp((b - cells[i]) / Math.max(b, 0.05))); } let cv = 0; for (let i = 0; i < N; i++) if (dark[i] > 0.3) cv++; this.cover = cv / N; dark.sort((p, q) => q - p); const k = Math.max(1, Math.round(N * 0.35)); for (let i = 0; i < k; i++) sig += dark[i]; sig /= k; }
      this.sig = sig;
      const norm = clamp((sig - this.far) / Math.max(0.05, this.shadow - this.far) * this.o.sens), prox = Math.sqrt(norm);
      let lsum = 0; for (let i = 0; i < N; i++) lsum += raw[i]; this.light = lsum / N;
      return { light: this.light, cover: this.cover || 0, sig, norm, pos: this.o.dir === 'high' ? prox : 1 - prox, ready: !!this.base, live: now - this.lastChange < 1500 };
    }
  }

  window.ThereminKit = { ThereminEngine, LightSensor, PRESETS, DEFAULT, noteName, hz };
})();

// Beat: a tiny synthesized drum machine. Web taste: the 808 kit in 4/4 and 7/4. More kits and counts are in the phone app.
(function () {
  const KITS = [{ id: '808', name: '808', desc: 'Deep boom, snappy clap.', bpm: 90 }];
  const METERS = [4, 7];
  const r = (a, b, s) => { const o = []; for (let i = a; i <= b; i += s) o.push(i); return o; };
  // Steps are 16ths. 4/4 = 16 steps, 7/4 = 28 (felt as 4 + 3).
  const PAT = { '808': { 4: { k: [0, 6, 10], s: [4, 12], h: r(0, 14, 2), o: [14] },
                         7: { k: [0, 10, 16, 22], s: [8, 24], h: r(0, 26, 2), o: [26] } } };
  let ctx = null, bus = null, noise = null, timer = null, nextT = 0, step = 0;
  const S = { kit: '808', meter: 4, bpm: 90, playing: false };

  function init(c, dest) {
    if (ctx) return;
    ctx = c;
    bus = ctx.createGain(); bus.gain.value = 0.6; bus.connect(dest);
    const n = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate), d = n.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    noise = n;
  }
  // Every hit is a short one-shot that stops itself, so nothing can keep sounding after Stop.
  function env(g, t, peak, dec) { g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(peak, t + 0.002); g.gain.exponentialRampToValueAtTime(0.0001, t + dec); }
  function tone(t, f0, f1, fT, peak, dec) {
    const o = ctx.createOscillator(), g = ctx.createGain(); o.type = 'sine';
    o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + fT);
    env(g, t, peak, dec); o.connect(g); g.connect(bus); o.start(t); o.stop(t + dec + 0.05);
  }
  function hiss(t, type, f, q, peak, dec) {
    const s = ctx.createBufferSource(), fl = ctx.createBiquadFilter(), g = ctx.createGain();
    s.buffer = noise; fl.type = type; fl.frequency.value = f; fl.Q.value = q;
    env(g, t, peak, dec); s.connect(fl); fl.connect(g); g.connect(bus); s.start(t, Math.random() * 0.5); s.stop(t + dec + 0.05);
  }
  const V = {
    k(t) { tone(t, 150, 45, 0.12, 0.95, 0.75); },
    s(t) { hiss(t, 'bandpass', 1800, 0.8, 0.7, 0.2); tone(t, 190, 150, 0.05, 0.4, 0.1); },
    h(t) { hiss(t, 'highpass', 7500, 0.7, 0.22, 0.045); },
    o(t) { hiss(t, 'highpass', 7500, 0.7, 0.22, 0.22); }
  };
  function fire(i, t) {
    const p = PAT[S.kit][S.meter];
    if (p.k.includes(i)) V.k(t);
    if (p.s.includes(i)) V.s(t);
    if (p.o.includes(i)) V.o(t); else if (p.h.includes(i)) V.h(t);
  }
  function pump() {
    const spb = 60 / S.bpm / 4, total = S.meter * 4;
    while (nextT < ctx.currentTime + 0.14) { fire(step, nextT); nextT += spb; step = (step + 1) % total; }
  }
  function start() { if (!ctx || S.playing) return; S.playing = true; step = 0; nextT = ctx.currentTime + 0.06; pump(); timer = setInterval(pump, 25); }
  function stop() { S.playing = false; clearInterval(timer); timer = null; }
  function setMeter(n) { if (!METERS.includes(n)) return; S.meter = n; step = 0; }
  function setBpm(b) { S.bpm = Math.max(50, Math.min(180, Math.round(b))); }
  window.Beat = { KITS, METERS, PAT, S, init, start, stop, setMeter, setBpm };
})();

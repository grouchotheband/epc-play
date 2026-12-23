// Scope & Sound, web taste. All eight bowls, the scope, the Beam and the touch strip.
// Four Beam voices, the 808 kit in 4/4 and 7/4. Effects, the other voices, kits and counts are in the apps, not in this code.
const K = window.ThereminKit;
const BASE = 261.63, PARTIAL = 2.76, N = 8192;
const NAMES = ['C', 'C♯', 'D', 'E♭', 'E', 'F', 'F♯', 'G', 'A♭', 'A', 'B♭', 'B'];
const BOWLS = [
  { name: 'Root',   ratio: 1,      semis: 0,  q: 1, color: '#FF5A52', free: true,  root: true },
  { name: '2nd',    ratio: 9 / 8,  semis: 2,  q: 8, color: '#FF9A3D', free: false },
  { name: '3rd',    ratio: 5 / 4,  semis: 4,  q: 4, color: '#FFE14D', free: true },
  { name: '4th',    ratio: 4 / 3,  semis: 5,  q: 3, color: '#5BE37A', free: false },
  { name: '5th',    ratio: 3 / 2,  semis: 7,  q: 2, color: '#3FA9FF', free: true },
  { name: '6th',    ratio: 5 / 3,  semis: 9,  q: 3, color: '#6A6CFF', free: false },
  { name: '7th',    ratio: 15 / 8, semis: 11, q: 8, color: '#C77DFF', free: true },
  { name: 'Octave', ratio: 2,      semis: 12, q: 1, color: '#FFA29C', free: true }
];
// Two keys, same white keys: C major is home on C, A minor is home on A.
// Each row is [ratio, semis, q] for the eight bowls, in pure (just) tuning so the scope holds still.
const SCALES = {
  major: { key: 0, label: 'C MAJOR', steps: [[1, 0, 1], [9 / 8, 2, 8], [5 / 4, 4, 4], [4 / 3, 5, 3], [3 / 2, 7, 2], [5 / 3, 9, 3], [15 / 8, 11, 8], [2, 12, 1]] },
  minor: { key: 9, label: 'A MINOR', steps: [[1, 0, 1], [9 / 8, 2, 8], [6 / 5, 3, 5], [4 / 3, 5, 3], [3 / 2, 7, 2], [8 / 5, 8, 5], [9 / 5, 10, 5], [2, 12, 1]] }
};
function applyScale(s) { SCALES[s].steps.forEach(([ratio, semis, q], i) => Object.assign(BOWLS[i], { ratio, semis, q })); }
const ROLL = 0.2, IDLE = 'rgba(141,255,176,0.45)';
const TH = { name: 'Theremin', color: '#A6FF47', buf: null, tap: null, lastOn: -9 };
const $ = id => document.getElementById(id);
const canvas = $('screen'), g = canvas.getContext('2d');
const check = new Float32Array(N);
let view = 'time', mode = 'strike', ring = 45, scale = 'major', key = 0, ink = 'green', voice = K.DEFAULT;
const unlocked = true;   // every bowl is open on the web
const EMBED = /[?&]embed=1/.test(location.search);   // embed view: no camera, touch strip only
let px = 1, ctx, master, ref, refTap, refBuf, engine, thTap;
const MIN_SPAN = 5, MAX_SPAN = 7; // Beam and strip range in octaves: 5 = C2 to C7, 7 = C1 to C8
let span = MIN_SPAN; const RANGES = { 1: [0, 1], 2: [-1, 1], 3: [-1, 2], 4: [-2, 2], 5: [-2, 3], 6: [-3, 3], 7: [-3, 4] };
const rng = () => RANGES[span];
let snapAmt = 0.7, gateOn = true, gateHeld = false, lastHit = null, lowTimer = null, laneOn = null, lastGateHint = null;
let touching = false, touchPos = 0, beamOn = false, sensor = null, beamMsg = '';
const rootHz = () => BASE * Math.pow(2, key / 12);
const visible = () => BOWLS.filter(b => b.free || unlocked);

// ---------- audio: bowls ----------
function buildAudio() {
  ctx = new (window.AudioContext || window.webkitAudioContext)();
  try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch (e) {}
  const limiter = ctx.createDynamicsCompressor();
  limiter.threshold.value = -12; limiter.knee.value = 6; limiter.ratio.value = 12; limiter.attack.value = 0.003; limiter.release.value = 0.25;   // web: firmer so all 8 bowls at once stay under clipping
  // last safety: a soft clip that leaves normal levels alone and rounds off only peaks near full scale
  const safety = ctx.createWaveShaper(), N = 2048, curve = new Float32Array(N);
  for (let i = 0; i < N; i++) { const x = i / (N - 1) * 2 - 1, a = Math.abs(x); curve[i] = a < 0.8 ? x : Math.sign(x) * (0.8 + 0.18 * Math.tanh((a - 0.8) / 0.18)); }
  safety.curve = curve; safety.oversample = '2x';
  limiter.connect(safety); safety.connect(ctx.destination);
  master = ctx.createGain(); master.gain.value = 0.75; master.connect(limiter);

  ref = ctx.createOscillator(); ref.frequency.value = rootHz();
  refTap = ctx.createAnalyser(); refTap.fftSize = N;
  const mute = ctx.createGain(); mute.gain.value = 0;
  ref.connect(refTap); refTap.connect(mute); mute.connect(ctx.destination); ref.start();

  BOWLS.forEach((b, k) => {
    const hz = rootHz() * b.ratio;
    b.osc = ctx.createOscillator(); b.osc.frequency.value = hz;
    b.env = ctx.createGain(); b.env.gain.value = 0;
    b.part = ctx.createOscillator(); b.part.frequency.value = hz * PARTIAL;
    b.partEnv = ctx.createGain(); b.partEnv.gain.value = 0;
    b.trem = ctx.createGain(); b.trem.gain.value = 0.85;
    b.lfo = ctx.createOscillator(); b.lfo.frequency.value = 0.45 + 0.13 * k;
    const depth = ctx.createGain(); depth.gain.value = 0.15;
    b.lfo.connect(depth); depth.connect(b.trem.gain);
    b.tap = ctx.createAnalyser(); b.tap.fftSize = N;
    b.out = ctx.createGain(); b.out.gain.value = 0.2;
    b.osc.connect(b.env); b.part.connect(b.partEnv); b.env.connect(b.trem); b.partEnv.connect(b.trem);
    b.trem.connect(b.tap); b.tap.connect(b.out); b.out.connect(master);       // the scope reads b.tap
    b.osc.start(); b.part.start(); b.lfo.start();
    b.buf = new Float32Array(N);
  });
  refBuf = new Float32Array(N);

  // The Beam / touch voice is the Theremin Kit engine on the shared context.
  engine = new K.ThereminEngine({ ctx, preset: voice, low: 60 + key + 12 * rng()[0], high: 60 + key + 12 * rng()[1], volume: 1 });
  engine.start();
  try { engine.unmuteIOS(); } catch (e) {}
  engine.master.disconnect();
  const trim = ctx.createGain(); trim.gain.value = 2.5;
  engine.master.connect(trim); trim.connect(master);
  engine.master.connect(engine.analyser);
  const sg = ctx.createGain(); sg.gain.value = 9;           // lifts the quiet voice to the bowls' scope height
  thTap = ctx.createAnalyser(); thTap.fftSize = N;
  const tm = ctx.createGain(); tm.gain.value = 0;
  engine.master.connect(sg); sg.connect(thTap); thTap.connect(tm); tm.connect(ctx.destination);
  TH.tap = thTap; TH.buf = new Float32Array(N);

  Beat.init(ctx, master);
}
function ensureAudio() {
  if (!ctx) buildAudio();
  if (ctx.state !== 'running') return ctx.resume();
  return Promise.resolve();
}
// iPhone only lets audio start from a touchend or click, not a pointerdown. Unlock on the first one,
// with a one-sample silent buffer, which is the reliable way to wake Web Audio on iOS.
let unlocked_audio = false;
function unlockAudio() {
  try { ensureAudio(); } catch (e) { return; }
  if (engine) try { engine.unmuteIOS(); } catch (e) {}
  if (!unlocked_audio) {
    const b = ctx.createBuffer(1, 1, ctx.sampleRate), s = ctx.createBufferSource();
    s.buffer = b; s.connect(ctx.destination); s.start(0);
  }
  if (ctx.state === 'running') unlocked_audio = true;
}
['touchend', 'click'].forEach(ev => document.addEventListener(ev, unlockAudio, true));

// ---------- volume over time ----------
function levelOf(s, t) { if (!s || t < s.t0) return s ? s.L0 : 0; return s.target + (s.L0 - s.target) * Math.exp(-(t - s.t0) / s.tau); }
function shape(b, which, { peak, target, tau }) {
  const now = ctx.currentTime, param = b[which].gain, cur = levelOf(b[which + 'St'], now);
  param.cancelScheduledValues(now); param.setValueAtTime(cur, now);
  let L0 = cur, t0 = now;
  if (peak !== undefined) { L0 = Math.min(peak, 1); t0 = now + 0.012; param.linearRampToValueAtTime(L0, t0); }
  param.setTargetAtTime(target, t0, tau);
  b[which + 'St'] = { L0, t0, target, tau };
}
const level = b => ctx ? levelOf(b.envSt, ctx.currentTime) : 0;
function strike(b) {
  const now = ctx.currentTime;
  shape(b, 'env', { peak: levelOf(b.envSt, now) + 0.85, target: 0, tau: ring / 5 });
  shape(b, 'partEnv', { peak: Math.min(0.5, levelOf(b.partEnvSt, now) + 0.32), target: 0, tau: 0.7 });
}
function humOn(b) { b.hum = true; shape(b, 'env', { target: 0.7, tau: 0.6 }); }
function humOff(b) { b.hum = false; shape(b, 'env', { target: 0, tau: 1.0 }); }

// ---------- scope ----------
function trigger(low, others) {
  let best = 0, bestScore = -Infinity;
  for (let i = 1; i < N / 2; i++) {
    if (low[i - 1] < 0 && low[i] >= 0) {
      const part = low[i - 1] / (low[i - 1] - low[i]); let score = 0;
      for (const b of others) score += b.buf[i - 1] + part * (b.buf[i] - b.buf[i - 1]);
      if (score > bestScore) { bestScore = score; best = i; }
    }
  }
  return best;
}
function readAll(live) {
  for (let tries = 0; tries < 4; tries++) {
    for (const b of live) b.tap.getFloatTimeDomainData(b.buf);
    refTap.getFloatTimeDomainData(refBuf);
    live[0].tap.getFloatTimeDomainData(check);
    if (check[N - 1] === live[0].buf[N - 1]) return;
  }
}
function trace(count, xAt, yAt, color) {
  g.beginPath();
  for (let i = 0; i < count; i++) { if (i === 0) g.moveTo(xAt(i), yAt(i)); else g.lineTo(xAt(i), yAt(i)); }
  g.strokeStyle = color;
  g.globalAlpha = 0.2; g.lineWidth = 6 * px; g.stroke();
  g.globalAlpha = 1; g.lineWidth = 1.6 * px; g.shadowColor = color; g.shadowBlur = 8 * px; g.stroke(); g.shadowBlur = 0;
}
// Green ink: every trace in phosphor green, and the old frames slide down and fade, like a melting Etch A Sketch.
// Color ink: each bowl in its own color with a short trail.
const PHOS = '#5dff8f', PHOS_BEAM = '#c6ff7a';
let melt = null;
function fade(W, H) {
  if (ink === 'green') {
    if (!melt || melt.width !== W || melt.height !== H) { melt = document.createElement('canvas'); melt.width = W; melt.height = H; }
    const m = melt.getContext('2d'); m.globalAlpha = 1; m.clearRect(0, 0, W, H); m.drawImage(canvas, 0, 0);
    g.globalAlpha = 1; g.fillStyle = '#050f09'; g.fillRect(0, 0, W, H);
    g.globalAlpha = 0.9; g.drawImage(melt, 0, Math.max(1, Math.round(1.2 * px)));
    g.globalAlpha = 1;
  } else { g.globalAlpha = 1; g.fillStyle = 'rgba(5,15,9,0.35)'; g.fillRect(0, 0, W, H); }
}
const inkOf = b => ink === 'green' ? (b === TH ? PHOS_BEAM : PHOS) : b.color;
function dot(x, y) { g.globalAlpha = 1; g.fillStyle = IDLE; g.beginPath(); g.arc(x, y, 2.5 * px, 0, Math.PI * 2); g.fill(); }

let lastNow = 0;
function frame(ts) {
  requestAnimationFrame(frame);
  driveVoice(ts);
  const W = canvas.width, H = canvas.height, mid = H / 2;
  fade(W, H);
  const vis = visible();
  for (const b of vis) b.el.style.setProperty('--lvl', Math.min(1, level(b)).toFixed(3));
  const now = ctx ? ctx.currentTime : 0;
  const bowls = ctx ? vis.filter(b => levelOf(b.envSt, now) > 0.003 || levelOf(b.partEnvSt, now) > 0.003) : [];
  const thLive = ctx && (performance.now() / 1000 - TH.lastOn) < 0.4;
  const live = thLive ? [...bowls, TH] : bowls;
  if (!live.length) {
    if (view === 'xy') dot(W / 2, mid); else trace(2, i => i * W, () => mid, IDLE);
    return;
  }
  readAll(live);
  if (view === 'xy') {
    const reach = H * 0.42, span = Math.ceil(ctx.sampleRate / rootHz() * 8), t = performance.now() / 1000;
    for (const b of live) {
      const off = b === TH ? 0 : ((t * ROLL / b.q) % 1) * ctx.sampleRate / (rootHz() * b.ratio);
      const k0 = Math.floor(off), f = off - k0;
      trace(span, i => W / 2 + refBuf[i] * reach, i => mid - (b.buf[i + k0] * (1 - f) + b.buf[i + k0 + 1] * f) * reach, inkOf(b));
    }
    return;
  }
  const start = bowls.length ? trigger(bowls[0].buf, bowls.slice(1)) : trigger(TH.buf, []);
  const count = Math.round(ctx.sampleRate / rootHz() * 3), tall = H * 0.36;
  for (const b of live) trace(count, i => i / count * W, i => mid - b.buf[start + i] * tall, inkOf(b));
}

// ---------- Beam calibration ----------
const CKEY = 'sb_web_cal';
let cal = { far: 0, shadow: 0.3, dir: 'high', mode: 'size', c0: 0, c1: 0.5, done: false };   // hand size by default
try { const c = JSON.parse(localStorage.getItem(CKEY) || 'null'); if (c && typeof c.far === 'number') cal = Object.assign(cal, c); } catch (e) {}
const saveCal = () => { try { localStorage.setItem(CKEY, JSON.stringify(cal)); } catch (e) {} };
function applyCal() { if (sensor) { sensor.far = cal.far; sensor.shadow = cal.shadow; sensor.o.dir = cal.dir; } }
let calStep = 1, calMeter = null;
function renderCal() {
  for (let i = 1; i <= 4; i++) { const el = $('cal' + i); el.classList.toggle('now', i === calStep); el.classList.toggle('did', i < calStep); }
  $('calDir').setAttribute('aria-pressed', cal.dir === 'low');
  document.querySelectorAll('[data-mode2]').forEach(b => b.setAttribute('aria-pressed', b.dataset.mode2 === cal.mode));
}
async function ensureBeam() { if (!beamOn) await toggleBeam(); return beamOn; }
async function openCal() {
  openSheet('sheetCal'); calStep = 1; renderCal(); $('calMsg').textContent = '';
  if (!(await ensureBeam())) { $('calMsg').textContent = 'The camera is not available, so the Beam cannot be calibrated.'; return; }
  clearInterval(calMeter);
  calMeter = setInterval(() => { if ($('sheetCal').hidden) { clearInterval(calMeter); return; } const r = sensor && sensor.read && sensor.lastRead; const mv = !r ? 0 : cal.mode === 'size' ? Math.min(1, Math.max(0, (r.cover - cal.c0) / Math.max(0.05, cal.c1 - cal.c0))) : r.norm; $('calBar').style.width = Math.round(mv * 100) + '%';
    if (r) { const L = r.light, w = Math.min(100, Math.round(L / 0.5 * 100)), t = L < 0.08 ? 'Too dark: the shadow will be hard to see' : L < 0.18 ? 'Dim: works, but more light helps' : 'Good';
      $('lightBar').style.width = w + '%'; $('lightBar').className = L < 0.08 ? 'bad' : L < 0.18 ? 'mid' : 'ok'; $('lightTxt').textContent = t; } }, 60);
}
const sleep = ms => new Promise(r => setTimeout(r, ms));
// Step 1: with no hand anywhere near, the sensor takes a fresh picture of the room's light.
$('calBear').addEventListener('click', async () => {
  if (!(await ensureBeam())) return;
  $('calMsg').textContent = 'Getting its bearings. Hands off…';
  sensor.rebase(); sensor.far = 0;
  for (let i = 0; i < 40 && !sensor.base; i++) await sleep(50);
  await sleep(400);
  calStep = 2; renderCal(); $('calMsg').textContent = 'Got its bearings.';
});
// Step 2: hand held high, the farthest you'll play.
$('calSet1').addEventListener('click', async () => {
  if (!(await ensureBeam()) || !sensor.base) { $('calMsg').textContent = 'Do step 1 first.'; return; }
  $('calMsg').textContent = 'Hold your hand there…';
  let mx = 0, cv = 0; for (let i = 0; i < 15; i++) { mx = Math.max(mx, sensor.sig || 0); cv += sensor.cover || 0; await sleep(40); }
  cal.c0 = cv / 15;
  cal.far = mx; sensor.far = mx; calStep = 3; renderCal(); $('calMsg').textContent = 'Hand far set.';
});
$('calSet2').addEventListener('click', async () => {
  if (!(await ensureBeam()) || calStep < 3) { $('calMsg').textContent = 'Do steps 1 and 2 first.'; return; }
  $('calMsg').textContent = 'Hold your hand there…';
  let mx = 0, cmax = 0; for (let i = 0; i < 25; i++) { mx = Math.max(mx, sensor.sig || 0); cmax = Math.max(cmax, sensor.cover || 0); await sleep(40); }
  cal.c1 = Math.max(cal.c0 + 0.1, cmax);   // how much of the camera view the hand covers when it's closest
  cal.shadow = Math.max(cal.far + 0.05, mx); sensor.shadow = cal.shadow;
  cal.done = true; saveCal(); calStep = 4; renderCal();
  $('calMsg').textContent = mx < cal.far + 0.05 ? 'Barely any shadow was seen. Try a brighter room, or hold your hand closer, then set it again.' : 'Shadow set. Try it out.';
});
$('calDir').addEventListener('click', () => { cal.dir = cal.dir === 'high' ? 'low' : 'high'; applyCal(); saveCal(); renderCal(); });
document.querySelectorAll('[data-mode2]').forEach(b => b.addEventListener('click', () => { cal.mode = b.dataset.mode2; saveCal(); renderCal(); }));
$('calReset').addEventListener('click', () => { cal = { far: 0, shadow: 0.3, dir: 'high', mode: 'size', c0: 0, c1: 0.5, done: false }; saveCal(); applyCal(); if (sensor) sensor.rebase(); calStep = 1; renderCal(); $('calMsg').textContent = 'Back to the default settings.'; });
$('calDone').addEventListener('click', () => { cal.done = true; saveCal(); closeSheets(); });
$('calBtn').addEventListener('click', openCal);

// ---------- the Beam / touch voice ----------
let lastLab = '', lastOut = '', lastMut = null;
function setText(lab, out, mut) {
  if (lab !== lastLab) { $('lab').textContent = lab; lastLab = lab; }
  if (out !== lastOut) { $('readout').textContent = out; lastOut = out; }
  if (mut !== lastMut) { $('readout').classList.toggle('mut', mut); lastMut = mut; }
}
// Snap knob: 0 = free theremin, all the way up = hard steps on the bowl notes (pure tuning, so the scope holds still),
// in between = pulled toward the nearest note and gliding into it.
function snapPos(pos, amt) {
  const [lo, hi] = rng(), q = lo + pos * (hi - lo), oc = Math.floor(q), f = q - oc;
  const r = visible().reduce((a, b) => Math.abs(Math.log2(b.ratio) - f) < Math.abs(Math.log2(a.ratio) - f) ? b : a);
  const target = (oc + Math.log2(r.ratio) - lo) / (hi - lo), k = amt >= 0.95 ? 1 : amt;
  return target + (pos - target) * (1 - k);
}
// Note lanes: light up the lane under the note being played.
function lightLane(oc, b) {
  if (b && b.name === 'Octave') { oc += 1; b = BOWLS[0]; }
  const k = b ? oc + ':' + b.name : null;
  if (k === laneOn) return; laneOn = k;
  ribbon.querySelectorAll('.lane.on').forEach(n => n.classList.remove('on'));
  if (k) { const el = ribbon.querySelector(`.lane[data-k="${k}"]`); if (el) el.classList.add('on'); }
}
function driveVoice() {
  let pos = 0, amp = 0, src = '', handPos = null;
  if (touching) { pos = touchPos; amp = 1; src = 'touch'; }
  else if (beamOn && sensor) {
    const r = sensor.read(); sensor.lastRead = r;
    if (r && r.ready) {
      if (cal.mode === 'size') {
        // Hand size mode: notes follow how much of the camera view the hand covers.
        let u = Math.min(1, Math.max(0, (r.cover - cal.c0) / Math.max(0.05, cal.c1 - cal.c0)));
        amp = u > 0.05 ? 1 : 0; pos = cal.dir === 'low' ? 1 - u : u;
      } else { pos = r.pos; amp = r.norm > 0.06 ? 1 : 0; }
      src = amp ? 'beam' : '';
    }
    if (!$('sheetCal').hidden && calStep < 4) amp = 0;   // stay quiet until calibration is done
    if (amp) handPos = pos;                                         // where the hand is, even if the gate is closed
    if (gateOn && !gateHeld && $('sheetCal').hidden) amp = 0;       // thumb gate: the Beam only sounds while the scope is held
    beamMsg = r && r.ready ? 'Hand over camera' : 'Hand away…';
  }
  if (snapAmt > 0 && amp > 0) pos = snapPos(pos, snapAmt);
  if (engine) engine.update(pos, amp);
  const active = amp > 0 && engine;
  if (active) TH.lastOn = performance.now() / 1000;
  const rb = $('ribbon'), bm = $('beam');
  bm.classList.toggle('paused', touching && beamOn);
  if (active) {
    const p = (engine.last.play - (60 + key)) / 12;               // octaves above the root (negative below)
    const [lo, hi] = rng(), u = (p - lo) / (hi - lo);
    TH.color = src === 'touch' ? '#A6FF47' : '#47FFBF';
    rb.style.setProperty('--cur', TH.color);
    $('cursor').style.left = (Math.min(1, Math.max(0, u)) * 100) + '%';
    rb.classList.add('show'); rb.classList.remove('ghost'); rb.setAttribute('aria-valuenow', Math.round(u * 100));
    const oc = Math.floor(p), f = p - oc, vis = visible();
    const near = vis.reduce((a, b) => Math.abs(Math.log2(b.ratio) - f) < Math.abs(Math.log2(a.ratio) - f) ? b : a);
    const c = Math.round(1200 * (f - Math.log2(near.ratio))), sg = c > 0 ? '+' : c < 0 ? '−' : '±';
    const n = 60 + key + 12 * oc + near.semis;
    lightLane(oc, near);
    // Haptic tick once each time the pitch lands within 15 cents of a bowl's note.
    if (Math.abs(c) <= 15) { if (lastHit !== n) { lastHit = n; tick(); } } else if (Math.abs(c) > 30) lastHit = null;
    setText(src === 'touch' ? 'Touch' : 'Beam on', `${near.name} ${NAMES[n % 12]}${Math.floor(n / 12) - 1} ${sg}${Math.abs(c)}¢`, false);
  } else {
    lastHit = null;
    rb.classList.remove('show');
    if (handPos != null) {                                          // hand in the beam, gate closed: show where it would play
      const g = snapAmt > 0 ? snapPos(handPos, snapAmt) : handPos;
      $('cursor').style.left = (Math.min(1, Math.max(0, g)) * 100) + '%'; rb.classList.add('ghost');
    } else rb.classList.remove('ghost');
    lightLane(null);
    if (beamOn) setText('Beam on', handPos != null ? 'Hold the screen to play' : (beamMsg || 'Starting camera…'), true);
    else setText('Beam off', beamMsg, true);
  }
  const showGate = beamOn && gateOn && !gateHeld && $('sheetCal').hidden;
  if (showGate !== lastGateHint) { $('gateHint').hidden = !showGate; lastGateHint = showGate; }
}
async function toggleBeam() {
  if (beamOn) { beamOn = false; gateHeld = false; if (sensor) sensor.stop(); sensor = null; beamMsg = ''; $('beam').setAttribute('aria-pressed', 'false'); $('calBtn').hidden = true; $('lab').hidden = false; return; }
  try { ensureAudio(); } catch (e) { return; }
  $('hint').hidden = true;
  sensor = new K.LightSensor(); beamOn = true; beamMsg = 'Starting camera…';
  $('beam').setAttribute('aria-pressed', 'true');
  try { await sensor.start($('cam')); applyCal(); $('calBtn').hidden = false; $('lab').hidden = true; if (!cal.done) openCal(); }
  catch (e) { beamOn = false; sensor = null; $('beam').setAttribute('aria-pressed', 'false'); beamMsg = window.top !== window ? 'Camera blocked here. Open the full page.' : 'Camera not available. Use the strip.'; }
}
$('beam').addEventListener('click', toggleBeam);

const ribbon = $('ribbon');
const posOf = e => { const b = ribbon.getBoundingClientRect(); return Math.min(1, Math.max(0, (e.clientX - b.left) / b.width)); };
ribbon.addEventListener('pointerdown', e => {
  if (e.pointerType === 'mouse' && (e.button !== 0 || e.ctrlKey)) return;   // right-click opens a menu that eats the release
  try { ensureAudio(); } catch (err) { return; }
  $('hint').hidden = true; ribbon.setPointerCapture(e.pointerId);
  touching = true; touchPos = posOf(e);
  if (engine) engine.smP = touchPos;                              // jump straight to the note on touch-down
});
ribbon.addEventListener('pointermove', e => { if (!touching) return; if (e.pointerType === 'mouse' && !(e.buttons & 1)) return letGo(); touchPos = posOf(e); });
const letGo = () => { touching = false; };
['pointerup', 'pointercancel', 'lostpointercapture'].forEach(ev => ribbon.addEventListener(ev, letGo));
ribbon.addEventListener('contextmenu', e => { e.preventDefault(); letGo(); });
// Never leave a note hanging. A laptop can lose the release: another window takes focus, the tab is hidden,
// the button comes up outside the page. The voice is told to stop right here, because the drawing loop that
// normally does it is paused while the page is hidden.
function releaseAll() {
  touching = false; gateUp();
  if (engine && engine.oscs) engine.update(engine.smP == null ? 0 : engine.smP, 0);
}
window.addEventListener('pointerup', e => { if (e.pointerType === 'mouse') letGo(); });   // mouse only: on a phone another finger may be tapping a bowl
window.addEventListener('blur', releaseAll); window.addEventListener('pagehide', releaseAll);

// ---------- bowls: layout and taps ----------
const mat = $('mat');
BOWLS.forEach(b => {
  const btn = document.createElement('button');
  btn.type = 'button'; btn.className = 'bowl'; btn.style.setProperty('--note', b.color);
  btn.innerHTML = '<span class="ring" aria-hidden="true"></span><span class="deg"></span><span class="note"></span>';
  btn.addEventListener('pointerdown', e => { if (e.pointerType !== 'mouse' || e.button === 0) { e.preventDefault(); play(b); } });
  btn.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); play(b); } });
  mat.append(btn); b.el = btn;
});
function layout() {
  const W = mat.clientWidth, H = mat.clientHeight, s = Math.min(W / 358, H / 310), cx = W / 2;
  const cy = H / 2 + (unlocked ? 13 * s : 0);
  const k = 101.2 * s, R = 120 * s;
  const free = { '3rd': [-k, k], '5th': [-k, -k], '7th': [k, -k], 'Octave': [k, k] };
  const arc = BOWLS.filter(b => !b.root);
  BOWLS.forEach(b => {
    let x, y, d, dg, nt;
    if (b.root) { x = cx; y = cy; d = 143 * s; dg = 14; nt = 32; }
    else if (unlocked) { const i = arc.indexOf(b), a = (-135 + 45 * i) * Math.PI / 180; x = cx + R * Math.sin(a); y = cy - R * Math.cos(a); d = 80 * s; dg = 11; nt = 20; }
    else if (free[b.name]) { x = cx + free[b.name][0]; y = cy + free[b.name][1]; d = 93 * s; dg = 12; nt = 22; }
    else { const i = arc.indexOf(b), a = (-135 + 45 * i) * Math.PI / 180; x = cx + R * Math.sin(a); y = cy - R * Math.cos(a); d = 80 * s; dg = 11; nt = 20; }
    const st = b.el.style;
    st.left = (x - d / 2) + 'px'; st.top = (y - d / 2) + 'px'; st.width = d + 'px'; st.height = d + 'px';
    st.setProperty('--dg', dg * Math.max(.85, s) + 'px'); st.setProperty('--nt', nt * Math.max(.85, s) + 'px');
    const gone = !(b.free || unlocked);
    b.el.classList.toggle('gone', gone); b.el.tabIndex = gone ? -1 : 0; b.el.setAttribute('aria-hidden', gone);
  });
}
function ripple(b) { b.el.classList.remove('hit'); void b.el.offsetWidth; b.el.classList.add('hit'); }
function play(b) {
  let ready;
  try { ready = ensureAudio(); } catch (err) { $('hint').hidden = false; $('hint').textContent = 'This device can’t start audio here.'; return; }
  $('hint').hidden = true;
  ripple(b);
  const go = () => {
    if (mode === 'strike') strike(b);
    else if (b.hum) humOff(b); else humOn(b);
    refresh();
  };
  // If audio is still waking up, strike once it is running, so the first tap is not lost.
  if (ctx.state === 'running') go();
  else { ready.then(() => { if (ctx.state === 'running') go(); else pending = go; }); }
}
let pending = null;
document.addEventListener('touchend', () => setTimeout(() => { if (pending && ctx && ctx.state === 'running') { const p = pending; pending = null; p(); } }, 30), true);

// ---------- laptop keys: 1 to 8 play the bowls, root to octave, Space holds the Beam open, Esc hushes everything ----------
document.addEventListener('keydown', e => {
  if (e.metaKey || e.ctrlKey || e.altKey || document.querySelector('.sheet:not([hidden])')) return;
  if (e.key === 'Escape') { $('hush').click(); return; }
  if (e.code === 'Space' && beamOn && gateOn) { e.preventDefault(); gateHeld = true; tube.classList.add('held'); return; }
  if (/^[1-8]$/.test(e.key) && !e.repeat) play(BOWLS[e.key - 1]);
});
document.addEventListener('keyup', e => { if (e.code === 'Space' && gateHeld) { e.preventDefault(); gateUp(); } });

// ---------- controls ----------
const SKEY = 'sb_web_settings';
function save() {
  try { localStorage.setItem(SKEY, JSON.stringify({ v: 3, scale, key, span, ring, view, snapAmt, gateOn, ink, voice, meter: Beat.S.meter, bpm: Beat.S.bpm })); } catch (e) {}
}
function load() {
  let o = null;
  try { o = JSON.parse(localStorage.getItem(SKEY) || 'null'); } catch (e) {}
  if (!o) return;
  if (SCALES[o.scale]) scale = o.scale; else if (o.key === 9) scale = 'minor';   // old saves kept a half-step key; only A carries over as A minor
  key = SCALES[scale].key; applyScale(scale);
  if (RANGES[o.span]) span = Math.max(MIN_SPAN, o.span);
  if ([15, 30, 45, 60].includes(o.ring)) ring = o.ring;
  if (o.view === 'xy' || o.view === 'time') view = o.view;
  if (typeof o.snapAmt === 'number') snapAmt = Math.max(0, Math.min(1, o.snapAmt)); else if (o.snap) snapAmt = 1;
  if (typeof o.gateOn === 'boolean') gateOn = o.gateOn;
  if (o.ink === 'green' || o.ink === 'color') ink = o.ink;
  if (K.PRESETS.some(p => p.id === o.voice) && !(o.v !== 3 && (o.voice === 'classic' || o.voice === 'cloud'))) voice = o.voice;   // older saves only held those because they were the default
  if (o.meter) Beat.setMeter(o.meter);
  if (o.bpm) Beat.setBpm(o.bpm);
}
function refresh() {
  document.querySelectorAll('[data-view]').forEach(x => x.setAttribute('aria-pressed', x.dataset.view === view));
  document.querySelectorAll('[data-mode]').forEach(x => x.setAttribute('aria-pressed', x.dataset.mode === mode));
  for (const b of BOWLS) {
    const note = NAMES[(key + b.semis) % 12];
    b.el.querySelector('.deg').textContent = b.name; b.el.querySelector('.note').textContent = note;
    b.el.setAttribute('aria-label', `${b.name}, ${note}`);
    if (mode === 'hum') b.el.setAttribute('aria-pressed', !!b.hum); else b.el.removeAttribute('aria-pressed');
  }
  $('ringBtn').textContent = `Ring ${ring}s`; $('ringBtn').disabled = mode === 'hum'; $('ringBtn').style.opacity = mode === 'hum' ? .5 : 1;
  document.querySelectorAll('[data-scale]').forEach(x => x.setAttribute('aria-pressed', x.dataset.scale === scale));
  $('osdMode').textContent = (view === 'xy' ? 'X-Y' : 'TIME') + '  ' + SCALES[scale].label;
  $('inkBtn').textContent = ink === 'green' ? 'GREEN' : 'COLOR';
  $('inkBtn').setAttribute('aria-label', 'Scope ink, ' + (ink === 'green' ? 'green with a melting trail' : 'a color for each bowl'));
  save();
}
document.querySelectorAll('[data-mode]').forEach(x => x.addEventListener('click', () => {
  if (x.dataset.mode === mode) return; mode = x.dataset.mode;
  if (ctx && mode === 'strike') for (const b of BOWLS) if (b.hum) { b.hum = false; shape(b, 'env', { target: 0, tau: ring / 5 }); }
  refresh();
}));
document.querySelectorAll('[data-view]').forEach(x => x.addEventListener('click', () => { view = x.dataset.view; g.globalAlpha = 1; g.fillStyle = '#050f09'; g.fillRect(0, 0, canvas.width, canvas.height); refresh(); }));
$('hush').addEventListener('click', () => {
  if (!ctx) return;
  for (const b of BOWLS) { b.hum = false; shape(b, 'env', { target: 0, tau: 0.35 }); shape(b, 'partEnv', { target: 0, tau: 0.2 }); }
  refresh();
});
$('ringBtn').addEventListener('click', () => { const o = [15, 30, 45, 60]; ring = o[(o.indexOf(ring) + 1) % o.length]; refresh(); });
function setScale(s) {
  if (!SCALES[s] || s === scale) return;
  scale = s; key = SCALES[s].key; applyScale(s);
  if (ctx) {
    const now = ctx.currentTime;
    for (const b of BOWLS) { b.osc.frequency.setTargetAtTime(rootHz() * b.ratio, now, 0.03); b.part.frequency.setTargetAtTime(rootHz() * b.ratio * PARTIAL, now, 0.03); }
    ref.frequency.setTargetAtTime(rootHz(), now, 0.03);
    engine.set({ low: 60 + key + 12 * rng()[0], high: 60 + key + 12 * rng()[1], root: key });
  }
  refresh(); buildTicks();
}
function tick() {
  try {
    const H = window.Capacitor && Capacitor.Plugins && Capacitor.Plugins.Haptics;
    if (H) H.impact({ style: 'LIGHT' }); else if (navigator.vibrate) navigator.vibrate(8);
  } catch (e) {}
}
function lowHint() {
  const low = 60 + key + 12 * rng()[0] < 48, el = $('lowHint');
  clearTimeout(lowTimer);
  el.hidden = !low;
  if (low) lowTimer = setTimeout(() => { el.hidden = true; }, 5000);
}
$('snapAmt').addEventListener('input', e => { snapAmt = e.target.value / 100; save(); });
// Thumb gate: hold anywhere on the scope screen to let the Beam sound.
const tube = document.querySelector('.tube');
const gateUp = () => { gateHeld = false; tube.classList.remove('held'); };
tube.addEventListener('pointerdown', e => { if (!beamOn || !gateOn || (e.pointerType === 'mouse' && e.button !== 0)) return; e.preventDefault(); try { tube.setPointerCapture(e.pointerId); } catch (_) {} gateHeld = true; tube.classList.add('held'); });
['pointerup', 'pointercancel', 'lostpointercapture'].forEach(ev => tube.addEventListener(ev, gateUp));
function renderGate() { document.querySelectorAll('[data-gate]').forEach(b => b.setAttribute('aria-pressed', (b.dataset.gate === 'on') === gateOn)); }
document.querySelectorAll('[data-gate]').forEach(b => b.addEventListener('click', () => { gateOn = b.dataset.gate === 'on'; gateUp(); renderGate(); save(); }));
function setSpan(n) {
  const was = span;
  span = Math.max(MIN_SPAN, Math.min(MAX_SPAN, n));
  if (span > was) lowHint();
  if (engine) engine.set({ low: 60 + key + 12 * rng()[0], high: 60 + key + 12 * rng()[1] });
  buildTicks(); save();
}
$('rngDown').addEventListener('click', () => setSpan(span - 1));
$('rngUp').addEventListener('click', () => setSpan(span + 1));
document.querySelectorAll('[data-scale]').forEach(x => x.addEventListener('click', () => setScale(x.dataset.scale)));

// strip tick marks follow the visible bowls
const noteOct = n => NAMES[((n % 12) + 12) % 12] + (Math.floor(n / 12) - 1);
function buildTicks() {
  ribbon.querySelectorAll('.tick,.tl,.lane').forEach(n => n.remove()); laneOn = null;
  const [lo, hi] = rng(), base = 60 + key;
  $('rngOut').textContent = span + ' oct';
  $('rngDown').disabled = span <= MIN_SPAN; $('rngUp').disabled = span >= MAX_SPAN;
  ribbon.style.backgroundSize = (100 / span) + '% 100%';
  ribbon.querySelector('.end.l').textContent = span === 1 ? 'Root' : noteOct(base + 12 * lo);
  ribbon.querySelector('.end.r').textContent = span === 1 ? 'Octave' : noteOct(base + 12 * hi);
  if (span > 1) {
    for (let k = lo; k <= hi; k++) {
      for (const b of BOWLS) {
        if (b.name === 'Octave' || !(b.free || unlocked)) continue;
        const p = (k + Math.log2(b.ratio) - lo) / span * 100;
        if (p < 0 || p > 100) continue;
        // note lanes: one band per bowl note, about a semitone wide; the one under the note being played lights up
        const t = document.createElement('i'); t.className = 'lane' + (b.root ? ' root' : ''); t.dataset.k = k + ':' + b.name;
        t.style.left = p + '%'; t.style.width = (100 / (12 * span)) + '%'; t.style.setProperty('--note', b.color);
        ribbon.append(t);
        if (b.root && p > 0 && p < 96) { const l = document.createElement('span'); l.className = 'tl'; l.textContent = noteOct(base + 12 * k); l.style.left = `calc(${p}% + 4px)`; ribbon.append(l); }
      }
    }
    return;
  }
  const marks = unlocked ? BOWLS.filter(b => !b.root && b.name !== 'Octave') : BOWLS.filter(b => ['3rd', '5th', '7th'].includes(b.name));
  for (const b of marks) {
    const p = Math.log2(b.ratio) * 100, t = document.createElement('i'), l = document.createElement('span');
    t.className = 'tick'; t.style.left = p + '%'; t.style.setProperty('--note', b.color);
    l.className = 'tl'; l.textContent = b.name; l.style.left = `calc(${p}% + 4px)`;
    if (p > 85) { l.style.left = 'auto'; l.style.right = `calc(${100 - p}% + 4px)`; }
    ribbon.append(t, l);
  }
}

// ---------- sheets ----------
const LOCK = '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/></svg>';
function openSheet(id) { document.querySelectorAll('.sheet').forEach(s => s.hidden = s.id !== id); if (id === 'sheetBeat') renderBeatSheet(); if (id === 'sheetSound') renderSounds(); $(id).scrollTop = 0; }
function closeSheets() { document.querySelectorAll('.sheet').forEach(s => s.hidden = true); }
document.querySelectorAll('[data-close]').forEach(x => x.addEventListener('click', closeSheets));
const more = () => openSheet('sheetMore');
$('hdrBtn').addEventListener('click', () => openSheet('sheetSound'));
$('inkBtn').addEventListener('click', () => { ink = ink === 'green' ? 'color' : 'green'; g.globalAlpha = 1; g.fillStyle = '#050f09'; g.fillRect(0, 0, canvas.width, canvas.height); refresh(); });
// A locked chip only shows a name and opens the "more" card. There is no sound behind it here.
const lockedChip = name => `<button type="button" class="chip locked" data-more aria-label="${name}, in the app">${LOCK} ${name}</button>`;
function wireMore(root) { root.querySelectorAll('[data-more]').forEach(x => x.addEventListener('click', more)); }

// ---------- sounds: four open voices, the rest locked ----------
const LOCKED_VOICES = ['Seven Suns', 'Moon Drone', 'Nebula Pad', 'Lizard Lead'];
const voiceChips = () => K.PRESETS.map(p => `<button type="button" class="chip" data-voice="${p.id}" aria-pressed="${p.id === voice}">${p.name}</button>`).join('') + LOCKED_VOICES.map(lockedChip).join('');
function setVoice(id) {
  voice = id; try { ensureAudio(); } catch (e) {}
  if (engine) engine.set({ preset: voice });
  document.querySelectorAll('[data-voice]').forEach(o => o.setAttribute('aria-pressed', o.dataset.voice === voice));
  centerVoice(true); save();
}
function wireVoices(el) { el.querySelectorAll('[data-voice]').forEach(c => c.addEventListener('click', () => setVoice(c.dataset.voice))); wireMore(el); }
function renderSounds() { const el = $('voices'); el.innerHTML = voiceChips(); wireVoices(el); }
// The sound scroller on the front: swipe it, tap a name, or step through with the arrows.
function centerVoice(smooth) {
  const row = $('sndRow'), on = row.querySelector('[aria-pressed="true"]'); if (!on) return;
  row.scrollTo({ left: on.offsetLeft - (row.clientWidth - on.offsetWidth) / 2, behavior: smooth ? 'smooth' : 'auto' });
}
function stepVoice(d) { const L = K.PRESETS, i = L.findIndex(p => p.id === voice); setVoice(L[(i + d + L.length) % L.length].id); }
$('sndPrev').addEventListener('click', () => stepVoice(-1)); $('sndNext').addEventListener('click', () => stepVoice(1));
function renderScroller() { const el = $('sndRow'); el.innerHTML = voiceChips(); wireVoices(el); centerVoice(false); }

// ---------- beat: the 808 in 4/4 and 7/4 ----------
const LOCKED_KITS = [['Lofi', 'Dusty, loose and sleepy.'], ['909', 'Four on the floor, bright.']], LOCKED_METERS = ['3/4'];
function renderBeatBar() {
  save();
  const B = Beat.S, el = $('beatBar');
  el.innerHTML = `<div class="bb on"><button type="button" class="pl" id="bbPlay" aria-label="${B.playing ? 'Stop' : 'Play'} the beat">${B.playing ? '<svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor"><rect x="6" y="5" width="4" height="14" rx="1"/><rect x="14" y="5" width="4" height="14" rx="1"/></svg>' : '<svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor"><path d="M7 4.5v15l12-7.5z"/></svg>'}</button><button type="button" class="kt" id="bbKit" aria-label="Kit, 808">808</button><button type="button" class="mt" id="bbMeter" aria-label="Count, ${B.meter} over 4">${B.meter}/4</button><div class="tp" role="group" aria-label="Tempo"><button type="button" id="bbSlow" aria-label="Slower">‹</button><span>${B.bpm}</span><button type="button" id="bbFast" aria-label="Faster">›</button></div></div>`;
  $('bbPlay').addEventListener('click', toggleBeat);
  $('bbKit').addEventListener('click', () => openSheet('sheetBeat'));
  $('bbMeter').addEventListener('click', () => { Beat.setMeter(Beat.S.meter === 4 ? 7 : 4); save(); renderBeatBar(); });
  $('bbSlow').addEventListener('click', () => { Beat.setBpm(Beat.S.bpm - 4); renderBeatBar(); });
  $('bbFast').addEventListener('click', () => { Beat.setBpm(Beat.S.bpm + 4); renderBeatBar(); });
}
function toggleBeat() {
  try { ensureAudio(); } catch (e) { return; }
  if (Beat.S.playing) Beat.stop(); else Beat.start();
  renderBeatBar(); if (!$('sheetBeat').hidden) renderBeatSheet();
}
const PADS = (() => { const p = Beat.PAT['808'][4]; return Array.from({ length: 16 }, (_, i) => p.k.includes(i) ? '#d8679a' : p.s.includes(i) ? '#fff6f2' : (p.h.includes(i) || p.o.includes(i)) ? '#3f93a6' : '#3a3a40'); })();
function renderBeatSheet() {
  const B = Beat.S, ck = '<svg class="ck" viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>';
  $('kits').innerHTML = `<button type="button" class="kit" aria-pressed="true"><div class="ico"><div class="pads">${PADS.map(c => `<i style="background:${c}"></i>`).join('')}</div></div><div><div class="nm">808</div><div class="ds">Deep boom, snappy clap.</div></div>${ck}</button>`
    + LOCKED_KITS.map(([n, d]) => `<button type="button" class="kit locked" data-more aria-label="${n} kit, in the app"><div class="ico">${LOCK.replace(/14/g, '22')}</div><div><div class="nm">${n}</div><div class="ds">${d}</div></div><span class="later">In the app</span></button>`).join('');
  $('meters').innerHTML = Beat.METERS.map(n => `<button type="button" class="meter" data-meter="${n}" aria-pressed="${B.meter === n}"><b>${n}/4</b><span>${Array.from({ length: n }, (_, i) => `<i style="width:${i ? 7 : 10}px;height:${i ? 7 : 10}px;background:${i ? '#a7a39b' : '#fff6f2'}"></i>`).join('')}</span></button>`).join('')
    + LOCKED_METERS.map(m => `<button type="button" class="meter locked" data-more aria-label="${m}, in the app"><b>${m}</b><span>${LOCK}</span></button>`).join('');
  $('bpmOut').textContent = B.bpm;
  $('beatPlay').innerHTML = B.playing ? 'Stop beat' : '<svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor"><path d="M7 4.5v15l12-7.5z"/></svg>Play beat';
  document.querySelectorAll('[data-meter]').forEach(x => x.addEventListener('click', () => { Beat.setMeter(+x.dataset.meter); renderBeatSheet(); renderBeatBar(); }));
  wireMore($('kits')); wireMore($('meters'));
}
$('bpmDown').addEventListener('click', () => { Beat.setBpm(Beat.S.bpm - 2); renderBeatSheet(); renderBeatBar(); });
$('bpmUp').addEventListener('click', () => { Beat.setBpm(Beat.S.bpm + 2); renderBeatSheet(); renderBeatBar(); });
$('beatPlay').addEventListener('click', toggleBeat);
document.querySelectorAll('[data-more]').forEach(x => x.addEventListener('click', more));

// ---------- housekeeping ----------
function fit() {
  px = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = Math.round(canvas.clientWidth * px); canvas.height = Math.round(canvas.clientHeight * px);
  g.lineJoin = 'round'; g.lineCap = 'round'; g.globalAlpha = 1; g.fillStyle = '#050f09'; g.fillRect(0, 0, canvas.width, canvas.height);
  layout();
}
window.addEventListener('resize', fit);
if (window.ResizeObserver) new ResizeObserver(layout).observe(mat);
document.addEventListener('visibilitychange', () => { if (document.hidden) { if (beamOn) toggleBeat_off(); releaseAll(); } });
function toggleBeat_off() { if (beamOn) toggleBeam(); }   // release the camera when the app goes to the background
load();
$('snapAmt').value = Math.round(snapAmt * 100); renderGate();
if (EMBED) { document.body.classList.add('embed'); $('beam').hidden = true; beamMsg = 'Touch the strip to play'; }
fit(); refresh(); layout(); buildTicks(); renderBeatBar(); renderScroller();
if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => centerVoice(false));
requestAnimationFrame(frame);
window.__sb = { BOWLS, play, setScale, get scale() { return scale; }, get ctx() { return ctx; }, get engine() { return engine; }, driveVoice, Beat, setTouch(on, p) { touching = on; touchPos = p; } };

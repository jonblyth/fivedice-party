/* ---------- sound (synthesised, no audio files) ---------- */
const SOUND_KEY = 'fivedice-party-sound';
let soundOn = true; try { soundOn = localStorage.getItem(SOUND_KEY) !== 'off'; } catch (e) {}
let ac = null, master = null, noiseBuf = null;
function build() {
  const A = window.AudioContext || window.webkitAudioContext; if (!A) return null;
  try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch (e) {}
  ac = new A(); master = ac.createGain(); master.gain.value = .7; master.connect(ac.destination);
  noiseBuf = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate);
  const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  return ac;
}
function audio() {
  if (!soundOn) return null;
  try {
    if (!ac || ac.state === 'closed') build();
    if (!ac) return null;
    if (ac.state !== 'running') ac.resume().catch(() => {});
    return ac;
  } catch (e) { return null; }
}
function resetAudio() { if (!ac) return; try { ac.close(); } catch (e) {} ac = null; }
// iPhones only let sound start from a finished tap (touchend/click, not finger-down). Most sounds here come from
// the other phone's moves, with no tap, so every tap re-opens the sound: resume it, and if iOS has left it
// 'interrupted' or it stayed stuck after an earlier tap, replace it with a fresh one while the tap allows it.
function unlock() {
  if (!soundOn) return;
  try {
    if (ac && ac.state !== 'running' && (ac.state !== 'suspended' || Date.now() - (ac.tried || Date.now()) > 1000)) resetAudio();
    if (!ac) build();
    if (!ac || ac.state === 'running') return;
    ac.tried = ac.tried || Date.now();
    ac.resume().catch(() => {});
    const s = ac.createBufferSource(); s.buffer = ac.createBuffer(1, 1, 22050); s.connect(ac.destination); s.start(0);
  } catch (e) {}
}
['touchend', 'click'].forEach(ev => document.addEventListener(ev, unlock, true));
function env(g, t, peak, a, hold, rel) { g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(peak, t + a); g.gain.setValueAtTime(peak, t + a + hold); g.gain.exponentialRampToValueAtTime(.0001, t + a + hold + rel); }
function tone(type, freq, t, dur, peak, dest) { const o = ac.createOscillator(), g = ac.createGain(); o.type = type; o.frequency.setValueAtTime(freq, t); env(g, t, peak, .01, dur * .3, dur * .7); o.connect(g); g.connect(dest || master); o.start(t); o.stop(t + dur + .05); }
function noise(t, dur) { const s = ac.createBufferSource(); s.buffer = noiseBuf; s.loop = true; s.start(t); s.stop(t + dur + .1); return s; }
const filt = (type, f, q = 1) => { const b = ac.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; return b; };
const sfx = {
  chime() { if (!audio()) return; const t = ac.currentTime; [1046.5, 1318.5, 1568, 2093].forEach((f, i) => tone('triangle', f, t + i * .07, .35, .18)); },
  fanfare() { if (!audio()) return; const t = ac.currentTime, lp = filt('lowpass', 2200); lp.connect(master); [[392, 0, .14], [523.3, .15, .14], [659.3, .3, .14], [784, .45, .75]].forEach(([f, s, d]) => [1, 1.006].forEach(k => tone('sawtooth', f * k, t + s, d, .09, lp))); },
  cheer(dur = 2, big = false) {
    if (!audio()) return; const t = ac.currentTime;
    const bp = filt('bandpass', 1100, .6), g = ac.createGain();
    env(g, t, big ? .5 : .32, .3, dur - .9, .6); noise(t, dur).connect(bp); bp.connect(g); g.connect(master);
    const lfo = ac.createOscillator(), lg = ac.createGain(); lfo.frequency.value = 4; lg.gain.value = 350; lfo.connect(lg); lg.connect(bp.frequency); lfo.start(t); lfo.stop(t + dur);
    const lp = filt('lowpass', 1800); lp.connect(master);
    for (let i = 0; i < (big ? 9 : 5); i++) { const s = t + rnd(0, dur * .5), d = rnd(.5, .9), f = rnd(330, 620), o = ac.createOscillator(), og = ac.createGain(); o.type = 'triangle'; o.frequency.setValueAtTime(f, s); o.frequency.exponentialRampToValueAtTime(f * 1.7, s + d * .45); o.frequency.exponentialRampToValueAtTime(f * 1.4, s + d); env(og, s, .05, .08, d * .4, d * .5); o.connect(og); og.connect(lp); o.start(s); o.stop(s + d + .1); }
    const cb = filt('bandpass', 1800, .9); cb.connect(master);
    for (let i = 0; i < (big ? 60 : 30); i++) { const s = t + rnd(.05, dur - .3), cg = ac.createGain(); env(cg, s, rnd(.15, .35), .002, 0, .06); noise(s, .08).connect(cg); cg.connect(cb); }
  },
  whoosh() { if (!audio()) return; const t = ac.currentTime, bp = filt('bandpass', 500, 1.4), g = ac.createGain(); bp.frequency.setValueAtTime(400, t + .75); bp.frequency.exponentialRampToValueAtTime(2400, t + 1.6); env(g, t + .75, .35, .3, .2, .4); noise(t + .75, 1).connect(bp); bp.connect(g); g.connect(master); },
  rattle() { if (!audio()) return; const t = ac.currentTime, bp = filt('bandpass', 2600, 1.5); bp.connect(master); for (let i = 0; i < 9; i++) { const s = t + i * .06 + rnd(0, .03), g = ac.createGain(); env(g, s, rnd(.2, .45), .001, 0, .035); noise(s, .05).connect(g); g.connect(bp); } },
  drumroll() { if (!audio()) return; const t = ac.currentTime, bp = filt('bandpass', 1500, .7); bp.connect(master); for (let i = 0; i < 44; i++) { const s = t + i * .038, g = ac.createGain(); env(g, s, .04 + .3 * (i / 44), .002, 0, .05); noise(s, .07).connect(g); g.connect(bp); } const end = t + 44 * .038, cg = ac.createGain(), hp = filt('highpass', 4000); env(cg, end, .35, .005, .05, .9); noise(end, 1).connect(hp); hp.connect(cg); cg.connect(master); },
  raspberry() {
    if (!audio()) return; const t = ac.currentTime, d = .95;
    const o = ac.createOscillator(); o.type = 'sawtooth'; o.frequency.setValueAtTime(95, t); o.frequency.linearRampToValueAtTime(112, t + .3); o.frequency.exponentialRampToValueAtTime(62, t + d);
    const lp = filt('lowpass', 900, 4), amp = ac.createGain(); amp.gain.value = .5;
    const fl = ac.createOscillator(), fg = ac.createGain(); fl.type = 'square'; fl.frequency.setValueAtTime(27, t); fl.frequency.linearRampToValueAtTime(17, t + d); fg.gain.value = .5; fl.connect(fg); fg.connect(amp.gain);
    const nb = filt('bandpass', 600, 1.2), ng = ac.createGain(); ng.gain.value = .35; noise(t, d).connect(nb); nb.connect(ng); ng.connect(amp);
    const out = ac.createGain(); env(out, t, .6, .04, d - .3, .25);
    o.connect(lp); lp.connect(amp); amp.connect(out); out.connect(master); o.start(t); fl.start(t); o.stop(t + d + .05); fl.stop(t + d + .05);
  },
  trombone() {
    if (!audio()) return; const t = ac.currentTime;
    [[293.7, 0, .42], [277.2, .45, .42], [261.6, .9, .42], [246.9, 1.35, 1.3]].forEach(([f, s, d], i) => {
      const st = t + s, o = ac.createOscillator(); o.type = 'sawtooth'; o.frequency.setValueAtTime(f, st);
      if (i === 3) { const v = ac.createOscillator(), vg = ac.createGain(); v.frequency.value = 5.5; vg.gain.setValueAtTime(0, st); vg.gain.linearRampToValueAtTime(7, st + .4); v.connect(vg); vg.connect(o.frequency); v.start(st); v.stop(st + d + .1); o.frequency.linearRampToValueAtTime(f * .96, st + d); }
      const lp = filt('lowpass', 350, 6); lp.frequency.setValueAtTime(350, st); lp.frequency.exponentialRampToValueAtTime(1500, st + .15); lp.frequency.exponentialRampToValueAtTime(600, st + d);
      const g = ac.createGain(); env(g, st, .22, .03, d * .6, d * .35); o.connect(lp); lp.connect(g); g.connect(master); o.start(st); o.stop(st + d + .1);
    });
  },
};
/* sounds for the emoji messages */
const shaper = k => { const w = ac.createWaveShaper(), c = new Float32Array(1024); for (let i = 0; i < 1024; i++) { const x = i / 511.5 - 1; c[i] = Math.tanh(k * x) / Math.tanh(k); } w.curve = c; return w; };
function echo(time, fb, wet) { const inp = ac.createGain(), d = ac.createDelay(1), f = ac.createGain(), w = ac.createGain(); d.delayTime.value = time; f.gain.value = fb; w.gain.value = wet; inp.connect(master); inp.connect(d); d.connect(f); f.connect(d); d.connect(w); w.connect(master); return inp; }
// One voiced syllable: a buzz shaped by formant filters (the vowel), with a breathy 'h' in front.
function syl(t, dur, f0a, f0b, F, peak, dest, vib, breath = .4) {
  const out = dest || master, o = ac.createOscillator(), g = ac.createGain();
  o.type = 'sawtooth'; o.frequency.setValueAtTime(f0a, t); o.frequency.exponentialRampToValueAtTime(f0b, t + dur);
  if (vib) { const l = ac.createOscillator(), lg = ac.createGain(); l.frequency.value = vib[0]; lg.gain.value = vib[1]; l.connect(lg); lg.connect(o.frequency); l.start(t); l.stop(t + dur + .05); }
  env(g, t, peak, Math.min(.04, dur * .25), dur * .45, dur * .4);
  F.forEach(([f, q, a]) => { const b = filt('bandpass', f, q), ga = ac.createGain(); ga.gain.value = a; o.connect(b); b.connect(ga); ga.connect(g); });
  g.connect(out); o.start(t); o.stop(t + dur + .05);
  if (breath) { const h = ac.createGain(), bp = filt('bandpass', F[1][0], 1.2); env(h, t - .035, peak * breath, .01, .01, .05); noise(t - .035, .1).connect(bp); bp.connect(h); h.connect(out); }
}
// Play a sound at its own volume: everything it builds during the call feeds a gain instead of the main output.
const level = (k, f) => function () { if (!audio()) return; const m = master, g = ac.createGain(); g.gain.value = k; g.connect(m); master = g; try { f(); } finally { master = m; } };
const LEVELS = { roar: .28, snore: 1.3, childLaugh: 1, giantLaugh: .55, cackle: .4, elephant: .38, sob: .6, ragtime: 1, boing: .7 };
Object.assign(sfx, Object.fromEntries(Object.entries({
  roar() {
    if (!audio()) return; const t = ac.currentTime + .03, d = 2.3;
    const sh = shaper(6), lp = filt('lowpass', 500, 2), out = ac.createGain(), rasp = ac.createGain();
    lp.frequency.setValueAtTime(350, t); lp.frequency.exponentialRampToValueAtTime(2200, t + .5); lp.frequency.exponentialRampToValueAtTime(900, t + 1.5); lp.frequency.exponentialRampToValueAtTime(300, t + d);
    rasp.gain.value = .6; const lfo = ac.createOscillator(), lg = ac.createGain(); lfo.type = 'square'; lfo.frequency.setValueAtTime(38, t); lfo.frequency.linearRampToValueAtTime(24, t + d); lg.gain.value = .4; lfo.connect(lg); lg.connect(rasp.gain);
    [1, 1.013, .5].forEach(k => { const o = ac.createOscillator(); o.type = 'sawtooth'; o.frequency.setValueAtTime(70 * k, t); o.frequency.exponentialRampToValueAtTime(150 * k, t + .45); o.frequency.exponentialRampToValueAtTime(120 * k, t + 1.3); o.frequency.exponentialRampToValueAtTime(60 * k, t + d); o.connect(rasp); o.start(t); o.stop(t + d + .1); });
    const nb = filt('bandpass', 700, .8), ng = ac.createGain(); ng.gain.value = .5; noise(t, d).connect(nb); nb.connect(ng); ng.connect(rasp);
    rasp.connect(sh); sh.connect(lp); lp.connect(out); env(out, t, .55, .22, 1.1, .9); out.connect(master);
    lfo.start(t); lfo.stop(t + d + .1);
  },
  snore() {
    if (!audio()) return; const t0 = ac.currentTime + .03;
    for (let i = 0; i < 2; i++) {
      const t = t0 + i * 2.3;
      // in: a fluttering rumble
      const o = ac.createOscillator(), og = ac.createGain(), am = ac.createGain(), lp = filt('lowpass', 420, 3), out = ac.createGain();
      o.type = 'sawtooth'; o.frequency.setValueAtTime(65, t); o.frequency.linearRampToValueAtTime(80, t + 1.2); og.gain.value = .5; o.connect(og); og.connect(am);
      const nb = filt('bandpass', 280, 1.5); noise(t, 1.3).connect(nb); nb.connect(am);
      am.gain.value = .5; const fl = ac.createOscillator(), fg = ac.createGain(); fl.type = 'triangle'; fl.frequency.value = 30; fg.gain.value = .5; fl.connect(fg); fg.connect(am.gain);
      am.connect(lp); lp.connect(out); env(out, t, .8, .9, .1, .3); out.connect(master);
      o.start(t); o.stop(t + 1.4); fl.start(t); fl.stop(t + 1.4);
      // out: a breathy whistle
      const w = ac.createOscillator(), wg = ac.createGain(); w.type = 'sine'; w.frequency.setValueAtTime(1300, t + 1.45); w.frequency.exponentialRampToValueAtTime(700, t + 2.1); env(wg, t + 1.45, .06, .15, .2, .3); w.connect(wg); wg.connect(master); w.start(t + 1.45); w.stop(t + 2.2);
      const hb = filt('bandpass', 1200, .7), hg = ac.createGain(); env(hg, t + 1.4, .14, .15, .25, .3); noise(t + 1.4, .75).connect(hb); hb.connect(hg); hg.connect(master);
    }
  },
  childLaugh() {
    if (!audio()) return; const t = ac.currentTime + .06, F = [[420, 5, 2.5], [2700, 7, 1.6], [3400, 8, .8]];
    for (let i = 0; i < 8; i++) { const f = 560 - i * 14 + rnd(-15, 15); syl(t + i * .14 + (i > 4 ? .04 : 0), .1, f * 1.12, f * .92, F, .5, null, null, .5); }
    const g = ac.createGain(), b = filt('bandpass', 2200, 1.5); env(g, t + 1.3, .12, .08, .05, .15); noise(t + 1.3, .3).connect(b); b.connect(g); g.connect(master);
  },
  giantLaugh() {
    if (!audio()) return; const t = ac.currentTime + .06, F = [[480, 4, 3], [820, 6, 2], [2500, 8, .5]], e = echo(.18, .35, .5);
    for (let i = 0; i < 4; i++) { const f = 105 - i * 6; syl(t + i * .42, .34, f * 1.1, f * .85, F, .9, e, [5, 2], .25); }
  },
  cackle() {
    if (!audio()) return; const t = ac.currentTime + .06, F = [[700, 5, 2], [1900, 8, 2.2], [2900, 9, 1]], sh = shaper(2.5), pre = ac.createGain();
    pre.connect(sh); sh.connect(master);
    for (let i = 0; i < 11; i++) { const f = 850 + Math.sin(i / 10 * Math.PI) * 300; syl(t + i * .1, .075, f * 1.05, f * .95, F, .5, pre, null, .6); }
    syl(t + 1.18, .65, 1150, 700, F, .55, pre, [9, 40], .3);
  },
  elephant() {
    if (!audio()) return; const t = ac.currentTime + .03, d = 1.5, sh = shaper(5), bp = filt('bandpass', 1300, .7), hp = filt('highpass', 300), out = ac.createGain();
    const vib = ac.createOscillator(), vg = ac.createGain(); vib.frequency.value = 7; vg.gain.value = 18; vib.connect(vg);
    [[1, 'sawtooth', .6], [1.006, 'sawtooth', .5], [2.01, 'square', .2]].forEach(([k, type, a]) => {
      const o = ac.createOscillator(), g = ac.createGain(); o.type = type;
      o.frequency.setValueAtTime(260 * k, t); o.frequency.exponentialRampToValueAtTime(560 * k, t + .18); o.frequency.linearRampToValueAtTime(600 * k, t + .9); o.frequency.exponentialRampToValueAtTime(380 * k, t + d);
      vg.connect(o.frequency); g.gain.value = a; o.connect(g); g.connect(sh); o.start(t); o.stop(t + d + .1);
    });
    const nb = filt('bandpass', 2500, 1), ng = ac.createGain(); ng.gain.value = .3; noise(t, d).connect(nb); nb.connect(ng); ng.connect(sh);
    sh.connect(hp); hp.connect(bp); bp.connect(out); env(out, t, .5, .05, d - .5, .4); out.connect(master); vib.start(t); vib.stop(t + d + .1);
  },
  sob() {
    if (!audio()) return; const t = ac.currentTime + .06, A = [[850, 5, 2.4], [1250, 6, 1.8], [2900, 8, .8]], U = [[400, 5, 2.4], [900, 6, 1.4], [2600, 8, .6]];
    [0, .2, .38].forEach((s, i) => syl(t + s, .1, 480 + i * 40, 560 + i * 40, U, .35, null, null, .9)); // hiccupping breaths in
    syl(t + .65, 1.5, 720, 430, A, .6, null, [6, 22], .5);                                         // a long wail
    [2.3, 2.48, 2.64].forEach((s, i) => syl(t + s, .12, 520 - i * 30, 430 - i * 30, U, .3, null, null, .8)); // little sobs
  },
  ragtime() {
    if (!audio()) return; const t = ac.currentTime + .05, s16 = .1, bus = ac.createGain(), lp = filt('lowpass', 3800); bus.gain.value = .55; bus.connect(lp); lp.connect(master);
    const key = (n, at, len, v) => { const f = 440 * Math.pow(2, (n - 69) / 12); [[1, 'triangle', v], [1.0025, 'triangle', v * .7], [2, 'sine', v * .35], [3, 'sine', v * .12]].forEach(([k, type, a]) => { const o = ac.createOscillator(), g = ac.createGain(); o.type = type; o.frequency.value = f * k; g.gain.setValueAtTime(.0001, at); g.gain.exponentialRampToValueAtTime(a, at + .006); g.gain.exponentialRampToValueAtTime(a * .3, at + .12); g.gain.exponentialRampToValueAtTime(.0001, at + .12 + len); o.connect(g); g.connect(bus); o.start(at); o.stop(at + len + .15); }); };
    // stride left hand: bass, chord, bass, chord; the right hand syncopates over the top
    const bars = [
      { lh: [36, [52, 55, 60], 43, [52, 55, 60]], rh: [[0, 76], [1, 79], [3, 84], [4, 83], [5, 84], [7, 88]] },
      { lh: [41, [57, 60, 65], 36, [57, 60, 65]], rh: [[0, 89], [2, 88], [3, 86], [4, 84], [6, 81], [7, 77]] },
      { lh: [43, [53, 59, 62], 38, [53, 59, 62]], rh: [[0, 79], [1, 83], [3, 86], [4, 89], [5, 88], [7, 86]] },
      { lh: [36, [52, 55, 60], [36, 48]], rh: [[0, 84], [2, 79], [3, 76], [4, [72, 76, 79, 84]]] },
    ];
    bars.forEach((b, i) => {
      const t0 = t + i * 8 * s16;
      b.lh.forEach((n, j) => { const at = t0 + j * 2 * s16, last = i === 3 && j === 2; [].concat(n).forEach(m => key(m, at, last ? .9 : Array.isArray(n) ? .12 : .3, Array.isArray(n) && !last ? .13 : .26)); });
      b.rh.forEach(([st, n]) => [].concat(n).forEach(m => key(m, t0 + st * s16, i === 3 && st === 4 ? 1 : .22, .24)));
    });
  },
  boing() {
    if (!audio()) return; const t = ac.currentTime + .03, o = ac.createOscillator(), g = ac.createGain(), l = ac.createOscillator(), lg = ac.createGain();
    o.type = 'triangle'; o.frequency.setValueAtTime(140, t); o.frequency.exponentialRampToValueAtTime(420, t + .12); o.frequency.exponentialRampToValueAtTime(300, t + .8);
    l.frequency.value = 16; lg.gain.setValueAtTime(90, t); lg.gain.exponentialRampToValueAtTime(2, t + .8); l.connect(lg); lg.connect(o.frequency);
    env(g, t, .45, .01, .1, .7); o.connect(g); g.connect(master); o.start(t); o.stop(t + .9); l.start(t); l.stop(t + .9);
  },
}).map(([n, f]) => [n, level(LEVELS[n], f)])));
function setSound(on) { soundOn = on; try { localStorage.setItem(SOUND_KEY, on ? 'on' : 'off'); } catch (e) {} if (on) sfx.chime(); }

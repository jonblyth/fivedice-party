/* Celebrations (canvas confetti, fireworks, emoji rain, shouts), as in Henry Fivedice Duo. */
const cv = document.getElementById('fx'), cx = cv.getContext('2d');
let parts = [], running = false, W = 0, H = 0, lastFx = '';
function sizeFx() { const d = devicePixelRatio || 1; W = innerWidth; H = innerHeight; cv.width = W * d; cv.height = H * d; cx.setTransform(d, 0, 0, d, 0, 0); }
addEventListener('resize', sizeFx); sizeFx();
function runFx() {
  if (running) return; running = true;
  let last = performance.now();
  const step = t => {
    const k = Math.min(3, (t - last) / 16.7); last = t;
    cx.clearRect(0, 0, W, H);
    parts = parts.filter(q => {
      q.vx *= Math.pow(q.drag, k); q.vy = q.vy * Math.pow(q.drag, k) + q.g * k;
      q.x += q.vx * k; q.y += q.vy * k; q.rot += q.vr * k; q.life -= 16.7 * k;
      if (q.life <= 0 || q.y > H + 100) return false;
      cx.save();
      cx.globalAlpha = q.fade ? Math.min(1, q.life / q.max * 1.6) : Math.min(1, q.life / 600);
      cx.translate(q.x, q.y); cx.rotate(q.rot);
      if (q.t === 'rect') { cx.scale(1, Math.cos(q.rot * 3)); cx.fillStyle = q.c; cx.fillRect(-q.s / 2, -q.s / 4, q.s, q.s / 2); }
      else if (q.t === 'drop') { cx.strokeStyle = q.c; cx.lineWidth = 2.5; cx.lineCap = 'round'; cx.beginPath(); cx.moveTo(0, 0); cx.lineTo(0, -q.s); cx.stroke(); }
      else if (q.t === 'dot') { cx.fillStyle = q.c; cx.beginPath(); cx.arc(0, 0, q.s, 0, 7); cx.fill(); }
      else { cx.font = `${q.s}px "Apple Color Emoji","Segoe UI Emoji",sans-serif`; cx.textAlign = 'center'; cx.textBaseline = 'middle'; cx.fillText(q.e, 0, 0); }
      cx.restore();
      return true;
    });
    if (parts.length) requestAnimationFrame(step); else { running = false; cx.clearRect(0, 0, W, H); }
  };
  requestAnimationFrame(step);
}
const add = q => parts.push(Object.assign({ rot: 0, vr: 0, drag: .99, g: .3, max: q.life }, q));
const FX = {
  confetti(colors) {
    const sp = Math.sqrt(H * .62);
    for (const side of [0, 1]) for (let i = 0; i < 70; i++) {
      const a = side ? -2.1 + rnd(-.3, .3) : -1.05 + rnd(-.3, .3), v = rnd(.55, 1.08) * sp;
      add({ t: 'rect', x: side ? W + 10 : -10, y: H * .85, vx: Math.cos(a) * v, vy: Math.sin(a) * v, g: .32, drag: .982, vr: rnd(-.25, .25), s: rnd(8, 13), c: pickOne(colors), life: 4800 });
    }
    runFx();
  },
  rain(colors, emoji) {
    for (let i = 0; i < 28; i++) add({ t: 'emoji', e: pickOne(emoji), x: rnd(0, W), y: -rnd(40, H * .7), vx: rnd(-.5, .5), vy: rnd(2, 4.5), g: .05, drag: .994, vr: rnd(-.04, .04), s: rnd(32, 60), life: 6500 });
    runFx();
  },
  fireworks(colors) {
    for (let b = 0; b < 5; b++) setTimeout(() => {
      const x = rnd(.18, .82) * W, y = rnd(.14, .45) * H, c = pickOne(colors), n = 60;
      for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2, v = rnd(2, 6); add({ t: 'dot', x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, g: .06, drag: .955, s: rnd(2, 3.4), c: i % 5 ? c : css('--gold'), life: rnd(1100, 1700), fade: true }); }
      runFx();
    }, b * 260);
  },
  flyby(colors, emoji) {
    const el = document.createElement('div');
    el.className = 'fly'; el.textContent = pickOne(emoji || ['👍', '🙌', '🔥', '😎', '🤘', '💪']);
    document.body.append(el); el.addEventListener('animationend', () => el.remove());
  },
};
function shout(title, sub, p, small) {
  const el = document.createElement('div');
  el.className = 'shout' + (small ? ' small' : ''); el.style.cssText = pv(p);
  el.innerHTML = `<b>${esc(title)}</b>${sub ? `<span>${esc(sub)}</span>` : ''}`;
  document.body.append(el); setTimeout(() => el.remove(), 2300);
}
function celebrate(tier, p, title, sub, emoji) {
  shout(title, sub, p, tier === 1);
  if (tier === 1) sfx.chime();
  else if (tier === 2) { sfx.chime(); sfx.cheer(2); }
  else { sfx.fanfare(); sfx.cheer(3.2, true); }
  if (calm) return;
  const colors = [css(`--c-${p.color}`), css('--gold'), ...COLORS.map(c => css(`--c-${c[0]}`)).filter((_, i) => i % 3 === 0)];
  if (tier === 1) return FX.flyby(colors);
  if (tier === 3) { FX.confetti(colors); FX.fireworks(colors); FX.rain(colors, emoji || ['🎉', '🎲', '⭐']); return; }
  const names = Object.keys(FX).filter(n => n !== lastFx);
  lastFx = pickOne(names);
  FX[lastFx](colors, lastFx === 'rain' ? (emoji || ['🎲', '⭐', '🎉', '✨']) : undefined);
}


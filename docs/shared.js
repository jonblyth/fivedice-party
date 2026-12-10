/* Fivedice Party: what the iPad (index.html) and the phones (play.html) share. */

/* ---------- where the game service lives ---------- */
// On this computer or the home network (testing), the service runs next to the page on port 8787.
const LOCAL = location.hostname === 'localhost' || /^(127|10|192\.168|172\.(1[6-9]|2\d|3[01]))\./.test(location.hostname);
const API = LOCAL ? `http://${location.hostname}:8787` : 'https://fivedice-party.snowy-violet-a550.workers.dev';
const MAX_PLAYERS = 6;

/* ---------- small helpers ---------- */
const COLORS = [['red','Red'],['blue','Blue'],['green','Green'],['yellow','Yellow'],['purple','Purple'],['orange','Orange'],['pink','Pink'],['teal','Teal']];
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const esc = s => String(s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const pv = p => `--pc:var(--c-${p.color});--ps:var(--c-${p.color}-soft);--pi:var(--c-${p.color}-ink)`;
const css = name => getComputedStyle(document.documentElement).getPropertyValue(name).trim();
const rnd = (a, b) => a + Math.random() * (b - a);
const pickOne = a => a[Math.floor(Math.random() * a.length)];
const d6 = () => 1 + crypto.getRandomValues(new Uint32Array(1))[0] % 6;
const PIPS = { 1: [[2,2]], 2: [[1,1],[3,3]], 3: [[1,1],[2,2],[3,3]], 4: [[1,1],[3,1],[1,3],[3,3]], 5: [[1,1],[3,1],[2,2],[1,3],[3,3]], 6: [[1,1],[3,1],[1,2],[3,2],[1,3],[3,3]] };
const LOGO = '<svg viewBox="0 0 40 40" aria-hidden="true"><rect x="2" y="2" width="36" height="36" rx="10" fill="var(--c-red)"/><g fill="var(--c-red-ink)"><circle cx="12" cy="12" r="3.4"/><circle cx="28" cy="12" r="3.4"/><circle cx="20" cy="20" r="3.4"/><circle cx="12" cy="28" r="3.4"/><circle cx="28" cy="28" r="3.4"/></g></svg>';
// a player's die-shaped badge with their initial
const badge = p => `<span class="badge" style="${pv(p)}">${esc([...p.name][0].toUpperCase())}</span>`;
const store = {
  get(k) { try { return JSON.parse(localStorage.getItem(k)); } catch (e) { return null; } },
  set(k, v) { try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} },
};
function toast(msg) {
  document.querySelectorAll('.toast').forEach(t => t.remove());
  const el = document.createElement('div'); el.className = 'toast'; el.textContent = msg; el.setAttribute('role', 'status');
  document.body.append(el); setTimeout(() => el.remove(), 3200);
}

/* ---------- talking to the service ---------- */
async function api(path, body) {
  let r;
  try { r = await fetch(API + path, body === undefined ? {} : { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }); }
  catch (e) { const err = new Error('Can’t reach the game server. Check your connection.'); err.status = 0; throw err; }
  const d = await r.json().catch(() => ({}));
  if (!r.ok) { const err = new Error(d.error || 'Something went wrong'); err.status = r.status; err.data = d; throw err; }
  return d;
}

// One party, kept in step with the service. `onState(state, prev)` runs after every change, from here or from
// another screen; `onMessage` gets anything else the service sends (emotes). Changes made here show straight away
// and are then sent; if another screen changed the game first, theirs wins and this one sees the result.
class Party {
  constructor(code, token, { onState, onMessage, onStatus } = {}) {
    Object.assign(this, { code, token, onState, onMessage, onStatus, state: null, v: 0, ws: null, live: false, pending: 0, held: null, queue: Promise.resolve() });
  }
  set(state, v) {
    const prev = this.state;
    this.state = state; if (v != null) this.v = v;
    this.onState?.(state, prev);
  }
  async load() { const d = await api(`/api/parties/${this.code}`); if (d.v > this.v && !this.pending) this.set(d.state, d.v); return d; }
  incoming(d) {
    if (!d) return;
    if (!d.state) return this.onMessage?.(d);
    if (d.v <= this.v) return;
    if (this.pending) { this.held = d; return; }
    this.set(d.state, d.v);
  }
  commit(mutate) {
    const next = structuredClone(this.state);
    mutate(next);
    this.set(next);
    this.pending++;
    this.queue = this.queue.then(async () => {
      try { const r = await api(`/api/parties/${this.code}/update`, { token: this.token, v: this.v, state: next }); this.v = r.v; }
      catch (e) {
        if (e.status === 409 && e.data && e.data.state) { this.held = null; this.set(e.data.state, e.data.v); }
        else { toast(e.message); this.load().catch(() => {}); }
      } finally {
        if (--this.pending === 0 && this.held && this.held.v > this.v) { const h = this.held; this.held = null; this.set(h.state, h.v); }
      }
    });
    return this.queue;
  }
  connect() {
    if (this.closed || document.hidden) return;
    this.disconnect();
    const s = new WebSocket(API.replace(/^http/, 'ws') + `/api/parties/${this.code}/ws?token=${this.token || ''}`);
    this.ws = s;
    s.onopen = () => { this.live = true; this.onStatus?.(true); };
    s.onmessage = e => { if (this.ws !== s || e.data === 'pong') return; try { this.incoming(JSON.parse(e.data)); } catch (err) { console.error(err); } };
    s.onclose = () => { if (this.ws !== s) return; this.ws = null; this.live = false; this.onStatus?.(false); clearInterval(this.ping); if (!document.hidden && !this.closed) this.retry = setTimeout(() => this.connect(), 2500); };
    this.ping = setInterval(() => { if (s.readyState === 1) s.send('ping'); }, 20000);
  }
  disconnect() {
    clearInterval(this.ping); clearTimeout(this.retry);
    if (this.ws) { const s = this.ws; this.ws = null; try { s.close(); } catch (e) {} }
    if (this.live) { this.live = false; this.onStatus?.(false); }
  }
  close() { this.closed = true; this.disconnect(); }
}

/* ---------- keep the screen on, and reconnect when the app comes back ---------- */
let wakeLock = null;
async function wake() { try { if (!wakeLock && navigator.wakeLock && !document.hidden) { wakeLock = await navigator.wakeLock.request('screen'); wakeLock.addEventListener('release', () => wakeLock = null); } } catch (e) {} }
document.addEventListener('pointerdown', wake);

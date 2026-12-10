/* Fivedice Party: the game rules, shared by the iPad and the phones. Scoring is the same as Henry Fivedice Duo. */

/* ---------- boxes ---------- */
const UPPER = [1,2,3,4,5,6].map((n, i) => ({ id: ['ones','twos','threes','fours','fives','sixes'][i], label: ['Ones','Twos','Threes','Fours','Fives','Sixes'][i], face: n, type: 'face', hint: `Add up the ${n}s` }));
const LOWER = [
  { id: 'three',  label: '3 of a kind',    short: '3 of a kind', type: 'sum',   hint: 'Total of all dice' },
  { id: 'four',   label: '4 of a kind',    short: '4 of a kind', type: 'sum',   hint: 'Total of all dice' },
  { id: 'full',   label: 'Full house',     short: 'Full house',  type: 'fixed', val: 25, hint: '3 + 2 of a kind · 25' },
  { id: 'small',  label: 'Small straight', short: 'Sm straight', type: 'fixed', val: 30, hint: '4 in a row · 30' },
  { id: 'large',  label: 'Large straight', short: 'Lg straight', type: 'fixed', val: 40, hint: '5 in a row · 40' },
  { id: 'wowzer', label: 'Wowzer',         short: 'Wowzer',      type: 'fixed', val: 50, hint: 'Five of a kind' },
  { id: 'chance', label: 'Chance',         short: 'Chance',      type: 'sum',   hint: 'Total of all dice' },
];
const CATS = [...UPPER, ...LOWER];
const WB = { id: 'wb', label: 'Wowzer bonus', short: 'Wowzer bonus', type: 'bonus' };
const byId = Object.fromEntries([...CATS, WB].map(c => [c.id, c]));

/* ---------- pictures ---------- */
const die = n => `<svg viewBox="0 0 20 20" aria-hidden="true"><rect x="1" y="1" width="18" height="18" rx="4.5" fill="var(--surface)" stroke="var(--muted)" stroke-width="1.4"/>${PIPS[n].map(([x, y]) => `<circle cx="${x * 5}" cy="${y * 5}" r="1.9" fill="var(--fg)"/>`).join('')}</svg>`;
const bigDie = (n, held) => `<svg viewBox="0 0 20 20" aria-hidden="true"><rect x="1" y="1" width="18" height="18" rx="4" fill="${held ? 'var(--pc)' : 'var(--die)'}" stroke="${held ? 'var(--pc)' : 'var(--line)'}" stroke-width="1"/>${PIPS[n].map(([x, y]) => `<circle cx="${x * 5}" cy="${y * 5}" r="1.85" fill="${held ? 'var(--pi)' : 'var(--pip)'}"/>`).join('')}</svg>`;
const CROWN = cls => `<svg class="crown ${cls}" viewBox="0 0 26 20" aria-label="Leading"><path d="M2.5 17.5 1.5 5l6.5 5.5L13 1.5l5 9 6.5-5.5-1 12.5z" fill="var(--gold)" stroke="var(--gold-edge)" stroke-width="1.3" stroke-linejoin="round"/><circle cx="13" cy="12.5" r="1.8" fill="var(--c-red)"/></svg>`;

/* ---------- scoring ---------- */
const counts = d => { const c = [0, 0, 0, 0, 0, 0, 0]; d.forEach(x => c[x]++); return c; };
const isWowzer = d => d.every(x => x === d[0]);
// Score for a box from these dice. After a Wowzer of 50 (or a scratched one), another five of a kind is a "joker":
// it fills Full house and the straights at full value.
function scoreFor(c, d, p) {
  const n = counts(d), sum = d.reduce((a, b) => a + b, 0), joker = isWowzer(d) && p.scores.wowzer != null;
  const run = len => [1, 2, 3, 4, 5, 6].map(f => n[f] ? 1 : 0).join('').includes('1'.repeat(len));
  switch (c.id) {
    case 'three': return n.some(k => k >= 3) ? sum : 0;
    case 'four': return n.some(k => k >= 4) ? sum : 0;
    case 'full': return (n.includes(3) && n.includes(2)) || joker ? 25 : 0;
    case 'small': return run(4) || joker ? 30 : 0;
    case 'large': return run(5) || joker ? 40 : 0;
    case 'wowzer': return isWowzer(d) ? 50 : 0;
    case 'chance': return sum;
    default: return n[c.face] * c.face;
  }
}
function totals(p) {
  const v = id => p.scores[id] ?? 0;
  const up = UPPER.reduce((a, c) => a + v(c.id), 0);
  const par = UPPER.reduce((a, c) => a + (p.scores[c.id] != null ? c.face * 3 : 0), 0);
  const upFilled = UPPER.every(c => p.scores[c.id] != null);
  const bonus = up >= 63 ? 35 : 0;
  const low = LOWER.reduce((a, c) => a + v(c.id), 0);
  return { up, par, upFilled, bonus, low, grand: up + bonus + low + p.wb * 100 };
}
const filled = p => CATS.filter(c => p.scores[c.id] != null).length;
// 13 turns each. A Wowzer bonus (another five of a kind after a 50 Wowzer) uses a turn, so a box can end up blank.
const used = p => filled(p) + p.wb;
const finishedS = s => s.players.every(p => used(p) >= 13);
const canBonus = (p, d) => isWowzer(d) && p.scores.wowzer === 50;
const points = (cid, d, p) => cid === 'wb' ? 100 : scoreFor(byId[cid], d, p);
// ids of the players with the top score (none before anyone has scored)
function leadersS(s) {
  const T = s.players.map(p => totals(p).grand), m = Math.max(...T);
  return m > 0 ? s.players.filter((p, i) => T[i] === m).map(p => p.id) : [];
}
// 1st, 2nd… by score, with ties sharing a place
function standings(s) {
  const rows = s.players.map(p => ({ p, t: totals(p).grand })).sort((a, b) => b.t - a.t);
  rows.forEach((r, i) => { r.place = i && r.t === rows[i - 1].t ? rows[i - 1].place : i + 1; });
  return rows;
}

/* ---------- turns ---------- */
// s.order: player ids in playing order. s.turn: index into it. s.roll: the dice for the turn under way.
// s.last: the latest score, so every screen can celebrate it.
const newRoll = (id = 0, dice = [1, 2, 3, 4, 5]) => ({ dice, held: [false, false, false, false, false], n: 0, id, log: [] });
const curId = s => s.order[s.turn];
const curP = s => byPid(s, curId(s));
const roundOf = s => Math.min(13, Math.min(...s.players.map(used)) + 1);
function startGame(s) {
  s.players.forEach(p => { p.scores = {}; p.wb = 0; });
  s.phase = 'playing';
  s.turn = 0;
  s.roll = newRoll((s.roll?.id || 0) + 1);
  s.last = null; s.winners = null;
  s.history = []; // everyone's total at the end of each round, for the round-by-round commentary
  s.game = (s.game || 0) + 1;
}
// Each change below names the roll it was made against (rollId), so if it's re-applied after another screen saved
// first, it only goes through when nothing has moved on.
const myMove = (s, pid, rollId) => s.phase === 'playing' && curId(s) === pid && s.roll.id === rollId;
function rollDice(s, pid, rollId, fresh) {
  if (!myMove(s, pid, rollId) || s.roll.n >= 3) return false;
  const r = s.roll, keep = r.held.map(h => r.n > 0 && h);
  r.dice = r.dice.map((v, k) => keep[k] ? v : fresh[k]); r.n++; r.id++;
  r.log.push({ d: [...r.dice], k: keep, id: r.id });
  if (r.n >= 3) r.held = r.held.map(() => false);
}
function holdDie(s, pid, rollId, k, on) {
  if (!myMove(s, pid, rollId) || s.roll.n === 0 || s.roll.n >= 3) return false;
  s.roll.held[k] = on;
}
function scoreBox(s, pid, rollId, cid) {
  if (!myMove(s, pid, rollId) || s.roll.n === 0) return false;
  const p = byPid(s, pid), d = s.roll.dice;
  if (cid === 'wb' ? !canBonus(p, d) : !byId[cid] || p.scores[cid] != null) return false;
  const v = points(cid, d, p), round = roundOf(s);
  if (cid === 'wb') p.wb++; else p.scores[cid] = v;
  s.last = { pid, c: cid, v, id: (s.last?.id || 0) + 1, rolls: s.roll.log, round };
  s.roll = newRoll(s.roll.id + 1, d);
  if (finishedS(s) || roundOf(s) > round) (s.history ||= []).push(Object.fromEntries(s.players.map(q => [q.id, totals(q).grand])));
  if (finishedS(s)) { s.phase = 'over'; s.winners = leadersS(s); return; }
  // next player who still has turns left
  do s.turn = (s.turn + 1) % s.order.length; while (used(curP(s)) >= 13);
}

// Fivedice Party: the shared-game service.
// Each party lives in its own Durable Object, named by a 4-letter code. The iPad (the host) creates the party and
// phones join it by name. The apps own the game rules; this service keeps the latest state, checks who is who by
// token, and pushes every change to every connected screen over a WebSocket.
import { DurableObject } from 'cloudflare:workers';

const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ'; // no I or O, so nobody mistakes them for 1 or 0
const newCode = () => Array.from(crypto.getRandomValues(new Uint8Array(4)), b => CODE_CHARS[b % CODE_CHARS.length]).join('');
const newToken = () => Array.from(crypto.getRandomValues(new Uint8Array(24)), b => b.toString(16).padStart(2, '0')).join('');
const json = (data, status = 200) => new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json' } });
const MAX_BODY = 128 * 1024;
const MAX_PLAYERS = 6;
const MAX_NAME = 16;
// Colours handed out in join order. Each player keeps theirs for the whole party.
const COLORS = ['red', 'blue', 'green', 'purple', 'orange', 'pink', 'teal', 'yellow'];
// A party nobody has touched for two days is deleted.
const KEEP_MS = 2 * 24 * 60 * 60 * 1000;

export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    const origin = req.headers.get('Origin') || '';
    const allowed = env.ALLOWED_ORIGINS.split(',');
    const cors = {
      'Access-Control-Allow-Origin': allowed.includes('*') || allowed.includes(origin) ? origin || '*' : allowed[0],
      'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type',
      'Access-Control-Max-Age': '86400',
      Vary: 'Origin',
    };
    if (req.method === 'OPTIONS') return new Response(null, { headers: cors });
    const withCors = res => {
      if (res.status === 101) return res; // WebSocket upgrade
      const r = new Response(res.body, res);
      for (const [k, v] of Object.entries(cors)) r.headers.set(k, v);
      return r;
    };

    if (url.pathname === '/api/parties' && req.method === 'POST') {
      for (let i = 0; i < 8; i++) {
        const code = newCode();
        const stub = env.PARTIES.get(env.PARTIES.idFromName(code));
        const res = await stub.fetch(`https://party/${code}/create`, { method: 'POST' });
        if (res.status !== 409) return withCors(res);
      }
      return withCors(json({ error: 'Couldn’t make a party code. Try again.' }, 500));
    }

    const m = url.pathname.match(/^\/api\/parties\/([A-Za-z]{4})(\/(?:join|update|leave|react|ws))?$/);
    if (!m) return withCors(json({ error: 'not found' }, 404));
    const code = m[1].toUpperCase();
    const stub = env.PARTIES.get(env.PARTIES.idFromName(code));
    const inner = new Request(`https://party/${code}${m[2] || ''}${url.search}`, req);
    return withCors(await stub.fetch(inner));
  },
};

export class Party extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong'));
  }

  async fetch(req) {
    const url = new URL(req.url);
    const [, code, action = ''] = url.pathname.split('/');
    const meta = await this.ctx.storage.get('meta');
    const game = await this.ctx.storage.get('game');

    if (action === 'create') {
      if (meta) return json({ error: 'taken' }, 409);
      const token = newToken();
      const state = { phase: 'lobby', players: [], game: 0 };
      await this.ctx.storage.put('meta', { code, created: Date.now(), host: token, tokens: {} });
      await this.ctx.storage.put('game', { v: 1, state });
      await this.touch();
      return json({ code, token, v: 1, state });
    }
    if (!meta) return json({ error: 'There’s no party with that code' }, 404);

    // who is asking: 'host', a player's id, or null for anyone else
    const who = token => token === meta.host ? 'host' : Object.keys(meta.tokens).find(id => meta.tokens[id] === token) || null;

    if (action === 'ws') {
      if (req.headers.get('Upgrade') !== 'websocket') return json({ error: 'expected websocket' }, 426);
      const role = who(url.searchParams.get('token'));
      const pair = new WebSocketPair();
      this.ctx.acceptWebSocket(pair[1], role === 'host' ? ['host'] : role ? ['p', 'p:' + role] : []);
      pair[1].send(JSON.stringify({ v: game.v, state: game.state }));
      return new Response(null, { status: 101, webSocket: pair[0] });
    }

    if (req.method === 'GET' && !action) return json({ v: game.v, state: game.state });
    if (req.method !== 'POST') return json({ error: 'not found' }, 404);
    const text = await req.text();
    if (text.length > MAX_BODY) return json({ error: 'too big' }, 413);
    let body; try { body = JSON.parse(text || '{}'); } catch (e) { return json({ error: 'bad request' }, 400); }

    if (action === 'join') {
      const state = game.state;
      const name = String(body.name || '').replace(/\s+/g, ' ').trim().slice(0, MAX_NAME);
      if (!name) return json({ error: 'Type your name first' }, 400);
      if (state.phase !== 'lobby') return json({ error: 'This game has already started' }, 409);
      if (state.players.length >= MAX_PLAYERS) return json({ error: 'This party is full (six players)' }, 409);
      if (state.players.some(p => p.name.toLowerCase() === name.toLowerCase())) return json({ error: `Someone’s already called ${name}. Try another name.` }, 409);
      const id = newToken().slice(0, 10), token = newToken();
      const used = new Set(state.players.map(p => p.color));
      const color = COLORS.find(c => !used.has(c));
      const next = structuredClone(state);
      next.players.push({ id, name, color });
      meta.tokens[id] = token;
      await this.ctx.storage.put('meta', meta);
      await this.save(next, game.v + 1);
      return json({ code, id, token, v: game.v + 1, state: next });
    }

    const role = who(body.token);
    if (!role) return json({ error: 'You’re not in this party' }, 403);

    if (action === 'update') {
      if (body.v !== game.v) return json({ error: 'stale', v: game.v, state: game.state }, 409);
      if (!body.state || !Array.isArray(body.state.players)) return json({ error: 'bad state' }, 400);
      await this.save(body.state, game.v + 1);
      return json({ v: game.v + 1 });
    }

    // Leaving the lobby: a phone leaves by itself, or the host removes someone.
    if (action === 'leave') {
      const id = role === 'host' ? String(body.id || '') : role;
      if (game.state.phase !== 'lobby') return json({ error: 'The game has started, so nobody can leave now' }, 409);
      if (!meta.tokens[id]) return json({ ok: true });
      delete meta.tokens[id];
      await this.ctx.storage.put('meta', meta);
      const next = structuredClone(game.state);
      next.players = next.players.filter(p => p.id !== id);
      await this.save(next, game.v + 1);
      return json({ ok: true, v: game.v + 1 });
    }

    // An emote from a phone goes to the big screen.
    if (action === 'react') {
      if (role === 'host') return json({ error: 'only players send emotes' }, 400);
      const r = body.r || {};
      const kind = String(r.kind || '').slice(0, 12), e = String(r.e || '').slice(0, 16), cap = String(r.cap || '').slice(0, 40);
      if (!kind || !e) return json({ error: 'nothing to send' }, 400);
      const react = { id: newToken().slice(0, 12), from: role, kind, e, cap, t: Date.now() };
      const msg = JSON.stringify({ react });
      for (const ws of this.ctx.getWebSockets('host')) { try { ws.send(msg); } catch (err) {} }
      return json({ ok: true, id: react.id });
    }
    return json({ error: 'not found' }, 404);
  }

  async save(state, v) {
    await this.ctx.storage.put('game', { v, state });
    await this.touch();
    const msg = JSON.stringify({ v, state });
    for (const ws of this.ctx.getWebSockets()) { try { ws.send(msg); } catch (e) {} }
  }

  async touch() { await this.ctx.storage.setAlarm(Date.now() + KEEP_MS); }
  async alarm() { await this.ctx.storage.deleteAll(); }

  webSocketClose(ws, code) { try { ws.close(code, 'bye'); } catch (e) {} }
  webSocketError(ws) { try { ws.close(1011, 'error'); } catch (e) {} }
}

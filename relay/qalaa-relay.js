'use strict';
// Qalaa relay (وسيط قلعة). Runs on a small Linux server close to the players (Oracle Cloud Always Free, Jeddah).
// It lets friends join a server on a PC whose internet company blocks port forwarding (CGNAT):
//   player  ->  relay public port (TCP or UDP)  ->  Qalaa app on the owner's PC  ->  game server on 127.0.0.1
// The PC opens the connection out to the relay, so nothing has to be opened on the owner's router.
//
// Security:
// - Only signed-in Qalaa accounts can use it: the app sends its Supabase sign-in token, checked HERE with the
//   project's public signing key (ES256, same as src/core/pass.js). No call to Supabase per login, no secrets on this box.
// - Every account gets its own fixed block of public ports, so the address friends use does not change.
// - The control link and every TCP stream run over TLS (Let's Encrypt). UDP packets carry a per-session id and the
//   relay only accepts them from the address that proved the session key (HMAC), so others cannot inject traffic.
// - Monthly caps per account and in total keep it inside the free 10 TB of Oracle Always Free.
// - No logs of player addresses are written to disk.
// Node 18+, no npm packages.
const tls = require('tls');
const net = require('net');
const dgram = require('dgram');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

const env = process.env;
const CFG = {
  host: env.RELAY_HOST || 'jed.qalaa.org',
  ctlPort: +(env.CTL_PORT || 443),
  udpPort: +(env.UDP_PORT || 443),
  cert: env.TLS_CERT || `/etc/letsencrypt/live/${env.RELAY_HOST || 'jed.qalaa.org'}/fullchain.pem`,
  key: env.TLS_KEY || `/etc/letsencrypt/live/${env.RELAY_HOST || 'jed.qalaa.org'}/privkey.pem`,
  supa: (env.SUPABASE_URL || 'https://zwwnxondttdthxojoyxw.supabase.co').replace(/\/+$/, ''),
  portMin: +(env.PORT_MIN || 20000),
  portMax: +(env.PORT_MAX || 39999),
  block: 10, // public ports per account
  userCap: +(env.USER_CAP_GB || 300) * 1e9, // bytes per account per month
  totalCap: +(env.TOTAL_CAP_GB || 9000) * 1e9, // Oracle Always Free = 10 TB out per month
  maxSessions: +(env.MAX_SESSIONS || 400),
  state: env.STATE_FILE || '/var/lib/qalaa-relay/state.json',
  proOnly: env.PRO_ONLY === '1',
};

// ---------- state (port blocks + monthly usage) ----------
const month = () => new Date().toISOString().slice(0, 7);
let state = { users: {}, nextBlock: 0, month: month(), used: {}, total: 0 };
try { state = { ...state, ...JSON.parse(fs.readFileSync(CFG.state, 'utf8')) }; } catch { /* first run */ }
let dirty = false;
function saveState() {
  if (!dirty) return; dirty = false;
  try { fs.mkdirSync(path.dirname(CFG.state), { recursive: true }); fs.writeFileSync(CFG.state + '.tmp', JSON.stringify(state)); fs.renameSync(CFG.state + '.tmp', CFG.state); } catch (e) { console.error('state save failed', e.message); }
}
setInterval(saveState, 60000).unref();
function rollMonth() { const m = month(); if (state.month !== m) { state.month = m; state.used = {}; state.total = 0; dirty = true; } }
function count(uid, n) { rollMonth(); state.used[uid] = (state.used[uid] || 0) + n; state.total += n; dirty = true; }
function overCap(uid) { rollMonth(); return state.total >= CFG.totalCap || (state.used[uid] || 0) >= CFG.userCap; }
function blockFor(uid) {
  let u = state.users[uid];
  if (!u) {
    const blocks = Math.floor((CFG.portMax - CFG.portMin + 1) / CFG.block);
    const taken = new Set(Object.values(state.users).map((x) => x.block));
    let b = state.nextBlock % blocks; let tries = 0;
    while (taken.has(b) && tries < blocks) { b = (b + 1) % blocks; tries++; }
    if (taken.has(b)) { // full: reuse the block unused for the longest time
      const old = Object.entries(state.users).sort((a, c) => a[1].lastAt - c[1].lastAt)[0];
      b = old[1].block; delete state.users[old[0]];
    }
    u = state.users[uid] = { block: b, lastAt: Date.now() }; state.nextBlock = b + 1;
  }
  u.lastAt = Date.now(); dirty = true;
  return CFG.portMin + u.block * CFG.block;
}

// ---------- sign-in token check (Supabase ES256) ----------
let keys = [];
async function loadKeys() {
  try {
    const r = await fetch(`${CFG.supa}/auth/v1/.well-known/jwks.json`, { signal: AbortSignal.timeout(10000) });
    const j = await r.json();
    const k = (j.keys || []).filter((x) => x.kty === 'EC' && x.crv === 'P-256' && x.x && x.y);
    if (k.length) keys = k.map((x) => ({ kid: x.kid, pub: crypto.createPublicKey({ key: { kty: 'EC', crv: 'P-256', x: x.x, y: x.y }, format: 'jwk' }) }));
  } catch (e) { console.error('jwks', e.message); }
}
setInterval(loadKeys, 3600000).unref();
const b64json = (s) => JSON.parse(Buffer.from(s, 'base64url').toString('utf8'));
function checkToken(token) {
  try {
    const p = String(token || '').split('.'); if (p.length !== 3 || p[0].length > 500 || token.length > 8000) return null;
    const h = b64json(p[0]); if (h.alg !== 'ES256') return null;
    const sig = Buffer.from(p[2], 'base64url');
    const ok = keys.filter((k) => !h.kid || k.kid === h.kid).some((k) => crypto.verify('sha256', Buffer.from(`${p[0]}.${p[1]}`), { key: k.pub, dsaEncoding: 'ieee-p1363' }, sig));
    if (!ok) return null;
    const c = b64json(p[1]);
    if (c.iss !== `${CFG.supa}/auth/v1`) return null;
    if (c.aud !== 'authenticated' && !(Array.isArray(c.aud) && c.aud.includes('authenticated'))) return null;
    if (!c.exp || c.exp * 1000 < Date.now() - 30000) return null;
    if (!c.sub || !/^[0-9a-f-]{36}$/i.test(c.sub)) return null;
    return c;
  } catch { return null; }
}
const isPro = (c) => { const m = c.app_metadata || {}; const t = (v) => Date.parse(v || '') || 0; const now = Date.now(); return t(m.pro_until) > now || t(m.trial_until) > now || !!m.beta || ['owner', 'staff', 'support'].includes(m.role); };

// ---------- sessions ----------
const sessions = new Map(); // uid -> session
const bySid = new Map(); // sid hex -> session
const hmac = (key, s) => crypto.createHmac('sha256', key).update(s).digest();
const send = (sock, o) => { try { sock.write(JSON.stringify(o) + '\n'); } catch { /* closed */ } };
let udpMain; // the relay's own UDP socket that talks to Qalaa apps

function closeSession(s, reason) {
  if (s.closed) return; s.closed = true;
  if (reason) send(s.ctl, { t: 'bye', reason });
  try { s.ctl.end(); setTimeout(() => s.ctl.destroy(), 2000).unref(); } catch { /* */ }
  for (const m of s.maps) { try { m.tcp && m.tcp.close(); } catch { /* */ } try { m.udp && m.udp.close(); } catch { /* */ } }
  for (const p of s.pending.values()) { clearTimeout(p.timer); p.sock.destroy(); }
  for (const c of s.streams) c.destroy();
  if (sessions.get(s.uid) === s) sessions.delete(s.uid);
  bySid.delete(s.sid.toString('hex'));
}

function listen(server, port, udp) {
  return new Promise((res, rej) => {
    const fail = (e) => rej(e);
    server.once('error', fail);
    const done = () => { server.removeListener('error', fail); res(); };
    if (udp) server.bind(port, '0.0.0.0', done); else server.listen(port, '0.0.0.0', done);
  });
}

async function openSession(ctl, claims, ports) {
  const uid = claims.sub;
  const old = sessions.get(uid);
  if (old) { closeSession(old, 'replaced'); await new Promise((r) => setTimeout(r, 300)); }
  if (sessions.size >= CFG.maxSessions) throw new Error('full');
  const base = blockFor(uid);
  const locals = [...new Set(ports.map((p) => p.port))].slice(0, CFG.block);
  const s = { uid, ctl, sid: crypto.randomBytes(8), key: crypto.randomBytes(32), maps: [], pending: new Map(), streams: new Set(), udpClient: null, lastSeen: Date.now(), peerSeq: 0, peersById: new Map() };
  for (const [i, lp] of locals.entries()) {
    const pub = base + i;
    const m = { idx: i, local: lp, pub, tcp: null, udp: null, peers: new Map(), protos: ports.filter((p) => p.port === lp).map((p) => p.proto) };
    s.maps.push(m);
    if (m.protos.includes('TCP')) {
      m.tcp = net.createServer((sock) => onPlayerTcp(s, m, sock));
      m.tcp.maxConnections = 100;
      await listen(m.tcp, pub, false);
    }
    if (m.protos.includes('UDP')) {
      m.udp = dgram.createSocket('udp4');
      m.udp.on('message', (buf, ri) => onPlayerUdp(s, m, buf, ri));
      m.udp.on('error', () => {});
      await listen(m.udp, pub, true);
    }
  }
  sessions.set(uid, s); bySid.set(s.sid.toString('hex'), s);
  return s;
}

function onPlayerTcp(s, m, sock) {
  if (s.closed || overCap(s.uid) || s.pending.size > 50) return sock.destroy();
  sock.setNoDelay(true); sock.pause(); sock.on('error', () => {});
  const id = crypto.randomBytes(8).toString('hex');
  const timer = setTimeout(() => { s.pending.delete(id); sock.destroy(); }, 10000);
  s.pending.set(id, { sock, timer, m });
  sock.once('close', () => { const p = s.pending.get(id); if (p) { clearTimeout(p.timer); s.pending.delete(id); } });
  send(s.ctl, { t: 'conn', id, port: m.local });
}

function attachStream(sock, msg, rest) {
  const s = bySid.get(String(msg.sid || ''));
  if (!s || s.closed) return sock.destroy();
  const p = s.pending.get(String(msg.id || ''));
  const want = hmac(s.key, `data:${msg.id}`);
  let mac; try { mac = Buffer.from(String(msg.mac || ''), 'hex'); } catch { mac = Buffer.alloc(0); }
  if (!p || mac.length !== want.length || !crypto.timingSafeEqual(mac, want)) return sock.destroy();
  clearTimeout(p.timer); s.pending.delete(msg.id);
  const player = p.sock;
  s.streams.add(sock); s.streams.add(player);
  const kill = () => { s.streams.delete(sock); s.streams.delete(player); sock.destroy(); player.destroy(); };
  // one side closed: let the other side finish sending what it has, then close it too
  const soon = () => { if (sock.destroyed && player.destroyed) return kill(); setTimeout(kill, 15000).unref(); };
  sock.on('close', soon); player.on('close', soon); player.on('error', kill); sock.on('error', kill);
  sock.on('data', (d) => count(s.uid, d.length));
  player.on('data', (d) => { count(s.uid, d.length); if (overCap(s.uid)) kill(); });
  if (rest && rest.length) player.write(rest);
  sock.pipe(player); player.pipe(sock); player.resume();
}

// UDP from a player to a public port -> to the Qalaa app: [2][idx:1][peer:4][payload]
function onPlayerUdp(s, m, buf, ri) {
  if (s.closed || !s.udpClient || buf.length > 65000) return;
  const k = `${ri.address}:${ri.port}`;
  let peer = m.peers.get(k);
  if (!peer) {
    if (m.peers.size >= 200 || overCap(s.uid)) return;
    peer = { id: (++s.peerSeq) >>> 0, addr: ri.address, port: ri.port, m, last: 0 };
    m.peers.set(k, peer); s.peersById.set(peer.id, peer);
  }
  peer.last = Date.now();
  const head = Buffer.alloc(6); head[0] = 2; head[1] = m.idx; head.writeUInt32BE(peer.id, 2);
  udpMain.send(Buffer.concat([head, buf]), s.udpClient.port, s.udpClient.address);
  count(s.uid, buf.length);
}

// UDP from a Qalaa app.
//   hello: [1][sid:8][ts:8][mac:16]   mac = HMAC(key, "udp" + sid + ts)[0..16]
//   data:  [2][sid:8][peer:4][payload]
function onAppUdp(buf, ri) {
  if (buf.length < 13) return;
  const s = bySid.get(buf.subarray(1, 9).toString('hex'));
  if (!s || s.closed) return;
  if (buf[0] === 1 && buf.length === 33) {
    const ts = Number(buf.readBigUInt64BE(9));
    if (Math.abs(Date.now() - ts) > 120000) return;
    const want = hmac(s.key, Buffer.concat([Buffer.from('udp'), buf.subarray(1, 17)])).subarray(0, 16);
    if (!crypto.timingSafeEqual(want, buf.subarray(17, 33))) return;
    s.udpClient = { address: ri.address, port: ri.port }; s.lastSeen = Date.now();
    udpMain.send(Buffer.from([1]), ri.port, ri.address);
    return;
  }
  if (buf[0] === 2) {
    const c = s.udpClient;
    if (!c || c.address !== ri.address || c.port !== ri.port) return; // only from the proven address
    const peer = s.peersById.get(buf.readUInt32BE(9));
    if (!peer) return;
    const payload = buf.subarray(13);
    peer.m.udp.send(payload, peer.port, peer.addr);
    count(s.uid, payload.length);
  }
}

setInterval(() => { // forget quiet players, drop dead sessions
  const now = Date.now();
  for (const s of sessions.values()) {
    if (now - s.lastSeen > 75000) { closeSession(s, 'timeout'); continue; }
    for (const m of s.maps) for (const [k, p] of m.peers) if (now - p.last > 180000) { m.peers.delete(k); s.peersById.delete(p.id); }
  }
}, 30000).unref();

// ---------- control / stream listener ----------
const tries = new Map(); // ip -> { n, at } (memory only)
function limited(ip) {
  const now = Date.now(); const t = tries.get(ip) || { n: 0, at: now };
  if (now - t.at > 60000) { t.n = 0; t.at = now; }
  t.n++; tries.set(ip, t);
  return t.n > 60;
}
setInterval(() => { const now = Date.now(); for (const [ip, t] of tries) if (now - t.at > 120000) tries.delete(ip); }, 60000).unref();

function onTls(sock) {
  sock.setNoDelay(true); sock.on('error', () => {});
  if (limited(sock.remoteAddress)) return sock.destroy();
  let buf = Buffer.alloc(0);
  const t = setTimeout(() => sock.destroy(), 10000);
  const onData = (d) => {
    buf = Buffer.concat([buf, d]);
    const nl = buf.indexOf(10);
    if (nl < 0) { if (buf.length > 16000) sock.destroy(); return; }
    clearTimeout(t); sock.removeListener('data', onData);
    let msg; try { msg = JSON.parse(buf.subarray(0, nl).toString('utf8')); } catch { return sock.destroy(); }
    const rest = buf.subarray(nl + 1);
    if (msg.t === 'data') { sock.pause(); attachStream(sock, msg, rest); return; }
    if (msg.t === 'hello') onHello(sock, msg, rest).catch(() => sock.destroy());
    else sock.destroy();
  };
  sock.on('data', onData);
}

async function onHello(sock, msg, rest) {
  if (!keys.length) await loadKeys();
  const c = checkToken(msg.token);
  if (!c) { send(sock, { t: 'err', code: 'auth' }); return sock.end(); }
  if (CFG.proOnly && !isPro(c)) { send(sock, { t: 'err', code: 'pro' }); return sock.end(); }
  if (overCap(c.sub)) { send(sock, { t: 'err', code: 'cap' }); return sock.end(); }
  const ports = (Array.isArray(msg.ports) ? msg.ports : []).filter((p) => p && Number.isInteger(p.port) && p.port > 0 && p.port < 65536 && (p.proto === 'TCP' || p.proto === 'UDP')).slice(0, 20);
  if (!ports.length) { send(sock, { t: 'err', code: 'ports' }); return sock.end(); }
  let s;
  try { s = await openSession(sock, c, ports); } catch (e) { send(sock, { t: 'err', code: e.message === 'full' ? 'full' : 'busy' }); return sock.end(); }
  send(sock, { t: 'ok', v: 1, host: CFG.host, udp: CFG.udpPort, sid: s.sid.toString('hex'), key: s.key.toString('base64'), map: s.maps.map((m) => ({ port: m.local, pub: m.pub, protos: m.protos })), used: state.used[c.sub] || 0, cap: CFG.userCap });
  let lb = rest;
  const onLine = (line) => {
    let m; try { m = JSON.parse(line); } catch { return; }
    s.lastSeen = Date.now();
    if (m.t === 'ping') send(sock, { t: 'pong', n: m.n, used: state.used[s.uid] || 0 });
    else if (m.t === 'refuse') { const p = s.pending.get(String(m.id)); if (p) { clearTimeout(p.timer); s.pending.delete(m.id); p.sock.destroy(); } }
  };
  const feed = (d) => {
    lb = Buffer.concat([lb, d]);
    let nl; while ((nl = lb.indexOf(10)) >= 0) { onLine(lb.subarray(0, nl).toString('utf8')); lb = lb.subarray(nl + 1); }
    if (lb.length > 16000) closeSession(s);
  };
  sock.on('data', feed); feed(Buffer.alloc(0));
  sock.on('close', () => closeSession(s));
}

function main() {
  let ctx = null;
  const loadCtx = () => { ctx = tls.createSecureContext({ cert: fs.readFileSync(CFG.cert), key: fs.readFileSync(CFG.key) }); };
  loadCtx();
  setInterval(() => { try { loadCtx(); } catch (e) { console.error('cert reload', e.message); } }, 12 * 3600000).unref(); // Let's Encrypt renewals
  const server = tls.createServer({ SNICallback: (_n, cb) => cb(null, ctx), minVersion: 'TLSv1.2', handshakeTimeout: 10000 }, onTls);
  server.on('tlsClientError', () => {});
  server.listen(CFG.ctlPort, '0.0.0.0');
  udpMain = dgram.createSocket('udp4');
  udpMain.on('message', onAppUdp); udpMain.on('error', (e) => console.error('udp', e.message));
  udpMain.bind(CFG.udpPort, '0.0.0.0');
  if (!keys.length) loadKeys();
  const stop = () => { dirty = true; saveState(); process.exit(0); };
  process.on('SIGTERM', stop); process.on('SIGINT', stop);
  setInterval(() => console.log(`sessions=${sessions.size} month=${state.month} totalGB=${(state.total / 1e9).toFixed(1)}`), 600000).unref();
  console.log(`Qalaa relay on ${CFG.host} tls:${CFG.ctlPort} udp:${CFG.udpPort} ports ${CFG.portMin}-${CFG.portMax}`);
}

if (require.main === module) main();
module.exports = { checkToken, CFG, main, _setKeys: (k) => { keys = k.map((x) => ({ kid: x.kid, pub: crypto.createPublicKey({ key: { kty: 'EC', crv: 'P-256', x: x.x, y: x.y }, format: 'jwk' }) })); } };

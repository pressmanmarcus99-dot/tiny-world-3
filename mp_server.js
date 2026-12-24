// Multiplayer server: a hand-written RFC 6455 WebSocket endpoint (no dependencies) plus an authoritative
// headless copy of the game simulation. Attach it to the static http server:  require('./mp_server').attach(httpServer)
'use strict';
const crypto = require('crypto');
const path = require('path');
const BR = require(path.join(__dirname, 'tools', 'load.js'))();
const Net = BR.Net, C = BR.C;
const GUID = '258EAFA5-E914-47DA-95CA-C5AB0DC85B11';

/* ------------------------------------------------------------ minimal websocket framing */
function frame(opcode, payload) {
  const len = payload.length; let head;
  if (len < 126) head = Buffer.from([0x80 | opcode, len]);
  else if (len < 65536) { head = Buffer.alloc(4); head[0] = 0x80 | opcode; head[1] = 126; head.writeUInt16BE(len, 2); }
  else { head = Buffer.alloc(10); head[0] = 0x80 | opcode; head[1] = 127; head.writeUInt32BE(0, 2); head.writeUInt32BE(len, 6); }
  return Buffer.concat([head, payload]);
}
class Client {
  constructor(sock, id) { this.sock = sock; this.id = id; this.buf = Buffer.alloc(0); this.name = 'Player'; this.joined = false; this.fighter = null; this.alive = true; this.frag = []; this.resultSent = false; }
  send(obj) { if (!this.alive) return; try { this.sock.write(frame(1, Buffer.from(typeof obj === 'string' ? obj : JSON.stringify(obj)))); } catch (e) { } }
  feed(data, onMsg, onClose) {
    this.buf = Buffer.concat([this.buf, data]);
    for (;;) {
      const b = this.buf; if (b.length < 2) return;
      const fin = !!(b[0] & 0x80), op = b[0] & 0x0f, masked = !!(b[1] & 0x80); let len = b[1] & 0x7f, off = 2;
      if (len === 126) { if (b.length < 4) return; len = b.readUInt16BE(2); off = 4; }
      else if (len === 127) { if (b.length < 10) return; len = b.readUInt32BE(2) * 4294967296 + b.readUInt32BE(6); off = 10; }
      if (len > 1 << 20) { onClose(); return; }
      if (b.length < off + (masked ? 4 : 0) + len) return;
      let payload;
      if (masked) { const mk = b.slice(off, off + 4); payload = Buffer.from(b.slice(off + 4, off + 4 + len)); for (let i = 0; i < len; i++) payload[i] ^= mk[i & 3]; off += 4; }
      else payload = b.slice(off, off + len);
      this.buf = b.slice(off + len);
      if (op === 8) { onClose(); return; }
      if (op === 9) { this.sock.write(frame(10, payload)); continue; }
      if (op === 10) continue;
      if (op === 0 || op === 1) {
        this.frag.push(payload);
        if (fin) { const text = Buffer.concat(this.frag).toString('utf8'); this.frag = []; onMsg(text); }
      }
    }
  }
}

/* ------------------------------------------------------------ the room */
function createRoom(opts) {
  opts = opts || {};
  const log = opts.log || (() => { });
  const terrain = new BR.Terrain(1337), world = BR.World.generate(terrain);
  const game = new BR.Game({ headless: true, server: true });
  game.setWorld(world);
  const room = { game, size: 1, clients: [], phase: 'lobby', nextId: 1, timer: null, last: 0, acc: 0, snapN: 0, endAt: 0, allDeadAt: 0, hostId: 0 };
  const structDead = [];
  game.onStructureRemoved = (s) => { if (!s.built) structDead.push(s.id); };

  /* lobby teams: players sit in numbered team slots of `room.size`; a spare slot is always offered */
  room.teamsShown = function () { const n = room.clients.filter(c => c.joined).length; return Math.min(BR.Team.teamCount(room.size), Math.max(2, Math.ceil(n / room.size) + 1)); };
  room.teamFree = function (t, except) { return room.clients.filter(c => c.joined && c !== except && c.team === t).length < room.size; };
  room.autoTeam = function (c) { for (let t = 0; t < BR.Team.teamCount(room.size); t++) if (room.teamFree(t, c)) { c.team = t; return; } c.team = 0; };
  room.lobbyInfo = function () {
    return { t: 'lobby', size: room.size, teams: room.teamsShown(), players: room.clients.filter(c => c.joined).map(c => ({ id: c.id, name: c.name, team: c.team | 0 })), host: room.hostId, running: room.phase === 'running' };
  };
  room.broadcast = function (obj) { const s = JSON.stringify(obj); for (const c of room.clients) if (c.joined) c.send(s); };
  room.status = function () { return { ok: true, protocol: Net.PROTOCOL, phase: room.phase, players: room.clients.filter(c => c.joined).length, max: Net.MAX_HUMANS }; };

  room.onJoin = function (c, name) {
    if (room.phase !== 'lobby') { c.send({ t: 'error', msg: 'A match is in progress. Try again when it ends.' }); return; }
    if (room.clients.filter(x => x.joined).length >= Net.MAX_HUMANS) { c.send({ t: 'error', msg: 'Room is full.' }); return; }
    c.name = String(name || 'Player').replace(/[^\w \-.]/g, '').slice(0, 14) || 'Player';
    c.joined = true; room.autoTeam(c);
    if (!room.clients.some(x => x.joined && x.id === room.hostId)) room.hostId = c.id;
    c.send({ t: 'hello', id: c.id, protocol: Net.PROTOCOL });
    room.broadcast(room.lobbyInfo());
    log('join ' + c.name);
  };
  room.onLeave = function (c) {
    const i = room.clients.indexOf(c); if (i >= 0) room.clients.splice(i, 1);
    c.alive = false;
    if (c.fighter && !c.fighter.ai) {                       // the match carries on: a bot takes over the fighter
      const f = c.fighter; f.name += ' (bot)'; BR.Bot.create(f, 12, C.TOTAL_COMBATANTS - 1); f.input.fire = false;
      if (f.state === 'bus') f.ai.planDrop(game);
    }
    if (c.id === room.hostId) { const n = room.clients.find(x => x.joined); room.hostId = n ? n.id : 0; }
    if (c.joined) { if (room.phase === 'lobby') room.broadcast(room.lobbyInfo()); log('leave ' + c.name); }
    if (!room.clients.some(x => x.joined) && room.phase === 'running') room.toLobby();
  };

  room.startMatch = function () {
    const humans = room.clients.filter(c => c.joined);
    if (!humans.length || room.phase !== 'lobby') return;
    BR.setSeed((Date.now() ^ 0x5bd1e995) >>> 0);
    game.loot.log = null; world.pieceLog = null;
    game.newMatch({ teamSize: room.size, humans: humans.map(c => ({ name: c.name, team: c.team | 0, worthy: !!c.worthy })), difficulty: BR.Skill.forLobby(humans.map(c => c.skill)) });
    humans.forEach((c, i) => { c.fighter = game.fighters[i]; c.resultSent = false; });
    game.loot.log = { adds: [], dels: [], qty: [] }; world.pieceLog = { adds: [], dels: [], edits: [], hp: [] }; structDead.length = 0; game.events.length = 0;
    room.phase = 'running'; room.endAt = 0; room.allDeadAt = 0; room.acc = 0; room.last = process.hrtime.bigint(); room.snapN = 0;
    humans.forEach((c, i) => c.send(Net.packStart(game, i)));
    log('match start with ' + humans.length + ' human(s)');
  };
  room.toLobby = function () {
    room.phase = 'lobby'; game.state = 'lobby'; game.loot.log = null; world.pieceLog = null;
    for (const c of room.clients) c.fighter = null;
    for (const x of room.clients) if (x.joined) x.team = -1; for (const x of room.clients) if (x.joined) room.autoTeam(x);
    room.broadcast(room.lobbyInfo()); room.broadcast({ t: 'toLobby' });
    log('back to lobby');
  };

  room.onMessage = function (c, text) {
    let m; try { m = JSON.parse(text); } catch (e) { return; }
    if (!m || typeof m.t !== 'string') return;
    switch (m.t) {
      case 'join': if (!c.joined) { c.skill = +m.skill; c.worthy = !!m.worthy; room.onJoin(c, m.name); } break;
      case 'start': if (c.joined && c.id === room.hostId) room.startMatch(); break;
      case 'mode': if (room.phase === 'lobby' && c.joined && c.id === room.hostId) {
        room.size = BR.Team.clampSize(m.size); for (const x of room.clients) if (x.joined) x.team = -1;
        for (const x of room.clients) if (x.joined) room.autoTeam(x);
        room.broadcast(room.lobbyInfo()); } break;
      case 'team': if (room.phase === 'lobby' && c.joined) {
        const t = m.n | 0; if (t >= 0 && t < room.teamsShown() && t !== c.team && room.teamFree(t, c)) { c.team = t; room.broadcast(room.lobbyInfo()); } } break;
      case 'in': if (room.phase === 'running' && c.fighter && c.fighter.alive && !c.fighter.ai) Net.applyInput(c.fighter, m); break;
      case 'cmd': {
        if (room.phase !== 'running' || !c.fighter || c.fighter.ai) break;
        const f = c.fighter;
        if (m.c === 'drop') game.cmdDrop(f, m.i | 0);
        else if (m.c === 'edit') game.cmdEdit(f, m.id, m.mask);
        else if (m.c === 'hammer') game.cmdHammer(f);
        else if (m.c === 'swap') game.cmdSwap(f, m.a | 0, m.b | 0);
        else if (m.c === 'pickup') game.cmdPickup(f, game.loot.items.find(x => x.id === m.id));
        else if (m.c === 'chest') game.cmdChest(f, game.loot.chests.find(x => x.id === m.id));
        break;
      }
      case 'ping': c.send({ t: 'pong', n: m.n }); break;
    }
  };

  function dedupeHp(list) { const m = new Map(); for (const e of list) m.set(e[0], e[1]); return Array.from(m.entries()); }
  function snapshot() {
    const L = game.loot.log, PL = world.pieceLog, st = game.storm;
    const snap = {
      t: 'snap', tm: Math.round(game.time * 1000) / 1000, st: game.state, sg: Math.round(game.stagingT * 100) / 100, ms: Math.round(game.matchStart * 100) / 100,
      bus: game.bus ? [Net.r2(game.bus.s), Math.round(game.bus.x), Math.round(game.bus.z)] : 0, pl: world.col.platform ? 1 : 0,
      storm: Net.packStorm(st), f: game.fighters.map(Net.packFighter),
      ev: game.events.map(Net.cleanEvent),
      la: L.adds.filter(it => it.alive).map(Net.cleanItem), ld: L.dels.slice(), lq: L.qty.slice(), sd: structDead.slice(), pa: PL.adds.slice(), pd: PL.dels.slice(), pe: PL.edits.slice(), ph: dedupeHp(PL.hp),
      cd: game.cards.map(c => [c.id, c.team, c.victim, Net.r2(c.x), Net.r2(c.y), Net.r2(c.z), Net.r1(c.expires - game.time)]), vn: (world.vans || []).map(v => Net.r1(Math.max(0, v.readyAt - game.time))),
      pads: (game.pads || []).map(p => [p.id, Net.r2(p.x), Net.r2(p.y), Net.r2(p.z), Net.r2(p.t)]), kf: game.killfeed
    };
    game.events.length = 0; L.adds.length = 0; L.dels.length = 0; L.qty.length = 0; PL.adds.length = 0; PL.dels.length = 0; PL.edits.length = 0; PL.hp.length = 0; structDead.length = 0;
    return snap;
  }
  room.sendSnapshots = function () {
    const snap = snapshot();
    for (const c of room.clients) {
      if (!c.joined || !c.fighter) continue;
      snap.me = Net.packSelf(c.fighter);
      c.send(JSON.stringify(snap));
      const f = c.fighter;
      if (f.result && !c.resultSent) { c.resultSent = true; c.send({ t: 'result', r: f.result, canSpec: game.aliveCount() > 1 }); }
    }
  };

  room.tick = function () {
    if (room.phase !== 'running') return;
    const now = process.hrtime.bigint(); room.acc += Number(now - room.last) / 1e9; room.last = now;
    if (room.acc > 0.25) room.acc = 0.25;
    const dt = 1 / Net.TICK_HZ;
    while (room.acc >= dt) {
      game.step(dt); room.acc -= dt;
      if (++room.snapN % Net.SNAP_EVERY === 0) room.sendSnapshots();
    }
    // end of match housekeeping
    const t = game.time;
    if (game.state === 'finished') { if (!room.endAt) room.endAt = t + 12; else if (t > room.endAt) room.toLobby(); }
    else {
      const anyAlive = game.humans.some(h => (h.alive || h.waiting) && !h.ai);
      if (!anyAlive) { if (!room.allDeadAt) room.allDeadAt = t + 25; else if (t > room.allDeadAt) room.toLobby(); } else room.allDeadAt = 0;
    }
  };
  room.start = function () { if (!room.timer) room.timer = setInterval(room.tick, 8); };
  room.stop = function () { clearInterval(room.timer); room.timer = null; };
  room.start();
  return room;
}

/* ------------------------------------------------------------ http integration */
function attach(httpServer, opts) {
  const room = createRoom(opts);
  httpServer.on('upgrade', (req, sock) => {
    if ((req.url || '').split('?')[0] !== '/ws' || !/websocket/i.test(req.headers.upgrade || '')) { sock.destroy(); return; }
    const key = req.headers['sec-websocket-key']; if (!key) { sock.destroy(); return; }
    const accept = crypto.createHash('sha1').update(key + GUID).digest('base64');
    sock.write('HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ' + accept + '\r\n\r\n');
    sock.setNoDelay(true);
    const c = new Client(sock, room.nextId++); room.clients.push(c);
    let closed = false;
    const close = () => { if (closed) return; closed = true; room.onLeave(c); try { sock.destroy(); } catch (e) { } };
    sock.on('data', d => c.feed(d, t => room.onMessage(c, t), close));
    sock.on('close', close); sock.on('error', close);
  });
  return room;
}
module.exports = { attach, createRoom, frame, Client };

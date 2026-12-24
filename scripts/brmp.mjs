// Multiplayer for the console battle royale. The game's own host (games/br-game/mp_child.js) runs as a child process; this attaches it to our
// http server: GET /mp-status is forwarded, and websocket upgrades on /brws are piped through to the child's /ws.
import { spawn } from 'node:child_process';
import net from 'node:net';
import http from 'node:http';
import { join } from 'node:path';

export async function attachBr(server, root) {
  let port = 0;
  let child = null;
  const start = () =>
    new Promise((resolve) => {
      child = spawn(process.execPath, [join(root, 'games/br-game/mp_child.js')], { stdio: ['ignore', 'pipe', 'inherit'] });
      let buf = '';
      child.stdout.on('data', (d) => {
        buf += d;
        const m = /PORT (\d+)/.exec(buf);
        if (m && !port) {
          port = Number(m[1]);
          resolve(true);
        }
      });
      child.on('exit', () => {
        port = 0;
        child = null;
        resolve(false);
      });
    });
  const ok = await start();
  process.on('exit', () => child?.kill());
  server.on('upgrade', (req, socket, head) => {
    const path = new URL(req.url ?? '/', 'http://localhost').pathname;
    if (path !== '/brws') return;
    if (!port) return void socket.destroy();
    const up = net.connect(port, '127.0.0.1', () => {
      let h = `GET /ws HTTP/1.1\r\n`;
      for (let i = 0; i < req.rawHeaders.length; i += 2) h += `${req.rawHeaders[i]}: ${req.rawHeaders[i + 1]}\r\n`;
      up.write(h + '\r\n');
      if (head?.length) up.write(head);
      socket.pipe(up);
      up.pipe(socket);
    });
    up.on('error', () => socket.destroy());
    socket.on('error', () => up.destroy());
    socket.on('close', () => up.destroy());
  });
  /** Handle GET /mp-status; returns true if it answered. */
  const status = (req, res) => {
    if ((req.url ?? '').split('?')[0] !== '/mp-status') return false;
    if (!port) {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ ok: false }));
      return true;
    }
    http
      .get({ host: '127.0.0.1', port, path: '/mp-status' }, (r) => {
        res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
        r.pipe(res);
      })
      .on('error', () => {
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ ok: false }));
      });
    return true;
  };
  return { ok, status };
}

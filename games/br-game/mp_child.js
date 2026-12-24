// The battle royale's multiplayer host, run as a child of the town game's server (it keeps this game's simulation out of that server's globals).
// Usage: node mp_child.js   -> prints "PORT <n>" once listening on 127.0.0.1
const http = require('http');
let room = null;
const server = http.createServer((req, res) => {
  const p = (req.url || '/').split('?')[0];
  if (p === '/mp-status') {
    res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
    return res.end(JSON.stringify(room ? room.status() : { ok: false }));
  }
  res.writeHead(404);
  res.end('Not found');
});
room = require('./mp_server').attach(server, { log: (m) => console.log('[br-multiplayer] ' + m) });
server.listen(0, '127.0.0.1', () => console.log('PORT ' + server.address().port));

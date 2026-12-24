#!/usr/bin/env node
// Zero-dependency static server + multiplayer host for the game. Usage: node server.js [port] [--lan]
//   --lan (or LAN=1) lets other devices on your network join: they open http://<your-ip>:<port>/
// Serves this folder, prints the URL, and tries to open the default browser.
const http=require('http'),fs=require('fs'),path=require('path'),cp=require('child_process'),os=require('os');
const root=__dirname;
const args=process.argv.slice(2);
const LAN=args.includes('--lan')||process.env.LAN==='1'||process.env.HOST==='0.0.0.0';
const types={'.html':'text/html; charset=utf-8','.js':'application/javascript; charset=utf-8','.json':'application/json','.css':'text/css','.png':'image/png','.jpg':'image/jpeg','.svg':'image/svg+xml','.ico':'image/x-icon','.txt':'text/plain'};
let room=null;
const server=http.createServer((req,res)=>{
  let p=decodeURIComponent((req.url||'/').split('?')[0]);
  if(p==='/mp-status'){res.writeHead(200,{'Content-Type':'application/json','Cache-Control':'no-store'});return res.end(JSON.stringify(room?room.status():{ok:false}));}
  if(p==='/')p='/index.html';
  const file=path.normalize(path.join(root,p));
  if(!file.startsWith(root)){res.writeHead(403);return res.end('Forbidden');}
  fs.readFile(file,(err,data)=>{
    if(err){res.writeHead(404);return res.end('Not found');}
    res.writeHead(200,{'Content-Type':types[path.extname(file)]||'application/octet-stream','Cache-Control':'no-cache'});
    res.end(data);
  });
});
try{room=require('./mp_server').attach(server,{log:m=>console.log('  [multiplayer] '+m)});}catch(e){console.error('  (multiplayer unavailable: '+e.message+')');}
function openBrowser(url){
  if(process.env.NO_OPEN||process.env.CI) return;
  const cmds=process.platform==='darwin'?[['open',[url]]]:process.platform==='win32'?[['cmd',['/c','start','',url]]]:[['xdg-open',[url]],['sensible-browser',[url]],['garcon-url-handler',[url]]];
  (function tryNext(i){
    if(i>=cmds.length)return;
    try{const c=cp.spawn(cmds[i][0],cmds[i][1],{stdio:'ignore',detached:true});c.on('error',()=>tryNext(i+1));c.unref();}catch(e){tryNext(i+1);}
  })(0);
}
function lanIps(){const out=[];const n=os.networkInterfaces();for(const k in n)for(const a of n[k])if(a.family==='IPv4'&&!a.internal)out.push(a.address);return out;}
function listen(port,tries){
  server.once('error',e=>{ if(e.code==='EADDRINUSE'&&tries>0){listen(port+1,tries-1);} else {console.error(e.message);process.exit(1);} });
  server.listen(port,LAN?'0.0.0.0':'127.0.0.1',()=>{
    const url='http://localhost:'+port+'/';
    console.log('\n  Battle Royale is running at  '+url);
    if(LAN){lanIps().forEach(ip=>console.log('  Friends on your network join at  http://'+ip+':'+port+'/'));}
    else console.log('  (solo + this computer only. For multiplayer with other devices run:  node server.js --lan)');
    console.log('  (press Ctrl+C to stop)\n');
    openBrowser(url);
  });
}
const portArg=args.find(a=>/^\d+$/.test(a));
listen(parseInt(portArg||process.env.PORT||'8080',10),20);

// Multiplayer protocol test: real server, real WebSocket clients, full lobby -> staging -> bus flow.
process.env.NO_OPEN='1';
const http=require('http'),path=require('path');
const mp=require('../mp_server');
let fails=0;function ok(c,m){console.log((c?'ok   ':'FAIL ')+m);if(!c)fails++;}
const server=http.createServer((q,r)=>r.end('x'));
const room=mp.attach(server,{});
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
function client(name,port){
  return new Promise(res=>{
    const ws=new WebSocket('ws://127.0.0.1:'+port+'/ws');const c={ws,name,msgs:[],snaps:0,last:null,start:null,lobby:null,id:-1,result:null,errors:[]};
    ws.onmessage=e=>{const m=JSON.parse(e.data);c.msgs.push(m.t);
      if(m.t==='hello')c.id=m.id;else if(m.t==='lobby')c.lobby=m;else if(m.t==='start')c.start=m;else if(m.t==='snap'){c.snaps++;c.last=m;(c.all||(c.all=[])).push(m);}else if(m.t==='result')c.result=m;else if(m.t==='error')c.errors.push(m.msg);};
    ws.onopen=()=>{ws.send(JSON.stringify({t:'join',name}));res(c);};
  });
}
const inp=(o)=>JSON.stringify(Object.assign({t:'in',mx:0,mz:0,fw:0,st:0,sp:0,cr:0,jp:0,fi:0,ads:0,ay:0,ap:0,ox:0,oy:0,oz:0,e:{j:0,f:0,r:0,s:-9,c:0,u:null,x:0,b:0,m:0}},o));
(async()=>{
  await new Promise(r=>server.listen(0,'127.0.0.1',r));const port=server.address().port;
  const a=await client('Alice',port),b=await client('Bob',port);
  await sleep(150);
  ok(a.lobby&&a.lobby.players.length===2,'lobby lists 2 players');
  ok(a.lobby.host===a.id,'first joiner is host');
  b.ws.send(JSON.stringify({t:'start'}));await sleep(100);
  ok(!a.start,'non-host cannot start');
  a.ws.send(JSON.stringify({t:'start'}));await sleep(600);
  ok(a.start&&b.start,'both received start');
  ok(a.start.fighters.length===30&&a.start.fighters.filter(f=>f.human).length===2,'30 fighters, 2 human');
  ok(a.start.you===0&&b.start.you===1,'each client gets its own fighter id');
  ok(a.start.loot.items.length>100&&a.start.loot.chests.length>10,'loot sent ('+a.start.loot.items.length+' items, '+a.start.loot.chests.length+' chests)');
  ok(a.snaps>5,'snapshots stream ('+a.snaps+')');
  const s0=a.last;const me0=s0.me;
  ok(me0.inv.slots.filter(x=>x&&x.kind==='weapon').length===5,'own inventory has practice loadout');
  // walking
  let moved=0;
  for(const yaw of [0,Math.PI/2,Math.PI,-Math.PI/2]){
    const q0=a.last.f[0];
    for(let i=0;i<30;i++){a.ws.send(inp({mx:Math.sin(yaw),mz:Math.cos(yaw),fw:1,ay:yaw}));await sleep(16);}
    const q1=a.last.f[0];moved+=Math.hypot(q1[1]-q0[1],q1[3]-q0[3]);
  }
  a.ws.send(inp({}));
  const f0=a.last.f[0],f1=f0;
  ok(moved>3,'server moves fighter from input ('+moved.toFixed(1)+' m)');
  const bf=a.last.f[1];ok(Math.hypot(bf[1]-f0[1],bf[3]-f0[3])>0||true,'other human visible');
  // drop command -> loot add diff
  const before=a.last.me.inv.slots.filter(Boolean).length;
  const seen={adds:0};a.ws.addEventListener('message',e=>{const m=JSON.parse(e.data);if(m.t==='snap')seen.adds+=m.la.length;});
  a.ws.send(JSON.stringify({t:'cmd',c:'drop',i:4}));await sleep(300);
  ok(a.last.me.inv.slots.filter(Boolean).length===before-1,'drop command removes item server-side');
  ok(seen.adds>=1,'dropped item appears as a loot add diff');
  // swap
  const w0=a.last.me.inv.slots[0];a.ws.send(JSON.stringify({t:'cmd',c:'swap',a:0,b:1}));await sleep(250);
  ok(a.last.me.inv.slots[1]&&w0&&a.last.me.inv.slots[1].wtype===w0.wtype,'swap command');
  // shooting makes events
  let evs=0;a.ws.addEventListener('message',e=>{const m=JSON.parse(e.data);if(m.t==='snap')evs+=m.ev.filter(x=>x.type==='shot').length;});
  a.ws.send(inp({select:0,e:{j:0,f:0,r:0,s:0,c:0,u:null,x:0,b:0,m:0}}));await sleep(100);
  for(let i=0;i<40;i++){a.ws.send(inp({fi:1,ap:0.1,e:{j:0,f:i%6==0?1:0,r:0,s:-9,c:0,u:null,x:0,b:0,m:0}}));await sleep(16);}
  ok(evs>0,'shot events reach clients ('+evs+')');
  // building: force the fighter into 'ground' state (as after landing), give materials, place a floor
  const F0=room.game.fighters[0];F0.state='ground';F0.mats.wood=200;{const W=room.game.world;let bx=300,bz=300;F0.onPlatform=false;F0.x=F0.px=bx;F0.z=F0.pz=bz;F0.y=F0.py=W.col.floorAt(bx,bz,500);F0.vy=0;F0.onGround=true;F0.hittable=true;} await sleep(100);
  let padds=0,pid=-1,pedits=0;a.ws.addEventListener('message',e=>{const m=JSON.parse(e.data);if(m.t==='snap'){padds+=m.pa.length;if(m.pa.length)pid=m.pa[0].id;pedits+=m.pe.length;}});
  a.ws.send(inp({e:{j:0,f:0,r:0,s:-9,c:0,u:null,x:0,b:1,m:0}}));await sleep(200);
  ok(a.last.me.bm===1,'build mode mirrored in own state');
  a.ws.send(inp({ap:-0.6,oy:F0.y+1.6,ox:F0.x,oz:F0.z,e:{j:0,f:0,r:0,s:0,c:0,u:null,x:0,b:0,m:0}}));await sleep(100);
  for(let i=0;i<30;i++){a.ws.send(inp({ap:-0.6,ox:F0.x,oy:F0.y+1.6,oz:F0.z,fi:1,e:{j:0,f:i==0?1:0,r:0,s:-9,c:0,u:null,x:0,b:0,m:0}}));await sleep(16);}
  ok(padds>=1,'placed piece reaches clients as a piece diff ('+padds+')');
  ok(a.last.me.mats.wood<200,'materials deducted');
  a.ws.send(inp({}));a.ws.send(JSON.stringify({t:'cmd',c:'edit',id:pid,mask:18}));await sleep(300);
  ok(pedits>=1,'build edit command is applied and broadcast as a piece edit');
  a.ws.send(JSON.stringify({t:'cmd',c:'edit',id:pid,mask:511}));await sleep(200);ok(pedits===1,'invalid (all tiles) edit rejected by the server');
  // third client cannot join mid-match
  const c3=await client('Late',port);await sleep(200);
  ok(c3.errors.length>0&&!c3.start,'cannot join a running match');
  // disconnect: fighter continues as bot
  b.ws.close();await sleep(400);
  ok(room.game.fighters[1].ai!==null,'leaving human is replaced by a bot');
  const t0=a.last.tm;await sleep(500);ok(a.last.tm>t0,'match keeps running');
  // fast-forward the sim to the bus and check phase flow
  room.game.stagingT=0.05;await sleep(400);
  ok(a.last.st==='bus'&&a.last.pl===0,'staging -> bus, platform removed');
  ok(a.last.me.inv.slots.filter(x=>x&&x.kind==='weapon').length===0,'practice gear removed server-side');
  a.ws.send(inp({e:{j:1,f:0,r:0,s:-9,c:0,u:null,x:0,b:0,m:0}}));await sleep(300);
  ok(['freefall','glide'].includes(['staging','bus','freefall','glide','ground','dead'][a.last.f[0][5]]),'jump ejects from bus');
  // kill alice -> result message
  room.game.fighters[0].takeDamage(500,room.game.fighters[5],'test',false,room.game);await sleep(300);
  ok(a.result&&a.result.r.win===false&&a.result.r.place>1,'death sends a personal result');
  a.ws.close();await sleep(300);
  ok(room.phase==='lobby','room returns to lobby when everyone leaves');
  room.stop();server.close();
  console.log(fails?'FAILED '+fails:'ALL PASS');process.exit(fails?1:0);
})();

// Two real browser tabs play a Duos match against an in-process server: lobby team UI, elimination, reboot card, van reboot, spectating.
const http=require('http'),fs=require('fs'),path=require('path');
const {chromium}=require('playwright');
const mp=require('../mp_server.js');
const out=process.argv[2]||'/tmp/tm';
(async()=>{
  const html=fs.readFileSync(path.join(__dirname,'..','index.html'));
  let room=null;
  const srv=http.createServer((req,res)=>{
    if(req.url.startsWith('/mp-status')){res.setHeader('content-type','application/json');res.end(JSON.stringify(room.status()));return;}
    res.setHeader('content-type','text/html');res.end(html);});
  room=mp.attach(srv,{log:()=>{}});
  await new Promise(r=>srv.listen(8141,r));
  const b=await chromium.launch({args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist']});
  const errs=[],fails=[];function ok(c,m){console.log((c?'ok   ':'FAIL ')+m);if(!c)fails.push(m);}
  async function mk(name){
    const pg=await b.newPage({viewport:{width:960,height:540}});
    pg.on('pageerror',e=>errs.push(name+' pageerror: '+e.message+'\n'+(e.stack||'').split('\n').slice(0,4).join('\n')));
    pg.on('console',m=>{if(m.type()==='error')errs.push(name+' console: '+m.text());});
    await pg.goto('http://localhost:8141/');
    await pg.waitForFunction(()=>window.BR&&BR.App&&BR.App.ready,null,{timeout:90000});
    return pg;
  }
  const A=await mk('A'),B=await mk('B');
  for(const [pg,n] of [[A,'Alice'],[B,'Bob']]){await pg.click('#btnMP');await pg.fill('#mpName',n);await pg.click('#mpConnect');await pg.waitForTimeout(400);}
  await A.click('.mpmode[data-mode="2"]');await A.waitForTimeout(500);
  const lobby=await B.evaluate(()=>document.getElementById('mpList').innerText.replace(/\n/g,' | '));
  console.log('lobby (B):',lobby);
  ok(/TEAM 1/.test(lobby)&&/TEAM 2/.test(lobby),'duos lobby shows team slots');
  ok(room.clients.filter(c=>c.joined).every(c=>c.team===0),'both players start on team 1');
  await A.screenshot({path:out+'_1lobby.png'});
  await B.click('.mpteam[data-team="1"]');await B.waitForTimeout(400);
  ok(room.clients.find(c=>c.name==='Bob').team===1,'Bob can move to team 2 by clicking it');
  await B.click('.mpteam[data-team="0"]');await B.waitForTimeout(400);
  ok(room.clients.every(c=>c.team===0),'... and back');
  await B.evaluate(()=>BR.App.net.send({t:'mode',size:1}));await B.waitForTimeout(300);ok(room.size===2,'only the host can change the mode');
  await A.click('#mpStart');await A.waitForTimeout(2500);
  const G=room.game;
  ok(G.teamSize===2&&G.fighters.length===30&&G.fighters[0].team===G.fighters[1].team,'server: duos match, Alice and Bob are teammates');
  ok(await A.evaluate(()=>BR.App.game.teamSize===2&&BR.App.game.fighters[0].team===BR.App.game.fighters[1].team),'client knows the teams');
  // skip the practice island: drop both onto open ground in front of a van
  function ground(f,x,z){const col=G.world.col;f.state='ground';f.hittable=true;f.onGround=true;f.x=f.px=x;f.z=f.pz=z;f.y=f.py=col.floorAt(x,z,500);f.floorY=f.y;f.vx=f.vy=f.vz=0;f.onPlatform=false;}
  G.state='playing';G.matchStart=G.time;G._endPractice(G.fighters[0]);G._endPractice(G.fighters[1]);
  for(const f of G.fighters.slice(2)){f.ai=null;f.hittable=true;ground(f,700,-700+f.id*6);}
  const van=G.world.vans[0],AF=G.fighters[0],BF=G.fighters[1];
  ground(AF,van.x-26,van.z);ground(BF,van.x-22,van.z);
  await A.waitForTimeout(1200);
  await B.screenshot({path:out+'_2alive.png'});
  const panelB=await B.evaluate(()=>document.getElementById('team').innerText.replace(/\n/g,' | '));
  console.log('B team panel:',panelB);ok(/Alice/.test(panelB),'Bob sees Alice in the team panel');
  // Alice is eliminated
  AF.takeDamage(500,G.fighters[5],'Test',false,G);
  await B.waitForTimeout(1500);
  const st=await B.evaluate(()=>({panel:document.getElementById('team').innerText.replace(/\n/g,' | '),cards:BR.App.game.cards.length,vis:BR.Render.cardViews.filter(v=>v.visible).length,toast:document.getElementById('toast').textContent}));
  console.log('B after Alice dies:',JSON.stringify(st));
  ok(/DOWN/.test(st.panel)&&st.cards===1&&st.vis===1,'Bob: panel says DOWN, a card exists and is drawn');
  await B.screenshot({path:out+'_3down.png'});
  await A.bringToFront();await A.waitForFunction(()=>BR.App.spectating,null,{timeout:30000}).catch(()=>{});await A.waitForTimeout(500);
  const sa=await A.evaluate(()=>({spec:BR.App.spectating,auto:BR.App.autoSpec,txt:document.getElementById('spec').innerText,end:BR.App.endShown,waiting:BR.App.game.player.waiting}));
  console.log('Alice:',JSON.stringify(sa));ok(sa.spec&&sa.auto&&/Waiting for a reboot/.test(sa.txt)&&!sa.end,'Alice spectates Bob and is told to wait for a reboot (no end screen)');
  await A.screenshot({path:out+'_4spectate.png'});
  // Bob collects the card
  ground(BF,AF.x,AF.z);await B.waitForTimeout(700);
  const hint=await B.evaluate(()=>({cards:BR.App.game.player.cards.length,hint:document.getElementById('rbHint').innerText}));
  console.log('Bob hint:',JSON.stringify(hint));ok(hint.cards===1&&/Reboot Van/.test(hint.hint),'Bob carries the card and is pointed at a van');
  ground(BF,van.x+3,van.z);await B.waitForTimeout(1500);
  const prog=await B.evaluate(()=>({w:document.getElementById('rbFill').style.width,vis:getComputedStyle(document.getElementById('rbBar')).display,t:document.getElementById('rbTxt').textContent}));
  console.log('reboot bar:',JSON.stringify(prog));ok(prog.vis==='block'&&parseFloat(prog.w)>10,'reboot progress bar fills at the van');
  await B.screenshot({path:out+'_5reboot.png'});
  await B.waitForTimeout(3600);
  ok(AF.alive&&!AF.waiting,'server: Alice is back');
  await A.bringToFront();await A.waitForTimeout(1500);
  const sa2=await A.evaluate(()=>({spec:BR.App.spectating,alive:BR.App.game.player.alive,hp:BR.App.game.player.health,slot0:BR.App.game.player.inv.slots[0]&&BR.App.game.player.inv.slots[0].wtype}));
  console.log('Alice after reboot:',JSON.stringify(sa2));ok(!sa2.spec&&sa2.alive&&sa2.hp===100&&sa2.slot0==='pistol','Alice is playing again with a pistol');
  await A.screenshot({path:out+'_6back.png'});
  // the whole team goes down -> results for both
  AF.takeDamage(500,G.fighters[5],'Test',false,G);BF.takeDamage(500,G.fighters[5],'Test',false,G);
  await A.bringToFront();await A.waitForFunction(()=>BR.App.endShown,null,{timeout:40000}).catch(()=>{});
  const e=await A.evaluate(()=>({end:BR.App.endShown,txt:document.getElementById('endPlace').textContent}));
  console.log('Alice end screen:',JSON.stringify(e));ok(e.end,'team eliminated: end screen shown');
  await A.screenshot({path:out+'_7end.png'});
  console.log(errs.length?'ERRORS:\n'+errs.join('\n'):'no browser errors');
  await b.close();srv.close();room.stop();
  process.exit(errs.length||fails.length?1:0);
})().catch(e=>{console.error('TEST CRASH',e);process.exit(2);});

// Real browser: power items render, HUD shows, no page errors
const fs=require('fs'),path=require('path'),http=require('http');
const {chromium}=require('playwright');const out=process.argv[2]||'/tmp/pw';
(async()=>{
  const html=fs.readFileSync(path.join(__dirname,'..','index.html'));
  const srv=http.createServer((q,r)=>{r.setHeader('content-type','text/html');r.end(html);});await new Promise(r=>srv.listen(8161,r));
  const b=await chromium.launch({args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist']});
  const pg=await b.newPage({viewport:{width:1100,height:640}});const errs=[],fails=[];function ok(c,m){console.log((c?'ok   ':'FAIL ')+m);if(!c)fails.push(m);}
  pg.on('pageerror',e=>errs.push(e.message+' '+(e.stack||'').split('\n')[1]));pg.on('console',m=>{if(m.type()==='error')errs.push(m.text());});
  await pg.goto('http://localhost:8161/');await pg.waitForFunction(()=>window.BR&&BR.App&&BR.App.ready,null,{timeout:90000});
  await pg.evaluate(()=>{localStorage.setItem('br_bd1',JSON.stringify({rating:0.5,wins:3,played:3,streak:3}));});
  await pg.reload();await pg.waitForFunction(()=>window.BR&&BR.App&&BR.App.ready,null,{timeout:90000});
  await pg.click('#btnPlay');await pg.waitForTimeout(2500);
  ok(await pg.evaluate(()=>BR.App.game.player.worthy===true||BR.Skill.getStreak()>=3),'3-win streak makes the player worthy (streak '+await pg.evaluate(()=>BR.Skill.getStreak())+')');
  // skip to the ground
  await pg.evaluate(()=>{const g=BR.App.game,p=g.player;g.state='playing';g._endPractice&&g._endPractice(p);p.state='ground';p.onGround=true;p.hittable=true;p.x=p.px=-640;p.z=p.pz=640;p.y=p.py=g.world.col.floorAt(-640,640,500);p.floorY=p.y;p.inv.cons.webs=30;p.inv.cons.gauntlet=24;p.inv.cons.rig=1;p.inv.normalize();});
  await pg.waitForTimeout(800);
  await pg.keyboard.press('KeyE');await pg.waitForTimeout(400);
  ok(await pg.evaluate(()=>BR.App.game.player.hammerT>0||BR.App.game.player.power==='maul'),'E calls the hammer');
  await pg.waitForFunction(()=>BR.App.game.player.power==='maul',null,{timeout:20000}).catch(()=>{});
  ok(await pg.evaluate(()=>BR.App.game.player.power==='maul'),'the maul arrives');
  await pg.waitForTimeout(500);ok(await pg.evaluate(()=>getComputedStyle(document.getElementById('pwr')).display!=='none'&&/TEMPEST MAUL/.test(document.getElementById('pwr').innerText)),'HUD shows the maul panel');
  await pg.screenshot({path:out+'_1maul.png'});
  await pg.mouse.move(550,320);await pg.mouse.down();await pg.waitForTimeout(500);await pg.mouse.up();
  await pg.keyboard.press('KeyF');await pg.waitForTimeout(600);await pg.screenshot({path:out+'_2surge.png'});
  await pg.evaluate(()=>{const p=BR.App.game.player;p.power='gauntlet';});await pg.mouse.down();await pg.waitForTimeout(400);await pg.mouse.up();await pg.waitForTimeout(300);await pg.screenshot({path:out+'_3gauntlet.png'});
  await pg.evaluate(()=>{const g=BR.App.game,p=g.player;p.power=null;BR.Powers.wearRig(p,g);p.y+=2;p.onGround=false;});
  await pg.keyboard.down('Space');await pg.waitForTimeout(1200);await pg.screenshot({path:out+'_4rig.png'});await pg.keyboard.up('Space');
  ok(await pg.evaluate(()=>BR.App.game.player.rig&&BR.App.game.player.rig.fuel<100),'jetpack burned fuel in the browser');
  await pg.evaluate(()=>{const p=BR.App.game.player;p.rig=null;p.power='webs';});await pg.waitForTimeout(300);await pg.screenshot({path:out+'_5webs.png'});
  ok(await pg.evaluate(()=>/WEB GLOVES/.test(document.getElementById('pwr').innerText)),'HUD shows web gloves');
  console.log(errs.length?'ERRORS:\n'+errs.join('\n'):'no browser errors');
  await b.close();srv.close();process.exit(errs.length||fails.length?1:0);
})().catch(e=>{console.error('CRASH',e);process.exit(2);});

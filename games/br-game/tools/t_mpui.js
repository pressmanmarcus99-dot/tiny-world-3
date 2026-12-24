// Two real browser tabs join the same server, start a match, and see each other (headless Chromium).
const {spawn}=require('child_process'),path=require('path');
const {chromium}=require('playwright');
const out=process.argv[2]||'/tmp/mp';
(async()=>{
  const srv=spawn(process.execPath,[path.join(__dirname,'..','server.js'),'8131'],{env:Object.assign({},process.env,{NO_OPEN:'1'})});
  srv.stdout.on('data',d=>process.stdout.write('  [srv] '+d));
  await new Promise(r=>setTimeout(r,800));
  const b=await chromium.launch({args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist']});
  const errs=[];
  async function mk(name){
    const pg=await b.newPage({viewport:{width:960,height:540}});
    pg.on('pageerror',e=>errs.push(name+' pageerror: '+e.message+'\n'+(e.stack||'').split('\n').slice(0,4).join('\n')));
    pg.on('console',m=>{if(m.type()==='error')errs.push(name+' console: '+m.text());});
    await pg.goto('http://localhost:8131/');
    await pg.waitForFunction(()=>window.BR&&BR.App&&BR.App.ready,null,{timeout:90000});
    return pg;
  }
  const A=await mk('A'),B=await mk('B');
  const vis=await A.evaluate(()=>getComputedStyle(document.getElementById('btnMP')).display);
  console.log('Multiplayer button display:',vis);
  for(const [pg,n] of [[A,'Alice'],[B,'Bob']]){
    await pg.click('#btnMP');await pg.fill('#mpName',n);await pg.click('#mpConnect');await pg.waitForTimeout(500);
  }
  console.log('roster A:',await A.evaluate(()=>document.getElementById('mpList').innerText.replace(/\n/g,' | ')));
  console.log('start visible A/B:',await A.evaluate(()=>getComputedStyle(document.getElementById('mpStart')).display),await B.evaluate(()=>getComputedStyle(document.getElementById('mpStart')).display));
  await A.screenshot({path:out+'_1room.png'});
  await A.click('#mpStart');
  await A.waitForTimeout(4000);
  const st=pg=>pg.evaluate(()=>{const g=BR.App.game,p=g.player;return p?{state:g.state,n:g.fighters.length,me:p.id,x:+p.x.toFixed(1),z:+p.z.toFixed(1),hp:p.health,slots:p.inv.slots.filter(Boolean).length,loot:g.loot.items.length,snaps:BR.NetClient.buf.length,started:BR.App.started}:{state:g.state}});
  console.log('A',JSON.stringify(await st(A)));console.log('B',JSON.stringify(await st(B)));
  // A walks, B should see A's fighter move
  const bx0=await B.evaluate(()=>{const f=BR.App.game.fighters[0];return [f.x,f.z]});
  await A.keyboard.down('w');await A.waitForTimeout(2500);await A.keyboard.up('w');
  const bx1=await B.evaluate(()=>{const f=BR.App.game.fighters[0];return [f.x,f.z]});
  console.log('B sees Alice move',Math.hypot(bx1[0]-bx0[0],bx1[1]-bx0[1]).toFixed(1),'m');
  const aMoved=await st(A);console.log('A after walk',JSON.stringify(aMoved));
  // shooting + inventory command from the real UI
  await A.keyboard.press('Digit1');await A.waitForTimeout(200);
  await A.mouse.move(480,270);await A.mouse.down();await A.waitForTimeout(700);await A.mouse.up();
  await A.keyboard.press('Tab');await A.waitForTimeout(300);
  await A.screenshot({path:out+'_2inv.png'});
  const before=(await st(A)).slots;
  await A.evaluate(()=>BR.App.cmd({c:'drop',i:4}));await A.waitForTimeout(500);
  console.log('slots before/after drop:',before,(await st(A)).slots);
  await A.keyboard.press('Tab');
  await B.screenshot({path:out+'_3B.png'});
  // fast-forward server to the bus
  await A.waitForTimeout(500);
  console.log('A/B after:',JSON.stringify(await st(A)),JSON.stringify(await st(B)));
  console.log(errs.length?'ERRORS:\n'+errs.join('\n'):'no browser errors');
  await b.close();srv.kill();process.exit(errs.length?1:0);
})().catch(e=>{console.error('TEST CRASH',e);process.exit(2);});

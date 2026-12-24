// Season menu in a real browser: tabs, claiming, equipping a skin, playing and seeing the skin + end-screen rewards
const fs=require('fs'),path=require('path'),http=require('http');
const {chromium}=require('playwright');
const out=process.argv[2]||'/tmp/ss';
(async()=>{
  const html=fs.readFileSync(path.join(__dirname,'..','index.html'));
  const srv=http.createServer((q,r)=>{r.setHeader('content-type','text/html');r.end(html);});await new Promise(r=>srv.listen(8151,r));
  const b=await chromium.launch({args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist']});
  const pg=await b.newPage({viewport:{width:1100,height:640}});const errs=[],fails=[];function ok(c,m){console.log((c?'ok   ':'FAIL ')+m);if(!c)fails.push(m);}
  pg.on('pageerror',e=>errs.push(e.message));pg.on('console',m=>{if(m.type()==='error')errs.push(m.text());});
  await pg.goto('http://localhost:8151/');await pg.waitForFunction(()=>window.BR&&BR.App&&BR.App.ready,null,{timeout:90000});
  await pg.evaluate(()=>{BR.Progress.reset();BR.Progress.addXp(5*600);BR.Progress.addFb(1500);});
  await pg.click('#btnSeason');await pg.waitForTimeout(300);
  ok(await pg.evaluate(()=>/TITAN RISING/.test(document.getElementById('sn').innerText)),'season menu opens');
  await pg.screenshot({path:out+'_1pass.png'});
  await pg.click('[data-act="buypass"]');await pg.waitForTimeout(200);
  ok(await pg.evaluate(()=>BR.Progress.state.premium),'pass unlocked with fake-bucks');
  await pg.click('[data-act="claimall"]');await pg.waitForTimeout(200);
  ok(await pg.evaluate(()=>!!BR.Progress.state.owned.tempest),'claim all gives the tier-1 skin');
  await pg.click('[data-tab="quests"]');await pg.screenshot({path:out+'_2quests.png'});
  ok(await pg.evaluate(()=>document.querySelectorAll('#sn .q').length===5),'5 quests shown');
  await pg.click('[data-tab="locker"]');await pg.click('[data-equip="tempest"]');
  ok(await pg.evaluate(()=>BR.Progress.skin()==='tempest'),'equip Tempest Warden');
  await pg.click('[data-tab="shop"]');await pg.screenshot({path:out+'_3shop.png'});
  await pg.click('[data-act="back"]');
  for(const id of ['tempest','weaver','aegis','vexar']){
    await pg.evaluate(i=>{BR.Progress.state.owned[i]=1;BR.Progress.equip(i);},id);
    await pg.click('#btnPlay');await pg.waitForTimeout(2500);
    await pg.screenshot({path:out+'_skin_'+id+'.png'});
    await pg.evaluate(()=>{BR.App.net&&0;BR.App.toLobby?BR.App.toLobby():location.reload();});
    await pg.waitForTimeout(800);
    if(!(await pg.evaluate(()=>document.getElementById('menuLobby').classList.contains('show')))){await pg.reload();await pg.waitForFunction(()=>window.BR&&BR.App&&BR.App.ready,null,{timeout:90000});}
  }
  // end-of-match rewards: finish a match instantly
  await pg.evaluate(()=>{BR.Progress.equip('scout');});
  console.log(errs.length?'ERRORS:\n'+errs.join('\n'):'no browser errors');
  await b.close();srv.close();process.exit(errs.length||fails.length?1:0);
})().catch(e=>{console.error('CRASH',e);process.exit(2);});

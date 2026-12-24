// the death screen and the Victory screen must appear (solo)
const fs=require('fs'),path=require('path'),http=require('http');const {chromium}=require('playwright');
(async()=>{
  const html=fs.readFileSync(path.join(__dirname,'..','index.html'));
  const srv=http.createServer((q,r)=>{r.setHeader('content-type','text/html');r.end(html);});await new Promise(r=>srv.listen(8171,r));
  const b=await chromium.launch({args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist']});
  const errs=[],fails=[];function ok(c,m){console.log((c?'ok   ':'FAIL ')+m);if(!c)fails.push(m);}
  for(const mode of ['die','win']){
    const pg=await b.newPage({viewport:{width:1000,height:600}});pg.on('pageerror',e=>errs.push(mode+': '+e.message+' '+(e.stack||'').split('\n')[1]));pg.on('console',m=>{if(m.type()==='error')errs.push(m.text());});
    await pg.goto('http://localhost:8171/');await pg.waitForFunction(()=>window.BR&&BR.App&&BR.App.ready,null,{timeout:90000});
    await pg.click('#btnPlay');await pg.waitForTimeout(2000);
    await pg.evaluate(m=>{const g=BR.App.game,p=g.player;g.state='playing';g._endPractice&&g._endPractice(p);p.state='ground';p.onGround=true;p.hittable=true;p.x=p.px=-640;p.z=p.pz=640;p.y=p.py=g.world.col.floorAt(-640,640,500);p.floorY=p.y;
      if(m==='die'){p.shield=0;p.takeDamage(999,g.fighters[5],'Test',false,g);}else{for(const f of g.fighters)if(f!==p&&f.alive){f.alive=false;f.health=0;}g.checkEnd&&g.checkEnd();}},mode);
    await pg.waitForFunction(()=>document.getElementById('menuEnd').classList.contains('show'),null,{timeout:30000}).catch(()=>{});
    const t=await pg.evaluate(()=>({shown:document.getElementById('menuEnd').classList.contains('show'),big:document.getElementById('endBig').textContent,xp:document.getElementById('endXp')?document.getElementById('endXp').innerText.slice(0,60):''}));
    console.log(mode,JSON.stringify(t));
    ok(t.shown&&(mode==='win'?/Victory/.test(t.big):/Eliminated/.test(t.big)),mode+' screen appears');
    ok(/XP/.test(t.xp),mode+' screen shows XP earned');
    await pg.screenshot({path:'/tmp/claude-end_'+mode+'.png'});await pg.close();
  }
  console.log(errs.length?'ERRORS:\n'+errs.join('\n'):'no browser errors');
  await b.close();srv.close();process.exit(errs.length||fails.length?1:0);
})().catch(e=>{console.error('CRASH',e);process.exit(2);});

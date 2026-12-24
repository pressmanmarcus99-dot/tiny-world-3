// Browser: hard lobby (rating seeded to 1.0) - bots build, edit and fight; renderer must cope with bot-built structures.
const {spawn}=require('child_process'),path=require('path');const {chromium}=require('playwright');
const out=process.argv[2]||'/tmp/hard';
(async()=>{
 const srv=spawn(process.execPath,[path.join(__dirname,'..','server.js'),'8134'],{env:Object.assign({},process.env,{NO_OPEN:'1'})});
 await new Promise(r=>setTimeout(r,700));
 const b=await chromium.launch({args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist']});
 const pg=await b.newPage({viewport:{width:1280,height:720}});const errs=[];
 pg.on('pageerror',e=>errs.push(e.message+(e.stack||'').slice(0,300)));pg.on('console',m=>{if(m.type()==='error')errs.push('console: '+m.text());});
 await pg.addInitScript(()=>localStorage.setItem('br_bd1',JSON.stringify({rating:1,wins:9,played:12,streak:3})));
 await pg.goto('http://localhost:8134/');await pg.waitForFunction(()=>BR.App.ready,null,{timeout:60000});
 await pg.click('#btnPlay');await pg.waitForTimeout(1500);
 console.log('difficulty used:',await pg.evaluate(()=>BR.App.game.difficulty),' hard bots can build:',await pg.evaluate(()=>BR.App.game.fighters.filter(f=>f.id>0&&f.ai.canBuild).length));
 // fast-forward the match in-page, keep the human alive and out of the way
 const res=await pg.evaluate(()=>{const g=BR.App.game,p=g.player;p.health=100000;g.stagingT=0.01;let t=0;while(t<60*200&&g.state!=='finished'){g.step(1/60);t++;p.health=100000;if(p.state==='bus'&&g.bus.s>0.3)g.ejectFromBus(p);}
   const built=g.fighters.reduce((n,f)=>n+(f.ai?f.ai.built:0),0),edits=g.fighters.reduce((n,f)=>n+(f.ai?f.ai.edits:0),0);
   const pieces=Object.values(g.world.pieceById||{}).length;return {t,built,edits,pieces,alive:g.aliveCount()};});
 console.log('after 200s sim:',JSON.stringify(res));
 // look at a bot-built structure
 await pg.evaluate(()=>{const g=BR.App.game,p=g.player;BR.Input.settings.sens=0;const pcs=Object.values(g.world.pieceById||{});if(!pcs.length)return;const q=pcs[0];p.state='ground';p.alive=true;p.x=q.x-9;p.z=q.z;p.y=g.world.col.floorAt(p.x,p.z,q.y+5);p.vx=p.vy=p.vz=0;p.onGround=true;BR.App.cam.yaw=Math.PI/2;BR.App.cam.pitch=0.1;});
 await pg.waitForTimeout(1200);await pg.screenshot({path:out+'_1bots.png'});
 console.log('errors',errs);await b.close();srv.kill();process.exit(errs.length?1:0);
})();

// Browser test: harvest-free build UI. Gives mats, enters build mode with B, places wall/floor/ramp by clicking, screenshots.
const {spawn}=require('child_process'),path=require('path');const {chromium}=require('playwright');
const out=process.argv[2]||'/tmp/bld';
(async()=>{
 const srv=spawn(process.execPath,[path.join(__dirname,'..','server.js'),'8130'],{env:Object.assign({},process.env,{NO_OPEN:'1'})});
 await new Promise(r=>setTimeout(r,700));
 const b=await chromium.launch({args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist']});
 const pg=await b.newPage({viewport:{width:1280,height:720}});const errs=[];pg.on('pageerror',e=>errs.push(e.message+(e.stack||'').slice(0,250)));
 await pg.goto('http://localhost:8130/');await pg.waitForFunction(()=>BR.App.ready,null,{timeout:60000});
 await pg.click('#btnPlay');await pg.waitForTimeout(1200);
 // jump straight into ground play on open terrain
 await pg.evaluate(()=>{const g=BR.App.game,p=g.player;g._endPractice(p);g.state='playing';g.world.col.platform=null;g._clearStage();for(const f of g.fighters){if(f!==p){f.state='dead';f.alive=false;}}g.checkEnd=function(){};g.state='playing';
   p.x=-300;p.z=-100;p.y=g.world.col.floorAt(p.x,p.z)+0.2;p.state='ground';p.onPlatform=false;p.onGround=false;p.mats={wood:300,brick:100,metal:100};p.hittable=true;BR.App.cam.pitch=0.02;});
 await pg.waitForTimeout(1200);
 await pg.keyboard.press('KeyB');await pg.waitForTimeout(500);
 await pg.screenshot({path:out+'_a.png'});
 const cnt=()=>pg.evaluate(()=>BR.App.game.world.buildCount|0);
 for(let i=0;i<3;i++){await pg.mouse.down();await pg.waitForTimeout(120);await pg.mouse.up();await pg.waitForTimeout(250);}
 await pg.keyboard.press('Digit2');await pg.waitForTimeout(150);await pg.mouse.down();await pg.waitForTimeout(120);await pg.mouse.up();await pg.waitForTimeout(250);
 await pg.keyboard.press('Digit3');await pg.keyboard.press('KeyT');await pg.waitForTimeout(150);await pg.mouse.down();await pg.waitForTimeout(120);await pg.mouse.up();await pg.waitForTimeout(400);
 console.log('pieces built',await cnt(),'mats',JSON.stringify(await pg.evaluate(()=>BR.App.game.player.mats)));
 await pg.screenshot({path:out+'_b.png'});
 await pg.keyboard.press('KeyB');await pg.waitForTimeout(300);
 console.log('errors',errs);await b.close();srv.kill();
})();

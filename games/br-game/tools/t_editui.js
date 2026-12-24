// Browser test: place a wall, press G on it, cut tiles with the mouse, confirm, and check the world changed.
const {spawn}=require('child_process'),path=require('path');const {chromium}=require('playwright');
const out=process.argv[2]||'/tmp/edt';
(async()=>{
 const srv=spawn(process.execPath,[path.join(__dirname,'..','server.js'),'8132'],{env:Object.assign({},process.env,{NO_OPEN:'1'})});
 await new Promise(r=>setTimeout(r,700));
 const b=await chromium.launch({args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist']});
 const pg=await b.newPage({viewport:{width:1280,height:720}});const errs=[];pg.on('pageerror',e=>errs.push(e.message+(e.stack||'').slice(0,250)));
 await pg.goto('http://localhost:8132/');await pg.waitForFunction(()=>BR.App.ready,null,{timeout:60000});
 await pg.click('#btnPlay');await pg.waitForTimeout(1200);
 await pg.evaluate(()=>{const g=BR.App.game,p=g.player;g._endPractice(p);g.state='playing';g.world.col.platform=null;g._clearStage();for(const f of g.fighters){if(f!==p){f.state='dead';f.alive=false;}}g.checkEnd=function(){};g.state='playing';
   p.x=-300;p.z=-100;p.y=g.world.col.floorAt(p.x,p.z)+0.2;p.state='ground';p.onPlatform=false;p.onGround=false;p.mats={wood:300,brick:100,metal:100};p.hittable=true;BR.App.cam.pitch=0.02;});
 await pg.evaluate(()=>{BR.Input.settings.sens=0;});await pg.waitForTimeout(1200);
 await pg.keyboard.press('KeyB');await pg.waitForTimeout(400);
 await pg.keyboard.press('Digit1');await pg.mouse.down();await pg.waitForTimeout(150);await pg.mouse.up();await pg.waitForTimeout(400);
 await pg.keyboard.press('KeyB');await pg.waitForTimeout(300);
 const info=()=>pg.evaluate(()=>{const g=BR.App.game,w=g.world;const ps=Object.values(w.pieceById||{});const q=ps[0];return {n:ps.length,mask:q&&q.mask,parts:q&&q.parts.length,edit:!!BR.App.edit,hover:BR.App.edit&&BR.App.edit.hover}});
 await pg.mouse.move(640,360);
 const aim=(idx)=>pg.evaluate((idx)=>{const g=BR.App.game,pc=Object.values(g.world.pieceById)[0],sp=pc.spec,cam=BR.App.cam;const aX=sp.sx>sp.sz,L=aX?sp.sx:sp.sz,r=Math.floor(idx/3),c=idx%3,u=-L/2+(L/3)*(c+.5);const tx=aX?sp.x+u:sp.x,tz=aX?sp.z:sp.z+u,ty=sp.y+r+.5;const dx=tx-cam.ox,dy=ty-cam.oy,dz=tz-cam.oz;cam.yaw=Math.atan2(dx,dz);cam.pitch=Math.atan2(dy,Math.hypot(dx,dz));},idx);
 await aim(4);await pg.waitForTimeout(300);
 console.log('after build',JSON.stringify(await info()));
 await aim(4);await pg.waitForTimeout(100);await pg.keyboard.press('KeyG');await pg.waitForTimeout(500);
 console.log('edit started',JSON.stringify(await info()));
 await pg.screenshot({path:out+'_1edit.png'});
 // aim directly at tile centre: drive the editor with the real mouse click on whatever tile is hovered, then force preset 1 (door) via key
 await aim(5);await pg.waitForTimeout(200);await pg.mouse.down();await pg.waitForTimeout(150);await pg.mouse.up();await pg.waitForTimeout(200);
 console.log('after click',JSON.stringify(await pg.evaluate(()=>({mask:BR.App.edit&&BR.App.edit.mask,hover:BR.App.edit&&BR.App.edit.hover}))));
 await pg.keyboard.press('Digit1');await pg.waitForTimeout(250);
 await aim(4);await pg.waitForTimeout(300);await pg.screenshot({path:out+'_2cut.png'});
 console.log('preset',JSON.stringify(await pg.evaluate(()=>({mask:BR.App.edit&&BR.App.edit.mask}))));
 await pg.keyboard.press('KeyG');await pg.waitForTimeout(500);
 console.log('after confirm',JSON.stringify(await info()));
 await aim(4);await pg.waitForTimeout(400);await pg.screenshot({path:out+'_3done.png'});
 console.log('errors',errs);await b.close();srv.kill();process.exit(errs.length?1:0);
})();

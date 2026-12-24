// Visual check of reload animation: gives the player an AR, forces ground state, screenshots reload frames.
const {spawn}=require('child_process'),path=require('path');const {chromium}=require('playwright');
const out=process.argv[2]||'/tmp/rl';
(async()=>{
 const srv=spawn(process.execPath,[path.join(__dirname,'..','server.js'),'8126'],{env:Object.assign({},process.env,{NO_OPEN:'1'})});
 await new Promise(r=>setTimeout(r,700));
 const b=await chromium.launch({args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist']});
 const pg=await b.newPage({viewport:{width:960,height:540}});const errs=[];pg.on('pageerror',e=>errs.push(e.message));
 await pg.goto('http://localhost:8126/');await pg.waitForFunction(()=>BR.App.ready,null,{timeout:60000});
 await pg.click('#btnPlay');await pg.waitForTimeout(800);
 for(const wt of (process.argv[3]||'ar').split(',')){
  await pg.evaluate((wt)=>{const g=BR.App.game,p=g.player;p.inv.slots[0]=BR.Inventory.makeWeapon(wt,2);p.inv.slots[0].mag=0;p.inv.ammo[BR.C.WEAPONS[wt].ammo]=200;p.inv.cur=0;p.state='ground';p.onGround=true;BR.App.cam.pitch=0.15;BR.App.cam.zoom=3;g.stagingT=999;},wt);
  await pg.waitForTimeout(600);
  await pg.evaluate(()=>{BR.App.game.player.startReload();BR.App.game.stagingT=999;});
  for(let i=0;i<4;i++){await pg.waitForTimeout(350);await pg.screenshot({path:`${out}_${wt}${i}.png`});}
  await pg.waitForTimeout(2500);
 }
 console.log('errors',errs);await b.close();srv.kill();
})();

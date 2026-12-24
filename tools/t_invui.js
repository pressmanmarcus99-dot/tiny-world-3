// UI test: opens the inventory with Tab, drags a slot onto another, drops an item, uses a heal from the hotbar.
const {spawn}=require('child_process'),path=require('path');const {chromium}=require('playwright');
const out=process.argv[2]||'/tmp/inv';
(async()=>{
 const srv=spawn(process.execPath,[path.join(__dirname,'..','server.js'),'8129'],{env:Object.assign({},process.env,{NO_OPEN:'1'})});
 await new Promise(r=>setTimeout(r,700));
 const b=await chromium.launch({args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist']});
 const pg=await b.newPage({viewport:{width:1280,height:720}});const errs=[];pg.on('pageerror',e=>errs.push(e.message+(e.stack||'').slice(0,200)));
 await pg.goto('http://localhost:8129/');await pg.waitForFunction(()=>BR.App.ready,null,{timeout:60000});
 await pg.click('#btnPlay');await pg.waitForTimeout(1500);
 await pg.evaluate(()=>{const g=BR.App.game,p=g.player,I=BR.Inventory;p.inv.addWeapon(I.makeWeapon('ar',3));p.inv.addWeapon(I.makeWeapon('shotgun',1));p.inv.addCons('bandage',6);p.inv.addCons('medkit',2);p.inv.addCons('dash',2);p.inv.addCons('pad',3);p.inv.addCons('grapple',4);p.inv.ammo.medium=120;p.inv.ammo.shells=18;p.health=60;p.state='ground';p.onPlatform=false;});
 await pg.waitForTimeout(500);
 await pg.keyboard.press('Tab');await pg.waitForTimeout(500);
 const slots=()=>pg.evaluate(()=>BR.App.game.player.inv.slots.map(s=>s?(s.wtype||s.ckind):'-').join(','));
 console.log('before',await slots());
 const a=await pg.locator('#islot0').boundingBox(),c=await pg.locator('#islot6').boundingBox();
 await pg.mouse.move(a.x+20,a.y+20);await pg.mouse.down();await pg.mouse.move(a.x+60,a.y+40,{steps:4});await pg.mouse.move(c.x+20,c.y+20,{steps:8});
 await pg.screenshot({path:out+'_drag.png'});await pg.mouse.up();await pg.waitForTimeout(300);
 console.log('after drag 0->6',await slots());
 await pg.mouse.click(c.x+20,c.y+20);await pg.waitForTimeout(300);
 await pg.screenshot({path:out+'_inv.png'});
 await pg.keyboard.press('Tab');await pg.waitForTimeout(400);
 await pg.keyboard.press('Digit3');await pg.waitForTimeout(300);
 console.log('after Digit3',JSON.stringify(await pg.evaluate(()=>({using:BR.App.game.player.using&&BR.App.game.player.using.kind}))));
 await pg.screenshot({path:out+'_hud.png'});
 console.log('errors',errs);await b.close();srv.kill();
})();

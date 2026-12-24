// Mantle, glider, practice-island tests (headless)
const BR=require('./load')();const C=BR.C;
let fails=0;function ok(c,m){console.log((c?'ok   ':'FAIL ')+m);if(!c)fails++;}
BR.setSeed(5);
const T=new BR.Terrain(1337),w=BR.World.generate(T),G=new BR.Game({headless:true});G.setWorld(w);G.newMatch({stagingTime:30});
const p=G.player;
// --- practice island
ok(G.state==='staging'&&p.state==='staging','staging');
ok(p.inv.count()===5&&p.inv.ammo.light>100,'practice loadout: 5 guns, lots of ammo');
// all fighters clear of props
let bad=0;const pl=w.col.platform;for(const f of G.fighters)for(const sp of G.stageProps){if(sp.r>0&&Math.hypot(f.x-pl.x-sp.x,f.z-pl.z-sp.z)<sp.r+0.35)bad++;}
ok(bad===0,'no fighter spawned inside a prop');
const bot=G.fighters.find(f=>f!==p);
bot.x=p.x+8;bot.z=p.z;bot.y=p.y;bot.px=bot.x;bot.pz=bot.z;
ok(p.hittable&&bot.hittable,'staging fighters are hittable');
p.input.aimYaw=Math.PI/2;p.input.aimPitch=0;p.input.ox=p.x;p.input.oy=p.y+1.6;p.input.oz=p.z;
// shoot the bot repeatedly: damage events, never dies
let dmg=0,died=false;for(let i=0;i<600;i++){p.input.fire=true;p.input.firePressed=i%6==0;const dx=bot.x-p.x,dz=bot.z-p.z;p.input.aimYaw=Math.atan2(dx,dz);p.input.aimPitch=Math.atan2(bot.y+1.2-(p.y+1.6),Math.hypot(dx,dz));p.input.ox=p.x;p.input.oy=p.y+1.6;p.input.oz=p.z;bot.x=p.x+8*Math.sin(p.input.aimYaw);G.step(1/60);if(p.inv.current()&&p.inv.current().mag<3)p.inv.current().mag=30;for(const e of G.events)if(e.type==='damage'&&e.victim===bot.id)dmg+=e.amount;if(!bot.alive)died=true;G.events.length=0;}
p.input.fire=false;
ok(dmg>50,'damage dealt on practice island ('+Math.round(dmg)+')');ok(!died&&bot.alive,'target cannot be eliminated on practice island');
p.takeDamage(500,bot,'test',false,G);ok(p.alive&&p.health>=1,'player cannot die on practice island');
// regression: staging island floats outside the map; fighters must never be dragged off their spawn by the world-bounds clamp
{const G2=new BR.Game({headless:true});G2.setWorld(w);let drift=0,tot=0;for(let k=0;k<8;k++){BR.setSeed(100+k);G2.newMatch({stagingTime:30});const pl2=w.col.platform,b=G2.fighters.map(f=>[f.x,f.z]);for(let i=0;i<30;i++)G2.step(1/60);G2.fighters.forEach((f,i)=>{tot++;if(i===0&&Math.hypot(f.x-b[i][0],f.z-b[i][1])>1)drift++;if(Math.hypot(f.x-pl2.x,f.z-pl2.z)>pl2.r)drift++;});}
ok(drift===0,'nobody is dragged to the platform rim at match start (8 seeds, '+tot+' fighters)');G2._clearStage();w.col.platform=null;}
// --- bus start strips practice gear
G.startBus();ok(p.inv.count()===0&&p.health===100,'practice gear removed at bus start');
// --- glider
p.state='freefall';p.x=0;p.z=0;p.y=w.col.floorAt(0,0)+250;p.vy=-40;p.onGround=false;
p.input.jumpPressed=true;G.step(1/60);ok(p.state==='glide','space opens glider in freefall');
for(let i=0;i<20;i++)G.step(1/60);
p.input.jumpPressed=true;G.step(1/60);ok(p.state==='freefall','space closes glider while high');
for(let i=0;i<20;i++)G.step(1/60);
p.input.jumpPressed=true;G.step(1/60);ok(p.state==='glide','and reopens it');
// mid-match: grounded fighter falling off a cliff
p.state='ground';p.onGround=false;p.y=w.col.floorAt(0,0)+40;p.vy=-15;p.gravityScale=1;
p.input.jumpPressed=true;G.step(1/60);ok(p.state==='glide','mid-match: Space while falling deploys glider');
let t=0;while(p.state==='glide'&&t++<2000)G.step(1/60);ok(p.state==='ground'&&p.health===100,'glider lands safely (hp '+p.health+')');
// --- mantle: build a window-like sill (box 1.0 high, 0.3 thick) and vault it
const gy=w.col.floorAt(0,0);let ok0=w.col.addBox(-3,gy,0.0,3,gy+1.0,0.35,'static',null);
// interior side lower? same ground; vault should land beyond the sill (flat ground => 'drop' <0.5) so use a box on a platform
p.x=0;p.z=-1.0;p.y=gy;p.vx=p.vz=0;p.onGround=true;p.state='ground';G.state='playing';
p.input.mx=0;p.input.mz=1;p.input.aimYaw=0;
for(let i=0;i<10;i++){G.step(1/60);}
p.input.jumpPressed=true;G.step(1/60);
ok(!!p.mantle||p.vy>0||p.z>0.4,'jump at a 1 m ledge starts a mantle/jump (mantle='+!!p.mantle+')');
for(let i=0;i<90;i++){p.input.mx=0;p.input.mz=1;G.step(1/60);}
ok(p.z>0.4&&p.onGround&&Math.abs(p.y-gy)<1.2,'ended up beyond/over the ledge (z='+p.z.toFixed(2)+' y='+(p.y-gy).toFixed(2)+')');
console.log(fails?'FAILED '+fails:'ALL PASS');process.exit(fails?1:0);

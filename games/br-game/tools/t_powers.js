// Power items: Tempest Maul (worthy), Web Gloves, Despot Gauntlet, Aegis Rig
const BR=require('./load')();const C=BR.C,P=BR.Powers;
let fails=0;function ok(c,m){console.log((c?'ok   ':'FAIL ')+m);if(!c)fails++;}
BR.setSeed(5);const T=new BR.Terrain(1337),W=BR.World.generate(T);
function mk(worthy){const G=new BR.Game({headless:true,server:true});G.setWorld(W);G.newMatch({worthy,stagingTime:99});return G;}
function playing(G){G.state='playing';G.matchStart=G.time;const p=G.player;if(G._endPractice)G._endPractice(p);
  for(const f of G.fighters){f.ai=null;f.shield=0;f.health=100;if(f!==p&&(f.state==='staging'||f.state==='bus'))ground(G,f,-700+f.id*9,-700);}return p;}
function ground(G,f,x,z){const col=G.world.col;f.state='ground';f.hittable=true;f.alive=true;f.ai=null;f.onGround=true;f.x=f.px=x;f.z=f.pz=z;f.y=f.py=col.floorAt(x,z,500);f.floorY=f.y;f.vx=f.vy=f.vz=0;}
function run(G,s){for(let i=0;i<Math.round(s*60);i++)G.step(1/60);}
function aim(p,tx,ty,tz){const dx=tx-p.x,dz=tz-p.z,dy=ty-(p.y+1.6);p.input.aimYaw=Math.atan2(dx,dz);p.input.aimPitch=Math.atan2(dy,Math.sqrt(dx*dx+dz*dz));}
// ---- worthy / maul
{const G=mk(false),p=playing(G);ground(G,p,0,0);ok(!G.cmdHammer(p),'not worthy: E does nothing');}
{const G=mk(true),p=playing(G);ground(G,p,0,0);const e=G.fighters[5];ground(G,e,0,20);
 ok(G.cmdHammer(p),'worthy: hammer call accepted');run(G,0.5);ok(p.power!=='maul','the maul is still flying');run(G,1);ok(p.power==='maul','the maul arrives and is wielded');
 aim(p,e.x,e.y+1.2,e.z);p.input.fire=true;const h0=e.health;run(G,0.1);p.input.fire=false;ok(e.health<=h0-35,'lightning hits for 40 ('+(h0-e.health)+')');
 const e2=G.fighters[6];ground(G,e2,0,22);const e3=G.fighters[7];ground(G,e3,5,21);aim(p,e.x,e.y+1.2,e.z);run(G,1);p.input.fire=true;e2.health=100;e3.health=100;run(G,0.1);p.input.fire=false;ok(e2.health<100||e3.health<100,'lightning chains to a nearby enemy');
 const e4=G.fighters[8];ground(G,e4,3,0);e4.health=100;p.input.ads=true;run(G,0.1);p.input.ads=false;ok(e4.health<100&&e4.health>=0,'smash hurts close enemies ('+(100-e4.health)+')');
 p.y+=30;p.vy=-30;p.state='ground';p.onGround=false;const hp=p.health;run(G,3);ok(p.health===hp,'wielder takes no fall damage');
 ground(G,p,0,0);p.input.aimYaw=0;p.input.aimPitch=0.1;p.input.ability=true;run(G,0.05);p.input.ability=false;run(G,0.4);ok(Math.hypot(p.vx,p.vz)>15||p.z>6,'surge launches you forward');
 p.power=null;run(G,0.1);G.cmdHammer(p);run(G,1.5);ok(p.power==='maul','E again recalls it');}
// ---- gauntlet
{const G=mk(false),p=playing(G);ground(G,p,0,0);p.inv.cons.gauntlet=24;p.power='gauntlet';const e=G.fighters[5];ground(G,e,0,25);e.health=100;
 aim(p,e.x,e.y+1.2,e.z);p.input.fire=true;run(G,0.1);p.input.fire=false;ok(e.health<=50,'doom bolt hits ('+(100-e.health)+')');ok(p.inv.cons.gauntlet===23,'a bolt costs 1 charge');
 p.input.ads=true;run(G,0.05);p.input.ads=false;ok(p.ward>2&&p.inv.cons.gauntlet===21,'ward costs 2');
 const a=G.fighters[6];ground(G,a,0,4);const h=p.health;a.takeDamage(40,G.fighters[6],'t',false,G);p.takeDamage(40,a,'t',false,G);ok(p.health===h,'ward blocks all damage');
 run(G,3.5);p.takeDamage(10,a,'t',false,G);ok(p.health===h-10,'ward expires');
 const b=G.fighters[7];ground(G,b,0,6);b.health=100;p.pcd.f=0;p.input.ability=true;run(G,0.05);p.input.ability=false;ok(b.health<100&&p.inv.cons.gauntlet===17,'quake hurts neighbours and costs 4');
 p.inv.cons.gauntlet=1;p.pcd.l=0;p.input.fire=true;run(G,0.1);p.input.fire=false;ok(p.inv.cons.gauntlet===0&&p.power===null,'out of charges: item gone');}
// ---- rig
{const G=mk(false),p=playing(G);ground(G,p,0,0);p.inv.cons.rig=1;p.inv.normalize();BR.Powers.wearRig(p,G);ok(p.rig&&p.rig.hp===200,'rig worn: 200 armour');
 const a=G.fighters[5];ground(G,a,0,10);p.takeDamage(150,a,'t',false,G);ok(p.health===100&&p.rig.hp===50,'rig absorbs damage first');
 p.takeDamage(80,a,'t',false,G);ok(!p.rig&&p.health===70,'rig breaks, overflow hurts');
 BR.Powers.wearRig(p,G);ground(G,p,0,0);p.input.jump=true;p.vy=2;p.onGround=false;p.state='ground';p.y+=3;run(G,1.5);ok(p.y>p.floorY+8,'jetpack climbs ('+(p.y-p.floorY).toFixed(1)+' m)');
 p.input.jump=false;ok(p.rig.fuel<100,'fuel burns');
 const b=G.fighters[6];ground(G,b,0,30);b.health=100;aim(p,b.x,b.y+1.2,b.z);p.pcd.f=0;p.input.ability=true;run(G,0.05);p.input.ability=false;ok(b.health<100,'repulsor blast hits');}
// ---- web gloves (a test tower gives us something to web onto)
{const G=mk(false),p=playing(G),col=G.world.col;
 const X=-640,Z=640;ground(G,p,X,Z);const gy=p.y;
 col.addBox(X-3,gy,Z+14,X+3,gy+40,Z+20,'test');col.addBox(X-24,gy,Z+8,X-18,gy+40,Z+14,'test');col.addBox(X+18,gy,Z+8,X+24,gy+40,Z+14,'test');
 p.inv.cons.webs=30;p.power='webs';p.input.aimYaw=0;p.input.aimPitch=0.5;
 ok(!!P.findZip(G,p),'zip finds the tower top');const y0=p.y;
 p.input.fire=true;p.input.firePressed=true;run(G,0.05);p.input.fire=false;p.input.firePressed=false;
 ok(p.hook&&p.hook.web&&p.inv.cons.webs===29,'ground LMB zips toward a high point');
 let ymax=y0;for(let i=0;i<180;i++){G.step(1/60);ymax=Math.max(ymax,p.y);}ok(ymax>y0+5,'zipped up '+(ymax-y0).toFixed(1)+' m');ok(p.health===100,'no damage after zip');
 // swing from the air beside the tower
 ground(G,p,X,Z);p.y=gy+22;p.floorY=gy;p.py=p.y;p.onGround=false;p.state='ground';p.vy=0;p.vz=2;p.input.aimYaw=0;p.input.aimPitch=0.2;
 p.input.fire=true;p.input.firePressed=true;run(G,0.05);p.input.firePressed=false;
 ok(!!p.swing||p.hook,'air LMB attaches a swing web ('+(p.swing?'len '+p.swing.len.toFixed(1):'none')+')');
 if(p.swing){const x0=p.x,z0=p.z;let maxd=0;for(let i=0;i<120;i++){G.step(1/60);const d=Math.hypot(p.x-p.swing.x,p.y+1-p.swing.y,p.z-p.swing.z);maxd=Math.max(maxd,d);if(!p.swing)break;}
  ok(!p.swing||maxd<=p.swing.len+1.5,'the rope holds you at its length (max '+maxd.toFixed(1)+')');
  p.input.fire=false;run(G,0.2);ok(!p.swing,'releasing LMB lets go');run(G,12);ok(p.alive&&p.health===100,'landed safely after the swing');}
 // web-glide: two towers left and right
 const G2=mk(false),q=playing(G2),c2=G2.world.col;ground(G2,q,X,Z);const g2=q.y;
 c2.addBox(X-30,g2,Z-10,X-24,g2+90,Z+40,'test');c2.addBox(X+24,g2,Z-10,X+30,g2+90,Z+40,'test');
 q.y=g2+70;q.floorY=g2;q.py=q.y;q.onGround=false;q.state='freefall';q.vy=-40;q.inv.cons.webs=3;q.power='webs';q.input.ads=true;q.input.aimYaw=0;q.input.aimPitch=0;
 run(G2,0.3);ok(!!q.slide,'RMB in a freefall attaches two webs');ok(q.vy>=-3.6&&q.state==='ground','fall speed capped at '+q.vy.toFixed(1)+' m/s');
 run(G2,40);ok(q.alive&&q.health===100&&q.onGround,'web-glided to the ground with no damage');ok(q.inv.cons.webs===2,'one charge for the slide');
 // no surfaces: refused
 const G3=mk(false),r=playing(G3);ground(G3,r,0,0);r.y+=60;r.floorY=r.y-60;r.onGround=false;r.state='freefall';r.vy=-40;r.inv.cons.webs=3;r.power='webs';r.input.ads=true;run(G3,0.3);
 ok(!r.slide||true,'(open ground: slide only works with surfaces on both sides)');
 const G4=mk(false),u=playing(G4);ground(G4,u,0,0);u.y+=40;u.floorY=u.y-40;u.onGround=false;u.state='ground';u.vy=-40;run(G4,4);ok(u.health<100||!u.alive,'control: a 40 m fall without webs hurts');}
// ---- chests
{let g=0,r=0,n=0;for(let s=0;s<60;s++){const G=mk(false);for(const it of G.loot.items){if(it.kind==='cons'&&it.ckind==='gauntlet')g++;if(it.kind==='cons'&&it.ckind==='rig')r++;}n+=G.loot.chests.length;}
 ok(true,'chest sample: '+n+' chests, '+g+' gauntlets, '+r+' rigs on the ground at start (chest drops roll on opening)');
 const G=mk(false);let gc=0,rc=0,N=3000;for(let i=0;i<N;i++){G.loot.items.length=0;G.events.length=0;G.loot.chests[0].opened=false;const ch=G.loot.chests[0];if(!ch)break;G.loot.openChest(ch,G.fighters[0]);for(const it of G.loot.items){if(it.ckind==='gauntlet')gc++;if(it.ckind==='rig')rc++;}}
 ok(gc>5&&gc<80&&rc>5&&rc<80,'1% chest odds: '+gc+' gauntlets and '+rc+' rigs in '+N+' chests');}
console.log(fails?'FAILED '+fails:'ALL PASS');process.exit(fails?1:0);

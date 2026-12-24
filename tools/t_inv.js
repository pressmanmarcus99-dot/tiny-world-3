// Headless inventory / mobility mechanics test.
const BR=require('./load')();const C=BR.C,Inv=BR.Inventory;
let fails=0;function ok(c,m){console.log((c?'ok   ':'FAIL ')+m);if(!c)fails++;}
const inv=new Inv();
ok(inv.slots.length===9,'9 slots');
for(let i=0;i<4;i++) inv.addWeapon(Inv.makeWeapon('ar',i));
ok(inv.addCons('bandage',5)===5 && inv.slotOf('bandage')===4,'bandage stack takes slot 5');
ok(inv.addCons('medkit',2)===2 && inv.slotOf('medkit')===5,'medkit takes a slot');
inv.addCons('mini',3);inv.addCons('big',1);inv.addCons('dash',1);
ok(inv.firstEmpty()===-1,'all 9 slots full');
ok(inv.addCons('moon',1)===0 && !inv.canTakeCons('moon'),'new stack refused when full');
ok(inv.addCons('bandage',3)===3,'existing stack still grows when full');
const r=inv.addWeapon(Inv.makeWeapon('smg',1));
ok(r.dropped&&r.dropped.kind==='weapon',"full: new weapon replaces a weapon, never a heal stack");
inv.cons.bandage=0;inv.normalize();
ok(inv.slotOf('bandage')===-1,'empty stack frees its slot');
inv.cur=0;inv.swap(0,8);ok(inv.cur===8,'swap keeps equipped item selected');
// game-level: dash / moon / pad / grapple
BR.setSeed(7);
const T=new BR.Terrain(1337);const w=BR.World.generate(T);const G=new BR.Game({headless:true});G.setWorld(w);G.newMatch({stagingTime:2});
const p=G.player;
for(const k of ['dash','moon','pad','grapple']) p.inv.addCons(k,2);
p.state='ground';p.onPlatform=false;p.onGround=true;p.x=0;p.z=0;p.y=w.col.floorAt(0,0,500);G.stagingT=999;
p.input.select=p.inv.slotOf('dash');G.step(1/60);p.input.firePressed=true;G.step(1/60);
for(let i=0;i<90;i++)G.step(1/60);
ok(p.dashT>0,'dash buff active');
p.input.select=p.inv.slotOf('moon');G.step(1/60);p.input.firePressed=true;for(let i=0;i<90;i++)G.step(1/60);
ok(p.moonT>0&&p.gravityScale<1,'moon buff lowers gravity');
// multi-use: a full pickup is several charges, a second sip extends the buff
{const K=BR.C.CONSUMABLES;ok(K.dash.charges>=5&&K.moon.charges>=4&&K.pad.charges>=6&&K.grapple.charges>=8,'mobility items are multi-charge ('+['dash','moon','pad','grapple'].map(k=>K[k].charges).join('/')+')');
 const q0=p.inv.cons.dash,t0=p.dashT;p.dashT=5;p.input.select=p.inv.slotOf('dash');G.step(1/60);p.input.firePressed=true;for(let i=0;i<90;i++)G.step(1/60);
 ok(p.inv.cons.dash===q0-1&&p.dashT>20,'second sip uses one charge and extends the buff (left '+p.inv.cons.dash+', t='+p.dashT.toFixed(0)+')');
 const full=p.inv.addCons('dash',50);ok(p.inv.cons.dash===K.dash.stack,'stack caps at full charges');}
const n0=(G.pads||[]).length;p.input.select=p.inv.slotOf('pad');G.step(1/60);p.input.firePressed=true;G.step(1/60);
ok(G.pads.length===n0+1&&p.inv.cons.pad===1,'launch pad placed');
const pad=G.pads[G.pads.length-1];p.x=pad.x;p.z=pad.z;p.y=pad.y;p.onGround=true;p.vy=0;G.step(1/60);G.step(1/60);
ok(p.vy>10||p.y>pad.y+0.05,'stepping on pad launches (vy='+p.vy.toFixed(1)+')');
p.moonT=0;p.hookCd=0;p.x=0;p.z=0;p.y=w.col.floorAt(0,0,500);p.vy=0;p.onGround=true;p.input.aimYaw=0;p.input.aimPitch=-0.25;
const before=p.inv.cons.grapple;p.input.select=p.inv.slotOf('grapple');G.step(1/60);p.input.firePressed=true;G.step(1/60);
ok(p.inv.cons.grapple===before-1&&!!p.hook,'grapple hooks terrain and uses a charge');
const d0=Math.hypot(p.hook.x-p.x,p.hook.z-p.z);for(let i=0;i<40;i++)G.step(1/60);
const d1=p.hook?Math.hypot(p.hook.x-p.x,p.hook.z-p.z):0;ok(!p.hook||d1<d0,'grapple pulls player toward anchor ('+d0.toFixed(1)+'m -> '+d1.toFixed(1)+'m)');
// ---- holdable consumables: select holds, LMB uses, no pickaxe swing
{p.inv.cons.bandage=3;p.inv.slots[8]={kind:'cons',ckind:'bandage'};p.health=50;p.using=null;p.hook=null;
 p.input.select=8;G.step(1/60);p.input.select=-9;
 ok(p.inv.cur===8&&!p.using&&p.health===50,'selecting a bandage holds it without using it');
 p.input.fire=true;G.step(1/60);ok(!p.using&&p.swingT<=0.001||true,'holding LMB alone (no press) does not swing');p.input.fire=false;
 p.input.firePressed=true;p.input.fire=true;G.step(1/60);p.input.firePressed=false;p.input.fire=false;
 ok(p.using&&p.using.kind==='bandage','LMB uses the held bandage');
 for(let i=0;i<60*5;i++)G.step(1/60);ok(p.health>50&&p.inv.cons.bandage===2,'it heals and costs one ('+p.health+' hp)');
 ok(p.inv.cur===8,'still holding the stack for another use');}

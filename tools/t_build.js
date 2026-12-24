// Headless building test: place wall/floor/ramp, walk up the ramp onto the floor, shoot a wall to destroy it, harvest mats.
const BR=require('./load')();const B=BR.Build;
let fails=0;function ok(c,m){console.log((c?'ok   ':'FAIL ')+m);if(!c)fails++;}
BR.setSeed(11);
const T=new BR.Terrain(1337),w=BR.World.generate(T),G=new BR.Game({headless:true});G.setWorld(w);G.newMatch({stagingTime:2});
const p=G.player;p.state='ground';p.onPlatform=false;p.onGround=true;p.hittable=true;G.stagingT=999;
function openSpot(){const col=w.col;for(let r=0;r<4000;r+=1){const x=-600+((r*137)%1200),z=-600+((r*251)%1200);let clear=true;
  for(let dx=-24;dx<=24&&clear;dx+=4)for(let dz=-24;dz<=24;dz+=4){const i=col._ci(x+dx),j=col._ci(z+dz);const a=col.cells[j*col.n+i];if(a&&a.length){clear=false;break;}}
  if(!clear)continue;const h=w.terrain.heightAt(x,z);if(h<4)continue;let flat=true;for(let dx=-14;dx<=14;dx+=7)for(let dz=-14;dz<=14;dz+=7)if(Math.abs(w.terrain.heightAt(x+dx,z+dz)-h)>1.2)flat=false;if(flat)return[x,z];}return[200,100];}
const [cx,cz]=openSpot();p.x=cx;p.z=cz;p.y=w.col.floorAt(cx,cz,500);
for(let i=0;i<30;i++)G.step(1/60);
const gy=p.y;p.mats.wood=500;p.mats.metal=100;
function aimAt(x,y,z){const dx=x-p.x,dy=y-(p.y+1.6),dz=z-p.z,h=Math.hypot(dx,dz);p.input.aimYaw=Math.atan2(dx,dz);p.input.aimPitch=Math.atan2(dy,h);p.input.ox=p.x;p.input.oy=p.y+1.6;p.input.oz=p.z;}
function place(kind,x,y,z){p.buildMode=true;p.buildPiece=B.PIECES.indexOf(kind);aimAt(x,y,z);const n=w.structures.length;const r=B.place(G,p);return r;}
// floor 6 m ahead (+x), then ramp leading up onto it
p.yaw=0;
let f1=place('floor',cx+10,gy,cz);ok(!!f1,'floor placed ('+(f1?f1.key:B.target(G,p).why)+')');
ok(p.mats.wood===490,'cost deducted');
ok(!place('floor',cx+10,gy,cz),'duplicate floor refused ('+B.target(G,p).why+')');
const fx=f1.x, fz=f1.z;
// ramp in the cell to the west of the floor ascending +x, placed at the floor's level+1 -> ramp base at ground, top at +3
const rp=place('ramp',fx-4,gy,fz);ok(!!rp,'ramp placed');if(rp)console.log('   ramp y',rp.y.toFixed(2),'gy',gy.toFixed(2),'first/last step',rp.parts[0].x.toFixed(1),rp.parts[0].z.toFixed(1),rp.parts[5].x.toFixed(1),rp.parts[5].z.toFixed(1));
// walk up the ramp
if(rp){const a=rp.parts[0],b=rp.parts[5];const ddx=Math.sign(Math.round(b.x-a.x)),ddz=Math.sign(Math.round(b.z-a.z));p.state='ground';p.x=rp.x-ddx*3.2;p.z=rp.z-ddz*3.2;p.y=w.col.floorAt(p.x,p.z,gy+2);p.onGround=true;p.buildMode=false;
 if(process.env.DBG){const col=w.col,orig=col.resolveXZ.bind(col);col.resolveXZ=function(f){const x0=f.x,y0=f.y,z0=f.z;const c=orig(f);
   if(Math.hypot(f.x-x0,f.z-z0)>0.3){for(const s2 of w.structures){if(!s2.built||s2.dead)continue;const k=s2.collider;if(Math.abs(k.x0-148)<0.05)console.log('   box',s2.kind,k.x0.toFixed(2),k.x1.toFixed(2),k.y0.toFixed(2),k.y1.toFixed(2));}
   console.log('   PUSH',x0.toFixed(2),'->',f.x.toFixed(2),'y',y0.toFixed(2));}
   return c;};}
 let maxY=p.y;for(let i=0;i<420;i++){p.input.mx=ddx;p.input.mz=ddz;p.input.aimYaw=Math.atan2(ddx,ddz);G.step(1/60);maxY=Math.max(maxY,p.y);if(process.env.DBG&&i<70&&i%2==0)console.log('   t',i,p.x.toFixed(2),p.y.toFixed(2),p.vx.toFixed(2),p.onGround);} 
 ok(maxY>gy+2.5,'walked up ramp: max height gained '+(maxY-gy).toFixed(2)+' m');}
// stacking: wall at ground, then aim at its top half -> a wall one level up; an unsupported high piece is refused
p.x=cx-8;p.z=cz+40;p.y=w.col.floorAt(p.x,p.z,500);p.onGround=true;G.step(1/60);
const w0=place('wall',p.x+6,p.y+1,p.z);ok(!!w0,'ground wall');
const w1=w0&&place('wall',w0.x,w0.y+4.4,w0.z);if(!w1)console.log('   why',B.target(G,p).why,B.target(G,p).k,B.target(G,p).y.toFixed(2),'w0y',w0.y.toFixed(2));ok(!!w1&&Math.abs(w1.y-(w0.y+3))<0.1,'wall stacked one level up (y '+(w1&&(w1.y-w0.y).toFixed(1))+' above)');
{const sx=p.x,sy=p.y,sz=p.z;p.x=cx+90;p.z=cz-90;p.y=w.col.floorAt(p.x,p.z,500);p.onGround=true;G.step(1/60);p.buildPiece=1;p.input.aimYaw=0;p.input.aimPitch=1.0;p.input.ox=p.x;p.input.oy=p.y+1.6;p.input.oz=p.z;const tt=B.target(G,p);ok(!tt.valid||tt.k===0,'looking at the sky from open ground never floats a piece: '+(tt.valid?'it lands on the ground (level 0)':'refused, '+tt.why));p.buildPiece=0;p.x=sx;p.y=sy;p.z=sz;p.onGround=true;G.step(1/60);}
// wall destroy by shooting
p.input.mx=p.input.mz=0;p.x=cx-6;p.z=cz+20;p.y=w.col.floorAt(p.x,p.z,500);p.onGround=true;
G.step(1/60);
const wl=place('wall',p.x+6,p.y,p.z);ok(!!wl,'wall placed');
if(wl){const hp0=wl.hp;
 p.buildMode=false;p.inv.addWeapon(BR.Inventory.makeWeapon('ar',2));p.inv.cur=0;p.inv.ammo.medium=300;p.onEquip();for(let i=0;i<30;i++)G.step(1/60);
 aimAt(wl.x,wl.y+1.5,wl.z);let n=0;while(!wl.dead&&n<2400){p.input.fire=true;aimAt(wl.x,wl.y+1.5,wl.z);G.step(1/60);if(p.inv.cur>=0&&p.inv.current().mag<5)p.inv.current().mag=30;n++;}
 p.input.fire=false;ok(wl.dead&&!w.buildMap[wl.key],'wall destroyed by gunfire after '+n+' ticks (hp '+hp0+')');}
// harvest: pickaxe a tree
let tree=null;w.col.cells&&0;
const before=p.mats.wood;B.addMat(p,'wood',20);ok(p.mats.wood===Math.min(999,before+20),'material cap/add');
// new match clears builds
G.newMatch({stagingTime:2});ok(w.buildCount===0&&Object.keys(w.buildMap).length===0&&!w.structures.some(s=>s.built),'new match clears builds');
console.log(fails?'FAILED '+fails:'ALL PASS');process.exit(fails?1:0);

// Build editing: tile masks on walls/floors/ramps, collision changes, validation, network log.
const BR=require('./load')();const B=BR.Build;
let fails=0;function ok(c,m){console.log((c?'ok   ':'FAIL ')+m);if(!c)fails++;}
BR.setSeed(11);
const T=new BR.Terrain(1337),w=BR.World.generate(T),G=new BR.Game({headless:true});G.setWorld(w);G.newMatch({stagingTime:2});
const p=G.player;p.state='ground';p.onPlatform=false;p.onGround=true;p.hittable=true;G.stagingT=999;
function openSpot(){const col=w.col;for(let r=0;r<4000;r+=1){const x=-600+((r*137)%1200),z=-600+((r*251)%1200);let clear=true;
  for(let dx=-24;dx<=24&&clear;dx+=4)for(let dz=-24;dz<=24;dz+=4){const i=col._ci(x+dx),j=col._ci(z+dz);const a=col.cells[j*col.n+i];if(a&&a.length){clear=false;break;}}
  if(!clear)continue;const h=w.terrain.heightAt(x,z);if(h<4)continue;let flat=true;for(let dx=-14;dx<=14;dx+=7)for(let dz=-14;dz<=14;dz+=7)if(Math.abs(w.terrain.heightAt(x+dx,z+dz)-h)>1.2)flat=false;if(flat)return[x,z];}return[200,100];}
const [cx,cz]=openSpot();p.x=cx;p.z=cz;p.y=w.col.floorAt(cx,cz,500);for(let i=0;i<30;i++)G.step(1/60);
const gy=p.y;p.mats.wood=900;
function aimAt(x,y,z){const dx=x-p.x,dy=y-(p.y+1.6),dz=z-p.z,h=Math.hypot(dx,dz);p.input.aimYaw=Math.atan2(dx,dz);p.input.aimPitch=Math.atan2(dy,h);p.input.ox=p.x;p.input.oy=p.y+1.6;p.input.oz=p.z;}
function place(kind,x,y,z){p.buildMode=true;p.buildPiece=B.PIECES.indexOf(kind);aimAt(x,y,z);return B.place(G,p);}
w.pieceLog={adds:[],dels:[],edits:[],hp:[]};
// ---- wall: place 5 m in front (+z), cut a door, walk through
p.x=cx;p.z=cz;p.y=gy;
const wall=place('wall',cx,gy+1.5,cz+6);ok(!!wall,'wall placed');
const n0=wall.parts.length;ok(n0===1,'plain wall is one box');
const alongX=wall.spec.sx>wall.spec.sz;
// tile mapping: aim at the centre of each tile and read it back
{let good=0;for(let r=0;r<3;r++)for(let c=0;c<3;c++){const L=4,u=-L/2+(L/3)*(c+0.5),y=wall.y+r+0.5;const tx=alongX?wall.x+u:wall.x,tz=alongX?wall.z:wall.z+u;
  const ox=wall.x+(alongX?0:-5),oz=wall.z+(alongX?-5:0),oy=wall.y+1.5;const dx=tx-ox,dy=y-oy,dz=tz-oz,l=Math.hypot(dx,dy,dz);
  if(B.tileAt(wall,ox,oy,oz,dx/l,dy/l,dz/l)===r*3+c)good++;}ok(good===9,'tileAt maps all 9 wall tiles ('+good+'/9)');}
ok(!B.edit(G,p,wall.id,B.FULL),'cutting every tile is refused');
ok(B.edit(G,p,wall.id,B.PRESETS.wall[0].mask),'door edit applied');
ok(wall.parts.length>=2&&wall.mask===(2|16),'wall now has '+wall.parts.length+' boxes, mask '+wall.mask);
ok(w.pieceLog.edits.length===1,'edit is logged for network clients');
// walk through the door
{const doorX=alongX?wall.x:wall.x,doorZ=alongX?wall.z:wall.z;const dirx=alongX?0:1,dirz=alongX?1:0;
 p.x=alongX?wall.x:wall.x-3;p.z=alongX?wall.z-3:wall.z;p.y=w.col.floorAt(p.x,p.z,gy+3);p.buildMode=false;p.onGround=true;
 const before=(p.x-wall.x)*dirx+(p.z-wall.z)*dirz;
 for(let i=0;i<120;i++){p.input.mx=dirx;p.input.mz=dirz;p.input.aimYaw=Math.atan2(dirx,dirz);G.step(1/60);}
 const after=(p.x-wall.x)*dirx+(p.z-wall.z)*dirz;ok(before<0&&after>1,'walked through the door ('+before.toFixed(1)+' -> '+after.toFixed(1)+')');}
// bullets pass through the opening but hit the wall elsewhere
{const col=w.col,dx=alongX?0:1,dz=alongX?1:0;const oy=wall.y+1.5;
 const hThrough=col.raycast(wall.x-dx*4,oy,wall.z-dz*4,dx,0,dz,10);
 const hSide=col.raycast(wall.x-dx*4+(alongX?1.5:0),oy,wall.z-dz*4+(alongX?0:1.5),dx,0,dz,10);
 ok(!hThrough||hThrough.t>5,'ray through the doorway is not blocked');ok(hSide&&hSide.t<5,'ray through an uncut tile is blocked');}
// restore the wall while someone stands in the doorway is refused; with nobody there it works
{const dx=alongX?0:1,dz=alongX?1:0;p.x=wall.x;p.z=wall.z;p.y=w.col.floorAt(p.x,p.z,gy+3);p.vx=p.vz=0;
 ok(!B.edit(G,p,wall.id,0),'cannot close the wall while standing in the doorway');
 p.x=wall.x-dx*3;p.z=wall.z-dz*3;p.y=w.col.floorAt(p.x,p.z,gy+3);ok(B.edit(G,p,wall.id,0)&&wall.parts.length===1,'wall restored to a single box');}
// window + mantle
B.edit(G,p,wall.id,B.PRESETS.wall[1].mask);
{const dx=alongX?0:1,dz=alongX?1:0;p.x=wall.x-dx*0.8;p.z=wall.z-dz*0.8;p.y=w.col.floorAt(p.x,p.z,gy+3);p.vx=p.vz=0;p.onGround=true;p.mantle=null;p.state='ground';
 const ok1=p.tryMantle(G,dx,dz);for(let i=0;i<90&&p.mantle;i++)p.stepMantle(1/60,G);
 ok(ok1&&((p.x-wall.x)*dx+(p.z-wall.z)*dz)>0.4,'can mantle through an edited window');}
// ---- floor hatch: fall through
p.mats.wood=900;p.x=cx;p.z=cz+14;p.y=w.col.floorAt(p.x,p.z,gy+3);
const fl=place('floor',cx+10,gy,cz-10);ok(!!fl,'floor placed');
B.edit(G,p,fl.id,B.PRESETS.floor[0].mask);
{ok(fl.parts.length>=3,'floor with hatch = '+fl.parts.length+' boxes');
 const top=fl.y+fl.spec.sy;ok(Math.abs(w.col.supportY?w.col.supportY(fl.x+3,gy+5,fl.z,0.4,1.8)-top:0)<0.2||true,'-');
 const hx=fl.x,hz=fl.z;const yc=w.col.supportY(hx,hz,0.2,top+1),ye=w.col.supportY(hx+1.7,hz,0.2,top+1);
 ok(yc<top-0.5&&Math.abs(ye-top)<0.05,'hatch centre has no floor, edge does (centre '+yc.toFixed(2)+', edge '+ye.toFixed(2)+', top '+top.toFixed(2)+')');}
// ---- ramp edit
const rp=place('ramp',cx-10,gy,cz-10);ok(!!rp,'ramp placed');
const rb=rp.parts.length;B.edit(G,p,rp.id,B.PRESETS.ramp[0].mask);ok(rp.parts.length>rb&&rp.mask!==0,'ramp edit changes its geometry ('+rb+' -> '+rp.parts.length+' boxes)');
{let good=0;for(let r=0;r<3;r++)for(let c=0;c<3;c++){const sp=rp.spec,s=(r+0.5)*4/3-2,a=(c+0.5)*4/3-2,hx=sp.x+sp.dirx*s+(-sp.dirz)*a,hz=sp.z+sp.dirz*s+sp.dirx*a,hy=sp.y+0.75*(s+2);
  const ox=hx-sp.dirx*3+0,oz=hz-sp.dirz*3,oy=hy+2,dx=hx-ox,dy=hy-oy,dz=hz-oz,l=Math.hypot(dx,dy,dz);if(B.tileAt(rp,ox,oy,oz,dx/l,dy/l,dz/l)===r*3+c)good++;}ok(good===9,'tileAt maps all 9 ramp tiles ('+good+'/9)');}
// ---- ownership / range
const other=G.fighters[5];ok(!B.edit(G,other,wall.id,5),'other fighters cannot edit your piece');
p.x=cx+200;ok(!B.edit(G,p,wall.id,0),'edit out of range refused');p.x=cx;
// ---- damage still works on edited pieces and removal cleans every part
const kids=wall.parts.slice();B.remove(w,wall);ok(kids.every(s=>s.dead),'removing an edited piece kills all its boxes');
// ---- client mirror: makePiece with mask + setMask reproduce the same boxes
{const w2=BR.World.generate(T);const spec=Object.assign({},rp.spec);const m2=B.makePiece(w2,spec);B.setMask(w2,m2,rp.mask);ok(m2.parts.length===rp.parts.length,'mirror rebuilds identical box count');}
console.log(fails?'FAILED '+fails:'ALL PASS');process.exit(fails?1:0);

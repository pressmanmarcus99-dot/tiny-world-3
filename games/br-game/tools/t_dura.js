// Durability + snapping tests: build-up, weapon/pickaxe damage, structural collapse, max range, skybase snapping.
const BR=require('./load')();const B=BR.Build;
let fails=0;function ok(c,m){console.log((c?'ok   ':'FAIL ')+m);if(!c)fails++;}
BR.setSeed(21);
const T=new BR.Terrain(1337),w=BR.World.generate(T),G=new BR.Game({headless:true});G.setWorld(w);G.newMatch({stagingTime:2});
const p=G.player;p.state='ground';p.onPlatform=false;p.onGround=true;p.hittable=true;G.stagingT=999;
function openSpot(){const col=w.col;for(let r=0;r<4000;r+=1){const x=-600+((r*137)%1200),z=-600+((r*251)%1200);let clear=true;
  for(let dx=-40;dx<=40&&clear;dx+=4)for(let dz=-40;dz<=40;dz+=4){const i=col._ci(x+dx),j=col._ci(z+dz);const a=col.cells[j*col.n+i];if(a&&a.length){clear=false;break;}}
  if(!clear)continue;const h=w.terrain.heightAt(x,z);if(h<4)continue;let flat=true;for(let dx=-30;dx<=30;dx+=6)for(let dz=-30;dz<=30;dz+=6)if(Math.abs(w.terrain.heightAt(x+dx,z+dz)-h)>1.0)flat=false;if(flat)return[x,z];}return[200,100];}
const [cx,cz]=openSpot();p.x=cx;p.z=cz;p.y=w.col.floorAt(cx,cz,500);for(let i=0;i<30;i++)G.step(1/60);
p.mats.wood=999;p.mats.brick=999;p.mats.metal=999;
const gy=p.y;
function aim(x,y,z){const dx=x-p.x,dy=y-(p.y+1.6),dz=z-p.z,h=Math.hypot(dx,dz);p.input.aimYaw=Math.atan2(dx,dz);p.input.aimPitch=Math.atan2(dy,h);p.input.ox=p.x;p.input.oy=p.y+1.6;p.input.oz=p.z;}
function put(kind,x,y,z,mat){p.buildMode=true;p.buildPiece=B.PIECES.indexOf(kind);p.buildMat=mat|0;aim(x,y,z);return B.place(G,p);}
function stand(x,z,y){p.x=x;p.z=z;p.y=y===undefined?w.col.floorAt(x,z,500):y;p.vx=p.vy=p.vz=0;p.onGround=true;p.state='ground';}
function atCell(kind,ci,cj,k,edge,mat,dirx,dirz){p.buildMat=mat|0;p.x=ci*4+2;p.z=cj*4+2;p.y=gy+k*3;p.onGround=true;return B.placeAt(G,p,kind,ci,cj,k,edge,dirx,dirz,gy);}   // builders stand next to the spot: reach is limited
const ci0=Math.floor(cx/4),cj0=Math.floor(cz/4);

/* ---- build-up ---- */
{const a=atCell('wall',ci0+1,cj0,0,2,0),b=atCell('wall',ci0+1,cj0+2,0,2,2);
 ok(a&&b,'wood and metal walls placed');
 ok(Math.abs(a.hp-15)<0.01&&a.maxHp===150,'fresh wood wall starts at 10% ('+a.hp+'/'+a.maxHp+')');
 ok(Math.abs(b.hp-50)<0.01&&b.maxHp===500,'fresh metal wall starts at 10% ('+b.hp+'/'+b.maxHp+')');
 for(let i=0;i<120;i++)G.step(1/60);                           // 2 s
 ok(Math.abs(a.hp-(15+135*0.5))<2,'wood wall is ~55% after 2s ('+a.hp.toFixed(1)+')');
 ok(b.hp>50+450*(2/7)-4&&b.hp<50+450*(2/7)+4,'metal grows slower: '+b.hp.toFixed(1)+' after 2s');
 for(let i=0;i<330;i++)G.step(1/60);
 ok(a.hp===150&&!a.growing,'wood wall fully built after 4s');
 ok(b.hp===500&&!b.growing,'metal wall fully built after 7s');
 ok(w.growing.length===0,'nothing left growing');
 B.remove(w,a);B.remove(w,b);}

/* ---- damage: pickaxe hits, gun multipliers, events ---- */
{const a=atCell('wall',ci0+3,cj0,0,2,0);for(let i=0;i<300;i++)G.step(1/60);
 const s=a.parts[0];G.events.length=0;const d=w.damageStructure(s,50,G.events,p.id);
 const hit=G.events.find(e=>e.type==='structHit');
 ok(!d&&hit&&hit.pid===a.id&&hit.hp===100&&hit.max===150&&hit.dmg===50&&hit.by===p.id,'structHit event carries piece id, hp, max, damage, attacker');
 w.damageStructure(s,50,G.events,p.id);const dead=w.damageStructure(s,50,G.events,p.id);
 ok(dead&&a.dead&&G.events.some(e=>e.type==='structDestroyed'),'three 50-damage hits destroy a 150 hp wood wall');
 const m=atCell('wall',ci0+3,cj0+2,0,2,2);for(let i=0;i<500;i++)G.step(1/60);let n=0;while(!m.dead&&n<30){w.damageStructure(m.parts[0],BR.C.PICKAXE.structDmg,G.events,p.id);n++;}
 ok(n===10,'metal wall takes 10 pickaxe hits (took '+n+')');}
{// weapon multipliers: shots needed for a full-health brick wall
 function shots(wt,rar,dist){const q=atCell('wall',ci0+5,cj0,0,2,1);for(let i=0;i<400;i++)G.step(1/60);
   const W=BR.C.WEAPONS[wt],it=BR.Inventory.makeWeapon(wt,rar);let n=0;
   while(!q.dead&&n<500){const base=BR.Inventory.damage(it);const per=Math.max(1,base*BR.Combat.falloff(W,dist)*(W.sdm!==undefined?W.sdm:0.6));w.damageStructure(q.parts[0],per*W.pellets,G.events,p.id);n++;}
   return n;}
 const ar=shots('ar',0,10),sg=shots('shotgun',0,6),sn=shots('sniper',0,60),sm=shots('smg',0,10);
 console.log('   shots to break a brick wall (300hp): ar',ar,'smg',sm,'shotgun',sg,'sniper',sn);
 ok(sg<ar&&sn<ar&&sm>ar,'shotgun and sniper beat builds, SMG is the worst');}

/* ---- structural collapse ---- */
{const base=atCell('wall',ci0-4,cj0,0,2,0),up=atCell('wall',ci0-4,cj0,1,2,0),top=atCell('floor',ci0-4,cj0-1,2,0,0);
 const base2=atCell('wall',ci0-4,cj0+4,0,2,0),up2=atCell('wall',ci0-4,cj0+4,1,2,0);
 ok(base&&up&&top&&base2&&up2,'two towers built ('+[base,up,top,base2,up2].map(x=>!!x).join(',')+')');
 G.events.length=0;B.remove(w,base,G.events);
 ok(up.dead&&top.dead,'removing the base collapses everything held up by it');
 ok(G.events.some(e=>e.type==='collapse'&&e.n===2),'a collapse event reports 2 pieces');
 ok(!base2.dead&&!up2.dead,'an unrelated tower is untouched');
 ok(w.buildMap[up.key]===undefined&&w.pieceById[up.id]===undefined,'collapsed pieces leave the registry');
 // two supports: floor held by two columns stands when one is lost
 const c1=atCell('wall',ci0+8,cj0+8,0,0,0),c1u=atCell('wall',ci0+8,cj0+8,1,0,0),c2=atCell('wall',ci0+8,cj0+8,0,1,0),c2u=atCell('wall',ci0+8,cj0+8,1,1,0),fl=atCell('floor',ci0+8,cj0+8,2,0,0);
 ok(c1&&c1u&&c2&&c2u&&fl,'floor on two wall columns');
 B.remove(w,c1,G.events);
 ok(!c1u.dead&&!c2u.dead&&!fl.dead,'with one column gone the structure still stands (floor links to the other column)');
 B.remove(w,c2,G.events);ok(c1u.dead&&c2u.dead&&fl.dead,'losing the second support brings the whole thing down');
 // a collapse never bypasses the client: remove with noCollapse leaves the rest
 const d1=atCell('wall',ci0-9,cj0-9,0,2,0),d2=atCell('wall',ci0-9,cj0-9,1,2,0);B.remove(w,d1,null,true);ok(!d2.dead,'noCollapse (network clients) leaves the rest to the server');B.remove(w,d2,null,true);}

/* ---- max range + snapping ---- */
{B.clearAll(w);
 // open ground: aim far away -> the piece is no further than the reach
 stand(cx,cz);G.step(1/60);p.buildPiece=1;
 p.input.aimYaw=0.7;p.input.aimPitch=-0.02;p.input.ox=p.x;p.input.oy=p.y+1.6;p.input.oz=p.z;
 let t=B.target(G,p);const dist=Math.hypot(t.x-p.x,t.z-p.z);
 ok(t.valid&&dist<=B.REACH+3.5,'aiming at the horizon places within reach ('+dist.toFixed(1)+' m, reach '+B.REACH+')');
 // skybase: stand on a floor high up, look into the empty air: the piece connects to what you stand on
 let col0=atCell('wall',ci0,cj0,0,2,0),col1=atCell('wall',ci0,cj0,1,2,0),f2=atCell('floor',ci0,cj0,2,0,0);
 ok(col0&&col1&&f2,'little tower to stand on');
 stand(f2.x,f2.z,f2.y+f2.spec.sy);G.step(1/60);
 for(const kind of ['floor','ramp','wall']){
   p.buildPiece=B.PIECES.indexOf(kind);p.input.aimYaw=1.2;p.input.aimPitch=0.35;p.input.ox=p.x;p.input.oy=p.y+1.6;p.input.oz=p.z;
   const tg=B.target(G,p);
   ok(tg.valid,kind+': aiming into empty sky from a skybase gives a valid placement ('+(tg.valid?'snapped='+tg.snapped:tg.why)+')');
   ok(Math.hypot(tg.x-p.x,tg.z-p.z)<=B.REACH+3.5,kind+': ... within reach ('+Math.hypot(tg.x-p.x,tg.z-p.z).toFixed(1)+' m)');}
 {stand(f2.x,f2.z,f2.y+f2.spec.sy);G.step(1/60);p.buildPiece=1;p.input.aimYaw=Math.PI/2;p.input.aimPitch=0;p.input.ox=p.x;p.input.oy=p.y+1.6;p.input.oz=p.z;
  const tg=B.target(G,p);ok(tg.valid&&tg.snapped,'looking straight out from a skybase snaps the floor onto your platform (snapped='+tg.snapped+', '+(tg.valid?'valid':tg.why)+')');
  if(tg.valid)ok(Math.hypot(tg.x-f2.x,tg.z-f2.z)<=4.6&&Math.abs(tg.y-f2.y)<0.1,'... the snapped floor is the neighbour of the one you stand on');}
 // skybase climb: ramp after ramp while looking up
 stand(cx+60,cz+60);G.step(1/60);let chain=[],prev=null,okAll=true,lastY=p.y;
 const first=put('floor',p.x+3,p.y,p.z);for(let i=0;i<0;i++);
 p.buildPiece=B.PIECES.indexOf('ramp');stand(p.x,p.z);
 for(let i=0;i<8;i++){
   p.buildMat=0;p.buildPiece=B.PIECES.indexOf('ramp');p.input.aimYaw=Math.PI/2;p.input.aimPitch=0.5;p.input.ox=p.x;p.input.oy=p.y+1.6;p.input.oz=p.z;
   const tg=B.target(G,p);if(!tg.valid){okAll=false;console.log('   step',i,'invalid',tg.why);break;}
   const pc=B._commit(G,p,tg);if(!pc){okAll=false;break;}chain.push(pc);
   // climb: stand at the ramp top
   stand(pc.x+pc.spec.dirx*1.2,pc.z+pc.spec.dirz*1.2,pc.y+3);
 }
 ok(okAll&&chain.length===8,'eight ramps in a row while looking up ('+chain.length+' placed)');
 let touching=true;for(let i=1;i<chain.length;i++){const a=chain[i-1].spec,b=chain[i].spec;if(Math.abs(a.x-b.x)>4.7||Math.abs(a.z-b.z)>4.7||Math.abs(a.y-b.y)>3.7)touching=false;}
 ok(touching,'every ramp touches the previous one');
 ok(chain.length&&chain[chain.length-1].y>chain[0].y+15,'the stair climbed '+(chain.length?(chain[chain.length-1].y-chain[0].y).toFixed(1):0)+' m');
 // pull the bottom out from under it
 G.events.length=0;if(chain.length)B.remove(w,chain[0],G.events);
 ok(chain.slice(1).every(c=>c.dead),'cutting the bottom ramp drops the whole skybase');}

console.log(fails?'FAILED '+fails:'ALL PASS');process.exit(fails?1:0);

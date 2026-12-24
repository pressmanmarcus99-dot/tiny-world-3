const BR=require('./load')();
let t0=Date.now();
const T=new BR.Terrain(1337);
const W=BR.World.generate(T);
console.log('world ms',Date.now()-t0);
console.log('buildings',W.buildings.length,'chests',W.chestSpots.length,'floor',W.floorSpots.length,'trees',W.treeCount,'structs',W.structures.length,'decals',W.decals.length);
let tris=0;for(const k in W.batch.map)tris+=W.batch.map[k].pos.length/9;
console.log('chunks',Object.keys(W.batch.map).length,'tris',tris);
// walking test: simulate fighter walking into a house door and up stairs
const b=W.buildings.find(b=>b.floors>1);
console.log('2f bldg',b.kind,b.w.toFixed(1),b.d.toFixed(1),'rot',b.rot);
const f={x:b.waypoints.out[0],z:b.waypoints.out[1],y:0,vx:0,vy:0,vz:0,h:1.8,onGround:true,collide:true};
f.y=W.col.floorAt(f.x,f.z)+0.2;
const path=[b.waypoints.out,b.waypoints.doorIn,b.waypoints.mid,b.waypoints.stairBot,b.waypoints.stairTop,b.waypoints.f2mid];
for(let wi=0;wi<path.length;wi++){
  for(let i=0;i<900;i++){
    const dx=path[wi][0]-f.x,dz=path[wi][1]-f.z,d=Math.hypot(dx,dz);
    if(d<0.6)break;
    f.vx=dx/d*6;f.vz=dz/d*6;
    W.col.move(f,1/60);
  }
  console.log('wp',wi,'pos',f.x.toFixed(1),f.y.toFixed(2),f.z.toFixed(1),'target',path[wi].map(v=>v.toFixed(1)).join(','), 'ground',f.onGround);
}
console.log('level1 y',b.levels[1].toFixed(2));
// ray test
const r=W.col.raycast(b.cx,b.levels[0]+1.5,b.cz,1,0,0,50);
console.log('ray hit',r&&r.kind,r&&r.t.toFixed(2));
t0=Date.now();let n=0;for(let i=0;i<5000;i++){const a=Math.random()*6.28;W.col.raycast(0,30,0,Math.cos(a),-0.05,Math.sin(a),300);n++}
console.log('5000 rays ms',Date.now()-t0);

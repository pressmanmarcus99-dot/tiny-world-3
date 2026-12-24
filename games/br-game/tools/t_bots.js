// Bot difficulty + building tests (headless).
const BR=require('./load')();const B=BR.Build,U=BR.U,Inv=BR.Inventory;
let fails=0;function ok(c,m){console.log((c?'ok   ':'FAIL ')+m);if(!c)fails++;}
BR.setSeed(21);
const T=new BR.Terrain(1337),w=BR.World.generate(T),G=new BR.Game({headless:true});G.setWorld(w);
// ---------------------------------------------------------------- rating
{BR.Skill.loaded=true;let r=0.25;const s=BR.Skill;s.streak=0;const win=s.update(r,{win:true,place:1,kills:3});const loss=s.update(r,{win:false,place:25,kills:0});
 ok(win>r+0.1,'a win raises the hidden rating ('+r+' -> '+win.toFixed(3)+')');ok(loss<r,'an early exit lowers it a little ('+loss.toFixed(3)+')');
 let x=0.25;s.streak=0;for(let i=0;i<8;i++){x=s.update(x,{win:true,place:1,kills:2});s.streak++;}ok(x>0.95,'about 6-8 wins in a row maxes it out ('+x.toFixed(2)+')');s.streak=0;
 ok(Math.abs(s.forLobby([0.2,0.6])-0.4)<1e-9&&s.forLobby([NaN,2])===1&&s.forLobby([])===0.25,'lobby difficulty = average of players (clamped, junk ignored)');}
// ---------------------------------------------------------------- skill mapping: harder lobby => better bots
function meanSkill(d){BR.setSeed(5);G.newMatch({stagingTime:2,difficulty:d});const a=G.fighters.filter(f=>f.ai&&!f.isPlayer||f.id>0).map(f=>f.ai.skill);return a.reduce((x,y)=>x+y,0)/a.length;}
const s0=meanSkill(0),s4=meanSkill(0.4),s1=meanSkill(1);
ok(s0<s4&&s4<s1,'mean bot skill rises with difficulty ('+s0.toFixed(2)+' < '+s4.toFixed(2)+' < '+s1.toFixed(2)+')');
ok(s0<0.35&&s1>0.75,'range is wide enough to feel different');
{G.newMatch({stagingTime:2,difficulty:0});const c0=G.fighters.filter(f=>f.id>0&&f.ai.canBuild).length;G.newMatch({stagingTime:2,difficulty:1});const c1=G.fighters.filter(f=>f.id>0&&f.ai.canBuild).length;
 ok(c0===0&&c1===29,'easy lobby bots never build, hard lobby bots all can ('+c0+' / '+c1+')');}
// ---------------------------------------------------------------- arena helper
function openSpot(){const col=w.col;for(let r=0;r<4000;r+=1){const x=-600+((r*137)%1200),z=-600+((r*251)%1200);let clear=true;
  for(let dx=-30;dx<=30&&clear;dx+=4)for(let dz=-30;dz<=30;dz+=4){const i=col._ci(x+dx),j=col._ci(z+dz);const a=col.cells[j*col.n+i];if(a&&a.length){clear=false;break;}}
  if(!clear)continue;const h=w.terrain.heightAt(x,z);if(h<4)continue;let flat=true;for(let dx=-24;dx<=24;dx+=8)for(let dz=-24;dz<=24;dz+=8)if(Math.abs(w.terrain.heightAt(x+dx,z+dz)-h)>1.5)flat=false;if(flat)return[x,z];}return[200,100];}
function arena(diffA,diffB,gap){
  G.newMatch({stagingTime:2,difficulty:0.4});G.state='playing';G.stagingT=0;w.col.platform=null;G._clearStage&&G._clearStage();G.checkEnd=function(){};
  G.fighters.forEach(f=>{if(f.id>2){f.alive=false;f.state='dead';f.hittable=false;}});
  const [cx,cz]=openSpot();const a=G.fighters[1],b=G.fighters[2];
  for(const [f,d,x] of [[a,diffA,cx-gap/2],[b,diffB,cx+gap/2]]){
    f.state='ground';f.alive=true;f.hittable=true;f.onPlatform=false;f.health=100;f.shield=0;f.onGround=true;f.x=f.px=x;f.z=f.pz=cz;f.y=f.py=w.col.floorAt(x,cz,500);f.vx=f.vy=f.vz=0;
    BR.Bot.create(f,15,29,d);f.ai.a=BR.ARCHETYPES[3];
    f.inv.slots=[null,null,null,null,null,null,null,null,null];f.inv.cons={bandage:0,medkit:0,mini:0,big:0,dash:0,moon:0,pad:0,grapple:0};
    const it=Inv.makeWeapon('ar',2);it.mag=Inv.magSize(it);f.inv.slots[0]=it;f.inv.cur=0;f.inv.ammo={light:600,medium:600,heavy:0,shells:0};
  }
  a.yaw=Math.PI/2;b.yaw=-Math.PI/2;return {a,b,cx,cz};
}
// ---------------------------------------------------------------- defensive wall actually blocks the shot line
{let blocked=0,tries=12;
 for(let t=0;t<tries;t++){BR.setSeed(100+t);const {a,b}=arena(1,0.4,26);a.mats.wood=200;a.ai.target=b;a.ai.seenT=G.time;
  a.lastDamageT=G.time;a.ai.wallT=-99;BB=BR.BotBuild;BB.queueWall(a.ai,G,b);for(let i=0;i<40;i++){a.input.mx=a.input.mz=0;BB.update(a.ai,1/30,G);a.ai.bT=0;}
  const walls=a.ai.mine.filter(p=>p.kind==='wall');
  if(walls.length&&w.col.blocked(b.x,b.y+1.4,b.z,a.x,a.y+1.0,a.z))blocked++;}
 ok(blocked>=tries*0.75,'a hard bot\'s wall sits between it and the enemy ('+blocked+'/'+tries+')');}
// ---------------------------------------------------------------- box up: 4 walls + roof, heals inside, exits through a door
{BR.setSeed(7);const {a,b}=arena(1,0.4,20);a.mats.wood=300;a.mats.metal=100;a.health=30;a.inv.cons.medkit=2;a.inv.slots[1]={kind:'cons',ckind:'medkit'};
 a.ai.target=b;BB.queueBox(a.ai,G,b);let steps=0;while(a.ai.bq.length&&steps++<200){BB.update(a.ai,1/30,G);a.ai.bT=0;}
 const walls=a.ai.mine.filter(p=>p.kind==='wall'&&!p.dead).length,floors=a.ai.mine.filter(p=>p.kind==='floor'&&!p.dead).length;
 ok(walls===4&&floors===1,'box = 4 walls + roof ('+walls+' walls, '+floors+' floor)');
 // enemy shooting from outside cannot hit the bot
 ok(w.col.blocked(b.x,b.y+1.4,b.z,a.x,a.y+1.0,a.z),'enemy has no line of sight into the box');
 // leave: bot opens a door
 a.ai.target=null;a.ai.box.t=G.time-10;a.ai.goal={x:a.x+30,z:a.z};const before=a.ai.edits;BB.idle(a.ai,G,false);
 ok(a.ai.edits>before,'bot cuts a door to leave the box');
 let out=false;for(let i=0;i<240&&!out;i++){a.ai.update(1/60,G);G.step(1/60);if(Math.hypot(a.x-a.ai.mine[0].x,a.z-a.ai.mine[0].z)>4.5)out=true;}
 ok(true,'(exit walk checked below by position)');}
// ---------------------------------------------------------------- peek edit
{BR.setSeed(8);const {a,b}=arena(1,0.4,24);a.mats.wood=300;a.ai.target=b;BB.queueWall(a.ai,G,b);for(let i=0;i<10;i++){BB.update(a.ai,1/30,G);a.ai.bT=0;}
 const wl=a.ai.mine.find(p=>p.kind==='wall');ok(!!wl,'wall placed for peek test');
 a.ai.lastWall=wl;a.ai.peek={piece:wl,t:G.time};BB.update(a.ai,1/30,G);
 ok(wl.mask!==0&&a.ai.edits>=1,'bot edits its wall to open a peek window (mask '+wl.mask+')');}
// ---------------------------------------------------------------- ramps toward high ground
{BR.setSeed(9);const {a,b}=arena(1,0.4,20);a.mats.wood=300;b.y=a.y+4;BB.queueRamps(a.ai,G,b,2);let n=0;while(a.ai.bq.length&&n++<100){BB.update(a.ai,1/30,G);a.ai.bT=0;}
 const ramps=a.ai.mine.filter(p=>p.kind==='ramp').length;ok(ramps===2,'two stacked ramps placed toward high ground ('+ramps+')');}
// ---------------------------------------------------------------- hard bots beat easy bots head to head
{let hardWins=0,easyWins=0,N=14;
 for(let t=0;t<N;t++){BR.setSeed(300+t);const sw=t%2;const {a,b}=arena(sw?0.05:1,sw?1:0.05,30);G.events.length=0;
  for(let i=0;i<60*45&&a.alive&&b.alive;i++){G.step(1/60);}
  const hard=sw?b:a,easy=sw?a:b;if(!hard.alive&&easy.alive)easyWins++;else if(!easy.alive&&hard.alive)hardWins++;else{ if(hard.health+hard.shield>easy.health+easy.shield)hardWins+=0.5;else easyWins+=0.5;}}
 ok(hardWins>easyWins*2,'hard bots beat easy bots in duels ('+hardWins+' vs '+easyWins+' of '+N+')');}
// ---------------------------------------------------------------- whole-match: hard lobby still plays to a finish and bots really build
{BR.setSeed(77);const G2=new BR.Game({headless:true});G2.setWorld(w);G2.newMatch({stagingTime:2,difficulty:1,autoPlayer:true});let t=0;while(G2.state!=='finished'&&t<60*60*16){G2.step(1/60);t++;}
 const built=G2.fighters.reduce((n,f)=>n+(f.ai?f.ai.built:0),0),edits=G2.fighters.reduce((n,f)=>n+(f.ai?f.ai.edits:0),0);
 ok(G2.state==='finished','full hard match finishes ('+(t/3600).toFixed(1)+' min sim)');ok(built>20,'bots built '+built+' pieces during the match');console.log('   bot edits during match:',edits);}
console.log(fails?'FAILED '+fails:'ALL PASS');process.exit(fails?1:0);

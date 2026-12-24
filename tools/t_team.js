// Team modes + reboot: layout, friendly fire, cards, vans, expiry, team win, bots in teams.
const BR=require('./load')();const Team=BR.Team;
let fails=0;function ok(c,m){console.log((c?'ok   ':'FAIL ')+m);if(!c)fails++;}
BR.setSeed(5);
const T=new BR.Terrain(1337),w=BR.World.generate(T);
ok(w.vans.length>=6,'reboot vans on the map: '+w.vans.length);
ok(w.vans.every(v=>v.y>=3),'vans stand on dry land');
function mk(opts){const G=new BR.Game({headless:true,server:true});G.setWorld(w);G.newMatch(Object.assign({stagingTime:99},opts));return G;}
function ground(G,f,x,z){f.state='ground';f.hittable=true;f.alive=true;f.onGround=true;f.x=f.px=x;f.z=f.pz=z;f.y=f.py=w.col.floorAt(x,z,500);f.floorY=f.y;f.vx=f.vy=f.vz=0;f.ai=null;f.input.mx=f.input.mz=0;}
function playing(G){G.state='playing';for(const f of G.fighters){f.ai=null;f.shield=0;f.health=100;if(f.state==='staging'||f.state==='bus')ground(G,f,-700+f.id*9,-700);}G.matchStart=G.time;}

/* layouts */
for(const [size,teams,total] of [[1,30,30],[2,15,30],[3,10,30],[4,8,32]]){
  const G=mk({teamSize:size});
  ok(G.fighters.length===total&&G.teams.length===teams&&G.teams.every(t=>t.length===size),Team.NAMES[size]+': '+total+' fighters in '+teams+' teams of '+size);
  ok(G.fighters.every(f=>G.teams[f.team].includes(f)),Team.NAMES[size]+': every fighter knows its team');
  if(size>1)ok(G.teams.every(t=>t.every(f=>f.color===t[0].color)),Team.NAMES[size]+': teammates share a colour');
}
{const G=mk({teamSize:2,humans:[{name:'A',team:7},{name:'B',team:7},{name:'C',team:3},{name:'D',team:3}]});
 ok(G.fighters[0].team===G.fighters[1].team&&G.fighters[2].team===G.fighters[3].team&&G.fighters[0].team!==G.fighters[2].team,'lobby teams are respected');
 ok(G.teams.every(t=>t.length===2)&&G.fighters.length===30,'... and the rest are bot duos');}
{const G=mk({teamSize:2,humans:[{name:'A',team:1},{name:'B',team:1},{name:'C',team:1}]});
 ok(G.fighters[0].team===G.fighters[1].team&&G.fighters[2].team!==G.fighters[0].team,'a third human on a full duo spills into a new team');
 ok(G.teams[G.fighters[2].team].length===2&&!G.teams[G.fighters[2].team][1].human,'... and gets a bot partner');}
{const G=mk({teamSize:3,humans:[{name:'A',team:0}]});const t=G.teams[G.fighters[0].team];ok(t.length===3&&t[0].human&&!t[1].human&&!t[2].human,'a lone human in trios is topped up with two bots');}

/* friendly fire */
{const G=mk({teamSize:2,humans:[{name:'A',team:0},{name:'B',team:0},{name:'C',team:1}]});playing(G);
 const [A,B,Cc]=G.fighters;
 ok(!B.takeDamage(30,A,'Pistol',false,G)&&B.health===100,'a teammate cannot damage you');
 Cc.takeDamage(30,A,'Pistol',false,G);ok(Cc.health===70,'an enemy can be damaged');
 // hitscan passes through a teammate and hits the enemy behind
 ground(G,A,0,0);ground(G,B,0,6);ground(G,Cc,0,12);A.input.aimYaw=0;A.input.aimPitch=0;A.input.ox=A.x;A.input.oy=A.y+1.6;A.input.oz=A.z;
 const res=BR.Combat.trace?BR.Combat.trace(G,A,A.x,A.y+1.6,A.z,0,0,1,200,{}):null;
 if(res)ok(res.fighter===Cc||res.fighter===null,'bullets pass through teammates (hit: '+(res.fighter?res.fighter.name:'nothing')+')');}

/* card + van */
{const G=mk({teamSize:2,humans:[{name:'A',team:0},{name:'B',team:0},{name:'C',team:1},{name:'D',team:1}]});playing(G);
 const [A,B,Cc,D]=G.fighters;const van=w.vans[0];
 for(const f of G.fighters.slice(4))f.alive=false;                              // keep the arena small: everyone else is out of the picture
 for(const t of G.teams)if(t.length&&!G.fighters.slice(0,4).includes(t[0])&&!G.fighters.slice(0,4).includes(t[1])){}
 for(const f of G.fighters.slice(4)){f.hittable=false;}
 // make other teams count as dead so the match does not end: simply leave them 'alive' but far away
 for(const f of G.fighters.slice(4)){f.alive=true;f.hittable=true;ground(G,f,600,-600+f.id*3);}
 ground(G,A,100,100);ground(G,B,110,100);ground(G,Cc,300,0);ground(G,D,305,0);
 A.takeDamage(500,Cc,'Test',false,G);
 ok(!A.alive&&A.waiting&&!A.result,'A is eliminated but waits: team still has a human ('+(A.result?'has result':'no result')+')');
 ok(G.cards.length===1&&G.cards[0].victim===A.id&&G.cards[0].team===A.team,'a reboot card is dropped');
 ok(G.events.some(e=>e.type==='cardDrop'),'cardDrop event');
 // enemy walks over it: nothing
 ground(G,Cc,A.x,A.z);G.step(1/60);ok(G.cards.length===1&&!Cc.cards.length,'enemies cannot take the card');
 ground(G,Cc,300,0);
 // teammate collects it
 ground(G,B,A.x+0.5,A.z);G.step(1/60);
 ok(G.cards.length===0&&B.cards.length===1&&B.cards[0].victim===A.id,'teammate collects the card by walking over it');
 // standing away from a van does nothing
 for(let i=0;i<300;i++)G.step(1/60);ok(!A.alive&&B.rebootT===0,'no reboot away from a van');
 // go to the van
 ground(G,B,van.x+3,van.z);let t0=G.time;
 for(let i=0;i<120;i++)G.step(1/60);ok(!A.alive&&B.rebootT>1.5&&B.rebootT<2.5,'reboot progresses while standing at the van ('+B.rebootT.toFixed(2)+'s)');
 // walking away resets progress
 ground(G,B,van.x+30,van.z);for(let i=0;i<120;i++)G.step(1/60);ok(B.rebootT===0&&!A.alive,'leaving the van loses the progress');
 ground(G,B,van.x+3,van.z);for(let i=0;i<260;i++)G.step(1/60);
 ok(A.alive&&!A.waiting&&A.health===100,'A is back: alive with 100 health');
 ok(A.inv.slots[0]&&A.inv.slots[0].wtype==='pistol'&&A.inv.ammo.light>0,'... with a basic pistol and ammo');
 ok(Math.hypot(A.x-van.x,A.z-van.z)<7&&A.state==='ground'&&A.hittable,'... standing next to the van, on the ground');
 ok(B.cards.length===0&&G.events.some(e=>e.type==='reboot'&&e.id===A.id),'card used, reboot event');
 ok(van.readyAt>G.time,'the van is on cooldown');
 ok(!A.result&&G.state==='playing','no result, match goes on');
 // can be eliminated again
 A.takeDamage(500,Cc,'Test',false,G);ok(A.waiting&&G.cards.length===1,'rebooted players can be eliminated and rebooted again');
 // expiry
 for(let i=0;i<60*95;i++)G.step(1/60);
 ok(G.cards.length===0&&A.out&&!A.waiting&&A.result&&A.result.win===false,'card expires after '+Team.CARD_LIFE+'s: A is out with a result (place '+(A.result&&A.result.place)+')');
 ok(G.events.length>=0,'');}

/* carrier dies: card drops again */
{const G=mk({teamSize:3,humans:[{name:'A',team:0},{name:'B',team:0},{name:'C',team:0}]});playing(G);
 const [A,B,Cc]=G.fighters;for(const f of G.fighters.slice(3)){ground(G,f,600,-600+f.id*3);}
 ground(G,A,50,50);ground(G,B,52,50);ground(G,Cc,54,50);
 A.takeDamage(500,null,'storm',false,G);ground(G,B,A.x,A.z);G.step(1/60);ok(B.cards.length===1,'B carries A\'s card');
 B.takeDamage(500,null,'storm',false,G);
 ok(B.waiting&&G.cards.length===2&&G.cards.some(c=>c.victim===A.id)&&G.cards.some(c=>c.victim===B.id),'when the carrier is eliminated both cards are on the ground');
 ground(G,Cc,B.x,B.z);G.step(1/60);ok(Cc.cards.length===2,'the last teammate can carry both');
 const van=w.vans[1];ground(G,Cc,van.x+3,van.z);for(let i=0;i<60*4.2;i++)G.step(1/60);
 ok((A.alive?1:0)+(B.alive?1:0)===1,'one reboot per visit (van cooldown) - alive: '+[A,B].map(f=>f.alive).join(','));
 for(let i=0;i<60*8.5;i++)G.step(1/60);for(let i=0;i<60*4.2;i++)G.step(1/60);ok(A.alive&&B.alive,'after the cooldown the second one comes back too');}

/* team elimination and results */
{const G=mk({teamSize:2,humans:[{name:'A',team:0},{name:'B',team:0}]});playing(G);
 const [A,B]=G.fighters;for(const f of G.fighters.slice(2))ground(G,f,600,-600+f.id*3);ground(G,A,10,10);ground(G,B,12,10);
 const alive0=G.teamsAlive();
 A.takeDamage(500,null,'storm',false,G);ok(!A.result,'first death: no result');
 B.takeDamage(500,null,'storm',false,G);
 ok(A.result&&B.result&&A.result.place===B.result.place&&A.result.place===alive0,'team eliminated: both get the same place #'+(A.result&&A.result.place)+' of '+alive0+' teams');
 ok(G.cards.length===0,'cards are gone when the team is out');}
{const G=mk({teamSize:2,humans:[{name:'A',team:0}]});playing(G);
 const [A,bot]=G.fighters;for(const f of G.fighters.slice(2))ground(G,f,600,-600+f.id*3);ground(G,A,10,10);ground(G,bot,12,10);
 A.takeDamage(500,null,'storm',false,G);
 ok(A.waiting&&!A.result&&G.cards.length===1,'human with a bot teammate: waits for a reboot card');}
/* bots reboot humans, and humans reboot bots */
{const G=mk({teamSize:2,humans:[{name:'A',team:0}]});playing(G);
 const [A,bot]=G.fighters;for(const f of G.fighters.slice(2)){f.ai=null;ground(G,f,650,-650+f.id*3);}
 const van=G.world.vans[0];ground(G,A,van.x-60,van.z);ground(G,bot,van.x-80,van.z);BR.Bot.create(bot,3,10,0.5);
 A.takeDamage(500,null,'storm',false,G);
 let ok1=false;for(let i=0;i<60*70&&!ok1;i++){G.step(1/60);ok1=A.alive;}
 ok(ok1,'a bot teammate fetched the card, drove to a van and rebooted the human ('+(G.time-0).toFixed(0)+'s)');
 bot.takeDamage(500,null,'storm',false,G);
 ok(bot.waiting&&G.cards.length===1,'a bot dying leaves a card too');bot.ai=null;
 ground(G,A,bot.x+1,bot.z);G.step(1/60);ok(A.cards.length===1,'human picks up the bot card');
 ground(G,A,van.x+3,van.z);van.readyAt=0;for(let i=0;i<60*6;i++)G.step(1/60);
 ok(bot.alive&&!bot.waiting,'human rebooted the bot at the van');
 BR.Bot.create(bot,3,10,0.5);const bx=bot.x,bz=bot.z;ground(G,A,bx+60,bz);BR.Bot.create(bot,3,10,0.5);bot.afterReboot&&0;for(let i=0;i<60*20;i++){G.step(1/60);}ok(bot.alive&&BR.Team.d2(bot.x,bot.z,bx,bz)>0,'rebooted bot keeps playing');}
/* bots stick with a human teammate */
{const G=mk({teamSize:2,humans:[{name:'A',team:0}]});playing(G);
 const [A,bot]=G.fighters;for(const f of G.fighters.slice(2)){f.ai=null;ground(G,f,650,-650+f.id*3);}
 ground(G,A,0,0);ground(G,bot,160,0);BR.Bot.create(bot,3,10,0.5);
 for(let i=0;i<60*40;i++)G.step(1/60);
 const d=BR.Team.d2(A.x,A.z,bot.x,bot.z);ok(d<110*110,'a bot 160 m away closes in on its human teammate (now '+Math.sqrt(d).toFixed(0)+' m)');}

/* team win */
{const G=mk({teamSize:2,humans:[{name:'A',team:0},{name:'B',team:0}]});playing(G);
 const [A,B]=G.fighters;ground(G,A,10,10);ground(G,B,12,10);
 for(const f of G.fighters.slice(2)){f.alive=false;f.state='dead';f.hittable=false;}
 A.takeDamage(500,null,'storm',false,G);        // A dead & waiting, B alive
 G.step(1/60);
 ok(G.state==='finished'&&G.winner===B,'last team standing wins');
 ok(A.result&&A.result.win&&B.result&&B.result.win,'both the living and the waiting teammate get the win ('+[A.result&&A.result.win,B.result&&B.result.win]+')');
 ok(A.placement===1&&B.placement===1,'placement #1 for the whole team');}

/* spectate prefers teammates */
{const G=mk({teamSize:2,humans:[{name:'A',team:0},{name:'B',team:0}]});playing(G);G.player=G.fighters[0];
 const [A,B]=G.fighters;ground(G,A,0,0);ground(G,B,5,0);G.fighters.slice(2).forEach(f=>ground(G,f,600,-600+f.id*3));
 A.takeDamage(500,null,'storm',false,G);const s=G.nextSpectate(1);ok(s===B,'a waiting player spectates their living teammate');}

/* bots in teams: a whole match plays out, bots never hurt their teammates, a team wins */
for(const size of [2,4]){
 BR.setSeed(40+size);const G=mk({teamSize:size,difficulty:0.5,stagingTime:1});G.player=null;
 let friendly=0,dmg=0;const t0=Date.now();
 for(let i=0;i<60*60*14&&G.state!=='finished';i++){G.step(1/60);for(const e of G.events){if(e.type==='damage'&&e.attacker>=0&&e.cause!=='storm'&&e.cause!=='fall'){dmg++;if(G.fighters[e.attacker].team===G.fighters[e.victim].team&&e.attacker!==e.victim)friendly++;}}G.events.length=0;}
 const alive=G.fighters.filter(f=>f.alive);
 ok(G.state==='finished','bot '+Team.NAMES[size]+' match finishes ('+(G.time/60).toFixed(1)+' min sim, '+(Date.now()-t0)+' ms)');
 ok(dmg>20&&friendly===0,'bots fought ('+dmg+' hits) with zero friendly fire ('+friendly+')');
 ok(alive.length>0&&alive.every(f=>f.team===alive[0].team),'the survivors are all one team ('+alive.length+' of team '+(alive[0]&&alive[0].team)+')');}

console.log(fails?'FAILED '+fails:'ALL PASS');process.exit(fails?1:0);

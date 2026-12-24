// Headless full-match simulation: player is AI-controlled; verifies 30 combatants fight to a single winner.
const BR=require('./load')();
const seed=+process.argv[2]||1;
BR.setSeed(seed*7919);
const T=new BR.Terrain(1337);
const W=BR.World.generate(T);
const g=new BR.Game({headless:true});
g.setWorld(W);
g.newMatch({autoPlayer:true,stagingTime:2});
const dt=1/60;let steps=0,maxSteps=60*60*16;
const t0=Date.now();
const counts={shot:0,damage:0,kill:0,pickup:0,chestOpen:0,structDestroyed:0,heal:0};
let lastReport=0;const tl={};
while(g.state!=='finished'&&steps<maxSteps){
  g.step(dt);steps++;
  for(const e of g.events){ if(counts[e.type]!==undefined)counts[e.type]++; if(e.type==='healed')counts.heal++; }
  g.events.length=0;
  if(steps%1800===0)tl[Math.round(g.time)]=g.aliveCount();
  if(false){lastReport=g.time;
    const al=g.fighters.filter(f=>f.alive);
    const modes={};al.forEach(f=>{if(f.ai){const m=f.state==='ground'?f.ai.mode:f.state;modes[m]=(modes[m]||0)+1}});
    console.log('t='+g.time.toFixed(0)+'s alive',al.length,'state',g.state,'storm',g.storm.phase,g.storm.mode,'r='+g.storm.r.toFixed(0),JSON.stringify(modes));}
}
const ms=Date.now()-t0;console.log('alive timeline',JSON.stringify(tl));
console.log('--- done: state',g.state,'sim time',g.time.toFixed(0)+'s','wall',ms+'ms ('+(ms/steps).toFixed(2)+' ms/step)');
console.log('winner',g.winner&&g.winner.name,'kills',g.winner&&g.winner.kills,'arch',g.winner&&g.winner.ai&&g.winner.ai.a.id,'skill',g.winner&&g.winner.ai&&g.winner.ai.skill.toFixed(2));
console.log('stats',JSON.stringify(g.stats),JSON.stringify(counts));
const dead=g.fighters.filter(f=>!f.alive).length;
console.log('dead',dead,'of',g.fighters.length);
const top=g.fighters.slice().sort((a,b)=>b.kills-a.kills).slice(0,4).map(f=>f.name+':'+f.kills+(f.ai?'('+f.ai.a.id+','+f.ai.skill.toFixed(2)+')':''));
console.log('top killers',top.join(' | '));

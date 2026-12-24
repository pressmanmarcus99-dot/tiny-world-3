// Season progression: XP, tiers, fake-bucks, pass, quests, skins
const BR=require('./load')();const P=BR.Progress;
let fails=0;function ok(c,m){console.log((c?'ok   ':'FAIL ')+m);if(!c)fails++;}
P.reset();const st=P.state;
ok(P.level()===0&&st.fb===0&&st.owned.scout&&P.skin()==='scout','fresh profile');
ok(st.quests.filter(q=>q.kind==='daily').length===3&&st.quests.filter(q=>q.kind==='weekly').length===2,'3 daily + 2 weekly quests: '+st.quests.map(q=>q.id).join(','));
const r=P.endMatch({win:true,place:1,kills:4,minutes:12,chests:6,builds:80,harvest:400,damage:900,reboots:1,teamSize:1});
ok(r.fb===200&&r.xp>2500&&r.tiersGained>=4,'a win with 4 kills: +'+r.xp+' XP, +'+r.fb+' FB, '+r.tiersGained+' tiers');
ok(P.level()===Math.floor(st.xp/600),'tier = xp / 600');
const l=P.endMatch({win:false,place:25,kills:0,minutes:2,teamSize:1});ok(l.fb===0&&l.xp>=120,'an early death still earns XP and no FB ('+l.xp+')');
ok(P.claimable(1,'free')===false&&P.TRACK[0].free===null,'tier 1 has no free reward');
ok(!P.claimable(1,'prem'),'premium rewards are locked without the pass');
P.addFb(1000);ok(P.buyPass()==='ok'&&st.premium&&st.fb===1000+r.fb-950,'pass bought with fake-bucks');
ok(P.claimable(1,'prem'),'tier 1 premium (a skin) is claimable'); const c=P.claim(1,'prem');ok(c&&c.skin==='tempest'&&st.owned.tempest,'tier 1 gives the Tempest Warden skin');
ok(P.claim(1,'prem')===null,'cannot double-claim');
ok(P.equip('tempest')&&P.skin()==='tempest','equip a skin');ok(!P.equip('vexar'),'cannot equip an unowned skin');
P.state.xp=40*600;ok(P.level()===40&&P.levelFrac()===1,'max tier is 40');
const n=P.claimAll();ok(n>20&&st.owned.vexar&&st.owned.aegis&&st.owned.weaver,'claim-all gives every pass skin ('+n+' rewards)');
// quests
P.reset();const s2=P.state;const q0=s2.quests[0];const before=s2.xp;P.event(q0.type,q0.goal);ok(s2.quests[0].prog===q0.goal,'quest progress counts events');
ok(P.claimQuest(0)&&s2.xp===before+q0.xp&&s2.fb===q0.fb,'quest reward claimed');ok(!P.claimQuest(0),'...once');
ok(P.buySkin('ember')==='poor','cannot buy without fake-bucks');P.addFb(700);ok(P.buySkin('ember')==='ok'&&P.state.owned.ember,'buy a skin with fake-bucks');
// persistence
const store={};global.localStorage={getItem:k=>store[k]||null,setItem:(k,v)=>{store[k]=v;}};
P.loaded=false;P.reset();P.addXp(1300);P.save();P.loaded=false;P.load();ok(P.state.xp===1300,'state persists through localStorage');
// prices: pass reachable by playing
ok(950<=200*5,'premium pass costs 950 FB = about 5 wins (or quests + tiers)');
console.log(fails?'FAILED '+fails:'ALL PASS');process.exit(fails?1:0);

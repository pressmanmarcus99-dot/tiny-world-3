// Runs the headless engine tests (terrain, world/physics) plus a quick bot match; exits non-zero on failure.
const {spawnSync}=require('child_process'),path=require('path');
let fail=0;
for(const [t,args] of [['t_terrain.js',[]],['t_world.js',[]],['t_inv.js',[]],['t_build.js',[]],['t_move.js',[]],['t_match.js',['1']],['t_mp.js',[]],['t_window.js',[]],['t_edit.js',[]],['t_bots.js',[]],['t_dura.js',[]],['t_team.js',[]],['t_prog.js',[]],['t_powers.js',[]]]){
  const r=spawnSync(process.execPath,[path.join(__dirname,t),...args],{encoding:'utf8'});
  const ok=r.status===0;
  console.log((ok?'PASS ':'FAIL ')+t);
  if(!ok){fail++;console.log(r.stdout.slice(-600)+r.stderr.slice(-600));}
}
process.exit(fail?1:0);

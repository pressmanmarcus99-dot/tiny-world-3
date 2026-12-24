// Full launch test: starts server.js, loads the game in headless Chromium (software WebGL), reports console errors.
const {spawn}=require('child_process'),path=require('path');
const {chromium}=require('playwright');
(async()=>{
  const srv=spawn(process.execPath,[path.join(__dirname,'..','server.js'),'8123'],{env:Object.assign({},process.env,{NO_OPEN:'1'})});
  await new Promise(r=>setTimeout(r,800));
  const b=await chromium.launch({args:['--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist']});
  const pg=await b.newPage({viewport:{width:1280,height:720}});
  const errs=[];
  pg.on('pageerror',e=>errs.push('pageerror: '+e.message+'\n'+(e.stack||'').split('\n').slice(0,4).join('\n')));
  pg.on('console',m=>{if(m.type()==='error'||m.type()==='warning')errs.push(m.type()+': '+m.text());});
  await pg.goto('http://localhost:8123/');
  await pg.waitForTimeout(15000);
  const out=process.argv[2]||'/tmp/shot';
  await pg.screenshot({path:out+'_lobby.png'});
  console.log('errors:',errs.length?errs.join('\n'):'none');
  console.log('html text:',(await pg.evaluate(()=>document.body.innerText)).slice(0,400));
  await b.close();srv.kill();
})().catch(e=>{console.error(e);process.exit(1);});

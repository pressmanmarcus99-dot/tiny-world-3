// Generates apps-script/ : Code.gs, appsscript.json, Index.html and one <script>-wrapped .html per module.
const fs=require('fs'),path=require('path');
const root=path.join(__dirname,'..'),out=path.join(root,'apps-script');
const order=require('./order.json');
fs.mkdirSync(out,{recursive:true});
const mods=[['three','vendor/three.min.js']].concat(order.sim.concat(order.browser).map(f=>[f.replace('.js',''),'src/'+f]));
const names=[];
for(const [n,f] of mods){
  const name='js_'+n; names.push(name);
  fs.writeFileSync(path.join(out,name+'.html'),'<script>\n'+fs.readFileSync(path.join(root,f),'utf8')+'\n</script>\n');
}
fs.writeFileSync(path.join(out,'Index.html'),`<!DOCTYPE html>
<html><head><base target="_top"><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1,user-scalable=no">
<title>Battle Royale</title>
<style>html,body{margin:0;height:100%;background:#0b1220;overflow:hidden}#gameCanvas{position:fixed;top:0;left:0;width:100%;height:100%;display:block;outline:none}</style>
</head><body><canvas id="gameCanvas" tabindex="0"></canvas>
${names.map(n=>"<?!= include('"+n+"') ?>").join('\n')}
</body></html>
`);
fs.writeFileSync(path.join(out,'Code.gs'),`/** Battle Royale - Google Apps Script web app entry point. */
function doGet() {
  return HtmlService.createTemplateFromFile('Index').evaluate()
    .setTitle('Battle Royale')
    .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL)
    .addMetaTag('viewport', 'width=device-width, initial-scale=1');
}
function include(name) { return HtmlService.createHtmlOutputFromFile(name).getContent(); }
`);
fs.writeFileSync(path.join(out,'appsscript.json'),JSON.stringify({timeZone:'America/New_York',exceptionLogging:'STACKDRIVER',runtimeVersion:'V8',webapp:{executeAs:'USER_DEPLOYING',access:'ANYONE'}},null,2)+'\n');
console.log('apps-script/ built:',names.length+3,'files');

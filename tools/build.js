// Builds index.html (fully inlined, works offline / file://) and index.dev.html (loads separate files).
const fs=require('fs'),path=require('path');
const root=path.join(__dirname,'..');
const order=require('./order.json');
const files=order.sim.concat(order.browser);
const head=`<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1,user-scalable=no">
<title>Battle Royale</title>
<style>html,body{margin:0;height:100%;background:#0b1220;overflow:hidden}#gameCanvas{position:fixed;inset:0;width:100%;height:100%;display:block;outline:none}</style>
</head><body><canvas id="gameCanvas" tabindex="0"></canvas>
`;
function inline(){
  let out=head+'<script>'+fs.readFileSync(path.join(root,'vendor/three.min.js'),'utf8').replace(/<\/script/gi,'<\\/script')+'</script>\n';
  for(const f of files){
    const code=fs.readFileSync(path.join(root,'src',f),'utf8');
    if(/<\/script/i.test(code)) throw new Error(f+' contains </script');
    out+='<script>/* '+f+' */\n'+code+'\n</script>\n';
  }
  return out+'</body></html>\n';
}
function dev(){
  let out=head+'<script src="vendor/three.min.js"></script>\n';
  for(const f of files) out+='<script src="src/'+f+'"></script>\n';
  return out+'</body></html>\n';
}
fs.writeFileSync(path.join(root,'index.html'),inline());
fs.writeFileSync(path.join(root,'index.dev.html'),dev());
console.log('built index.html ('+Math.round(fs.statSync(path.join(root,'index.html')).size/1024)+' KB) and index.dev.html');

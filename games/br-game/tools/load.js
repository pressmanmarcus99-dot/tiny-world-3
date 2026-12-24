// Loads sim modules into a Node global for headless testing
const fs=require('fs'),path=require('path'),vm=require('vm');
const order=require('./order.json');
globalThis.window=globalThis;
module.exports=function(list){
  for(const f of (list||order.sim)){
    const code=fs.readFileSync(path.join(__dirname,'..','src',f),'utf8');
    vm.runInThisContext(code,{filename:f});
  }
  return globalThis.BR;
};

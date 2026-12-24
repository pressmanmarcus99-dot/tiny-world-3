const BR=require('./load')();
let t0=Date.now();
const T=new BR.Terrain(1337);
console.log('terrain ms',Date.now()-t0,'scatter',T.scatter.length);
let mn=1e9,mx=-1e9,land=0;
for(let i=0;i<T.h.length;i++){mn=Math.min(mn,T.h[i]);mx=Math.max(mx,T.h[i]);if(T.h[i]>0.6)land++;}
console.log('min',mn.toFixed(1),'max',mx.toFixed(1),'land%',(100*land/T.h.length).toFixed(1));
for(const p of BR.C.POIS) console.log(p.id.padEnd(7),'h',T.heightAt(p.x,p.z).toFixed(1),'slope',T.slopeAt(p.x,p.z).toFixed(2));
// ascii map
let s='';for(let z=-780;z<780;z+=40){let l='';for(let x=-780;x<780;x+=20){const h=T.heightAt(x,z);const rd=T.roadDist(x,z);l+= rd<4?'=':h<-0.2?'~':h<1.7?'.':h<20?'g':h<50?'^':'A';}s+=l+'\n';}
console.log(s);
let maxs=0;for(let z=-700;z<700;z+=8)for(let x=-700;x<700;x+=8){if(T.heightAt(x,z)>1)maxs=Math.max(maxs,T.slopeAt(x,z));}
console.log('max slope',maxs.toFixed(2));

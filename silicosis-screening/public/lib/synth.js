/* Synthetic chest-sound generator for tests, demos and training the team. NOT real patient audio. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.PMSynth = factory();
})(typeof self !== 'undefined' ? self : this, function () {
function rng(seed){let s=seed>>>0||1;return()=>{s^=s<<13;s^=s>>>17;s^=s<<5;return((s>>>0)/4294967296)};}
function synth({sr=8000,seconds=15,crackleRate=0,wheeze=0,hum=0.02,harsh=0,seed=1}={}){
  const r=rng(seed),n=sr*seconds,x=new Float32Array(n);let lp=0,lp2=0;
  const breathHz=0.25;
  for(let i=0;i<n;i++){
    const t=i/sr,ph=(t*breathHz)%1;
    const env=ph<0.4?Math.sin(Math.PI*ph/0.4):ph<0.8?0.6*Math.sin(Math.PI*(ph-0.4)/0.4):0;
    const w=r()*2-1; lp+=0.25*(w-lp); lp2+=0.5*(w-lp2);
    let v=env*0.25*((1-harsh)*lp+harsh*1.4*(w-lp2*0.5));
    if(wheeze&&env>0.3)v+=wheeze*env*0.1*Math.sin(2*Math.PI*420*t);
    v+=hum*Math.sin(2*Math.PI*150*t)+0.003*(r()*2-1);
    x[i]=v;
  }
  if(crackleRate){ // crackles near end of inspiration
    const cycles=seconds*breathHz;
    for(let c=0;c<cycles;c++)for(let k=0;k<crackleRate;k++){
      const t=(c+0.25+0.15*r())/breathHz,i0=Math.floor(t*sr);
      for(let j=0;j<Math.floor(sr*0.006)&&i0+j<n;j++)x[i0+j]+=0.5*Math.exp(-j/(sr*0.0015))*Math.sin(2*Math.PI*700*j/sr);
    }
  }
  return {samples:x,sampleRate:sr};
}
return { synth: synth };
});

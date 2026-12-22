// Only project-wide choices belong here. Reconstruct named sizes from the
// current catalog. Keep custom measurements in mm to avoid rounding on reload.
globalThis.PrintPreferences=(()=>{
  'use strict';
  const key='printable-memories.preferences.v1';
  const looks=['close','portrait','wide','group','full'];
  const dimension=n=>Number.isFinite(n)&&n>=1.9998&&n<=500.0002;
  const isUnit=u=>typeof u==='string'&&Object.hasOwn(PrintSizes.unitSize,u);
  function clean(data){
    const out={};
    if(!data||typeof data!=='object')return out;
    const {size,paper,unit,look,autoOrient}=data;
    if(PrintSizes.presets.has(size?.preset)){
      out.size={preset:size.preset,landscape:size.landscape===true};
    }else if(size?.preset==='custom'){
      const {shape,ow,oh,rim,unit}=size;
      if(['rect','circle','oval'].includes(shape)&&isUnit(unit)&&dimension(ow)&&dimension(oh)&&
        Number.isFinite(rim)&&rim>=0&&rim<=40.0002){
        out.size={preset:'custom',shape,ow,oh,rim,unit};
      }
    }
    if(typeof paper==='string'&&Object.hasOwn(PrintSizes.papers,paper))out.paper=paper;
    if(isUnit(unit))out.unit=unit;
    if(looks.includes(look))out.look=look;
    if(typeof autoOrient==='boolean')out.autoOrient=autoOrient;
    return out;
  }
  function open(getStorage=()=>globalThis.localStorage){
    let storage,current={},persistent=false;
    try{
      storage=getStorage();
      const raw=storage.getItem(key);
      if(raw)current=clean(JSON.parse(raw));
      persistent=true;
    }catch{/* A corrupt value or blocked storage must not prevent editing. */}
    function save(patch){
      current=patch?clean({...current,...patch}):{};
      try{
        if(Object.keys(current).length)storage.setItem(key,JSON.stringify(current));
        else storage.removeItem(key);
        persistent=true;
      }catch{persistent=false}
    }
    return {get current(){return current},get persistent(){return persistent},save,clear:()=>save(null)};
  }
  return {open};
})();

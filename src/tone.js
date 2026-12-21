// Edits are per print. The working image remains the source for every render.
globalThis.PhotoTone = (() => {
  'use strict';
  const keys=['brightness','contrast','saturation','warmth'];
  const limit=50;
  const active=tone=>!!tone && keys.some(key=>tone[key]!==0);

  // Each print keeps an independent copy. Undo only the color channels so
  // zoom, framing, inclusion and copy counts can change after the batch.
  function apply(prints,draft){
    const previous=new Map();
    for(const p of prints){
      if(keys.every(k=>(p.tone?.[k]??0)===draft[k]))continue;
      previous.set(p,p.tone);
      if(active(draft))p.tone={...draft};
      else delete p.tone;
    }
    return {
      changed:new Set(previous.keys()),
      undo(){
        for(const [p,tone] of previous){
          if(tone)p.tone=tone;
          else delete p.tone;
        }
      }
    };
  }

  // Smooth curves with fixed endpoints keep black and white intact, even
  // when raising the midtones of a backlit portrait. Compute once per crop.
  function transform({brightness,contrast,saturation,warmth}){
    const r=new Float32Array(256),g=new Float32Array(256),b=new Float32Array(256);
    for(let i=0;i<256;i++){
      const x=i/255;
      const y=x+brightness/75*x*(1-x);
      const z=y+contrast/56*y*(1-y)*(2*y-1);
      const offset=warmth/150*z*(1-z);
      r[i]=255*(z+offset);
      g[i]=255*z;
      b[i]=255*(z-offset);
    }
    // Keep saturation boosts within gamut without changing the hue of
    // already vivid colors. ImageData uses clamped bytes. Preserve alpha.
    const amount=saturation/100;
    return data=>{
      for(let i=0;i<data.length;i+=4){
        const red=r[data[i]],green=g[data[i+1]],blue=b[data[i+2]];
        const gray=.2126*red+.7152*green+.0722*blue;
        let k=amount;
        if(k>0){
          const hi=Math.max(red,green,blue),lo=Math.min(red,green,blue);
          if(hi>lo) k=Math.min(k,(255-hi)/(hi-gray),lo/(gray-lo));
        }
        data[i]=red+(red-gray)*k;
        data[i+1]=green+(green-gray)*k;
        data[i+2]=blue+(blue-gray)*k;
      }
    };
  }

  // Work in upright, cutout-sized pixels. Reading or writing the destination
  // would bypass its clip, touching neighboring prints and registration marks.
  function draw(ctx,p,w,h,paint){
    if(!active(p.tone)){paint(ctx,p);return}
    const m=ctx.getTransform();
    const width=Math.max(1,Math.round(w*Math.hypot(m.a,m.b)));
    const height=Math.max(1,Math.round(h*Math.hypot(m.c,m.d)));
    const canvas=document.createElement('canvas');
    canvas.width=width;canvas.height=height;
    try{
      const layer=canvas.getContext('2d',{willReadFrequently:true});
      layer.imageSmoothingQuality=ctx.imageSmoothingQuality;
      layer.setTransform(width/w,0,0,height/h,width/2,height/2);
      paint(layer,p);
      const apply=transform(p.tone);
      // Bound the extra pixel array to roughly one MiB, even on large sheets.
      const rows=Math.max(1,Math.floor(262144/width));
      for(let y=0;y<height;y+=rows){
        const part=layer.getImageData(0,y,width,Math.min(rows,height-y));
        apply(part.data);
        layer.putImageData(part,0,y);
      }
      ctx.drawImage(canvas,-w/2,-h/2,w,h);
    }finally{canvas.width=canvas.height=0}
  }
  return {keys,limit,active,apply,transform,draw};
})();

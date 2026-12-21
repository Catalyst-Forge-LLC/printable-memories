// Source positions are pixels. Scale is millimetres per source pixel.
// The opening is visible. Extra material around it sits behind the frame.
globalThis.PrintFraming = (() => {
  'use strict';
  const onePerPhoto = mode => mode === 'group' || mode === 'full';
  // The print can be turned independently of both the camera and the paper.
  // A square or circle temporarily ignores the choice without losing it.
  function oriented(frame,orientation){
    const {ow,oh,shape}=frame;
    if(!orientation||ow===oh||shape==='circle'||(ow>oh)===(orientation==='landscape'))return frame;
    return {...frame,ow:oh,oh:ow};
  }
  const clamp = (x, lo, hi) => Math.max(lo, Math.min(x,hi));
  const zoomLimit = p => Math.max(90,10000/Math.min(p.source.width,p.source.height));

  function rotated(w,h,degrees,ellipse=false){
    const a=degrees*Math.PI/180, c=Math.abs(Math.cos(a)), s=Math.abs(Math.sin(a));
    return ellipse ? [Math.hypot(w*c,h*s), Math.hypot(w*s,h*c)] : [w*c+h*s, w*s+h*c];
  }
  function footprint(p,frame){
    const {ow,oh,rim,shape}=frame;
    return rotated(ow+2*rim,(shape==='circle'?ow:oh)+2*rim,p.a,shape!=='rect');
  }
  function inside(w,h,{ow,oh,shape}){
    // Fit every corner in the opening, including the corners of a rectangular
    // photo inside a round locket.
    return shape==='rect' ? Math.min(ow/w,oh/h) : 1/Math.hypot(w/ow,h/(shape==='circle'?ow:oh));
  }
  function minimum(p,frame){
    const {width,height}=p.source;
    if(onePerPhoto(p.mode)){
      const [w,h]=rotated(width,height,p.a);
      return inside(w,h,frame)*.99999;
    }
    const [w,h]=footprint(p,frame);
    return Math.max(w/width,h/height)*1.001;
  }
  function constrain(p,frame){
    const {width,height}=p.source, min=minimum(p,frame);
    p.s=clamp(p.s,min,zoomLimit(p)*min);
    if(p.mode==='group' && frame.shape!=='rect'){
      // The center of a group off to one side can be far from photo center.
      // Forcing the photo to cover an oval would cut the outer faces off.
      p.x=clamp(p.x,0,width);
      p.y=clamp(p.y,0,height);
      return;
    }
    const [w,h]=footprint(p,frame);
    const dx=Math.min(w/(2*p.s),width/2),dy=Math.min(h/(2*p.s),height/2);
    p.x=clamp(p.x,dx,width-dx);
    p.y=clamp(p.y,dy,height-dy);
  }
  function groupBounds(p){
    if(p.mode!=='group'||!p.faces?.length)return;
    const {width,height}=p.source;
    let left=width,right=0,top=height,bottom=0;
    for(const {cropX:x,cropY:y,cropHeight:h} of p.faces){
      left=Math.min(left,x-h*.47);
      right=Math.max(right,x+h*.47);
      top=Math.min(top,y-h*.57);
      bottom=Math.max(bottom,y+h*.96);
    }
    left=Math.max(0,left);top=Math.max(0,top);
    right=Math.min(width,right);bottom=Math.min(height,bottom);
    if(right<=left || bottom<=top)return;
    return {left,right,top,bottom};
  }
  function initial(p,frame,group=groupBounds(p)){
    const {ow,oh,shape}=frame,ht=shape==='circle'?ow:oh;
    const f=p.face;
    p.a=0;p.x=p.source.width/2;p.y=p.source.height/2;p.edit=null;
    p.s=minimum(p,frame);
    if(group){
      const {left,right,top,bottom}=group;
      p.x=(left+right)/2;
      p.y=(top+bottom)/2;
      p.s=inside(right-left,bottom-top,frame);
    }else if(!onePerPhoto(p.mode) && f){
      p.x=f.cropX;
      if(p.mode==='close'){
        // Same scale and roll as the original ornament and version 1 projects.
        p.a=-Math.round(f.roll*2)/2;
        p.y=f.cropY;
        p.s=Math.min(ht,ow*38/31)/f.cropHeight;
      }else{
        // Keep the camera upright and leave extra space below the head.
        const wide=p.mode==='wide';
        const w=f.cropHeight*(wide?2.35:1.25),h=f.cropHeight*(wide?3.9:1.95);
        p.s=Math.min(ht/h,ow/w);
        p.y=f.cropY+ht*(wide ? .28 : .15)/p.s;
      }
    }
    constrain(p,frame);
  }
  // Both suggested crops are upright. Measure the area covered by the source
  // inside the visible opening, ignoring any extra paper hidden by the rim.
  function coverage(p,{ow,oh,shape}){
    const {width,height}=p.source;
    const l=Math.min(1,2*p.s*p.x/ow),r=Math.min(1,2*p.s*(width-p.x)/ow);
    const t=Math.min(1,2*p.s*p.y/oh),b=Math.min(1,2*p.s*(height-p.y)/oh);
    if(shape==='rect')return (l+r)*(t+b)/4;
    // Normalize an oval to a unit circle. In each quadrant intersect the
    // photo with the circle by subtracting the two uncovered circular caps.
    const cap=x=>(Math.acos(x)-x*Math.sqrt(1-x*x))/2;
    const area=(x,y)=>x*x+y*y<=1?x*y:Math.PI/4-cap(x)-cap(y);
    return (area(l,t)+area(l,b)+area(r,t)+area(r,b))/Math.PI;
  }
  function suggestDirection(p,frame){
    if(!onePerPhoto(p.mode)||frame.shape==='circle'||frame.ow===frame.oh)return null;
    const group=groupBounds(p),eps=1e-9;
    function score(f){
      const q={source:p.source,mode:p.mode};
      initial(q,f,group);
      // A rectangular crop can shift to fill the rim near a photo edge.
      // Give priority to keeping the whole group out from under that rim.
      let overflow=0;
      if(group&&f.shape==='rect'&&f.rim){
        const w=2*Math.max(q.x-group.left,group.right-q.x)*q.s;
        const h=2*Math.max(q.y-group.top,group.bottom-q.y)*q.s;
        overflow=Math.max(0,w/f.ow-1,h/f.oh-1);
      }
      return {overflow,fill:coverage(q,f),scale:q.s,direction:f.ow>f.oh?'landscape':'portrait'};
    }
    const a=score(frame),b=score({...frame,ow:frame.oh,oh:frame.ow});
    if(Math.abs(a.overflow-b.overflow)>eps)return a.overflow<b.overflow?a.direction:b.direction;
    if(Math.abs(a.fill-b.fill)>eps)return a.fill>b.fill?a.direction:b.direction;
    // If neither leaves white, let the group fill more of the print.
    if(group&&a.fill>=1-eps&&b.scale>a.scale*(1+eps))return b.direction;
    return a.direction;
  }
  function targets(faces,mode){
    if(!faces.length)return [{face:null,mode:'full'}];
    return (onePerPhoto(mode)?faces.slice(0,1):faces).map(face=>({face,mode}));
  }
  return {onePerPhoto,targets,oriented,suggestDirection,initial,minimum,constrain,zoomLimit};
})();

/*!
 * Local face detection. YuNet 2023mar weights from
 * https://github.com/opencv/opencv_zoo/tree/main/models/face_detection_yunet
 * ONNX SHA256 8f2383e4dd3cfbb4553ea8718107fc0423210dc964f9f4280604804ed2552fa4
 * The following notice applies to the embedded model.
 *
__NOTICE__
 */
;(() => {
  'use strict'
  // Original browser implementation of the YuNet computation graph.
  // Float32 arrays throughout. Channel-last BGR, standard ONNX kernel order.
  let weights
  const pause = () => globalThis.scheduler?.yield?.() ?? new Promise(resolve => setTimeout(resolve,0))
  async function runDetector(rgba, width, height) {
    if (!weights) {
      const bytes = Uint8Array.from(atob('__B64__'), c => c.charCodeAt(0))
      weights = new Float32Array(bytes.buffer)
    }
    let offset = 0
    function take(n) {
      const start=offset
      offset+=n
      return weights.subarray(start,offset)
    }
    // First convolution is 3x3, 3 input channels, 16 outputs, stride 2.
    function stem() {
      const w = width>>1, h=height>>1, pixels = new Float32Array(w*h*16)
      const kernel=take(432),bias=take(16)
      const patch=new Float32Array(27)
      let out=0
      for(let y=0; y<h; y++) for(let x=0; x<w; x++) {
        for(let dy=0;dy<3;dy++) for(let dx=0;dx<3;dx++) {
          const sx=x*2+dx-1, sy=y*2+dy-1
          const p=4*(sx+sy*width), t=3*dy+dx
          if(sx<0||sy<0) {patch[t]=patch[t+9]=patch[t+18]=0; continue}
          patch[t]=rgba[p+2]; patch[t+9]=rgba[p+1]; patch[t+18]=rgba[p]
        }
        let k=0
        for(let c=0; c<16; c++) {
          let z=bias[c]
          for(let i=0;i<27;i++) z+=kernel[k++]*patch[i]
          pixels[out++]=Math.max(z,0)
        }
      }
      return {data:pixels,w,h,n:16}
    }
    // A pointwise convolution followed by a depthwise spatial convolution.
    function block({data,w,h,n},channels=64,activate=true) {
      const kernel=take(n*channels),bias=take(channels)
      const step=channels*(w+2)
      const temp=new Float32Array(step*(h+2))
      const dst=new Float32Array(w*h*channels)
      let src=0
      for(let y=0;y<h;y++){
        let at=step*(y+1)+channels
        for(let x=0;x<w;x++){
          let k=0
          for(let c=0;c<channels;c++){
            let v=bias[c]
            for(let i=src;i<src+n;i+=8){
              v+=data[i]*kernel[k]+data[i+1]*kernel[k+1]+data[i+2]*kernel[k+2]+data[i+3]*kernel[k+3]
                +data[i+4]*kernel[k+4]+data[i+5]*kernel[k+5]+data[i+6]*kernel[k+6]+data[i+7]*kernel[k+7]
              k+=8
            }
            temp[at++]=v
          }
          src+=n
        }
      }
      const f=take(channels*9),b=take(channels)
      let out=0
      for(let y=0;y<h;y++){
        let p=step*y
        for(let x=0;x<w;x++){
          for(let c=0,k=0;c<channels;c++,k+=9,p++){
            const q=p+step,r=q+step,s=2*channels
            const v=b[c]+f[k]*temp[p]+f[k+1]*temp[p+channels]+f[k+2]*temp[p+s]
              +f[k+3]*temp[q]+f[k+4]*temp[q+channels]+f[k+5]*temp[q+s]
              +f[k+6]*temp[r]+f[k+7]*temp[r+channels]+f[k+8]*temp[r+s]
            dst[out++]=activate ? Math.max(v,0) : v
          }
        }
      }
      return {data:dst,w,h,n:channels}
    }
    function down({data,w,h,n}) {
      const dst=new Float32Array(data.length/4)
      const row=w*n
      let k=0
      for(let y=0;y<h;y+=2) for(let x=0;x<w;x+=2) {
        let p=y*row+x*n
        for(let c=0;c<n;c++,p++) dst[k++]=Math.max(data[p],data[p+n],data[p+row],data[p+row+n])
      }
      return {data:dst,w:w>>1,h:h>>1,n}
    }
    function addUp(high,low) {
      const {w,h,n,data}=high
      let k=0
      for(let y=0;y<h;y++) for(let x=0;x<w;x++) {
        let p=((y>>1)*low.w+(x>>1))*n
        for(let c=0;c<n;c++) data[k++]+=low.data[p++]
      }
      return high
    }
    // Leave room for progress updates and interaction, including on phones.
    const large=width*height>40000
    const f2=block(stem(),16)
    if(large)await pause()
    const early=block(block(down(f2),16),32)
    if(large)await pause()
    const f4=block(block(early,32))
    if(large)await pause()
    const f8=block(block(down(f4)))
    if(large)await pause()
    const f16=block(block(down(f8)))
    const p32=block(block(block(down(f16))))
    const p16=block(addUp(f16,p32))
    const p8=block(addUp(f8,p16))
    if(large)await pause()
    const head=n=>[p8,p16,p32].map(f=>block(f,n,false).data)
    const cls=head(1), boxes=head(4), obj=head(1), points=head(10)
    if(offset!==weights.length)throw new Error('Unexpected model size.')
    const detections=[]
    for(let level=0;level<3;level++){
      const s=8<<level,w=width/s,box=boxes[level],land=points[level]
      for(let i=0;i<cls[level].length;i++){
        const score=Math.sqrt(1 / ((1+Math.exp(-cls[level][i]))*(1+Math.exp(-obj[level][i]))))
        if(score<.78)continue
        const col=i%w, row=Math.floor(i/w)
        const cx=(col+box[i*4])*s,cy=(row+box[i*4+1])*s
        const bw=Math.exp(box[i*4+2])*s,bh=Math.exp(box[i*4+3])*s
        const landmarks=[]
        for(let j=i*10;j<i*10+10;j+=2) landmarks.push({x:(col+land[j])*s,y:(row+land[j+1])*s})
        const [a,b]=landmarks
        const roll=Math.atan2(b.y-a.y,b.x-a.x)*180/Math.PI
        detections.push({x:cx-bw/2,y:cy-bh/2,width:bw,height:bh,roll,score,landmarks})
      }
    }
    return detections
  }
  function overlapping(a,b) {
    const w=Math.max(0,Math.min(a.x+a.width,b.x+b.width)-Math.max(a.x,b.x))
    const h=Math.max(0,Math.min(a.y+a.height,b.y+b.height)-Math.max(a.y,b.y))
    return w*h>.33*(a.width*a.height+b.width*b.height-w*h)
  }
  // Match mirror-image contrast around plausible facial midlines to correct roll.
  function orientation(f,pixels) {
    const plane=new Float32Array(128*128)
    for(let t=0;t<plane.length;t++)plane[t]=(pixels[t*4]+2*pixels[t*4+1]+pixels[t*4+2])*.25
    const high=new Float32Array(plane.length)
    const k=5
    for(let j=k;j<128-k;j++)for(let i=k;i<128-k;i++){
      const t=i+128*j
      high[t]=plane[t]-(plane[t-k]+plane[t+k]+plane[t-128*k]+plane[t+128*k])*.25
    }
    let best=-Infinity,angle=0,off=0
    function search(low,hi,step,o1,o2,incr) {
      for(let deg=low;deg<=hi;deg+=step){
        const theta=deg*Math.PI/180
        const c=Math.cos(theta),s=Math.sin(theta)
        for(let axis=o1;axis<=o2;axis+=incr){
          const x0=64+c*axis,y0=64+s*axis
          let dot=0,ss1=0,ss2=0
          for(let v=-29;v<=27;v+=2){
            const x=x0-s*v,y=y0+c*v
            for(let u=4;u<=29;u+=2) {
              const dx=c*u,dy=s*u
              const a=high[Math.round(x+dx)+128*Math.round(y+dy)]
              const b=high[Math.round(x-dx)+128*Math.round(y-dy)]
              dot+=a*b
              ss1+=a*a
              ss2+=b*b
            }
          }
          const score=dot/Math.sqrt((ss1+5000)*(ss2+5000))-.001*Math.abs(deg-f.roll)-.002*Math.abs(axis)
          if(score>best){best=score;angle=deg;off=axis}
        }
      }
    }
    search(-54,54,3,-12,12,2)
    search(angle-4,angle+4,1,off-2,off+2,.5)
    return [angle,off,best]
  }
  // A second look at an upright face estimates the chin independently
  // of head tilt. Hair and a small amount of space below the chin are
  // included in cropHeight, which pertains to the visible frame opening.
  async function refine(image,face,ctx,infer) {
    const x=face.x+face.width/2, y=face.y+face.height/2
    const sample=(scale,rotation)=>{
      ctx.setTransform(1,0,0,1,0,0)
      ctx.clearRect(0,0,128,128)
      ctx.translate(64,64)
      ctx.scale(scale,scale)
      ctx.rotate(-rotation)
      ctx.imageSmoothingQuality='high'
      ctx.drawImage(image,-x,-y)
      return ctx.getImageData(0,0,128,128).data
    }
    const [angle,off,confidence]=orientation(face,sample(80/face.width,0))
    const trusted=confidence>.26
    // Symmetry can be weak in profile, or with an occluded eye.
    if(trusted)face.roll=angle
    const r=face.roll*Math.PI/180
    const scale=64/face.width
    const upright=await infer(sample(scale,r),128,128)
    const best=upright.filter(f=>Math.abs(f.x+f.width/2-64)<22 &&
      Math.abs(f.y+f.height/2-64)<26 && f.width>34 && f.width<95)
      .sort((a,b)=>b.score-a.score)[0]
    const side=trusted ? off*face.width/80 : 0
    let dx=side*.55,dy=-face.height*.075
    face.cropHeight=Math.max(face.height*1.3,face.width*1.5)
    if(best){
      dx=((best.x+best.width*.5-64)/scale+side)*.5
      dy=(best.y+best.height*.412-64)/scale
      face.cropHeight=Math.max(best.height*1.28,best.width*1.45)/scale
    }
    face.cropX=x+dx*Math.cos(r)-dy*Math.sin(r)
    face.cropY=y+dx*Math.sin(r)+dy*Math.cos(r)
    face.cropHeight=Math.max(face.width*1.24,Math.min(face.width*2.05,face.cropHeight))
  }
  window.findPortraits=async function(image) {
    const long=Math.max(image.width,image.height)
    if(!long || !Math.min(image.width,image.height))return []
    const canvas=document.createElement('canvas')
    const ctx=canvas.getContext('2d',{willReadFrequently:true})
    const all=[]
    const infer=runDetector
    for(const side of [384,224]){
      const k=side/long,w=image.width*k,h=image.height*k
      canvas.width=Math.ceil(w/32)*32
      canvas.height=Math.ceil(h/32)*32
      ctx.imageSmoothingQuality='high'
      ctx.drawImage(image,0,0,w,h)
      const pixels=ctx.getImageData(0,0,canvas.width,canvas.height)
      for(const face of await infer(pixels.data,pixels.width,pixels.height)) {
        for(const key of ['x','y','width','height'])face[key]/=k
        for(const point of face.landmarks){point.x/=k;point.y/=k}
        if(face.x+face.width*.5<image.width && face.y+face.height*.5<image.height)all.push(face)
      }
      if(all.length)break
    }
    const chosen=[]
    all.sort((a,b)=>b.score-a.score)
    for(const face of all)if(!chosen.some(c=>overlapping(c,face)))chosen.push(face)
    canvas.width=canvas.height=128
    for(const face of chosen){
      await pause()
      await refine(image,face,ctx,infer)
    }
    // Tight group portraits can otherwise include a neighboring cheek.
    // Zoom gently, bias toward the outer side and preserve chin space.
    for(const face of chosen){
      const nearby=chosen.filter(other=>other!==face && other.width>face.width*.55 &&
        Math.abs(face.y+face.height/2-other.y-other.height/2)<Math.min(face.height,other.height)*.58 &&
        Math.abs(face.x+face.width/2-other.x-other.width/2)<.60*(face.width+other.width))
      if(nearby.length){
        const side=nearby.length===1 ? Math.sign(face.x-nearby[0].x) : 0
        face.cropX+=side*.043*face.width
        face.cropY+=.053*face.cropHeight
        face.cropHeight*=.96
      }
    }
    return chosen.sort((a,b)=>a.x-b.x)
  }
})()


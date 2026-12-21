// A project contains the editor's uncropped working pixels, never a reference to a local file.
// Only explicit data fields round-trip. A restored crop doesn't need to run face detection.
globalThis.MemoryProject = (() => {
  'use strict';
  const format='printable-memories', latestVersion=4;
  const looks=['close','portrait','wide','group','full'];
  const path=i=>'photos/'+(i+1)+'.png';
  const between=(v,min,max)=>Number.isFinite(v)&&v>=min&&v<=max;
  const index=(v,count)=>Number.isInteger(v)&&v>=0&&v<count;
  function check(ok){if(!ok)throw new Error('Invalid project')}
  function capacity(ok){if(!ok)throw new RangeError('Project too large')}
  function validateFace(f){
    check(between(f?.roll,-180,180)&&between(f.cropHeight,0.001,65536));
    check(between(f.cropX,-65536,65536)&&between(f.cropY,-65536,65536));
  }
  function faceData({roll,cropHeight,cropX,cropY}){
    return {roll,cropHeight,cropX,cropY};
  }
  // Whitelist the same four adjustments in both directions. Neutral crops
  // don't need a tone field, even in a project with other adjusted prints.
  function toneData(tone){
    if(tone==null)return null;
    check(typeof tone==='object'&&!Array.isArray(tone));
    const data={};
    for(const key of PhotoTone.keys){
      const value=tone[key];
      check(Number.isInteger(value)&&Math.abs(value)<=PhotoTone.limit);
      data[key]=value;
    }
    return PhotoTone.active(data)?data:null;
  }
  function validate(doc){
    check(doc?.format===format&&Number.isInteger(doc.version)&&between(doc.version,1,latestVersion));
    const {photos,portraits,frame,print,selected,inFrame}=doc;
    if(doc.version>=2)check(looks.includes(doc.startLook));
    check(Array.isArray(photos)&&photos.length&&Array.isArray(portraits)&&portraits.length);
    capacity(photos.length<=100&&portraits.length<=1000);
    check(index(selected,portraits.length)&&typeof inFrame==='boolean');
    check(['mm','cm','in'].includes(frame?.unit)&&['oval','circle','rect'].includes(frame.shape));
    // Allow the small round-off implicit in converting inch input limits to millimetres.
    check(between(frame.ow,1.9998,500.0002)&&between(frame.oh,1.9998,500.0002)&&between(frame.rim,0,40.0002));
    check(typeof frame.preset==='string'&&frame.preset.length<=100);
    if(doc.version>=4){
      if(doc.autoOrient!==undefined)check(typeof doc.autoOrient==='boolean');
      if(frame.border!==undefined){
        const shortest=frame.shape==='circle'?frame.ow:Math.min(frame.ow,frame.oh);
        check(between(frame.border,0,10)&&2*frame.border<=shortest-2+0.0002);
      }
    }
    check(typeof print?.paper==='string'&&typeof print.margin==='string'&&index(print.orientation,2));
    let pixels=0;
    for(const photo of photos){
      check(photo);
      const {width,height,name,sampleIndex,faces}=photo;
      check(Number.isInteger(width)&&Number.isInteger(height)&&index(width-1,4096)&&index(height-1,4096)&&width*height<=12504100);
      check(typeof name==='string'&&name.length<=1024&&(sampleIndex===null||index(sampleIndex,3)));
      if(doc.version>=2){
        check(Array.isArray(faces)&&faces.length<=1000);
        for(const face of faces)validateFace(face);
      }
      pixels+=width*height;
    }
    capacity(pixels<=128000000);
    const referenced=new Set();
    for(const row of portraits){
      check(row);
      const {photo,qty,skipped,angle,face,edit,mode}=row;
      if(doc.version>=2)check(looks.includes(mode));
      if(doc.version>=3)check([null,'portrait','landscape'].includes(row.orientation)||
        (doc.version>=4&&row.orientation==='auto'));
      check(index(photo,photos.length)&&Number.isInteger(qty)&&index(qty-1,99)&&typeof skipped==='boolean');
      check(between(angle,-180,180)&&Number.isInteger(angle*2));
      referenced.add(photo);
      const {width,height}=photos[photo];
      if(face!==null)validateFace(face);
      if(edit!==null){
        check(between(edit?.x,0,width)&&between(edit.y,0,height)&&between(edit.size,1.9998,581));
        check(between(edit.s,0.000001,10000000));
      }
    }
    check(referenced.size===photos.length);
  }

  // V1 used close-up framing at every size. Its manual crops had a null face
  // and filled the frame. Keep those semantics and every deliberate edit.
  function migrateV1(doc){
    doc.startLook='close';
    for(const photo of doc.photos)photo.faces=[];
    for(const row of doc.portraits){
      row.mode='close';
      if(row.face)doc.photos[row.photo].faces.push(row.face);
    }
    doc.version=2;
  }

  async function save({portraits,startLook,selected,inFrame,frame,print,autoOrient=false},report){
    const sources=new Map(),photos=[];
    // Choose the earliest version that preserves every print's adjustments.
    const tones=portraits.map(p=>toneData(p.tone));
    const {border=0,...size}=frame;
    const needsV4=tones.some(Boolean)||border!==0||autoOrient!==false||portraits.some(p=>p.orientation==='auto');
    const version=needsV4?4:portraits.some(p=>p.orientation!=null)?3:2;
    const rows=portraits.map((p,i)=>{
      if(!sources.has(p.source)){
        sources.set(p.source,sources.size);
        // Store the original group once, even if some individual crops were removed.
        photos.push({width:p.source.width,height:p.source.height,name:p.name,
          sampleIndex:p.sampleIndex,faces:p.faces.map(faceData)});
      }
      const row={mode:p.mode,photo:sources.get(p.source),qty:p.qty,skipped:p.skipped,angle:p.a,
        face:p.face===null?null:faceData(p.face),edit:p.edit};
      if(version>=3)row.orientation=p.orientation??null;
      if(tones[i])row.tone=tones[i];
      return row;
    });
    if(border!==0)size.border=border;
    const doc={format,version,startLook,selected,inFrame,frame:size,print,photos,portraits:rows};
    if(autoOrient!==false)doc.autoOrient=autoOrient;
    validate(doc);
    const manifest=new Blob([JSON.stringify(doc)],{type:'application/json'});
    const entries=new Map([['project.json',manifest]]);
    let bytes=manifest.size;
    for(const [canvas,i] of sources){
      report(i+1,photos.length);
      const png=await new Promise(resolve=>canvas.toBlob(resolve,'image/png'));
      check(png&&png.type==='image/png');
      bytes+=png.size;
      capacity(bytes<=512*1024*1024);
      entries.set(path(i),png);
    }
    report(0);
    return ProjectZip.write(entries);
  }

  async function open(file,decode,report){
    const entries=await ProjectZip.read(file);
    const doc=JSON.parse(await entries.get('project.json').text());
    if(doc?.format===format&&Number.isInteger(doc.version)&&doc.version>latestVersion){
      throw new Error('Newer project version');
    }
    validate(doc);
    check(entries.size===doc.photos.length+1);
    if(doc.version===1)migrateV1(doc);
    if(doc.version<4||doc.frame.border===0)delete doc.frame.border;
    const tones=doc.version>=4?doc.portraits.map(row=>toneData(row.tone)):[];
    const sources=[];
    for(const [i,photo] of doc.photos.entries()){
      report(i+1,doc.photos.length);
      const png=entries.get(path(i));
      // Bound the dimensions before asking the browser to allocate pixels.
      const h=new DataView(await png.slice(0,24).arrayBuffer());
      check(h.getUint32(0)===0x89504e47&&h.getUint32(4)===0x0d0a1a0a);
      check(h.getUint32(8)===13&&h.getUint32(12)===0x49484452);
      check(h.getUint32(16)===photo.width&&h.getUint32(20)===photo.height);
      const source=await decode(png.slice(0,png.size,'image/png'));
      check(source.width===photo.width&&source.height===photo.height);
      sources.push(source);
    }
    const portraits=doc.portraits.map(({photo,qty,skipped,angle,face,edit,mode,orientation},i)=>{
      const {sampleIndex,name,faces}=doc.photos[photo];
      const portrait={mode,faces,source:sources[photo],name,sampleIndex,demo:sampleIndex!==null,
        qty,skipped,a:angle,face,edit,orientation:doc.version>=3?orientation:null};
      if(tones[i])portrait.tone=tones[i];
      return portrait;
    });
    const project={startLook:doc.startLook,portraits,frame:doc.frame,print:doc.print,selected:doc.selected,inFrame:doc.inFrame};
    if(doc.version>=4&&doc.autoOrient)project.autoOrient=true;
    return project;
  }

  return {save,open};
})();

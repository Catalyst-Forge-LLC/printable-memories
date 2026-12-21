const test = require('node:test');
const assert = require('node:assert/strict');
test.before(async () => {
  await import('./project-zip.js');
  await import('./project.js');
});

// Simulate a browser canvas and decoder. No personal photos or fixtures.
const header = Buffer.from('89504e470d0a1a0a0000000d4948445200000280000001e0','hex');
const source = {width:640,height:480,toBlob:cb=>cb(new Blob([header],{type:'image/png'}))};
const face={cropX:290,cropY:250,cropHeight:270,roll:-2.3};
const other={cropX:560,cropY:210,cropHeight:120,roll:5};
const portrait = {
  name:'Garden.jpg',source,qty:3,sampleIndex:null,demo:false,skipped:false,a:3.5,
  mode:'wide',orientation:null,face,faces:[face,other],edit:{x:290,y:250,s:0.14,size:33}
};
const state = {
  selected:1,inFrame:true,startLook:'portrait',
  frame:{unit:'cm',shape:'oval',ow:31,oh:38,rim:1,preset:'ornament'},
  print:{paper:'4',orientation:1,margin:'6.35'},
  portraits:[portrait,{...portrait,mode:'full',qty:1,skipped:true,face:null,edit:null,a:0}]
};
const progress = ()=>{};
const save = ()=>MemoryProject.save(state,progress);
const readDoc = async zip=>JSON.parse(await (await ProjectZip.read(zip)).get('project.json').text());
test('A manually added crop and a detected face share one source and retain independent edits',async ()=>{
  const zip=await save();
  assert.deepEqual([...(await ProjectZip.read(zip)).keys()],['project.json','photos/1.png']);
  let decoded=0;
  const restored=await MemoryProject.open(zip,async png=>{
    decoded++;
    assert.deepEqual(Buffer.from(await png.arrayBuffer()),header);
    return source;
  },progress);
  assert.equal(decoded,1);
  assert.deepEqual(restored,state);
  assert.equal(restored.portraits[0].faces,restored.portraits[1].faces);
});

test('Version 2 omits per-print orientations and restores the project default',async ()=>{
  const input={...state,portraits:state.portraits.map(({orientation,...row})=>row)};
  const zip=await MemoryProject.save(input,progress);
  const doc=await readDoc(zip);
  assert.equal(doc.version,2);
  assert.ok(doc.portraits.every(row=>!('orientation' in row)));
  assert.deepEqual(await MemoryProject.open(zip,async()=>source,progress),state);
});

test('Mixed wallet prints share a source and retain individual framing, independently of paper direction',async ()=>{
  const input={
    ...state,frame:{unit:'in',shape:'rect',ow:50.8,oh:76.2,rim:0,preset:'wallet2'},
    portraits:[
      {...portrait,orientation:'portrait'},
      {...portrait,orientation:'landscape',qty:2,mode:'group',a:0,edit:null},
      {...portrait,skipped:true,qty:1,mode:'full',edit:null}
    ]
  };
  const zip=await MemoryProject.save(input,progress);
  const doc=await readDoc(zip);
  assert.equal(doc.version,3);
  assert.equal(doc.photos.length,1);
  assert.equal(doc.print.orientation,1);
  assert.deepEqual(doc.portraits.map(p=>p.orientation),['portrait','landscape',null]);
  const restored=await MemoryProject.open(zip,async()=>source,progress);
  assert.deepEqual(restored,input);
  for(const row of restored.portraits)row.orientation=null;
  assert.equal((await readDoc(await MemoryProject.save(restored,progress))).version,2);
});

test('Invalid orientation overrides never reach photo decoding or a saved ZIP',async ()=>{
  const first={...portrait,orientation:'landscape',skipped:true};
  const input={...state,portraits:[first,{...portrait,orientation:undefined}]};
  const zip=await MemoryProject.save(input,progress);
  const files=await ProjectZip.read(zip);
  const doc=await readDoc(zip);
  assert.equal(doc.version,3);
  assert.equal(doc.portraits[1].orientation,null);
  let decoded=false;
  for(const orientation of ['diagonal',1,false,{},undefined]){
    doc.portraits[0].orientation=orientation;
    files.set('project.json',new Blob([JSON.stringify(doc)]));
    const broken=await ProjectZip.write(files);
    await assert.rejects(MemoryProject.open(broken,async()=>{decoded=true;return source},progress),/Invalid project/);
    if(orientation!==undefined){
      await assert.rejects(MemoryProject.save({...input,portraits:[{...first,orientation},portrait]},progress),/Invalid project/);
    }
  }
  assert.equal(decoded,false);
});

test('Group framing retains every detected face even when there are no individual crops',async ()=>{
  const group={...portrait,mode:'group',a:0,edit:null};
  const input={...state,startLook:'group',selected:0,portraits:[group]};
  const richFace={...face,landmarks:[{x:1,y:2}],score:0.95};
  const zip=await MemoryProject.save({...input,portraits:[
    {...group,face:richFace,faces:[richFace,other]}
  ]},progress);
  const doc=await readDoc(zip);
  assert.equal(doc.version,2);
  assert.equal(doc.portraits[0].mode,'group');
  assert.deepEqual(doc.photos[0].faces,[face,other]);
  assert.equal('faces' in doc.portraits[0],false);
  assert.deepEqual(await MemoryProject.open(zip,async()=>source,progress),input);
});

test('Version 1 restores close-up defaults, manual crops and edits per photo, then saves as v2',async ()=>{
  const photo={name:'Garden.jpg',width:640,height:480,sampleIndex:null};
  const row={photo:0,face,qty:3,skipped:false,angle:3.5,edit:portrait.edit};
  const legacy={
    format:'printable-memories',version:1,selected:1,inFrame:true,
    frame:{unit:'in',shape:'rect',ow:50.8,oh:76.2,rim:0,preset:'wallet2'},print:state.print,
    photos:[photo,{...photo,name:'Sky.jpg'}],
    portraits:[row,{...row,face:null,edit:null,angle:0,qty:1},
      {...row,face:other,edit:null,angle:-5,skipped:true},
      {...row,photo:1,face:null}]
  };
  const zip=await ProjectZip.write(new Map([
    ['project.json',new Blob([JSON.stringify(legacy)])],
    ['photos/1.png',new Blob([header])],['photos/2.png',new Blob([header])]
  ]));
  const decode=async()=>({...source});
  const migrated=await MemoryProject.open(zip,decode,progress);
  assert.equal(migrated.startLook,'close');
  assert.deepEqual(migrated.frame,legacy.frame);
  assert.equal(migrated.selected,1);
  assert.equal(migrated.inFrame,true);
  for(const [i,p] of migrated.portraits.entries()){
    const old=legacy.portraits[i];
    assert.equal(p.mode,'close');
    assert.equal(p.orientation,null);
    assert.deepEqual(p.faces,old.photo===0?[face,other]:[]);
    assert.deepEqual(p.face,old.face);
    assert.deepEqual(p.edit,old.edit);
    assert.equal(p.a,old.angle);
    assert.equal(p.skipped,old.skipped);
    assert.equal(p.qty,old.qty);
  }
  assert.equal(migrated.portraits[0].faces,migrated.portraits[2].faces);
  const updated=await MemoryProject.save(migrated,progress);
  assert.equal((await readDoc(updated)).version,2);
  assert.deepEqual(await MemoryProject.open(updated,decode,progress),migrated);
});

test('Reject incompatible projects and invalid crop data before decoding any photos',async ()=>{
  const files=await ProjectZip.read(await save());
  const original=await files.get('project.json').text();
  const decode=()=>{throw new Error('Unexpected decode')};
  for (const change of [
    s=>s.version=4,s=>s.version=2.5,s=>s.version=0,s=>s.format='another app',s=>s.selected=2,
    s=>s.startLook='unknown',s=>delete s.startLook,s=>s.portraits[0].mode='other',
    s=>s.photos[0].faces=null,s=>s.photos[0].faces=[null],s=>s.photos[0].faces=Array(1001).fill(face),
    s=>s.photos[0].faces[1].roll=181,s=>s.photos[0].faces[0].cropHeight=0,
    s=>s.photos[0].faces[0].cropY='0',s=>delete s.photos[0].faces[0].cropX,
    s=>s.frame.ow=0,s=>s.frame.rim=-1,s=>s.frame.shape='other',s=>s.print.orientation=5,
    s=>s.portraits[0].photo=-1,s=>s.portraits[0].qty='2',s=>s.portraits[0].qty=100,
    s=>s.portraits[0].edit.s=0,s=>s.portraits[0].angle=720,s=>s.portraits[0].face.cropHeight=null,
    s=>s.photos[0].width=4097,s=>s.photos[0].height=481,s=>s.photos[0].sampleIndex=3
  ]){
    const doc=JSON.parse(original);change(doc);
    files.set('project.json',new Blob([JSON.stringify(doc)]));
    const zip=await ProjectZip.write(files);
    await assert.rejects(MemoryProject.open(zip,decode,progress),/Invalid project|Newer project/);
  }
  files.set('project.json',new Blob([original]));
  files.set('photos/1.png',new Blob(['invalid image'.repeat(3)]));
  await assert.rejects(MemoryProject.open(await ProjectZip.write(files),decode,progress),/Invalid project/);
});

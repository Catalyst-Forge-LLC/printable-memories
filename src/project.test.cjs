const test = require('node:test');
const assert = require('node:assert/strict');
test.before(async () => {
  await import('./project-zip.js');
  await import('./project.js');
});

// Simulate a browser canvas and decoder. No personal photos or fixtures.
const header = Buffer.from('89504e470d0a1a0a0000000d4948445200000280000001e0','hex');
const source = {width:640,height:480,toBlob:cb=>cb(new Blob([header],{type:'image/png'}))};
const portrait = {
  name:'Garden.jpg',source,qty:3,sampleIndex:null,demo:false,skipped:false,a:3.5,
  face:{cropX:290,cropY:250,cropHeight:270,roll:-2.3},edit:{x:290,y:250,s:0.14,size:33}
};
const state = {
  selected:1,inFrame:true,
  frame:{unit:'cm',shape:'oval',ow:31,oh:38,rim:1,preset:'ornament'},
  print:{paper:'4',orientation:1,margin:'6.35'},
  portraits:[portrait,{...portrait,qty:1,skipped:true,face:null,edit:null,a:0}]
};
const progress = ()=>{};
const save = ()=>MemoryProject.save(state,progress);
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
});

test('Reject incompatible projects and invalid crop data before decoding any photos',async ()=>{
  const files=await ProjectZip.read(await save());
  const original=await files.get('project.json').text();
  const decode=()=>{throw new Error('Unexpected decode')};
  for (const change of [
    s=>s.version++,s=>s.format='another app',s=>s.selected=2,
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

const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const read=file=>fs.readFileSync(path.join(__dirname,file));
test.before(async()=>{await import('./photo-input.js')});

test('File picker and drop support HEIC and HEIF by name or MIME type',()=>{
  const accept=read('template.html').toString().match(/id="files" accept="([^"]+)"/)[1].split(',');
  for(const ext of ['heic','heif']){
    assert(accept.includes('.'+ext)&&accept.includes('image/'+ext));
    for(const file of [
      {name:'photo.'+ext.toUpperCase(),type:'application/octet-stream'},
      {name:'untitled',type:'image/'+ext}
    ]){
      assert(PhotoInput.heic(file)&&PhotoInput.supported(file));
    }
  }
  for(const ext of ['jpeg','jpg','webp','png','avif','bmp']){
    const file={name:'photo.'+ext,type:''};
    assert(PhotoInput.supported(file)&&!PhotoInput.heic(file));
  }
  assert(!PhotoInput.supported({name:'photo.heic.mov',type:'video/quicktime'}));
});

// Synthetic color quadrants only. Both fixtures use irot=3 (90° clockwise).
// The larger one stores 48 HEVC tiles with a cropped right and bottom edge.
const wasm=new WebAssembly.Module(read('heic/decoder.wasm'));
function decode(file){
  const w=new WebAssembly.Instance(wasm).exports;
  const offset=w.input(file.length);
  new Uint8Array(w.memory.buffer,offset,file.length).set(file);
  const start=w.decode();
  if(!start)return null;
  return {width:w.width(),height:w.height(),pixels:new Uint8Array(w.memory.buffer,start,w.width()*w.height()*4)};
}
for(const [name,width,height] of [['portrait',96,160],['grid',3024,4032]]){
  test('Offline decoder preserves HEIC dimensions, color and rotation · '+name,()=>{
    assert.deepEqual(WebAssembly.Module.imports(wasm),[]);
    const photo=decode(read('heic/'+name+'.heic'));
    assert.deepEqual([photo.width,photo.height],[width,height]);
    for(const [x,y,expected] of [[.25,.25,[35,35,215]],[.75,.25,[220,35,35]],[.25,.75,[240,210,35]],[.75,.75,[35,210,35]]]){
      const i=4*(Math.floor(y*height)*width+Math.floor(x*width));
      expected.forEach((value,k)=>assert(Math.abs(value-photo.pixels[i+k])<6));
      assert.equal(photo.pixels[i+3],255);
    }
  });
}
test('Malformed and oversized inputs fail without opening a remote resource',async()=>{
  assert.equal(decode(read('heic/portrait.heic').subarray(0,44)),null);
  await assert.rejects(PhotoInput.decodeStill({size:64*1024*1024+1}),/file size/);
  await assert.rejects(PhotoInput.decodeStill({size:0}),/file size/);
});

const test=require('node:test');
const assert=require('node:assert/strict');
test.before(async()=>{await import('./tone.js')});

const neutral={brightness:0,contrast:0,saturation:0,warmth:0};
function pixel(delta,r,g=r,b=r){
  const bytes=new Uint8ClampedArray([r,g,b,181]);
  PhotoTone.transform({...neutral,...delta})(bytes);
  assert.equal(bytes[3],181);
  return [...bytes.subarray(0,3)];
}

test('Untouched photos use the original drawing path and zero settings are an identity',()=>{
  const calls=[];
  for(const tone of [undefined,null,neutral]){
    PhotoTone.draw(null,{tone},80,60,(_,p)=>calls.push(p.tone));
  }
  assert.deepEqual(calls,[undefined,null,neutral]);
  for(let i=0;i<=255;i++)assert.deepEqual(pixel({},i,255-i,47),[i,255-i,47]);
});

test('Light edits preserve white, black and the order of tones at both extremes',()=>{
  for(const brightness of [-50,50])for(const contrast of [-50,50])for(const warmth of [-50,50]){
    const settings={brightness,contrast,warmth};
    assert.deepEqual(pixel(settings,0),[0,0,0]);
    assert.deepEqual(pixel(settings,255),[255,255,255]);
    let prev=[0,0,0];
    for(let i=1;i<256;i++){
      const rgb=pixel(settings,i);
      assert.ok(rgb.every((v,k)=>v>=prev[k]));
      prev=rgb;
    }
  }
});

test('All four controls are directional, and saturation preserves neutral grays and vivid reds',()=>{
  for(const sign of [-1,1]){
    const value=sign*30;
    assert.ok((pixel({brightness:value},128)[0]-128)*sign>0);
    assert.ok((pixel({contrast:value},63)[0]-63)*sign<0);
    assert.ok((pixel({contrast:value},192)[0]-192)*sign>0);
    const [r,g,b]=pixel({warmth:value},128);
    assert.ok((r-g)*sign>0&&(b-g)*sign<0);
    const [red,,blue]=pixel({saturation:value},180,112,80);
    assert.ok((red-blue-100)*sign>0);
    assert.deepEqual(pixel({saturation:value},145),[145,145,145]);
  }
  assert.deepEqual(pixel({saturation:50},255,37,27),[255,37,27]);
});

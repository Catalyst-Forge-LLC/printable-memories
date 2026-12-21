const test=require('node:test');
const assert=require('node:assert/strict');
test.before(async()=>{
  await import('./presets.js');
  await import('./layout.js');
});
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-7,a+' ≠ '+b);

test('Fractional inch presets keep exact sizes when turned, with unique menu labels',()=>{
  const {presets,label}=PrintSizes;
  const labels=new Set();
  for(const p of presets.values()){
    assert.ok(!labels.has(label(p)),label(p));
    labels.add(label(p));
    if(p.w===p.h)assert.equal(label(p),label(p,true));
  }
  const oval=presets.get('oval-0.625x0.875in');
  assert.equal(label(oval),'Oval · ⅝ × ⅞ in');
  assert.equal(label(oval,true),'Oval · ⅞ × ⅝ in');
  near(oval.w*25.4,15.875);near(oval.h*25.4,22.225);
  assert.equal(label(presets.get('oval-1.25x1.75in')),'Oval · 1¼ × 1¾ in');
  assert.equal(label(presets.get('round125')),'Circle · 1¼ in');
  assert.equal(label(presets.get('wallet'),true),'Wallet · 3.5 × 2.5 in');
});

test('Existing project keys keep their sizes, with extra material only for ornaments',()=>{
  const {presets}=PrintSizes;
  const previous={
    mini:[1.75,2.5],wallet2:[2,3],wallet:[2.5,3.5],ornament:[31,38],
    oval13:[13,18],oval18:[18,25],oval30:[30,40],
    circle20:[20,20],circle25:[25,25],circle30:[30,30],round1:[1,1],round15:[1.5,1.5],round2:[2,2],
    square2:[2,2],square3:[3,3],print35:[3.5,5],print4:[4,6],print5:[5,7],print8:[8,10]
  };
  for(const [key,size] of Object.entries(previous)){
    const p=presets.get(key);
    assert.deepEqual([p.w,p.h],size);
    assert.equal(p.unit,/^(oval|circle|ornament)/.test(key)?'mm':'in');
  }
  for(const [key,p] of presets)assert.equal(p.rim,key==='ornament'?1:0);
});

test('Every preset fits a supported sheet at actual size in both directions with 4 mm margins',()=>{
  const {presets,papers,unitSize,paperFor}=PrintSizes;
  for(const [key,p] of presets){
    for(const turn of [false,true]){
      const w=(turn?p.h:p.w)*unitSize[p.unit]+2*p.rim;
      const h=(turn?p.w:p.h)*unitSize[p.unit]+2*p.rim;
      const {paper,landscape}=paperFor(key,w,h,4);
      const [pw,ph]=landscape?[...papers[paper]].reverse():papers[paper];
      const pages=planPrints({pw,ph,w,h,shape:p.shape,margin:4,items:[{}]});
      assert.equal(pages.length,1,key);
      const [slot]=pages[0].slots;
      near(slot.w,w);near(slot.h,h);
      assert.ok(slot.x>=4+w/2-1e-7&&slot.x+w/2<=pw-4+1e-7,key);
      assert.ok(slot.y>=4+h/2-1e-7&&slot.y+h/2<=ph-4+1e-7,key);
    }
  }
});

test('Metric photo stock respects trim margins and stays distinct from inch equivalents',()=>{
  const {paperFor,presets,unitSize}=PrintSizes;
  const size=key=>{const p=presets.get(key);return [p.w,p.h].map(n=>n*unitSize[p.unit])};
  assert.deepEqual(size('photo10'),[100,150]);
  near(size('print4')[0],101.6);near(size('print4')[1],152.4);
  assert.equal(paperFor('photo9',90,130,4).paper,'10');
  assert.equal(paperFor('photo10',100,150,4).paper,'5');
  assert.equal(paperFor('photo13',130,180,4).paper,'a5');
  assert.equal(paperFor('ornament',33,40,4).paper,'4');
  assert.equal(paperFor('wallet2',50.8,76.2,4).landscape,true);
});

const test=require('node:test');
const assert=require('node:assert/strict');
test.before(async()=>{await import('./test-sheet.js')});
const base={pw:101.6,ph:152.4,margin:4,w:33,h:40,step:1};
const tol=1e-7;

// Verify complete rectangles, including the minimum label width and space
// below each cut. The ruler needs its own clear area on the same sheet.
function check(options,expected){
  const {pw,ph,margin,w,h,minSide=2}=options;
  const pages=FitSheet.plan(options);
  assert.equal(pages.length,1);
  const [{slots,bar}]=pages;
  const deltas=slots.map(s=>s.delta);
  if(expected)assert.deepEqual(deltas,expected);
  assert.ok(slots.length>=3&&slots.length<=5&&deltas.includes(0));
  const boxes=[{x:bar.x,y:bar.y,w:30,h:9}];
  for(const [i,s] of slots.entries()){
    if(i)assert.ok(s.delta>deltas[i-1]);
    assert.ok(Math.abs(s.w-w-s.delta)<tol&&Math.abs(s.h-h-s.delta)<tol);
    assert.ok(Math.min(s.w,s.h)>=minSide-tol);
    assert.ok(Math.abs(s.labelY-(s.y+s.h/2+4))<tol);
    boxes.push({x:s.x,y:s.y+3,w:Math.max(s.w,31),h:s.h+6});
  }
  for(const [i,a] of boxes.entries()){
    assert.ok(Math.min(a.x,pw-a.x)>=margin+a.w/2-tol);
    assert.ok(Math.min(a.y,ph-a.y)>=margin+a.h/2-tol);
    for(const b of boxes.slice(0,i)){
      const dx=Math.abs(a.x-b.x)-(a.w+b.w)/2,dy=Math.abs(a.y-b.y)-(a.h+b.h)/2;
      assert.ok(Math.max(dx,dy)>=2-tol);
    }
  }
}

test('Five labeled ornament or locket cuts and the scale fit 4 × 6 and 10 × 15 cm stock',()=>{
  for(const [pw,ph] of [[101.6,152.4],[100,150]]){
    for(const [w,h] of [[18,25],[33,40],[40,33],[19.05,25.4]]){
      for(const step of [.5,1,2])check({...base,pw,ph,w,h,step},[-2*step,-step,0,step,2*step]);
    }
  }
});

test('Physical size is independent of A4 orientation, A5, Letter or margins',()=>{
  for(const [pw,ph] of [[210,297],[297,210],[148,210],[215.9,279.4]]){
    for(const margin of [4,6.35,10,15]){
      check({...base,pw,ph,margin},[-2,-1,0,1,2]);
    }
  }
});

test('Tight paper falls back to three sizes or no layout, never shrunk cuts',()=>{
  check({...base,margin:6.35},[-1,0,1]);
  check({...base,pw:210,ph:297,w:80,h:90},[-1,0,1]);
  assert.deepEqual(FitSheet.plan({...base,w:70,h:80}),[]);
  assert.deepEqual(FitSheet.plan({...base,w:5,h:5,pw:38}),[]);
});

test('A rim or border can exclude undersized cuts but never the nominal size',()=>{
  check({...base,w:12,h:12,minSide:11},[-1,0,1,2]);
  check({...base,w:12,h:12,minSide:12},[0,1,2]);
  check({...base,w:2,h:2},[0,1,2]);
  assert.deepEqual(FitSheet.plan({...base,minSide:34}),[]);
});

test('Invalid dimensions and steps cannot generate a test page',()=>{
  for(const change of [{step:0},{step:-.1},{pw:NaN},{ph:Infinity},{margin:-1},
    {margin:100},{minSide:0},{w:0},{h:-1},{step:'1'}]){
    assert.deepEqual(FitSheet.plan({...base,...change}),[]);
  }
});

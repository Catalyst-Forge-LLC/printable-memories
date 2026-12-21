// Run with node --test src/layout.test.cjs
const test = require('node:test');
const assert = require('node:assert/strict');
let plan;
test.before(async () => {
  await import('./layout.js');
  plan = globalThis.planSheets;
});
const defaults = {pw:101.6, ph:152.4, w:33, h:40, margin:4, shape:'oval', count:9};
const eps=1e-6;

// Verify actual shortest distances independently via Lagrange multipliers.
// dx,dy is the point whose distance to the shape centered at 0,0 we want.
function distance(dx,dy,a,b,rect) {
  if (rect) return Math.hypot(Math.max(0,dx-a), Math.max(0,dy-b));
  if (Math.hypot(dx/a,dy/b)<=1) return 0;
  let low=0, high=a*dx+b*dy;
  for (let i=0;i<45;i++) {
    const t=(low+high)/2;
    if ((a*dx/(a*a+t))**2+(b*dy/(b*b+t))**2>1) low=t;
    else high=t;
  }
  return Math.hypot(dx*high/(a*a+high),dy*high/(b*b+high));
}

function check(options) {
  const pages=plan(options);
  const {pw,ph,w,h,shape,margin,count}=options;
  if (pw+eps<w+2*margin || ph+eps<h+2*margin || count===0) {
    assert.deepEqual(pages,[]);
    return pages;
  }
  const rect=shape==='rect';
  assert.equal(pages.flatMap(page=>page.slots).length,count);
  for (const {slots,bar} of pages) {
    assert.ok(slots.length>0);
    if (bar) {
      assert.ok(Math.min(bar.x,pw-bar.x)>=margin+14-eps);
      assert.ok(Math.min(bar.y,ph-bar.y)>=margin+4-eps);
    }
    for (const [i,{x,y}] of slots.entries()) {
      assert.ok(Math.min(x,pw-x)>=margin+w/2-eps);
      assert.ok(Math.min(y,ph-y)>=margin+h/2-eps);
      if (bar) {
        const dx=Math.max(0,Math.abs(bar.x-x)-14), dy=Math.max(0,Math.abs(bar.y-y)-4);
        assert.ok(distance(dx,dy,w/2,h/2,rect)>=0.8-eps);
      }
      for (let j=0;j<i;j++) {
        const dx=Math.abs(x-slots[j].x), dy=Math.abs(y-slots[j].y);
        if (dx>=w+1.5 || dy>=h+1.5) continue;
        assert.ok(distance(dx,dy,w,h,rect)>=1.5-eps);
      }
    }
  }
  return pages;
}

test('Nine ornaments on a single 4 x 6 sheet',()=>{
  const pages=check(defaults);
  assert.equal(pages.length,1);
  const [{slots,bar}]=pages;
  assert.ok(Math.abs(bar.x-50.8)<eps && bar.y<15);
  const expected=[[20.7,24.2],[80.9,24.2],[50.8,45],[20.7,65.8],[80.9,65.8],
    [50.8,86.6],[20.7,107.4],[80.9,107.4],[50.8,128.2]];
  assert.deepEqual(slots.map(({x,y})=>[+x.toFixed(4),+y.toFixed(4)]),expected);
});

test('Wallet cutouts keep their exact size on 4 × 6 paper with 4 mm margins',()=>{
  for (const [width,height,portrait,landscape] of [[1.75,2.5,4,3],[2,3,1,2],[2.5,3.5,1,2]]) {
    const wallet={...defaults,shape:'rect',w:width*25.4,h:height*25.4};
    for (const [pw,ph,capacity] of [[101.6,152.4,portrait],[152.4,101.6,landscape]]) {
      assert.equal(check({...wallet,pw,ph,count:capacity}).length,1);
      assert.equal(check({...wallet,pw,ph,count:capacity+1}).length,2);
    }
  }
});

test('Last sheets recenter portraits and retain scale',()=>{
  const pages=check({...defaults,count:19});
  assert.deepEqual(pages.map(p=>p.slots.length),[9,9,1]);
  assert.deepEqual(pages[2].slots,[{x:50.8,y:76.2}]);
  assert.notEqual(pages[0].slots,pages[1].slots);
  assert.ok(pages.every(p=>p.bar));
  assert.deepEqual(check({...defaults,shape:'rect'}).map(p=>p.slots.length),[6,3]);
});

test('Rebalance across wide-margin paper to preserve both scale bars',()=>{
  const pages=check({...defaults,margin:12.7});
  assert.deepEqual(pages.map(p=>p.slots.length),[5,4]);
  assert.ok(pages.every(p=>p.bar));
});

test('Exact fit and no fit',()=>{
  const one={...defaults,w:93.6,h:144.4,count:1};
  assert.equal(check(one)[0].bar,null);
  for (const patch of [{count:0},{count:-1},{margin:-1},{w:0},{h:-1},{ph:NaN},
      {pw:Infinity},{count:1.1},{w:93.601},{h:144.401}]) {
    assert.deepEqual(plan({...one,...patch}),[]);
  }
});

test('Paper sizes, shape ratios, counts and margins',()=>{
  let seed=146;
  const random=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296);
  const papers=[[101.6,152.4],[127,177.8],[210,297],[215.9,279.4],[100,150]];
  for (let i=0;i<1200;i++) {
    let [pw,ph]=papers[i%papers.length];
    if (i%2===0) [pw,ph]=[ph,pw];
    const w=3+random()*Math.min(pw,120);
    const shape=['circle','oval','rect'][i%3];
    const h=shape==='circle' ? w : 3+random()*Math.min(ph,120);
    const options={pw,ph,w,h,shape,count:1+Math.floor(random()*45),margin:random()*22};
    try { check(options); }
    catch(e) { e.message+=' '+JSON.stringify(options); throw e; }
  }
});

function checkPrints(options,orientations) {
  const {pw,ph,margin,w,h}=options;
  const items=orientations.map(orientation=>({orientation}));
  const pages=globalThis.planPrints({...options,items,count:items.length});
  let index=0;
  for (const {slots,bar} of pages) {
    assert.ok(slots.length);
    if (bar) {
      assert.ok(Math.min(bar.x,pw-bar.x)>=margin+14-eps);
      assert.ok(Math.min(bar.y,ph-bar.y)>=margin+4-eps);
    }
    for (const [i,slot] of slots.entries()) {
      const direction=orientations[index++];
      const swap=direction==='portrait' ? w>h : direction==='landscape' && w<h;
      assert.deepEqual(slot.turned?[slot.h,slot.w]:[slot.w,slot.h],swap?[h,w]:[w,h]);
      assert.ok(Math.min(slot.x,pw-slot.x)>=margin+slot.w/2-eps);
      assert.ok(Math.min(slot.y,ph-slot.y)>=margin+slot.h/2-eps);
      if (bar) {
        const x=Math.abs(slot.x-bar.x),y=Math.abs(slot.y-bar.y);
        assert.ok(distance(x,y,slot.w/2+14,slot.h/2+4,true)>=0.8-eps);
      }
      for (const other of slots.slice(0,i)) {
        const dx=Math.abs(slot.x-other.x),dy=Math.abs(slot.y-other.y);
        assert.ok(distance(dx,dy,(slot.w+other.w)/2,(slot.h+other.h)/2,true)>=1.5-eps);
      }
    }
  }
  assert.equal(index,items.length);
  return pages;
}

test('Mixed 2 × 3 wallets fit upright together on either 4 × 6 paper orientation',()=>{
  for (const [pw,ph] of [[101.6,152.4],[152.4,101.6]]) {
    const wallet={...defaults,pw,ph,w:50.8,h:76.2,shape:'rect'};
    for (const looks of [[null,'landscape'],['landscape','portrait']]) {
      const pages=checkPrints(wallet,looks);
      assert.equal(pages.length,1);
      assert.ok(pages[0].bar);
      assert.ok(pages[0].slots.every(slot=>!slot.turned));
    }
  }
});

test('A 2.5 × 3.5 wallet can turn as a unit to save paper without shrinking',()=>{
  for (const [pw,ph] of [[101.6,152.4],[152.4,101.6]]) {
    const wallet={...defaults,pw,ph,w:63.5,h:88.9,shape:'rect'};
    const pages=checkPrints(wallet,['landscape','portrait']);
    assert.equal(pages.length,1);
    assert.equal(pages[0].slots.filter(slot=>slot.turned).length,1);
  }
});

test('Mixed paper packing preserves order, cutting gaps and calibration clearance',()=>{
  let seed=205;
  const random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  for(let i=0;i<350;i++){
    const [pw,ph]=[[101.6,152.4],[152.4,101.6],[210,297],[297,210]][i%4];
    const margin=random()*15, w=10+random()*(pw-margin*2-10), h=10+random()*(ph-margin*2-10);
    const options={pw,ph,margin,w,h,shape:'rect',count:2+Math.floor(random()*35)};
    const looks=Array.from({length:options.count},()=>[null,'landscape','portrait'][Math.floor(random()*3)]);
    const pages=checkPrints(options,looks);
    assert.ok(pages.length<=plan(options).length);
  }
});

test('Unchanged crops retain existing placement and original no-fit handling',()=>{
  const items=Array.from({length:9},()=>({}));
  const pages=globalThis.planPrints({...defaults,items});
  assert.deepEqual(pages,plan(defaults).map(({slots,bar})=>({
    slots:slots.map(slot=>({...slot,w:33,h:40,turned:false})),bar
  })));
  assert.deepEqual(globalThis.planPrints({...defaults,items,margin:60}),[]);
  assert.deepEqual(globalThis.planPrints({...defaults,items,count:1}),[]);
});
test('An automatically chosen orientation uses the same physical slots as a manual override',()=>{
  const layout={pw:152.4,ph:101.6,w:50.8,h:76.2,margin:4,shape:'rect'};
  const items=[{orientation:null,fit:'portrait'},{orientation:'auto',fit:'landscape'}];
  const auto=planPrints({...layout,items,orientationOf:item=>item.fit});
  const manual=planPrints({...layout,items:items.map(item=>({orientation:item.fit}))});
  assert.deepEqual(auto,manual);
});

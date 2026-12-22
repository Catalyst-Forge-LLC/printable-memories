const test=require('node:test');
const assert=require('node:assert/strict');
test.before(async()=>{
  await import('./presets.js');
  await import('./preferences.js');
});
function storage(){
  const data=new Map();
  return {data,getItem:key=>data.get(key),setItem:(key,value)=>data.set(key,value),removeItem:key=>data.delete(key)};
}
test('Only allowed setup choices survive reload. Reset leaves unrelated data alone',()=>{
  const store=storage(),open=()=>PrintPreferences.open(()=>store);
  store.setItem('unrelated','keep');
  const prefs=open();
  assert.deepEqual(prefs.current,{});
  prefs.save({size:{preset:'wallet2',landscape:true,faces:[{}]},unit:'mm',name:'private.jpg'});
  prefs.save({paper:'a4',autoOrient:false,look:'group',photos:['private.jpg'],edits:{a:2}});
  const expected={size:{preset:'wallet2',landscape:true},unit:'mm',paper:'a4',autoOrient:false,look:'group'};
  assert.deepEqual(open().current,expected);
  assert.deepEqual(JSON.parse([...store.data.values()][1]),expected);
  open().clear();
  assert.deepEqual(open().current,{});
  assert.deepEqual([...store.data],[['unrelated','keep']]);
});
test('Custom shapes keep unrounded physical measurements across unit changes',()=>{
  const store=storage(),prefs=PrintPreferences.open(()=>store);
  for(const shape of ['oval','circle','rect']){
    const size={preset:'custom',unit:'in',shape,ow:.875*25.4,oh:1.3125*25.4,rim:.03125*25.4};
    prefs.save({size:{...size,file:'private'},unit:'cm'});
    prefs.save({unit:'mm'});
    assert.deepEqual(PrintPreferences.open(()=>store).current,{size,unit:'mm'});
  }
});
test('Ignore unknown and invalid preferences without losing independently valid choices',()=>{
  const size={preset:'custom',shape:'rect',ow:80,oh:95,rim:1,unit:'mm'};
  for(const invalid of [{ow:0},{ow:NaN},{oh:501},{rim:41},{rim:-1},{unit:'constructor'},{shape:'heart'},{preset:'old'}]){
    const raw=JSON.stringify({size:{...size,...invalid},paper:'__proto__',look:'full',unit:'meters',autoOrient:'false'});
    assert.deepEqual(PrintPreferences.open(()=>({getItem:()=>raw})).current,{look:'full'});
  }
  const store=storage();
  store.getItem=()=>'{invalid';
  const prefs=PrintPreferences.open(()=>store);
  assert.deepEqual(prefs.current,{});
  prefs.save({unit:'in'});
  assert.equal(prefs.persistent,true);
});
test('Private or full storage leaves settings available in the tab',()=>{
  const blocked=()=>{throw Error('Storage unavailable')};
  for(const get of [blocked,()=>({getItem:()=>null,setItem:blocked,removeItem:blocked})]){
    const prefs=PrintPreferences.open(get);
    prefs.save({paper:'5',look:'wide'});
    assert.equal(prefs.persistent,false);
    assert.deepEqual(prefs.current,{paper:'5',look:'wide'});
    prefs.clear();
    assert.deepEqual(prefs.current,{});
  }
});
test('Preferred paper must fit the actual cut and margins in either orientation',()=>{
  const {paperFor}=PrintSizes;
  assert.equal(paperFor('wallet2',50.8,76.2,4,'a4').paper,'a4');
  assert.deepEqual(paperFor('custom',140,90,4,'4'),{paper:'4',landscape:true});
  assert.equal(paperFor('isoA4',210,297,4,'a4').paper,'a3');
  assert.equal(paperFor('ornament',33,40,4,'a4').paper,'a4');
  assert.equal(paperFor('ornament',33,40,4,'missing').paper,'4');
  assert.equal(paperFor('print4',101.6,152.4,4,'4').paper,'5');
});

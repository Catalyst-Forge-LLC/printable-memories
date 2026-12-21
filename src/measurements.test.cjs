const test=require('node:test');
const assert=require('node:assert/strict');
test.before(async()=>{await import('./measurements.js')});
test('Physical sizes allow decimal point, decimal comma and localized digits',()=>{
  for(const text of ['12.5','12,5',' 12,50 ','１２．５','١٢٫٥','۱۲٫۵']){
    assert.equal(Measurements.parse(text),12.5);
  }
  assert.equal(Measurements.parse(',75'),.75);
  assert.equal(Measurements.parse('0'),0);
});
test('Invalid or mixed separators never silently change the scale',()=>{
  for(const text of ['',' ','.',',','1.2,3','1,2,3','12mm','1e2','-1','1 2','1/2']){
    assert.ok(Number.isNaN(Measurements.parse(text)),text);
  }
});
test('A rounded conversion retains the original measurement until edited',()=>{
  assert.equal(Measurements.read('1,22047',31,25.4,1.22047),31);
  assert.equal(Measurements.read('1,5',31,25.4,1.22047),1.5*25.4);
});

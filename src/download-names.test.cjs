const test=require('node:test');
const assert=require('node:assert/strict');
test.before(async()=>{
  globalThis.crypto??=require('node:crypto').webcrypto;
  await import('./download-names.js');
});

test('Rapid saves have distinct names even in the same local second',t=>{
  const RealDate=Date;
  t.after(()=>{globalThis.Date=RealDate});
  globalThis.Date=class extends RealDate { constructor(){super(2026,0,3,4,5,6)} };
  const names=new Set();
  for(const ext of ['pdf','jpg','html','zip']){
    for(let i=0;i<20;i++){
      const name=DownloadNames.make('Printable-Memories',ext);
      assert.match(name,/^Printable-Memories-20260103-040506-[a-f0-9]{6}\./);
      assert.ok(name.endsWith('.'+ext));
      names.add(name);
    }
  }
  assert.equal(names.size,80);
});

test('Reopening a ZIP removes just the added suffix and browser copy number',()=>{
  const {make,projectBase}=DownloadNames;
  for(const base of ['Taylor family','My summer (1)','Garden-20261220','Café-20261220-194512-ab12cd']){
    const file=make(base,'zip');
    assert.equal(projectBase(file),base);
    assert.equal(projectBase(file.replace('.zip',' (1).ZIP')),base);
    assert.equal(projectBase(make(projectBase(file),'zip')),base);
  }
  assert.equal(projectBase('Winter (1).zip'),'Winter (1)');
  assert.equal(projectBase('Draft.zip.zip'),'Draft.zip');
  assert.equal(projectBase('Spring-20261220-194512.zip'),'Spring-20261220-194512');
  assert.equal(projectBase('Spring-20261220-257512-ab12cd.zip'),'Spring-20261220-257512-ab12cd');
  assert.equal(projectBase('Spring-20261220-194512-ab12cd.pdf'),'Spring-20261220-194512-ab12cd.pdf');
});

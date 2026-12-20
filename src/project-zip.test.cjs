const test = require('node:test');
const assert = require('node:assert/strict');
const ready = import('./project-zip.js').then(()=>globalThis.ProjectZip);
const MiB = 1024*1024;
const json = 'project.json';
const photo = i=>'photos/'+i+'.png';
const blob = s=>new Blob([s]);
const sample = ()=>new Map([[photo(1),blob('123456789')],[json,blob('{}')]]);

test('canonical order, standard CRC32, and typed Blob entries',async ()=>{
  const zip = await ready;
  const file = await zip.write(sample());
  assert.equal(file.type,'application/zip');
  const v = new DataView(await file.arrayBuffer());
  assert.equal(v.getUint32(0,true),0x04034b50);
  assert.equal(v.getUint32(30+json.length+2+14,true),0xcbf43926);
  const entries = await zip.read(file);
  assert.deepEqual([...entries.keys()],[json,photo(1)]);
  assert.equal(entries.get(json).type,'application/json');
  assert.equal(entries.get(photo(1)).type,'image/png');
  assert.equal(await entries.get(photo(1)).text(),'123456789');
  assert.equal(await entries.get(json).text(),'{}');
});

test('100 photos, a full manifest, and a photo crossing CRC chunk boundaries',async ()=>{
  const zip = await ready;
  const entries = new Map([[json,blob(' '.repeat(MiB))]]);
  for (let i=1;i<=100;i++) entries.set(photo(i),blob(String(i)));
  entries.set(photo(50),new Blob([new Uint8Array(MiB), 'tail']));
  const archive = await zip.write(entries);
  const restored = await zip.read(archive);
  assert.equal(restored.size,101);
  assert.equal(await restored.get(photo(50)).slice(MiB).text(),'tail');
  assert.equal(await restored.get(photo(100)).text(),'100');
  const altered = new Blob([archive.slice(0,2*MiB),blob('x'),archive.slice(2*MiB+1)]);
  await assert.rejects(zip.read(altered));
});

test('rejects bad names, unsupported entry types and limits before checksumming',async ()=>{
  const zip = await ready;
  for (const name of ['../private.png','photos/0.png','photos/02.png',photo(2),'photos/a.jpg']) {
    await assert.rejects(zip.write(new Map([[json,blob('{}')],[name,blob('x')]])),
      e=>!!e.message && !e.message.includes(name));
  }
  await assert.rejects(zip.write(sample().set(json,'{}')));
  await assert.rejects(zip.write(new Map([[json,blob('{}')]])),RangeError);
  await assert.rejects(zip.write(sample().set(json,new Blob())),RangeError);
  const block = blob(new Uint8Array(MiB));
  const large = new Blob(Array(64).fill(block));
  await assert.rejects(zip.write(sample().set(json,new Blob([block,'x']))),RangeError);
  await assert.rejects(zip.write(sample().set(photo(1),new Blob([large,'x']))),RangeError);
  const entries=sample();
  for (let i=1;i<=8;i++) entries.set(photo(i),large);
  await assert.rejects(zip.write(entries),RangeError);
  await assert.rejects(zip.read(new Blob([...entries.values()])),RangeError);
  for (let i=1;i<=101;i++) entries.set(photo(i),blob('x'));
  await assert.rejects(zip.write(entries),RangeError);
});

test('rejects changed payloads, records, duplicated names, truncation and trailing bytes',async ()=>{
  const zip=await ready;
  const file=await zip.write(sample().set(photo(2),blob('x')));
  const data=new Uint8Array(await file.arrayBuffer());
  // One bit flipped in each byte in turn, including local and central flags.
  for (let i=0;i<data.length;i++) {
    data[i]^=1;
    await assert.rejects(zip.read(blob(data)));
    data[i]^=1;
  }
  const duplicate=Buffer.from(data).toString('latin1').replaceAll(photo(2),photo(1));
  await assert.rejects(zip.read(blob(Buffer.from(duplicate,'latin1'))));
  await assert.rejects(zip.read(file.slice(0,-1)));
  await assert.rejects(zip.read(new Blob([file,'x'])));
});

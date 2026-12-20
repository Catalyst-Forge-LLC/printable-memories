// Printable Memories v1. A narrow, deterministic subset of stored ZIP32.
// Only accept the records we emit, in canonical order, with no paths to resolve.
;(() => {
  'use strict';
  const MiB = 1024 * 1024;
  const table = Uint32Array.from({length:256}, (_, n) => {
    for (let bit=0; bit<8; bit++) n = (n >>> 1) ^ ((n & 1) ? 0xedb88320 : 0);
    return n;
  });

  async function crc32(blob) {
    let sum = -1;
    for (let p=0; p<blob.size; p+=MiB) {
      const bytes = new Uint8Array(await blob.slice(p, p+MiB).arrayBuffer());
      for (let i=0; i<bytes.length; i++) sum = table[(sum ^ bytes[i]) & 255] ^ (sum >>> 8);
    }
    return (~sum) >>> 0;
  }

  function check(ok) {
    if (!ok) throw new Error('Invalid, damaged or unsupported project archive.');
  }
  function bound(n, max, min=1) {
    if (n < min || n > max) throw new RangeError('Project size or photo count is outside the supported range.');
  }
  function files(count) {
    bound(count, 101, 2);
    return Array.from({length:count}, (_, i) => ({
      name: i ? 'photos/'+i+'.png' : 'project.json',
      type: i ? 'image/png' : 'application/json',
      max: i ? 64*MiB : MiB
    }));
  }

  function header({name, size, crc, offset}, central) {
    const start = central ? 46 : 30;
    const bytes = new Uint8Array(start + name.length);
    const v = new DataView(bytes.buffer);
    const k = central ? 2 : 0;
    v.setUint32(0, central ? 0x02014b50 : 0x04034b50, true);
    if (central) {
      v.setUint16(4, 20, true);
      v.setUint32(42, offset, true);
    }
    v.setUint16(k+4, 20, true);
    v.setUint16(k+12, 33, true); // 1980-01-01, no personal timestamps.
    v.setUint32(k+14, crc, true);
    v.setUint32(k+18, size, true);
    v.setUint32(k+22, size, true);
    v.setUint16(k+26, name.length, true);
    bytes.set(new TextEncoder().encode(name), start);
    return bytes;
  }

  function footer(count, offset, length) {
    const end = new DataView(new ArrayBuffer(22));
    end.setUint32(0, 0x06054b50, true);
    end.setUint16(8, count, true);
    end.setUint16(10, count, true);
    end.setUint32(12, length, true);
    end.setUint32(16, offset, true);
    return new Uint8Array(end.buffer);
  }

  async function write(entries) {
    check(entries instanceof Map);
    const list = files(entries.size);
    let offset=0, length=0;
    for (const f of list) {
      f.blob = entries.get(f.name);
      check(f.blob instanceof Blob);
      f.size = f.blob.size;
      bound(f.size, f.max);
      f.offset = offset;
      offset += 30 + f.name.length + f.size;
      length += 46 + f.name.length;
    }
    bound(offset+length+22, 512*MiB);
    const parts = [];
    for (const f of list) {
      f.crc = await crc32(f.blob);
      parts.push(header(f,false), f.blob);
    }
    return new Blob([...parts, ...list.map(f=>header(f,true)), footer(list.length,offset,length)],
      {type:'application/zip'});
  }

  async function read(blob) {
    check(blob instanceof Blob);
    bound(blob.size, 512*MiB, 22);
    const bytes = async (p,len) => new Uint8Array(await blob.slice(p,p+len).arrayBuffer());
    const matches = (actual,expected,p=0) => check(expected.every((v,i)=>actual[p+i]===v));
    const end = await bytes(blob.size-22,22);
    const list = files(new DataView(end.buffer).getUint16(10,true));
    const length = list.reduce((n,f)=>n+46+f.name.length,0);
    const start = blob.size-22-length;
    check(start>0);
    matches(end,footer(list.length,start,length));
    const directory = await bytes(start,length);
    const v = new DataView(directory.buffer);
    let p=0, offset=0;
    // Compare every field and filename byte before processing any photo data.
    for (const f of list) {
      f.offset = offset;
      f.crc = v.getUint32(p+16,true);
      f.size = v.getUint32(p+20,true);
      bound(f.size,f.max);
      matches(directory,header(f,true),p);
      p += 46+f.name.length;
      const local = header(f,false);
      offset += local.length+f.size;
      check(offset<=start);
      matches(await bytes(f.offset,local.length),local);
      f.blob = blob.slice(offset-f.size,offset,f.type);
    }
    check(offset===start);
    for (const f of list) check(await crc32(f.blob)===f.crc);
    return new Map(list.map(f=>[f.name,f.blob]));
  }

  globalThis.ProjectZip = Object.freeze({write,read});
})();

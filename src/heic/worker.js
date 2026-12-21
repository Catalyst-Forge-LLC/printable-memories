// The app embeds this script as inert text. Only a failed native HEIC import
// starts a worker, and each worker processes a single, local File.
'use strict';
self.onmessage=async({data:file})=>{
  try{
    const packed=atob('@@WASM@@');
    const bytes=Uint8Array.from(packed,c=>c.charCodeAt(0));
    const stream=new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
    const wasm=await new Response(stream).arrayBuffer();
    const {instance}=await WebAssembly.instantiate(wasm);
    const decoder=instance.exports;
    const input=decoder.input(file.size);
    new Uint8Array(decoder.memory.buffer,input,file.size).set(new Uint8Array(await file.arrayBuffer()));
    const start=decoder.decode();
    if(!start)throw Error('Unsupported still');
    const width=decoder.width(),height=decoder.height();
    if(!width||!height||width>4096||height>4096)throw Error('Invalid dimensions');
    const pixels=new Uint8ClampedArray(decoder.memory.buffer,start,width*height*4).slice();
    self.postMessage({width,height,pixels},[pixels.buffer]);
  }catch{
    self.postMessage(null);
  }
};

globalThis.PhotoInput=(()=>{
  'use strict';
  const heic=file=>/\.hei[cf]$/i.test(file.name)||/^image\/hei[cf]$/i.test(file.type);
  const supported=file=>heic(file)||/\.(jpe?g|png|webp|avif|bmp)$/i.test(file.name)||
    /^image\/(jpeg|png|webp|avif|bmp)$/i.test(file.type);

  async function decodeStill(file,stop){
    if(!file.size||file.size>64*1024*1024)throw Error('HEIC file size');
    const script=document.getElementById('heicWorker').textContent;
    const url=URL.createObjectURL(new Blob([script],{type:'text/javascript'}));
    let worker,timeout,cancel;
    try{
      worker=new Worker(url);
      return await new Promise((resolve,reject)=>{
        const fail=()=>reject(Error('Could not read HEIC'));
        cancel=()=>reject(new DOMException('Stopped','AbortError'));
        stop.addEventListener('click',cancel);
        timeout=setTimeout(fail,60000);
        worker.onerror=worker.onmessageerror=fail;
        worker.onmessage=({data})=>data?resolve(data):fail();
        worker.postMessage(file);
      });
    }finally{
      clearTimeout(timeout);
      if(cancel)stop.removeEventListener('click',cancel);
      worker?.terminate();
      URL.revokeObjectURL(url);
    }
  }
  return {heic,supported,decodeStill};
})();

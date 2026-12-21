// The caller supplies a safe base name. Nothing is persisted between visits.
globalThis.DownloadNames = (() => {
  'use strict';
  const two=n=>String(n).padStart(2,'0');
  let lastStamp='',suffix=0;

  function make(base,ext){
    const now=new Date();
    const day=String(now.getFullYear())+two(now.getMonth()+1)+two(now.getDate());
    const stamp=day+'-'+two(now.getHours())+two(now.getMinutes())+two(now.getSeconds());
    // Start at a random point across tabs and advance for rapid repeat saves.
    const next=stamp===lastStamp?suffix+1:crypto.getRandomValues(new Uint32Array(1))[0];
    suffix=next & 0xffffff;
    lastStamp=stamp;
    return base+'-'+stamp+'-'+suffix.toString(16).padStart(6,'0')+'.'+ext;
  }

  function projectBase(filename){
    if(!/\.zip$/i.test(filename))return filename;
    // A browser may have added a copy number before the extension.
    return filename.slice(0,-4).replace(/-\d{4}(?:0[1-9]|1[0-2])(?:0[1-9]|[12]\d|3[01])-(?:[01]\d|2[0-3])[0-5]\d[0-5]\d-[a-f0-9]{6}(?: ?\(\d+\))?$/,'');
  }

  return {make,projectBase};
})();

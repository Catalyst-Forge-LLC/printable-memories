// Physical measurements only. Accept either decimal mark on any keyboard,
// without interpreting punctuation as a thousands separator.
globalThis.Measurements=(()=>{
  'use strict';
  function parse(value){
    const s=value.trim().normalize('NFKC')
      .replace(/[٠-٩]/g,c=>String(c.charCodeAt(0)-0x660))
      .replace(/[۰-۹]/g,c=>String(c.charCodeAt(0)-0x6f0))
      .replace(/[,٫]/g,'.');
    return /^(?:\d+\.?\d*|\.\d+)$/.test(s)?Number(s):NaN;
  }
  function read(input,previous,factor,rounded){
    const n=parse(input);
    // Keep the exact size when a control only displays a rounded conversion.
    return n===rounded?previous:n*factor;
  }
  return {parse,read};
})();

// Portable distribution. Node 18+ with built-in modules only.
const fs=require('node:fs'), path=require('node:path')
process.chdir(__dirname)
const read=f=>fs.readFileSync(f,'utf8')
const data=(f,type)=>'data:'+type+';base64,'+fs.readFileSync(f).toString('base64')
const esc=s=>s.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')
const icons=require('./vendor/icons.json')
const notice=[read('face/NOTICE.txt'),...fs.readdirSync('vendor').filter(x=>x.endsWith('.txt')).map(n=>n+'\n'+read('vendor/'+n))].join('\n\n')
const dict={
  HEIC:read('heic/worker.js').replace('@@WASM@@',require('node:zlib').gzipSync(fs.readFileSync('heic/decoder.wasm'),{level:9}).toString('base64')),
  CSS:read('style.css').replace(/@@(INTER|ITALIC|NEWS)@@/g,(_,n)=>data('vendor/'+(n==='NEWS'?'newsreader':n.toLowerCase())+'.woff2','font/woff2'))+'\n'+read('guide.css'),
  PROJECT:['tone.js','project-zip.js','project.js'].map(read).join('\n'),
  SAMPLE:data('vendor/meadow.jpg','image/jpeg'),GROUP:data('vendor/group.jpg','image/jpeg'),SOLO:data('vendor/solo.jpg','image/jpeg'),
  ICON:data('mark.svg','image/svg+xml'),LICENSES:esc(notice),FORGE:data('vendor/forge.svg','image/svg+xml'),
  LIB:read('vendor/pdf.js'),DETECT:read('face/detector.js'),LAYOUT:read('layout.js'),EXPORT:read('export.js'),
  APP:['presets.js','preferences.js','measurements.js','framing.js','test-sheet.js','download-names.js','photo-input.js','app.js'].map(read).join('\n')
}
const source=read('template.html').replace('@@GUIDE@@',()=>read('guide.html')).replace(/{{(\w+)}}/g,(_,name)=>{
 const parts=icons[name].map(([tag,attrs])=>'<'+tag+' '+Object.entries(attrs).map(([k,v])=>k+'="'+v+'"').join(' ')+'/>').join('')
 return '<svg class="ico" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+parts+'</svg>'
}).replace(/@@(\w+)@@/g,(_,id)=>dict[id].replace(/<\/script/gi,'<\\/script'))
const dest=path.resolve(process.argv[2]||'index.html')
fs.mkdirSync(path.dirname(dest),{recursive:true})
fs.writeFileSync(dest,source)
if(process.argv[2]) fs.copyFileSync('_headers',path.join(path.dirname(dest),'_headers'))
console.log(dest,source.length)

(() => {
'use strict';
const $=id=>document.getElementById(id), on=(id,fn)=>$(id).addEventListener('click',fn);
const clamp=(n,a,b)=>Math.max(a,Math.min(b,n)), wait=()=>new Promise(resolve=>setTimeout(resolve,20));
const rad=angle=>angle*Math.PI/180, norm=a=>((a+540)%360)-180;
const unitSize={mm:1,cm:10,in:25.4}, papers={'4':[101.6,152.4],'5':[127,177.8],'10':[100,150],'8':[203.2,254],us:[215.9,279.4],a4:[210,297],a5:[148,210]};
let unit='mm',shape='oval',ow=31,oh=38,rim=1,portraits=[],pos=0,pageIndex=0,inFrame=false,busy=false,abort=false;
let sheetOpts=null,restore=null,timer,viewScale=1;
const selected=()=>portraits[pos],fmt=n=>Number((n/unitSize[unit]).toFixed(unit==='in'?5:3));
const dimensions=()=>({w:ow+2*rim,h:(shape==='circle'?ow:oh)+2*rim,shape});
const label=(w,h)=>fmt(w)+' × '+fmt(h)+' '+unit;
const updateText=(id,txt)=>{$(id).textContent=txt};
const pressed=(el,value)=>el.setAttribute('aria-pressed',String(value));
$('cameo').src=$('example').src;
$('offline').hidden=!/^https?:$/.test(location.protocol);
$('help').setAttribute('aria-label','How it works');
$('again').setAttribute('aria-label','Start over');
$('dialog').setAttribute('aria-labelledby','dlgTitle');
function dismiss(){clearTimeout(timer);restore=null;$('toast').hidden=true}
function notice(text,fn){
  dismiss(); updateText('message',text);restore=fn;$('undo').hidden=!fn;
  $('toast').hidden=false;timer=setTimeout(dismiss,fn?11000:6200);
}
on('undo',()=>{const fn=restore;dismiss();fn?.()});
on('dismiss',dismiss);
function dialog(title,content,action,fn){
  updateText('dlgTitle',title);
  if(content instanceof HTMLTemplateElement)$('body').replaceChildren(content.content.cloneNode(true));
  else updateText('body',content);
  $('cancel').hidden=!fn;updateText('ok',action||'Got it');
  $('ok').onclick=()=>{$('dialog').close();fn?.()};
  $('dialog').showModal();$('dialog').scrollTop=0;
}
on('help',()=>dialog('How it works',$('guide')));
on('privacy',()=>dialog('Privacy & credits',$('credits')));
on('cuthelp',()=>dialog('Measuring the frame',$('guide').content.querySelectorAll('p')[1].innerText||$('guide').content.querySelectorAll('p')[1].textContent));
on('cancel',()=>$('dialog').close());on('close',()=>$('dialog').close());
function progress(msg,canStop=false){
  busy=true;$('status').textContent=msg;$('stop').hidden=!canStop;$('loading').hidden=false;
  for(const el of document.querySelectorAll('main,header,footer'))el.inert=true;
}
function ready(){
  busy=false;$('loading').hidden=true;
  for(const el of document.querySelectorAll('main,header,footer')) el.inert=false;
}
on('stop',()=>{abort=true;progress('Finishing this photo…')});

// Source coordinates are always pixels. Scale is millimetres per source pixel.
// Compute the exact bounding radii of the rotated cut shape in source axes.
function footprint(a){
  const {w,h}=dimensions(),c=Math.abs(Math.cos(rad(a))),s=Math.abs(Math.sin(rad(a)));
  return shape==='rect'?[w*c+h*s,w*s+h*c]:[Math.hypot(w*c,h*s),Math.hypot(w*s,h*c)];
}
function minimum(p){
  const [x,y]=footprint(p.a);
  return Math.max(x/p.source.width,y/p.source.height)*1.001;
}
function constrain(p){
  const [w,h]=footprint(p.a),min=minimum(p);
  p.s=clamp(p.s,min,Math.max(90,10000/Math.min(p.source.width,p.source.height))*min);
  const dx=w/(2*p.s),dy=h/(2*p.s);
  p.x=clamp(p.x,dx,p.source.width-dx);
  p.y=clamp(p.y,dy,p.source.height-dy);
}
function initial(p){
  const f=p.face;
  p.a=f?-Math.round(f.roll*2)/2:0;
  p.x=f?.cropX??p.source.width/2;
  p.y=f?.cropY??p.source.height/2;
  p.s=f?Math.min(shape==='circle'?ow:oh,ow*38/31)/f.cropHeight:minimum(p);
  p.custom=false;constrain(p);
}
function draw(ctx,p){
  ctx.save();
  ctx.rotate(rad(p.a));ctx.scale(p.s,p.s);
  ctx.drawImage(p.source,-p.x,-p.y);ctx.restore();
}
function clipPath(ctx,w,h){
  if(shape==='rect')ctx.rect(-w/2,-h/2,w,h);
  else{ctx.moveTo(w/2,0);ctx.ellipse(0,0,w/2,h/2,0,0,Math.PI*2)}
  ctx.closePath();
}
function renderPortrait(canvas,p,editor=false){
  const {w,h}=dimensions(),innerH=shape==='circle'?ow:oh;
  const size=canvas.getBoundingClientRect();
  if(!size.width||!size.height)return;
  const ratio=editor?Math.min(devicePixelRatio||1,3):2;
  const cw=Math.round(size.width*ratio),ch=Math.round(size.height*ratio);
  if(canvas.width!==cw||canvas.height!==ch){canvas.width=cw;canvas.height=ch}
  const ctx=canvas.getContext('2d');ctx.clearRect(0,0,cw,ch);ctx.save();
  const sc=Math.min((cw-(editor?30*ratio:2))/w,(ch-(editor?30*ratio:2))/h);
  if(editor)viewScale=sc/ratio;
  ctx.translate(cw/2,ch/2);ctx.scale(sc,sc);
  const visible=editor&&inFrame;
  const vW=visible?ow:w,vH=visible?innerH:h;
  ctx.beginPath();clipPath(ctx,vW,vH);
  if(editor){
    ctx.fillStyle='#fff';ctx.shadowColor='rgba(35,52,27,.20)';ctx.shadowBlur=13*ratio;ctx.shadowOffsetY=5*ratio;ctx.fill();ctx.shadowColor='transparent';
    ctx.lineWidth=(visible?9:4)*ratio/sc;ctx.strokeStyle=visible?'#c09a55':'#fff';ctx.stroke();
  }
  ctx.clip();ctx.imageSmoothingEnabled=true;ctx.imageSmoothingQuality=editor?'high':'medium';draw(ctx,p);
  if(editor&&!visible&&rim>0){
    ctx.beginPath();clipPath(ctx,w,h);clipPath(ctx,ow,innerH);
    ctx.fillStyle='rgba(10,29,22,.50)';ctx.fill('evenodd');
    ctx.beginPath();clipPath(ctx,ow,innerH);ctx.lineWidth=1.3*ratio/sc;
    ctx.strokeStyle='#fff';ctx.setLineDash([5*ratio/sc,4*ratio/sc]);ctx.stroke();
  }
  ctx.restore();
}
function updateFrame(){
  const p=selected();if(!p||$('editor').hidden)return;
  renderPortrait($('portrait'),p,true);
  const level=p.s/minimum(p),range=Math.max(90,10000/Math.min(p.source.width,p.source.height));
  $('zoom').value=1000*Math.log(level)/Math.log(range);
  $('angle').value=p.a;updateText('angleText',p.a+'°');updateText('zoomText',Math.round(level*100)+'%');
  const current=$('thumbs').children[pos];
  if(current)renderPortrait(current.querySelector('canvas'),p);
}
function controls(){
  const {w,h}=dimensions();
  $('unit').value=unit;
  $('hl').hidden=shape==='circle';
  const suffix=' ('+unit+')';
  updateText('wl',(shape==='circle'?'Diameter':'Opening width')+suffix);
  updateText('heightLabel','Opening height'+suffix);
  updateText('rimLabel','Extra per edge'+suffix);
  for(const button of $('shapes').children)pressed(button,button.dataset.shape===shape);
  for(const [key,n] of [['ow',ow],['oh',oh],['rim',rim]]){
    $(key).value=fmt(n);$(key).min=fmt(key==='rim'?0:2);$(key).max=fmt(key==='rim'?40:500);
  }
  updateText('cut',label(w,h));updateText('cut2',label(w,h));
}
function thumbnails(){
  $('thumbs').replaceChildren();
  portraits.forEach((p,i)=>{
    const b=document.createElement('button');b.className='thumb';b.setAttribute('aria-label','Portrait '+(i+1)+' · '+p.name);
    b.title='Portrait '+(i+1)+' · '+p.name;b.onclick=()=>select(i);
    const c=document.createElement('canvas');b.append(c);
    if(p.qty>1){const q=document.createElement('small');q.textContent='×'+p.qty;b.append(q)}
    $('thumbs').append(b);renderPortrait(c,p);
  });
}
function select(index,scroll=true){
  if(!portraits.length)return;
  pos=clamp(index,0,portraits.length-1);
  const p=selected();
  updateText('position',(p.demo?'Sample  ·  ':'')+'Photo '+(pos+1)+' of '+portraits.length);
  updateText('collection',portraits.length+' portrait'+(portraits.length===1?'':'s'));
  updateText('qty',p.qty);$('less').disabled=p.qty<=1;$('more').disabled=p.qty>=99;
  Array.from($('thumbs').children).forEach((item,i)=>item.setAttribute('aria-current',String(i===pos)));
  if(scroll){
    const b=$('thumbs').children[pos],r=$('thumbs'),left=b.getBoundingClientRect().left-r.getBoundingClientRect().left;
    if(left<0||left+b.offsetWidth>r.clientWidth)r.scrollLeft+=left-r.clientWidth/2+b.offsetWidth/2;
  }
  updateFrame();
}
function setTab(print){
  $('rail').hidden=$('editor').hidden=print;
  $('printing').hidden=!print;pressed($('editTab'),!print);pressed($('printTab'),print);
  if(print){pageIndex=0;plan()}
  else{controls();thumbnails();select(pos)}
}
function showEditor(){
  const any=!!portraits.length;
  $('home').hidden=any;$('studio').hidden=$('again').hidden=!any;
  sheetOpts=null;
  if(any)setTab(false);
  else{$('thumbs').replaceChildren();$('portrait').width=0;$('sheet').width=0;pos=0}
}
function editSettings(){
  const old=dimensions(),oldSize=Math.min(old.w,old.h);
  for(const key of ['ow','oh','rim']){
    const val=$(key).valueAsNumber;
    if(!Number.isFinite(val)||val<Number($(key).min)||val>Number($(key).max)){
      notice('Enter a value between '+$(key).min+' and '+$(key).max+' '+unit+'.');controls();return;
    }
  }
  const parse=(key,prev)=>$(key).valueAsNumber===fmt(prev)?prev:$(key).valueAsNumber*unitSize[unit];
  ow=parse('ow',ow);oh=parse('oh',oh);rim=parse('rim',rim);
  refreshSize(oldSize);
}
function refreshSize(oldSize){
  const {w,h}=dimensions();
  for(const p of portraits){
    if(p.custom){p.s*=Math.min(w,h)/oldSize;constrain(p)}else initial(p);
  }
  controls();thumbnails();select(pos);
}
for(const id of ['oh','ow','rim']){
  $(id).onchange=editSettings;
  $(id).onkeydown=e=>{if(e.key==='Enter')$(id).blur()};
}
$('unit').onchange=()=>{unit=$('unit').value;controls()};
for(const b of $('shapes').children)b.onclick=()=>{
  if(b.dataset.shape===shape)return;
  const {w,h}=dimensions();shape=b.dataset.shape;refreshSize(Math.min(w,h));
};
function view(flag){
  inFrame=flag;pressed($('view'),flag);
  $('view').querySelector('span').textContent=flag?'Show cut edge':'View in frame';
  updateFrame();
}
on('view',()=>view(!inFrame));
function copyCount(delta){selected().qty=clamp(selected().qty+delta,1,99);thumbnails();select(pos)}
on('less',()=>copyCount(-1));on('more',()=>copyCount(1));
function extra(){
  const p={...selected(),face:null,qty:1};
  initial(p);portraits.splice(++pos,0,p);view(false);thumbnails();select(pos);
  notice('New crop added. Zoom in and drag to choose another subject.');
}
on('clone',extra);on('newcrop',extra);
on('remove',()=>{
  const at=pos,[removed]=portraits.splice(pos,1);pos=Math.max(0,Math.min(at,portraits.length-1));
  showEditor();notice('Portrait removed.',()=>{portraits.splice(at,0,removed);pos=at;showEditor()});
});
on('again',()=>dialog('Start over?','This clears the photos and frame settings from this tab. Your original photos and saved files stay on your device.','Start over',()=>{
  dismiss();portraits=[];sheetOpts=null;shape='oval';ow=31;oh=38;rim=1;unit='mm';view(false);
  for(const id of ['paper','margin','orientation'])$(id).selectedIndex=0;
  showEditor();scrollTo(0,0);
}));
on('reset',()=>{initial(selected());updateFrame()});
function change(fn){const p=selected();fn(p);p.custom=true;constrain(p);updateFrame()}
function turn(d){change(p=>p.a=norm(p.a+d))}
on('ccw',()=>turn(-90));on('cw',()=>turn(90));
$('angle').oninput=()=>change(p=>p.a=$('angle').valueAsNumber);
$('zoom').oninput=()=>change(p=>p.s=minimum(p)*Math.pow(Math.max(90,10000/Math.min(p.source.width,p.source.height)),$('zoom').valueAsNumber/1000));
const canvas=$('portrait'),pointers=new Map();
function adjust(dx,dy,zoom=1,cx=0,cy=0){
  change(p=>{
    const t=rad(p.a),c=Math.cos(t),s=Math.sin(t),from=p.s;
    p.s=clamp(p.s*zoom,minimum(p),minimum(p)*Math.max(90,10000/Math.min(p.source.width,p.source.height)));
    const vx=((cx-dx)/from-cx/p.s)/viewScale,vy=((cy-dy)/from-cy/p.s)/viewScale;
    p.x+=vx*c+vy*s;p.y+=vy*c-vx*s;
  });
}
function gesture(){
  const [a,b]=[...pointers.values()],r=canvas.getBoundingClientRect();
  return {x:(a.x+(b||a).x-r.left*2-r.width)/2,y:(a.y+(b||a).y-r.top*2-r.height)/2,d:b?Math.max(1,Math.hypot(b.x-a.x,b.y-a.y)):1};
}
canvas.onpointerdown=e=>{if(e.button!==0)return;canvas.setPointerCapture(e.pointerId);pointers.set(e.pointerId,{x:e.clientX,y:e.clientY})};
canvas.onpointermove=e=>{
  if(!pointers.has(e.pointerId))return;
  const prev=gesture();pointers.set(e.pointerId,{x:e.clientX,y:e.clientY});const now=gesture();
  adjust(now.x-prev.x,now.y-prev.y,now.d/prev.d,now.x,now.y);
};
canvas.onlostpointercapture=canvas.onpointercancel=canvas.onpointerup=e=>pointers.delete(e.pointerId);
canvas.addEventListener('wheel',e=>{
  e.preventDefault();const r=canvas.getBoundingClientRect();
  adjust(0,0,Math.exp(clamp(-e.deltaY*(e.deltaMode?28:1)*.0015,-.35,.35)),e.clientX-r.left-r.width/2,e.clientY-r.top-r.height/2);
},{passive:false});
canvas.onkeydown=e=>{
  const n=e.shiftKey?12:2,moves={ArrowLeft:[-n,0],ArrowRight:[n,0],ArrowUp:[0,-n],ArrowDown:[0,n],'+':[0,0,1.05],'=':[0,0,1.05],'-':[0,0,1/1.05]};
  if(Object.hasOwn(moves,e.key)){e.preventDefault();adjust(...moves[e.key])}
};
function switchTab(print){setTab(print);scrollTo(0,0)}
for(const b of ['printTab','preview'])on(b,()=>switchTab(true));
for(const b of ['editTab','back'])on(b,()=>switchTab(false));

async function decode(file,demo){
  let url;
  try{
    const img=demo?$('example'):new Image();
    if(!demo){url=URL.createObjectURL(file);img.src=url}
    await img.decode();
    const source=document.createElement('canvas');
    const factor=Math.min(1,4096/Math.max(img.naturalWidth,img.naturalHeight),Math.sqrt(12500000/(img.naturalWidth*img.naturalHeight)));
    source.width=Math.max(1,Math.round(img.naturalWidth*factor));source.height=Math.max(1,Math.round(img.naturalHeight*factor));
    const ctx=source.getContext('2d',{alpha:false});ctx.fillStyle='#fff';ctx.fillRect(0,0,source.width,source.height);
    ctx.imageSmoothingQuality='high';ctx.drawImage(img,0,0,source.width,source.height);return source;
  }finally{if(url)URL.revokeObjectURL(url)}
}
async function add(files,demo=false){
  if(busy||!files.length)return;
  dismiss();abort=false;
  const batch=[];let failed=0,manual=0,err=false;
  try{
    for(const [index,file] of files.entries()){
      if(abort)break;
      progress('Finding faces · '+(index+1)+' of '+files.length,files.length>1);
      await wait();
      try{
        if(!demo&&!/\.(jpe?g|png|webp|avif|bmp)$/i.test(file.name)&&!/^image\/(jpeg|png|webp|avif|bmp)$/.test(file.type))throw Error('Unsupported image');
        const source=await decode(file,demo);
        let faces=[];
        try{faces=await findPortraits(source)}catch(e){err=true;console.error(e)}
        if(!faces.length){manual++;faces=[null]}
        for(const face of faces){
          const p={source,face,qty:1,demo,name:demo?'Sample portrait':file.name};
          initial(p);batch.push(p);
        }
      }catch(e){failed++;console.warn('Unable to decode image',e.name)}
    }
    if(batch.length){
      if(portraits.length&&portraits.every(p=>p.demo)&&!demo)portraits=[];
      pos=portraits.length;portraits.push(...batch);inFrame=false;showEditor();view(false);scrollTo(0,0);
    }
    const messages=[];
    if(failed)messages.push(failed+' file'+(failed>1?'s':'')+' could not be opened. Try JPG, PNG or WebP.');
    if(manual)messages.push(err?'Face detection unavailable. Frame the photos manually.':manual+' photo'+(manual!==1?'s':'')+' without detected faces. Use zoom and drag to frame manually.');
    if(abort)messages.push('Stopped after adding '+batch.length+' portraits.');
    if(messages.length)notice(messages.join(' '));
  }finally{ready()}
}
for(const button of document.querySelectorAll('.choose'))button.onclick=()=>$('files').click();
$('files').onchange=()=>{const files=Array.from($('files').files);$('files').value='';add(files)};
on('sample',()=>add([null],true));
let dragDepth=0;
window.ondragenter=e=>{if(e.dataTransfer.types.includes('Files')&&!busy&&!$('dialog').open){dragDepth++;$('drop').hidden=false}};
window.ondragover=e=>{e.preventDefault()};
window.ondragleave=()=>{if(--dragDepth<=0){dragDepth=0;$('drop').hidden=true}};
window.ondrop=e=>{e.preventDefault();dragDepth=0;$('drop').hidden=true;if(!busy&&!$('dialog').open)add([...e.dataTransfer.files])};
window.onpaste=e=>{if(!busy&&!$('dialog').open&&e.clipboardData.files.length)add([...e.clipboardData.files])};

function plan(){
  const [pw,ph]=$('orientation').selectedIndex?[...papers[$('paper').value]].reverse():papers[$('paper').value];
  const items=portraits.flatMap(p=>Array(p.qty).fill(p));
  const options={...dimensions(),pw,ph,margin:Number($('margin').value),count:items.length};
  const pages=planSheets(options);
  pageIndex=clamp(pageIndex,0,Math.max(0,pages.length-1));
  sheetOpts={...options,pages,items,draw,title:'Printable Memories · Print at 100%'};
  preview();
}
function preview(){
  if(!sheetOpts||$('printing').hidden)return;
  const {pw,ph,pages,items}=sheetOpts,n=pages.length,c=$('sheet');
  c.hidden=!n;$('nofit').hidden=!!n;
  $('previous').disabled=!pageIndex;$('next').disabled=pageIndex>=n-1;
  $('previous').hidden=$('next').hidden=n<2;$('pickhint').hidden=!n;
  $('pdf').disabled=$('jpg').disabled=!n;
  updateText('page',n?'Sheet '+(pageIndex+1)+' of '+n:'No fit');
  updateText('paperlabel',$('paper').selectedOptions[0].textContent);
  updateText('summary',items.length+' cutout'+(items.length===1?'':'s'));
  updateText('measurement',n&&pages.every(page=>page.bar)?'Check the 1-inch line with a ruler.':'Measure a test cutout with a ruler.');
  $('jpg').lastChild.textContent=n>1?' Save sheet '+(pageIndex+1)+' as JPEG':' Save sheet as JPEG';
  $('pdf').lastChild.textContent=n>1?' Download PDF · '+n+' sheets':' Download PDF';
  if(!n)return;
  const stage=$('paperstage'),sc=Math.min((stage.clientWidth-30)/pw,(stage.clientHeight-22)/ph);
  if(sc<=0)return;
  c.style.width=pw*sc+'px';c.style.height=ph*sc+'px';c.width=Math.round(pw*sc*2);c.height=Math.round(ph*sc*2);
  const ctx=c.getContext('2d');ctx.scale(c.width/pw,c.height/ph);paintSheet(ctx,{...sheetOpts,pageIndex});
}
for(const id of ['paper','orientation','margin'])$(id).onchange=()=>{pageIndex=0;plan()};
on('previous',()=>{pageIndex--;preview()});on('next',()=>{pageIndex++;preview()});
function atCursor(e){
  if(!sheetOpts?.pages.length)return -1;
  const {pw,ph,pages,w,h,items}=sheetOpts,box=$('sheet').getBoundingClientRect();
  const u=pw*(e.clientX-box.left)/box.width,v=ph*(e.clientY-box.top)/box.height;
  const hit=pages[pageIndex].slots.findIndex(({x,y})=>{
    const dx=2*(x-u)/w,dy=2*(y-v)/h;
    return (shape==='rect'?Math.max(Math.abs(dx),Math.abs(dy)):Math.hypot(dx,dy))<=1;
  });
  if(hit<0)return -1;
  const preceding=pages.slice(0,pageIndex).reduce((n,page)=>n+page.slots.length,0);
  return portraits.indexOf(items[preceding+hit]);
}
$('sheet').onpointermove=e=>{$('sheet').style.cursor=atCursor(e)<0?'default':'pointer'};
$('sheet').onclick=e=>{
  const i=atCursor(e);
  if(i>=0){pos=i;switchTab(false);canvas.focus({preventScroll:true})}
};
async function save(kind){
  if(busy||!sheetOpts?.pages.length)return;
  dismiss();progress('Preparing '+(kind==='jpg'?'JPEG':'PDF')+'…');await wait();
  try{
    const blob=await makePrint({...sheetOpts,kind,pageIndex,progress:(done,total)=>progress('Preparing print · '+done+' of '+total)});
    const link=document.createElement('a'),url=URL.createObjectURL(blob);
    link.download='Printable-Memories'+(kind==='jpg'&&sheetOpts.pages.length>1?'-'+(pageIndex+1):'')+'.'+kind;
    link.href=url;document.body.appendChild(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),60000);
    notice('Print at 100% or Actual Size. Check the size before cutting.');
  }catch(e){notice('Export failed. Try fewer copies or a smaller sheet.');console.error(e)}
  finally{ready()}
}
on('pdf',()=>save('pdf'));on('jpg',()=>save('jpg'));
const observer=new ResizeObserver(()=>{
  if(!portraits.length)return;
  if(!$('printing').hidden)preview();else updateFrame();
});
observer.observe($('stage'));observer.observe($('paperstage'));
let resize;
window.addEventListener('resize',()=>{
  clearTimeout(resize);resize=setTimeout(()=>{if(portraits.length&&!$('editor').hidden){thumbnails();select(pos,false)}},120);
});
})();

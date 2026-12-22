(() => {
'use strict';
const $=id=>document.getElementById(id), on=(id,fn)=>$(id).addEventListener('click',fn);
const clamp=(n,a,b)=>Math.max(a,Math.min(b,n)), wait=()=>new Promise(resolve=>setTimeout(resolve,20));
const rad=angle=>angle*Math.PI/180, norm=a=>((a+540)%360)-180;
const {unitSize,papers,presets,number}=PrintSizes;
let unit='in',shape='rect',ow=50.8,oh=76.2,rim=0,portraits=[],pos=0,pageIndex=0,inFrame=false,busy=false,abort=false;
let sheetOpts=null,restore=null,timer,viewScale=1,testing=false;
let projectName='';
let border=0,autoOrient=true;
const selected=()=>portraits[pos],fmt=n=>Number((n/unitSize[unit]).toFixed(unit==='in'?5:3));
const measure=n=>number(fmt(n));
const readSize=(key,prev)=>Measurements.read($(key).value,prev,unitSize[unit],fmt(prev));
function sizeField(input,n,extra){
  input.value=measure(n);
  input.dataset.min=fmt(extra?0:2);
  input.dataset.max=fmt(extra?40:500);
  input.setCustomValidity('');
}
function sizeError(input){
  const n=Measurements.parse(input.value),{min,max}=input.dataset;
  return n>=Number(min)&&n<=Number(max)?'':
    'Enter a value between '+number(min)+' and '+number(max)+' '+unit+'.';
}
for(const input of document.querySelectorAll('input[inputmode=decimal]')){
  input.oninput=()=>input.setCustomValidity('');
  input.addEventListener('keydown',e=>{
    if(!['ArrowUp','ArrowDown'].includes(e.key)||sizeError(input))return;
    e.preventDefault();
    const n=Measurements.parse(input.value)+(e.key==='ArrowUp'?1:-1);
    input.value=number(clamp(Number(n.toFixed(5)),Number(input.dataset.min),Number(input.dataset.max)));
    input.setCustomValidity('');input.dispatchEvent(new Event('change'));
  });
}
$('fitStep').options[0].text=number(.5)+' mm';
$('paper').querySelector('[value=us]').text='US Letter · '+number(8.5)+' × 11 in';
function dimensions(p){
  const {ow,oh}=frame(p);
  return {w:ow+2*rim,h:(shape==='circle'?ow:oh)+2*rim,shape};
}
const label=(w,h)=>measure(w)+' × '+measure(h)+' '+unit;
const updateText=(id,txt)=>{$(id).textContent=txt};
const pressed=(el,value)=>el.setAttribute('aria-pressed',String(value));
$('cameo').src=$('example').src;
$('sampleMeadow').src=$('example').src;
const samples=[$('sampleMeadow'),$('sampleGroup'),$('sampleSolo')];
const sampleNames=['Meadow','At the park','In the garden'];
// The home and editor menus share the same preset definitions.
for(const [key,size] of presets){
  let group=$('preset').lastElementChild;
  if(group.label!==size.group){
    group=document.createElement('optgroup');group.label=size.group;
    $('preset').append(group);
  }
  group.append(new Option(PrintSizes.label(size),key));
}
$('offline').hidden=!/^https?:$/.test(location.protocol);
on('offline',()=>{$('offline').download=DownloadNames.make('Printable-Memories-offline','html')});
$('help').setAttribute('aria-label','How it works');
$('again').setAttribute('aria-label','Start over');
// On the start screen Open project stands alone. In the studio keep project
// files separate from adding pictures or switching between the two tabs.
const projectButton=$('projectButton'),projectActions=$('projectActions');
function projectMenu(open){
  projectButton.setAttribute('aria-expanded',String(open));
  projectActions.hidden=!projectButton.hidden&&!open;
}
on('projectButton',()=>projectMenu(projectActions.hidden));
projectButton.onkeydown=e=>{
  if(['ArrowUp','ArrowDown'].includes(e.key)){
    e.preventDefault();projectMenu(true);
    (e.key==='ArrowUp'?$('again'):$('openProject')).focus();
  }
};
$('projectTools').addEventListener('keydown',e=>{
  if(projectButton.hidden||projectActions.hidden)return;
  if(e.key==='Escape'){e.preventDefault();projectMenu(false);projectButton.focus()}
  else if(e.target!==projectButton&&['ArrowDown','ArrowUp'].includes(e.key)){
    e.preventDefault();
    const items=[...projectActions.children],delta=e.key==='ArrowDown'?1:-1;
    items[(items.indexOf(e.target)+delta+items.length)%items.length].focus();
  }
});
function closeOutside(e){
  if(!projectButton.hidden&&!projectActions.hidden&&!$('projectTools').contains(e.target))projectMenu(false);
}
document.addEventListener('pointerdown',closeOutside);
document.addEventListener('focusin',closeOutside);
projectActions.addEventListener('click',e=>{
  if(!projectButton.hidden&&e.target.closest('button')){
    projectMenu(false);projectButton.focus({preventScroll:true});
  }
},true);
$('dialog').setAttribute('aria-labelledby','dlgTitle');
function dismiss(){clearTimeout(timer);restore=null;$('toast').hidden=true}
function notice(text,fn){
  dismiss(); updateText('message',text);restore=fn;$('undo').hidden=!fn;
  $('toast').hidden=false;timer=setTimeout(dismiss,fn?11000:6200);
}
on('undo',()=>{
  const fn=restore;dismiss();fn?.();
  // Undo can outlive the editor tab. Don't export the restored crops in old slots.
  if(!$('printing').hidden)plan();
});
on('dismiss',dismiss);
function dialog(title,content,action,fn){
  updateText('dlgTitle',title);
  if(content instanceof HTMLTemplateElement)$('body').replaceChildren(content.content.cloneNode(true));
  else updateText('body',content);
  $('cancel').hidden=!fn;updateText('ok',action||'Got it');
  $('ok').onclick=()=>{$('dialog').close();fn?.()};
  $('dialog').showModal();$('dialog').scrollTop=0;$('body').scrollTop=0;
}
$('dialog').onclose=()=>{
  if(!$('dialog').open){$('ok').onclick=null;$('body').replaceChildren()}
};
on('help',()=>dialog('How it works',$('guide')));
on('privacy',()=>dialog('Privacy & credits',$('credits')));
on('cuthelp',()=>dialog('Measuring the frame',$('guide').content.querySelector('#measureGuide').textContent));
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

// Keep source pixel coordinates independent of preview or printer resolution.
const {onePerPhoto,zoomLimit}=PrintFraming;
// The border sits *inside* the opening. Cut dimensions and placement always
// use the outer frame, while the image fits the smaller opening with no bleed.
const inset=f=>border?{...f,ow:f.ow-2*border,oh:f.shape==='circle'?f.ow-2*border:f.oh-2*border,rim:0}:f;
const automatic=p=>p&&onePerPhoto(p.mode)&&(p.orientation==='auto'||(p.orientation==null&&autoOrient));
function frame(p){
  if(p?.fitFrame)return p.fitFrame;
  const base={shape,ow,oh,rim};
  const choice=automatic(p)?PrintFraming.suggestDirection(p,inset(base)):
    p?.orientation==='auto'?null:p?.orientation;
  return PrintFraming.oriented(base,choice);
}
const photoFrame=p=>inset(frame(p));
const imageSize=p=>{
  const f=photoFrame(p);
  return Math.min(f.ow,f.shape==='circle'?f.ow:f.oh)+2*f.rim;
};
const minimum=p=>PrintFraming.minimum(p,photoFrame(p));
const initial=p=>PrintFraming.initial(p,photoFrame(p));
const constrain=p=>PrintFraming.constrain(p,photoFrame(p));
const soft=p=>25.4/p.s<150;

let startLook='portrait',lookChosen=false,startKey='',queued=null;
const preferences=PrintPreferences.open();
function startingPaper(){
  const {w,h}=dimensions();
  return PrintSizes.paperFor(startKey,w,h,Number($('margin').value),preferences.current.paper);
}
function showPreferences(){
  const {paper}=preferences.current;
  $('remembered').hidden=!Object.keys(preferences.current).length;
  updateText('savedHere',preferences.persistent?'Settings saved locally':'Kept in this tab');
  if(!paper){updateText('paperHint','Choose paper later');return}
  const choice=startKey?startingPaper().paper:paper;
  const name=$('paper').querySelector('[value="'+choice+'"]').text.split(' · ')[0];
  updateText('paperHint',name+(choice===paper?' paper':' suggested to fit'));
}
function remember(patch){
  preferences.save(patch);
  if(!portraits.length)showPreferences();
}
function rememberSize(extra={}){
  const preset=$('preset').value;
  const size=preset==='custom'?{preset,unit,shape,ow,oh,rim}:{preset,landscape:ow>oh};
  remember({size,...extra});
}
const menu=$('startSize'),turnButton=$('turnSize');
const copy={
 close:['One print per face.','Fill the opening with the face and hair. Ideal for small frames.'],
 portrait:['One print per person.','Leave space around the head and shoulders. A good fit for wallets.'],
 wide:['One print per person.','Show more of the outfit and surroundings. For head to toe, try Full photo.'],
 group:['One print per photo.','Frame the faces together. Some white space may be needed to keep everyone in view.'],
 full:['One print per photo.','Keep every edge, including feet. White margins may appear if the shapes differ.']
};
const modeNames={close:'Close-up',portrait:'Portrait',wide:'Wider',group:'Together',full:'Full photo'};
const art=document.querySelector('.examples .art'),visual=document.querySelector('.visual');
// Measurements for the two built-in examples keep the first interaction instant.
const sampleFaces=[[{cropX:847,cropY:275,cropHeight:425,roll:-13}],
  [{cropX:360,cropY:306,cropHeight:409,roll:-12},{cropX:776,cropY:417,cropHeight:361,roll:-20},{cropX:1225,cropY:271,cropHeight:430,roll:-14}]];
const sampleCanvases=[];
function showLooks(){
  const mode=startLook;
  const canOrient=!!startKey&&onePerPhoto(mode)&&shape!=='circle'&&ow!==oh;
  $('orientChoice').hidden=!canOrient;
  $('startAuto').checked=autoOrient;
  turnButton.hidden=!startKey||startKey==='custom'||shape==='circle'||ow===oh||(canOrient&&autoOrient);
  $('lookHint').replaceChildren();
  const s=document.createElement('strong');s.textContent=copy[mode][0];
  $('lookHint').append(s,' '+copy[mode][1]);
  for(const b of $('looks').children)pressed(b,startKey||lookChosen?b.dataset.look===mode:false);
  if(!startKey&&!lookChosen)$('lookHint').textContent='Pick a size for a suggested crop, or choose a look you like.';
  const enabled=!!startKey||lookChosen;
  art.hidden=enabled;visual.hidden=!enabled;
  if(sampleCanvases.length<2)return;
  if(enabled){
    const which=mode==='group'?1:0,source=sampleCanvases[which],faces=sampleFaces[which];
    const p={source,mode,face:faces[0],faces};
    initial(p);
    $('behind').src=samples[which?0:1].src;
    const {w,h}=dimensions(p),aspect=w/h;
    const slot=$('mock').parentNode;
    slot.style.width=(Math.min(66,62*aspect)+5)+'%';
    $('mock').style.aspectRatio=aspect;
    $('mock').style.borderRadius=shape==='rect'?'0':'50%';
    $('mock').style.height='auto';
    $('mock').width=Math.round(900*Math.min(1,aspect));$('mock').height=Math.round(900/Math.max(1,aspect));
    const c=$('mock').getContext('2d');
    c.translate(c.canvas.width/2,c.canvas.height/2);
    const sc=Math.min(c.canvas.width/w,c.canvas.height/h);
    c.scale(sc,sc);draw(c,p);
    $('exampleLabel').textContent='Sample · '+modeNames[mode]+(startKey?' · '+label(w,h):'');
  }
}
Promise.all(samples.slice(0,2).map(img=>decode(img,true))).then(list=>{
  sampleCanvases.push(...list);
  for(const b of $('looks').children){
    const m=b.dataset.look,i=m==='group'?1:0,src=sampleCanvases[i],f=sampleFaces[i][0],can=b.querySelector('canvas');
    can.width=220;can.height=220;
    const ctx=can.getContext('2d');ctx.translate(110,110);
    let scale=220/({close:430,portrait:735,wide:1030,group:1470,full:1536}[m]);
    const x=m==='group'||m==='full'?768:f.cropX,y={close:f.cropY,portrait:373,wide:512,group:430,full:512}[m];
    ctx.scale(scale,scale);ctx.drawImage(src,-x,-y);
  }
  showLooks();
}).catch(()=>{visual.hidden=true;art.hidden=false});
for(const b of $('looks').children)b.onclick=()=>{
  startLook=b.dataset.look;lookChosen=true;showLooks();remember({look:startLook});
};
$('startAuto').onchange=()=>{autoOrient=$('startAuto').checked;showLooks();remember({autoOrient})};
for(const node of $('preset').children)menu.append(node.cloneNode(true));
function category(key){
  if(key==='custom'||key==='ornament')return key;
  if(presets.get(key)?.shape!=='rect')return 'oval18';
  return ['mini','wallet','wallet2'].includes(key)?'wallet2':'print4';
}
function noteCut(){
  const d=dimensions();
  $('cutHint').hidden=!startKey||(!rim&&presets.get(startKey)?.unit===unit);
  $('cutHint').textContent='Cut size '+label(d.w,d.h)+(rim?' · Includes '+measure(rim)+' '+unit+' extra per edge.':'');
}
function customFields(){
  $('startUnit').value=unit;$('startShape').value=shape;
  $('hField').hidden=shape==='circle';
  for(const [key,n,name] of [['w',ow,shape==='circle'?'Diameter':'Width'],['h',oh,'Height'],['r',rim,'Extra per edge']]){
    const input=$(key+'Val');sizeField(input,n,key==='r');
    input.required=true;updateText(key+'Text',name+' ('+unit+')');
  }
}
function readCustom(){
  if(startKey!=='custom')return true;
  for(const k of ['w','h','r']){
    if(k==='h'&&shape==='circle')continue;
    const input=$(k+'Val');
    input.setCustomValidity(sizeError(input));
    if(!input.reportValidity())return false;
  }
  ow=readSize('wVal',ow);if(shape!=='circle')oh=readSize('hVal',oh);rim=readSize('rVal',rim);
  noteCut();showLooks();return true;
}
// Keep the size in both selectors consistent with the current preview.
function presetLabels(select,landscape){
  for(const opt of select.options){
    const p=presets.get(opt.value);
    if(!p||p.w===p.h)continue;
    const text=PrintSizes.label(p,opt.selected&&landscape);
    if(opt.text!==text)opt.text=text;
  }
}
function showOrientation(){
  const swapped=ow>oh;
  turnButton.querySelector('span').textContent=swapped?'Portrait':'Landscape';
  turnButton.setAttribute('aria-label',swapped?'Switch to portrait':'Switch to landscape');
  presetLabels(menu,swapped);
}
function usePreset(size){
  const scale=unitSize[size.unit];
  unit=preferences.current.unit||size.unit;
  shape=size.shape;ow=size.w*scale;oh=size.h*scale;rim=size.rim*scale;
}
function setStart(key,saved){
  startKey=menu.value=key;
  const size=presets.get(key);
  if(size){
    usePreset(size);
    if(saved?.landscape&&ow<oh)[ow,oh]=[oh,ow];
  }else if(key==='custom'&&saved){
    ({unit,shape,ow,oh,rim}=saved);
    unit=preferences.current.unit||unit;
  }else if(!key){unit=preferences.current.unit||'in';shape='rect';ow=50.8;oh=76.2;rim=0}
  $('preset').value=key||'custom';
  for(const b of $('kinds').children)pressed(b,!!key&&b.dataset.key===category(key));
  $('customBox').hidden=key!=='custom';menu.hidden=key==='custom';
  showOrientation();
  if(!lookChosen)startLook=shape!=='rect'?'close':category(key)==='print4'?'full':'portrait';
  if(key==='custom')customFields();
  noteCut();showLooks();
}
function chooseSize(key){setStart(key);rememberSize()}
for(const b of $('kinds').children)b.onclick=()=>chooseSize(b.dataset.key);
menu.onchange=()=>chooseSize(menu.value);
turnButton.onclick=()=>{
  autoOrient=false;
  [ow,oh]=[oh,ow];showOrientation();
  $('preset').value=startKey;noteCut();showLooks();rememberSize({autoOrient});
};
$('startShape').onchange=()=>{shape=$('startShape').value;if(!lookChosen)startLook=shape==='rect'?'portrait':'close';customFields();noteCut();showLooks();rememberSize()};
$('startUnit').onchange=()=>{unit=$('startUnit').value;customFields();noteCut();showLooks();rememberSize({unit})};
for(const k of ['w','h','r'])$(k+'Val').onchange=()=>{if(readCustom())rememberSize()};
function startReady(){
  if(portraits.length)return true;
  if(!startKey){notice('Choose a print size first.');menu.focus();try{menu.showPicker?.()}catch{}return false}
  return readCustom();
}
function queuePhotos(files){
  queued=files;
  updateText('startLabel',files?'Frame '+files.length+' photo'+(files.length===1?'':'s'):'Choose photos');
  $('sample').hidden=!!files;
  $('cancelDrop').hidden=!files;
}
on('cancelDrop',()=>{queuePhotos(null);dismiss()});
function resumeStart(){
  if(!startReady())return;
  if(!queued){$('files').click();return}
  const files=queued;queuePhotos(null);add(files);
}
function showChoice(files=null){
  const {size,look,autoOrient:auto}=preferences.current;
  queuePhotos(files);lookChosen=!!look;border=0;autoOrient=auto??true;
  if(look)startLook=look;
  setStart(size?.preset||'',size);
  showPreferences();
}
showChoice();
on('resetPreferences',()=>{
  preferences.clear();showChoice(queued);
  notice(preferences.persistent?'Preferences reset on this device.':'Preferences reset for this tab.');
  menu.focus({preventScroll:true});
});
$('jumpSize').onclick=()=>{$('preset').scrollIntoView({block:'center'});$('preset').focus({preventScroll:true})};
function direction(p){
  const f=frame(p);
  return f.ow>f.oh?'landscape':'portrait';
}
function orientationControls(){
  const p=selected();
  if(!p)return;
  const {w,h}=dimensions(p),current=direction(p);
  presetLabels($('preset'),current==='landscape');
  $('printDirection').hidden=shape==='circle'||ow===oh;
  $('autoChoice').hidden=!onePerPhoto(p.mode);
  $('thisPrint').hidden=onePerPhoto(p.mode);
  $('autoDirection').checked=automatic(p);
  for(const b of $('directions').children)pressed(b,b.dataset.direction===current);
  $('allDirection').disabled=current===direction()&&!portraits.some(q=>q.orientation||automatic(q));
  $('allDirection').title='Use '+current+' for all prints and new photos';
  $('allDirection').setAttribute('aria-label',$('allDirection').title);
  updateText('sizeEcho',label(w,h));
  updateText('cut',label(w,h));
  // Show the opening in the same order as the selected crop. The physical
  // size remains common to the whole project.
  const opening=frame(p);
  $('ow').value=measure(opening.ow);$('oh').value=measure(opening.oh);
}
for(const b of $('directions').children)b.onclick=()=>{
  const p=selected(),choice=b.dataset.direction;
  if(choice===direction(p)&&!automatic(p))return;
  dismiss();
  p.orientation=choice;
  fitCrop(p);select(pos,false);
};
$('autoDirection').onchange=()=>{
  const p=selected();
  dismiss();
  p.orientation=$('autoDirection').checked?'auto':direction(p);
  fitCrop(p);select(pos,false);
};
on('allDirection',()=>{
  const choice=direction(selected());
  const before={ow,oh,autoOrient,key:$('preset').value,overrides:portraits.map(p=>[p,p.orientation])};
  if(choice!==direction())[ow,oh]=[oh,ow];
  autoOrient=false;
  for(const p of portraits)p.orientation=null;
  refreshSize({autoOrient});
  notice('All prints are now '+choice+'.',()=>{
    ({ow,oh,autoOrient}=before);$('preset').value=before.key;
    for(const [p,o] of before.overrides)p.orientation=o;
    refreshSize({autoOrient});
  });
});
$('perCrop').onchange=()=>{
  const p=selected(),m=$('perCrop').value;
  const prev={face:p.face,mode:p.mode,a:p.a,edit:p.edit};
  p.mode=m;
  if(!p.face&&p.faces?.length)p.face=p.faces[0];
  initial(p);select(pos,false);
  notice(onePerPhoto(m)&&portraits.some(q=>q!==p&&q.source===p.source)?'Only this crop changed. Skip any extra prints you don’t want.':'Changed framing for this print.',()=>{
    Object.assign(p,prev);fitCrop(p);thumbnails();select(pos,false);
  });
};


function paintSource(ctx,p){
  ctx.save();ctx.rotate(rad(p.a));ctx.scale(p.s,p.s);
  ctx.drawImage(p.source,-p.x,-p.y);ctx.restore();
}
function draw(ctx,p){
  const d=dimensions(p);
  ctx.save();
  let {w,h}=d;
  if(border||onePerPhoto(p.mode)){
    ctx.fillStyle='white';
    ctx.fillRect(-d.w/2,-d.h/2,d.w,d.h);
  }
  if(border){
    const f=photoFrame(p);
    w=f.ow;h=f.oh;
    ctx.beginPath();clipPath(ctx,w,h);ctx.clip();
  }
  PhotoTone.draw(ctx,p,w,h,paintSource);
  ctx.restore();
}
function clipPath(ctx,w,h){
  if(shape==='rect')ctx.rect(-w/2,-h/2,w,h);
  else{ctx.moveTo(w/2,0);ctx.ellipse(0,0,w/2,h/2,0,0,Math.PI*2)}
  ctx.closePath();
}
function renderPortrait(canvas,p,editor=false){
  const {ow,oh}=frame(p);
  const {w,h}=dimensions(p),innerH=shape==='circle'?ow:oh;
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
  ctx.clip();ctx.imageSmoothingEnabled=true;ctx.imageSmoothingQuality=editor||canvas.id==='tonePreview'?'high':'medium';draw(ctx,p);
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
  $('softCrop').hidden=!soft(p);
  updateText('toneState',PhotoTone.active(p.tone)?'Edited':'Original');
  const level=p.s/minimum(p),range=zoomLimit(p);
  $('zoom').value=1000*Math.log(level)/Math.log(range);
  $('angle').value=p.a;updateText('angleText',number(p.a)+'°');updateText('zoomText',Math.round(level*100)+'%');
  $('zoom').setAttribute('aria-valuetext',$('zoomText').textContent);
  $('angle').setAttribute('aria-valuetext',$('angleText').textContent);
  $('zoomDown').disabled=level<=1+1e-9;$('zoomUp').disabled=level>=range-1e-9;
  $('angleDown').disabled=p.a<=-180;$('angleUp').disabled=p.a>=180;
  const current=$('thumbs').children[pos];
  if(current)renderPortrait(current.querySelector('canvas'),p);
}
function controls(){
  $('unit').value=unit;
  borderOptions();
  $('hl').hidden=shape==='circle';
  const suffix=' ('+unit+')';
  updateText('wl',(shape==='circle'?'Diameter':'Opening width')+suffix);
  updateText('heightLabel','Opening height'+suffix);
  updateText('rimLabel','Extra per edge'+suffix);
  for(const button of $('shapes').children)pressed(button,button.dataset.shape===shape);
  for(const [key,n] of [['ow',ow],['oh',oh],['rim',rim]]){
    sizeField($(key),n,key==='rim');
  }
  orientationControls();
}
function thumbnails(){
  $('thumbs').replaceChildren();
  portraits.forEach((p,i)=>{
    const b=document.createElement('button');b.className='thumb';
    b.title='Portrait '+(i+1)+' · '+p.name+(p.skipped?' · Skipped':'');b.onclick=()=>select(i);
    b.setAttribute('aria-label',b.title);b.classList.toggle('skipped',p.skipped);
    const c=document.createElement('canvas');b.append(c);
    if(p.skipped||p.qty>1){const q=document.createElement('small');q.textContent=p.skipped?'Skipped':'×'+p.qty;b.append(q)}
    $('thumbs').append(b);renderPortrait(c,p);
  });
}
function select(index,scroll=true){
  if(!portraits.length)return;
  pos=clamp(index,0,portraits.length-1);
  const p=selected();
  if(movingPhoto&&movingPhoto!==p)setMoving(false);
  orientationControls();
  const total=portraits.length,included=portraits.filter(item=>!item.skipped).length;
  updateText('position',(p.demo?'Sample ':'Portrait ')+(pos+1)+' of '+total);
  $('prevFace').hidden=$('nextFace').hidden=total<2;
  $('prevFace').disabled=pos===0;$('nextFace').disabled=pos===total-1;
  updateText('collection',included===total?total+' portrait'+(total===1?'':'s'):included+' of '+total+' included');
  $('panhelp').hidden=$('skipIcon').hidden=p.skipped;
  $('skipState').hidden=$('includeIcon').hidden=!p.skipped;
  updateText('skipState',included?'Skipped for printing':'No portraits included');
  updateText('skipLabel',p.skipped?'Include':'Skip');
  $('skip').title=p.skipped?'Include this portrait on the print sheet':'Keep this portrait but leave it off the print sheet';
  $('skip').classList.toggle('include',p.skipped);
  $('preview').disabled=$('printTab').disabled=!included;
  $('perCrop').value=p.mode||'close';
  for(const opt of $('perCrop').options) opt.disabled=!onePerPhoto(opt.value)&&!p.face&&!p.faces?.length;
  updateText('qty',p.qty);$('less').disabled=p.qty<=1;$('more').disabled=p.qty>=99;
  Array.from($('thumbs').children).forEach((item,i)=>item.setAttribute('aria-current',String(i===pos)));
  if(scroll){
    const b=$('thumbs').children[pos],r=$('thumbs'),left=b.getBoundingClientRect().left-r.getBoundingClientRect().left;
    if(left<0||left+b.offsetWidth>r.clientWidth)r.scrollLeft+=left-r.clientWidth/2+b.offsetWidth/2;
  }
  updateFrame();
}
function setTab(print){
  setMoving(false);
  testing=false;
  if(!print)$('fitPhoto').replaceChildren();
  $('framing').hidden=$('rail').hidden=$('editor').hidden=print;
  $('printing').hidden=!print;
  for(const tab of [$('editTab'),$('printTab')]){
    const active=tab.id===(print?'printTab':'editTab');
    tab.setAttribute('aria-selected',String(active));tab.tabIndex=active?0:-1;
  }
  if(print){pageIndex=0;plan()}
  else{controls();thumbnails();select(pos)}
}
function showEditor(){
  const any=!!portraits.length;
  $('home').hidden=any;$('studio').hidden=$('again').hidden=$('saveProject').hidden=projectButton.hidden=!any;
  projectMenu(false);
  const count=new Set(portraits.map(p=>p.source)).size;
  updateText('photoCount',count+' photo'+(count===1?'':'s'));
  $('sampleTools').hidden=!portraits.some(p=>p.demo);
  $('photoCount').hidden=!$('sampleTools').hidden;
  $('clearSamples').hidden=!portraits.some(p=>!p.demo);
  sheetOpts=null;
  if(any)setTab(false);
  else{setMoving(false);showChoice();$('thumbs').replaceChildren();$('portrait').width=0;$('sheet').width=0;pos=0}
}
function editSettings(){
  for(const key of ['ow','oh','rim']){
    const error=sizeError($(key));
    if(error){notice(error);controls();return}
  }
  const before=[ow,oh,rim],p=selected(),shown=frame(p);
  const width=readSize('ow',shown.ow),height=readSize('oh',shown.oh);
  if(width!==shown.ow||height!==shown.oh){
    if(shown.ow!==ow){ow=height;oh=width}
    else{ow=width;oh=height}
    // Changing the overlap alone should leave automatic orientation on.
    if(shape!=='circle'&&width!==height&&(p.orientation||automatic(p))){
      p.orientation=width>height?'landscape':'portrait';
    }
  }
  rim=readSize('rim',rim);
  if(ow!==before[0]||oh!==before[1]||rim!==before[2])$('preset').value='custom';
  refreshSize();
}
function fitCrop(p){
  if(!p.edit){initial(p);return}
  // A narrower crop may need to move to fill its corners. Keep the last
  // intentional edit so that trying another size and returning is reversible.
  p.x=p.edit.x;p.y=p.edit.y;p.s=p.edit.s*(imageSize(p)/p.edit.size);
  constrain(p);
}
const fitsBorder=value=>value===0||2*value<=Math.min(ow,shape==='circle'?ow:oh)-2+.0002;
function borderOptions(){
  const choices=unit==='in'?[1.5875,3.175,6.35]:[1,2,3,5];
  const names=new Map([[1.5875,'1/16 in'],[3.175,'1/8 in'],[6.35,'1/4 in']]);
  const values=[...new Set([...choices,border])].filter(v=>v&&fitsBorder(v)).sort((a,b)=>a-b);
  $('borderRow').hidden=!values.length;
  const options=values.map(v=>new Option((unit==='in'&&names.get(v))||measure(v)+' '+unit,v));
  $('border').replaceChildren(new Option('None','0'),...options);
  $('border').value=String(border);
}
$('border').onchange=()=>{border=Number($('border').value);refreshSize(null)};
function refreshSize(extra={}){
  dismiss();
  if(extra)rememberSize(extra);
  if(!fitsBorder(border)){border=0;notice('The white border was too wide for this opening and has been turned off.')}
  portraits.forEach(fitCrop);
  controls();thumbnails();select(pos);
}
for(const id of ['oh','ow','rim']){
  $(id).onchange=editSettings;
  $(id).onkeydown=e=>{if(e.key==='Enter')$(id).blur()};
}
$('unit').onchange=()=>{unit=$('unit').value;controls();remember({unit})};
$('preset').onchange=()=>{
  const preset=presets.get($('preset').value);
  if(!preset){$('ow').focus();$('ow').select();rememberSize();return}
  usePreset(preset);
  refreshSize();
};
for(const b of $('shapes').children)b.onclick=()=>{
  if(b.dataset.shape===shape)return;
  $('preset').value='custom';
  shape=b.dataset.shape;refreshSize();
};
function view(flag){
  inFrame=flag;pressed($('view'),flag);
  $('view').querySelector('span').textContent=flag?'Show cut edge':'View in frame';
  updateFrame();
}
on('view',()=>view(!inFrame));
on('prevFace',()=>select(pos-1));on('nextFace',()=>select(pos+1));
on('skip',()=>{
  selected().skipped=!selected().skipped;
  thumbnails();select(pos);
});
function copyCount(delta){selected().qty=clamp(selected().qty+delta,1,99);thumbnails();select(pos)}
on('less',()=>copyCount(-1));on('more',()=>copyCount(1));
function extra(){
  const p={...selected(),face:null,mode:"full",qty:1,skipped:false};
  initial(p);portraits.splice(++pos,0,p);view(false);thumbnails();select(pos);
  notice('New crop added. Zoom in and drag to choose another subject.');
}
on('clone',extra);on('newcrop',extra);
on('remove',()=>{
  const state={unit,shape,ow,oh,rim,border,autoOrient,key:$('preset').value,mode:startLook};
  const at=pos,[removed]=portraits.splice(pos,1);pos=Math.max(0,Math.min(at,portraits.length-1));
  showEditor();notice('Portrait removed.',()=>{
    if(!portraits.length){({unit,shape,ow,oh,rim,border,autoOrient}=state);$('preset').value=state.key;startLook=state.mode}
    fitCrop(removed);portraits.splice(at,0,removed);pos=at;showEditor();
  });
});
on('again',()=>dialog('Start over?','This clears the photos and edits from this tab. Your preferences and saved files stay on this device.','Start over',()=>{
  dismiss();portraits=[];sheetOpts=null;projectName='';view(false);
  for(const id of ['paper','margin','orientation'])$(id).selectedIndex=0;
  showEditor();scrollTo(0,0);
}));
on('reset',()=>{initial(selected());updateFrame()});
function applyTones(targets,draft){
  const {changed,undo}=PhotoTone.apply(targets,draft);
  if(!changed.size){
    if(targets.size>1)notice('These prints already match.');
    return;
  }
  dismiss();
  function refresh(){
    // On the print tab the shared Undo handler replans the sheet instead.
    if($('editor').hidden)return;
    portraits.forEach((q,i)=>{
      if(q!==selected()&&changed.has(q))renderPortrait($('thumbs').children[i].querySelector('canvas'),q);
    });
    updateFrame();
  }
  refresh();
  if(targets.size>1){
    const count=changed.size;
    notice('Updated color on '+count+(count===1?' print.':' prints.'),()=>{undo();refresh()});
  }
}

// This is a second view in the adjustment dialog. Choosing prints previews
// the same draft on them without changing the underlying photos.
function tonePicker(current,draft,targets){
  if(portraits.length<2)return;
  $('toneSingle').hidden=true;$('pickTones').hidden=false;
  const grid=$('toneGrid'),cards=new Map();
  const others=portraits.filter(q=>q!==current&&!q.skipped);
  const siblings=others.filter(q=>q.source===current.source);
  $('toneSame').hidden=!siblings.length;
  $('toneAll').hidden=!others.length;
  function update(){
    const n=targets.size-1;
    updateText('pickLabel',n?n+' other'+(n===1?'':'s')+' selected':'Apply to others…');
    updateText('toneCount',targets.size+' selected');
    updateText('ok',n?'Apply to '+targets.size+' prints':'Apply');
    $('toneClear').disabled=!n;
    const edited=[...targets].filter(q=>q!==current&&PhotoTone.active(q.tone)&&
      PhotoTone.keys.some(k=>q.tone[k]!==draft[k])).length;
    updateText('toneFootnote',edited?'Replaces existing color edits on '+edited+
      (edited===1?' other print.':' other prints.'):'Framing and orientation stay the same.');
  }
  function drawCard(card){
    const q=cards.get(card);
    renderPortrait(card.querySelector('canvas'),targets.has(q)?{...q,tone:draft}:q);
  }
  // Bound preview memory for large projects. Offscreen canvases release
  // their pixel storage and are drawn again when scrolled into view.
  const visible=new Set();
  const sizes=new ResizeObserver(entries=>{
    for(const entry of entries)if(visible.has(entry.target))drawCard(entry.target);
  });
  const observer=new IntersectionObserver(entries=>{
    for(const {target,isIntersecting} of entries){
      if(isIntersecting){visible.add(target);sizes.observe(target)}
      else{sizes.unobserve(target);visible.delete(target);target.querySelector('canvas').width=0}
    }
  },{root:grid,rootMargin:'150px'});
  function addCards(){
    portraits.forEach((q,i)=>{
      const card=$('toneTarget').content.firstElementChild.cloneNode(true);
      const check=card.querySelector('input');
      card.title=q.name;
      card.querySelector('strong').textContent='Print '+(i+1)+(q.qty>1?' ×'+q.qty:'');
      const tags=[];
      if(q===current)tags.push('Current');
      else if(PhotoTone.active(q.tone))tags.push('Edited');
      if(q.skipped)tags.push('Skipped');
      card.querySelector('span').textContent=tags.join(' · ');
      check.checked=check.disabled=q===current;
      check.onchange=()=>{
        if(check.checked)targets.add(q);else targets.delete(q);
        drawCard(card);update();
      };
      cards.set(card,q);grid.append(card);observer.observe(card);
    });
  }
  function choose(list){
    targets.clear();targets.add(current);
    for(const q of list)targets.add(q);
    for(const [card,q] of cards)card.querySelector('input').checked=targets.has(q);
    for(const card of visible)drawCard(card);
    update();
  }
  on('toneClear',()=>choose([]));on('toneAll',()=>choose(others));on('toneSame',()=>choose(siblings));
  function switchView(picking){
    $('toneView').hidden=picking;$('toneTargets').hidden=!picking;
    updateText('dlgTitle',picking?'Apply to prints':'Light & color');
    if(picking){
      updateText('toneHint',PhotoTone.active(draft)?
        'Select other prints to preview these settings. Each print includes all its copies.':
        'Your sliders are at zero. Select other prints to reset their light and color too.');
      if(!cards.size)addCards();
      for(const card of visible)drawCard(card);
      update();
    }
    $('dialog').scrollTop=0;
    $(picking?'backToTone':'pickTones').focus({preventScroll:true});
  }
  on('pickTones',()=>switchView(true));on('backToTone',()=>switchView(false));
  $('dialog').addEventListener('close',()=>{observer.disconnect();sizes.disconnect()},{once:true});
}

// Cancel and Escape discard both the draft and the temporary target selection.
on('editTone',()=>{
  const p=selected(),keys=PhotoTone.keys;
  const draft=Object.fromEntries(keys.map(k=>[k,p.tone?.[k]??0]));
  const targets=new Set([p]);
  const rows={};
  let original=false,pending=0;
  dialog('Light & color',$('toneGuide'),'Apply',()=>applyTones(targets,draft));
  tonePicker(p,draft,targets);
  const preview=$('tonePreview');
  function render(){
    pending=0;
    if(!preview.isConnected||!$('dialog').open)return;
    renderPortrait(preview,{...p,tone:original?null:draft});
  }
  function redraw(){
    if(!pending)pending=requestAnimationFrame(render);
  }
  function show(before=false){
    original=before;
    pressed($('before'),before);pressed($('after'),!before);
    preview.setAttribute('aria-label',before?'Original photo':'Photo with adjustments');
    $('resetTone').disabled=!PhotoTone.active(draft);
    redraw();
  }
  function set(k,v){
    const {input,output,down,up}=rows[k];
    draft[k]=v;input.value=v;
    output.value=(v>0?'+':'')+v;
    down.disabled=v<=-PhotoTone.limit;up.disabled=v>=PhotoTone.limit;
    show();
  }
  for(const k of keys){
    const slider=$('toneSlider').content.firstElementChild.cloneNode(true);
    const label=slider.querySelector('label'),input=slider.querySelector('input'),output=slider.querySelector('output');
    const [down,up]=slider.querySelectorAll('button');
    label.textContent=k[0].toUpperCase()+k.slice(1);
    label.htmlFor=input.id=k;output.setAttribute('for',k);
    input.min=-PhotoTone.limit;input.max=PhotoTone.limit;
    input.oninput=()=>set(k,input.valueAsNumber);
    down.setAttribute('aria-label','Decrease '+k);up.setAttribute('aria-label','Increase '+k);
    down.onclick=()=>set(k,draft[k]-1);up.onclick=()=>set(k,draft[k]+1);
    rows[k]={input,output,down,up};$('toneSliders').append(slider);
    set(k,draft[k]);
  }
  on('before',()=>show(true));on('after',()=>show());
  on('resetTone',()=>{for(const k of keys)set(k,0)});
  const observer=new ResizeObserver(redraw);
  observer.observe(preview);
  $('dialog').addEventListener('close',()=>{
    observer.disconnect();cancelAnimationFrame(pending);preview.width=0;
  },{once:true});
});
function change(fn){
  const p=selected();fn(p);constrain(p);
  p.edit={x:p.x,y:p.y,s:p.s,size:imageSize(p)};updateFrame();
}
function turn(d){change(p=>p.a=norm(p.a+d))}
on('ccw',()=>turn(-90));on('cw',()=>turn(90));
$('angle').oninput=()=>change(p=>p.a=$('angle').valueAsNumber);
$('zoom').oninput=()=>change(p=>p.s=minimum(p)*Math.pow(zoomLimit(p),$('zoom').valueAsNumber/1000));
for(const [suffix,sign] of [['Down',-1],['Up',1]]){
  on('zoom'+suffix,()=>change(p=>p.s+=sign*minimum(p)/100));
  on('angle'+suffix,()=>change(p=>p.a=clamp(p.a+sign*.5,-180,180)));
}
const canvas=$('portrait'),pointers=new Map(),moveButton=$('movePhoto');
let movingPhoto=null;
function enableTouchControls(){
  moveButton.hidden=false;
  canvas.closest('.bench').classList.add('touchBench');
  canvas.setAttribute('aria-label','Photo preview. Choose Move photo to drag or pinch. Arrow keys move the photo. Plus and minus zoom.');
}
if(matchMedia('(any-pointer: coarse)').matches||(navigator.maxTouchPoints&&matchMedia('(hover: none)').matches)){
  enableTouchControls();
}
function setMoving(active){
  movingPhoto=active?selected():null;
  pointers.clear();
  $('stage').classList.toggle('moving',active);
  pressed(moveButton,active);
  moveButton.querySelector('span').textContent=active?'Done':'Move photo';
  if(!moveButton.hidden)canvas.setAttribute('aria-label',active?
    'Drag the photo or pinch to zoom. Choose Done to scroll again.':
    'Photo preview. Choose Move photo to drag or pinch. Arrow keys move the photo. Plus and minus zoom.');
}
on('movePhoto',()=>setMoving(!movingPhoto));
function adjust(dx,dy,zoom=1,cx=0,cy=0){
  change(p=>{
    const t=rad(p.a),c=Math.cos(t),s=Math.sin(t),from=p.s;
    p.s=clamp(p.s*zoom,minimum(p),minimum(p)*zoomLimit(p));
    const vx=((cx-dx)/from-cx/p.s)/viewScale,vy=((cy-dy)/from-cy/p.s)/viewScale;
    p.x+=vx*c+vy*s;p.y+=vy*c-vx*s;
  });
}
function gesture(){
  const [a,b]=[...pointers.values()],r=canvas.getBoundingClientRect();
  return {x:(a.x+(b||a).x-r.left*2-r.width)/2,y:(a.y+(b||a).y-r.top*2-r.height)/2,d:b?Math.max(1,Math.hypot(b.x-a.x,b.y-a.y)):1};
}
canvas.onpointerdown=e=>{
  if(e.button!==0)return;
  if(e.pointerType==='touch'&&!movingPhoto){
    if(moveButton.hidden)enableTouchControls();
    return;
  }
  canvas.setPointerCapture(e.pointerId);pointers.set(e.pointerId,{x:e.clientX,y:e.clientY});
};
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
  if(e.key==='Escape'&&movingPhoto){setMoving(false);return}
  const n=e.shiftKey?12:2,moves={ArrowLeft:[-n,0],ArrowRight:[n,0],ArrowUp:[0,-n],ArrowDown:[0,n],'+':[0,0,1.05],'=':[0,0,1.05],'-':[0,0,1/1.05]};
  if(Object.hasOwn(moves,e.key)){e.preventDefault();adjust(...moves[e.key])}
};
function switchTab(print){
  setTab(print);
  $(print?'printTab':'editTab').focus({preventScroll:true});
  scrollTo(0,0);
}
on('editTab',()=>{if($('framing').hidden)switchTab(false)});
on('printTab',()=>{if($('printing').hidden)switchTab(true)});
on('preview',()=>switchTab(true));on('back',()=>switchTab(false));
document.querySelector('.modeTabs').onkeydown=e=>{
  if(!['ArrowLeft','ArrowRight','Home','End'].includes(e.key))return;
  e.preventDefault();
  const print=e.key==='End'||(e.key!=='Home'&&e.target.id==='editTab');
  if(print&&!$('printTab').disabled&&$('printing').hidden)switchTab(true);
  if(!print&&$('framing').hidden)switchTab(false);
};

async function decode(file,demo=false,workingCopy=false,onFallback=null){
  let url,bitmap;
  try{
    const img=demo?file:new Image();
    if(!demo){url=URL.createObjectURL(file);img.src=url}
    try{await img.decode()}catch(e){
      // A picker may already have provided a JPEG, even with a .HEIC name.
      // Keep successful native decoding and project PNGs on their usual path.
      if(!onFallback)throw e;
      onFallback();
      const {pixels,width,height}=await PhotoInput.decodeStill(file,$('stop'));
      bitmap=await createImageBitmap(new ImageData(pixels,width,height));
    }
    const w=bitmap?.width??img.naturalWidth,h=bitmap?.height??img.naturalHeight;
    const source=document.createElement('canvas');
    const factor=workingCopy?1:Math.min(1,4096/Math.max(w,h),Math.sqrt(12500000/(w*h)));
    source.width=Math.max(1,Math.round(w*factor));source.height=Math.max(1,Math.round(h*factor));
    const ctx=source.getContext('2d',{alpha:false});ctx.fillStyle='#fff';ctx.fillRect(0,0,source.width,source.height);
    ctx.imageSmoothingQuality='high';ctx.drawImage(bitmap||img,0,0,source.width,source.height);return source;
  }finally{bitmap?.close();if(url)URL.revokeObjectURL(url)}
}
async function add(files,demo=false){
  if(busy||!files.length)return;
  if(!portraits.length&&!demo&&(!startKey||queued)){
    queuePhotos([...(queued||[]),...files]);
    if(!startKey){notice('Photos ready. Choose a print size, then frame your photos.');menu.focus()}
    return;
  }
  if(!startReady())return;
  if(!portraits.length){
    const {paper,landscape}=startingPaper();
    $('paper').value=paper;$('orientation').selectedIndex=landscape?1:0;
  }
  dismiss();abort=false;
  const batch=[];let failed=0,failedHeic=0,manual=0,err=false;
  try{
    for(const [index,file] of files.entries()){
      if(abort)break;
      const heic=!demo&&PhotoInput.heic(file),count=' · '+(index+1)+' of '+files.length;
      progress('Finding faces'+count,files.length>1);
      await wait();
      try{
        if(!demo&&!PhotoInput.supported(file))throw Error('Unsupported image');
        const source=await decode(file,demo,false,heic?()=>progress('Opening HEIC on this device'+count,true):null);
        if(heic&&!abort)progress('Finding faces'+count,files.length>1);
        let faces=[];
        try{faces=await findPortraits(source)}catch(e){err=true;console.error(e)}
        const picked=PrintFraming.targets(faces,startLook);
        if(!faces.length&&startLook!=='full')manual++;
        for(const {face,mode} of picked){
          const p={source,face,faces,mode,orientation:null,qty:1,demo,skipped:false,sampleIndex:demo?index:null,name:demo?'Sample · '+sampleNames[index]:file.name};
          initial(p);batch.push(p);
        }
      }catch(e){
        if(abort&&e.name==='AbortError')break;
        if(heic)failedHeic++;else failed++;
        console.warn('Unable to decode image',e.name);
      }
    }
    if(batch.length){
      if(!portraits.length)projectName='';
      pos=portraits.length;portraits.push(...batch);showEditor();view(false);scrollTo(0,0);
    }
    const messages=[];
    if(failedHeic)messages.push(failedHeic+' HEIC/HEIF photo'+(failedHeic>1?'s':'')+' could not be opened. Export a JPEG copy from your photo library and try again.');
    if(failed)messages.push(failed+' file'+(failed>1?'s':'')+' could not be opened. Try JPG, PNG or WebP.');
    if(manual)messages.push(err?'Face detection unavailable. Frame the photos manually.':manual+' photo'+(manual!==1?'s':'')+' without detected faces. Use zoom and drag to frame manually.');
    if(abort)messages.push('Stopped after adding '+batch.length+' portraits.');
    if(messages.length)notice(messages.join(' '));
  }finally{ready()}
}
function download(blob,name){
  const link=document.createElement('a'),url=URL.createObjectURL(blob);
  link.href=url;link.download=name;document.body.appendChild(link);
  try{link.click()}finally{link.remove();setTimeout(()=>URL.revokeObjectURL(url),60000)}
}
function safeName(name){
  const clean=name.trim().replace(/\.zip$/i,'').replace(/[<>:"/\\|?*\x00-\x1f\u202a-\u202e\u2066-\u2069]/g,'-').slice(0,90).replace(/[. ]+$/,'');
  return clean||'Printable Memories';
}
on('saveProject',()=>{
  if(busy||!portraits.length)return;
  dialog('Save project',$('saveGuide'),'Download ZIP',()=>saveProject(safeName($('projectName').value)));
  const input=$('projectName'),count=new Set(portraits.map(p=>p.source)).size;
  updateText('projectSummary',count+' photo'+(count===1?'':'s')+' · '+portraits.length+' portrait'+(portraits.length===1?'':'s')+' · All edits and print settings');
  input.value=projectName||'Printable Memories';input.select();
  input.onkeydown=e=>{if(e.key==='Enter'&&!e.isComposing){e.preventDefault();$('ok').click()}};
});
async function saveProject(name){
  if(busy||!portraits.length)return;
  dismiss();progress('Preparing project…');
  try{
    const blob=await MemoryProject.save({
      portraits,selected:pos,inFrame,startLook,autoOrient,
      frame:{unit,shape,ow,oh,rim,border,preset:$('preset').value},
      print:{paper:$('paper').value,orientation:$('orientation').selectedIndex,margin:$('margin').value}
    },(i,n)=>progress(i?'Saving photo '+i+' of '+n:'Finishing ZIP…'));
    download(blob,DownloadNames.make(name,'zip'));projectName=name;
    notice('Project ZIP ready. Use Open project to edit it later.');
  }catch(e){
    notice(e instanceof RangeError?'Project too large for one ZIP. Try a smaller group of photos.':'Could not save the project. Your edits are still here.');
  }finally{ready()}
}
function loadWorkspace(saved,name){
  dismiss();pointers.clear();
  ({unit,shape,ow,oh,rim}=saved.frame);
  border=saved.frame.border??0;autoOrient=saved.autoOrient??false;
  startLook=saved.startLook;queued=null;projectName=name;portraits=saved.portraits;pos=saved.selected;
  $('preset').value=saved.frame.preset;
  $('paper').value=saved.print.paper;$('orientation').selectedIndex=saved.print.orientation;
  $('margin').value=saved.print.margin;
  portraits.forEach(fitCrop);
  showEditor();view(saved.inFrame);scrollTo(0,0);
}
async function openProject(file){
  if(busy||!file)return;
  progress('Checking project ZIP…');
  let saved;
  try{
    saved=await MemoryProject.open(file,png=>decode(png,false,true),
      (i,n)=>progress('Opening photo '+i+' of '+n));
    if(!Object.hasOwn(papers,saved.print.paper)||![...$('margin').options].some(o=>o.value===saved.print.margin)){
      throw new Error('Unsupported paper settings');
    }
    const f=saved.frame,p=presets.get(f.preset);
    const scale=p&&unitSize[p.unit];
    const matches=p&&((p.w*scale===f.ow&&p.h*scale===f.oh)||(p.h*scale===f.ow&&p.w*scale===f.oh));
    if(!matches||p.shape!==f.shape||p.rim*scale!==f.rim){
      f.preset='custom';
    }
  }catch(e){
    const newer=e.message==='Newer project version';
    const msg=newer?'This project needs a newer version of Printable Memories.':
      file.size>512*1024*1024?'This ZIP exceeds the 512 MB project limit.':
      'Choose an intact ZIP downloaded from Save project. Open it without unzipping or repacking it.';
    dialog('Can’t open project',msg+(portraits.length?' Your current project is unchanged.':''));
    return;
  }finally{ready()}
  const name=safeName(DownloadNames.projectBase(file.name)),apply=()=>loadWorkspace(saved,name);
  if(!portraits.length){apply();return}
  dialog('Replace current project?','Opening “'+name+'” will replace the photos and edits in this tab. If you want to keep them, cancel and choose Save project first.','Open project',apply);
  $('cancel').focus();
}
on('openProject',()=>$('projectFile').click());
$('projectFile').onchange=()=>{
  const file=$('projectFile').files[0];$('projectFile').value='';openProject(file);
};
function importFiles(files){
  if(files.some(f=>/\.zip$/i.test(f.name)||['application/zip','application/x-zip-compressed'].includes(f.type))){
    if(files.length!==1){notice('Open one project ZIP at a time, then add photos separately.');return}
    openProject(files[0]);
  }else add(files);
}
for(const button of document.querySelectorAll('.choose'))button.onclick=resumeStart;
$('files').onchange=()=>{const files=Array.from($('files').files);$('files').value='';importFiles(files)};
on('sample',()=>{if(startReady()){queued=null;add(samples,true)}});
on('showSamples',()=>{
  dialog('Sample photos',$('samples'));
  samples.forEach((img,index)=>{
    const matches=portraits.filter(p=>p.sampleIndex===index);
    const b=document.createElement('button'),photo=img.cloneNode();
    photo.removeAttribute('id');
    b.append(photo, sampleNames[index]+' · '+matches.length+' portrait'+(matches.length===1?'':'s'));
    b.disabled=!matches.length;
    b.onclick=()=>{
      $('dialog').close();pos=portraits.indexOf(matches[0]);switchTab(false);
      canvas.focus({preventScroll:true});
    };
    $('sampleGallery').append(b);
  });
});
on('clearSamples',()=>{
  const removed=portraits.filter(p=>p.demo),current=selected();
  portraits=portraits.filter(p=>!p.demo);
  pos=Math.max(0,portraits.indexOf(current));showEditor();
  notice('Sample portraits removed.',()=>{
    // Samples can only be opened on an empty workspace, so they always precede imports.
    removed.forEach(fitCrop);portraits.unshift(...removed);pos=portraits.indexOf(current);showEditor();
  });
});
let dragDepth=0;
window.ondragenter=e=>{if(e.dataTransfer.types.includes('Files')&&!busy&&!$('dialog').open){dragDepth++;$('drop').hidden=false}};
window.ondragover=e=>{e.preventDefault()};
window.ondragleave=()=>{if(--dragDepth<=0){dragDepth=0;$('drop').hidden=true}};
window.ondrop=e=>{e.preventDefault();dragDepth=0;$('drop').hidden=true;if(!busy&&!$('dialog').open)importFiles([...e.dataTransfer.files])};
window.onpaste=e=>{if(!busy&&!$('dialog').open&&e.clipboardData.files.length)importFiles([...e.clipboardData.files])};

// A test page uses temporary portraits. Copies and all project settings stay
// intact until the user explicitly chooses a new size.
function sheetMode(test){
  testing=test;
  if(test){
    const opts=[];
    portraits.forEach((p,i)=>{
      if(p.skipped)return;
      const name=p.demo?p.name.replace(/^Sample · /,''):p.name;
      const option=new Option((i+1)+' · '+name,i,false,p===selected());
      option.title=name;opts.push(option);
    });
    $('fitPhoto').replaceChildren(...opts);
  }
  pageIndex=0;plan();
}
on('allPrints',()=>sheetMode(false));
on('testFit',()=>{if(!testing)sheetMode(true)});
$('fitStep').onchange=$('fitPhoto').onchange=()=>plan();
function millimeters(w,h){
  const dimension=n=>number(Number(n.toFixed(3)));
  return dimension(w)+' × '+dimension(h)+' mm';
}
function planTest(pw,ph,margin){
  const source=portraits[Number($('fitPhoto').value)];
  if(!source||source.skipped){sheetMode(false);return}
  const {w,h}=dimensions(source),opening=frame(source);
  const options={pw,ph,margin,w,h,shape,step:Number($('fitStep').value),minSide:2+2*(rim+border)-.0002};
  const pages=FitSheet.plan(options),slots=pages[0]?.slots||[];
  const items=slots.map(slot=>{
    const {delta}=slot;
    const fitFrame={...opening,ow:opening.ow+delta,oh:(shape==='circle'?opening.ow:opening.oh)+delta};
    const q={...source,fitFrame};
    fitCrop(q);
    slot.label=millimeters(slot.w,slot.h)+(delta===0?' *':'');
    return q;
  });
  $('useFit').replaceChildren(new Option('Use a tested size…',''),...slots.map((s,i)=>new Option(s.label,i)));
  $('useFit').hidden=!slots.length;
  $('softSheet').hidden=!items.some(soft);
  updateText('softSheet','Some test prints may look soft. Try zooming out or using a larger photo.');
  updateText('cut2',millimeters(w,h)+' *');
  updateText('nofit','These test sizes need more space. Try a larger sheet, smaller margins or a smaller frame.');
  suggestPaper(options,pages.length,FitSheet.plan);
  pageIndex=0;
  sheetOpts={...options,pages,items,source,draw,metric:true,title:'Printable Memories · Test fit · Print at 100%'};
  preview();
}
function chooseFit(index){
  const slot=sheetOpts.pages[0]?.slots[index],source=sheetOpts.source;
  if(!slot||!source)return;
  if(!slot.delta){sheetMode(false);return}
  const text=millimeters(slot.w,slot.h);
  dialog('Use this cut size?','Use '+text+' for all prints? Prints can still face either way. The white border and extra per edge stay the same.','Use size',()=>{
    const before={ow,oh,preset:$('preset').value,orientation:source.orientation};
    const chosen=direction(source);
    ow+=slot.delta;
    if(shape!=='circle')oh+=slot.delta;
    if(shape!=='circle'&&direction(source)!==chosen)source.orientation=chosen;
    $('preset').value='custom';
    pos=portraits.indexOf(source);switchTab(false);refreshSize();
    notice('New cut size · '+text,()=>{
      ({ow,oh}=before);source.orientation=before.orientation;
      $('preset').value=before.preset;refreshSize();
    });
  });
}
$('useFit').onchange=()=>{
  const {value}=$('useFit');$('useFit').value='';
  if(value!=='')chooseFit(Number(value));
};
function plan(){
  exportStatus();
  pressed($('testFit'),testing);pressed($('allPrints'),!testing);
  $('fitOptions').hidden=!testing;$('useFit').hidden=true;
  updateText('pickhint',testing?'Select a size to use it':'Select a photo to adjust');
  const [pw,ph]=$('orientation').selectedIndex?[...papers[$('paper').value]].reverse():papers[$('paper').value];
  if(testing){planTest(pw,ph,Number($('margin').value));return}
  updateText('nofit','These cutouts are too large for the paper. Choose a larger sheet or reduce the frame size.');
  const items=portraits.flatMap(p=>p.skipped?[]:Array(p.qty).fill(p));
  const options={...dimensions(),pw,ph,margin:Number($('margin').value),count:items.length,items,orientationOf:direction};
  const low=portraits.filter(p=>!p.skipped&&soft(p)).length;
  $('softSheet').hidden=!low;
  updateText('softSheet',low+(low===1?' crop':' crops')+' may print soft. Try zooming out or using a larger photo.');
  const pages=planPrints(options);
  const {w,h}=dimensions(items[0]);
  const mixed=items.some(p=>dimensions(p).w!==w);
  updateText('cut2',mixed?measure(w)+' × '+measure(h)+' and '+label(h,w):label(w,h));
  suggestPaper(options,pages.length);
  pageIndex=clamp(pageIndex,0,Math.max(0,pages.length-1));
  sheetOpts={...options,pages,draw,metric:PrintSizes.metricPaper($('paper').value),title:'Printable Memories · Print at 100%'};
  preview();
}
function suggestPaper(options,total,planner=planPrints){
  const tip=$('fitTip'),rotation=$('orientation').selectedIndex?0:1;
  tip.hidden=true;tip.onclick=null;
  if(total===1)return;
  const turned=planner({...options,pw:options.ph,ph:options.pw}).length;
  if(turned&&(!total||turned<total)){
    const saved=total-turned;
    tip.textContent='Use '+(rotation?'landscape':'portrait')+(total?' to save '+saved+' sheet'+(saved===1?'':'s'):' to fit this size');
    tip.onclick=()=>{$('orientation').selectedIndex=rotation;pageIndex=0;plan()};
  }else if(!total){
    const {margin}=options,{w,h}=testing?options:dimensions(options.items[0]);
    const choices=[];
    for(const option of $('paper').options){
      const [pw,ph]=papers[option.value];
      const fits=(x,y)=>testing?planner({...options,pw:x,ph:y}).length>0:w+2*margin<=x+1e-8&&h+2*margin<=y+1e-8;
      const upright=fits(pw,ph);
      if(upright||fits(ph,pw))choices.push({option,area:pw*ph,turn:upright?0:1});
    }
    if(!choices.length)return;
    const {option,turn}=choices.sort((a,b)=>a.area-b.area)[0];
    tip.textContent='Switch to '+option.text.split(' · ')[0]+' paper ('+(turn?'landscape':'portrait')+')';
    tip.onclick=()=>{$('paper').value=option.value;$('orientation').selectedIndex=turn;$('paper').onchange()};
  }else return;
  tip.hidden=false;
}
function preview(){
  if(!sheetOpts||$('printing').hidden)return;
  const {pw,ph,pages,items}=sheetOpts,n=pages.length,c=$('sheet');
  c.hidden=!n;$('nofit').hidden=!!n;
  $('previous').disabled=!pageIndex;$('next').disabled=pageIndex>=n-1;
  $('previous').hidden=$('next').hidden=n<2;$('pickhint').hidden=!n;
  $('pdf').disabled=$('jpg').disabled=!n;
  updateText('page',n?testing?'Test fit':'Sheet '+(pageIndex+1)+' of '+n:'No fit');
  updateText('paperlabel',$('paper').selectedOptions[0].textContent);
  updateText('summary',testing?items.length+' test sizes':items.length+' cutout'+(items.length===1?'':'s'));
  $('turnNote').hidden=!pages[pageIndex]?.slots.some(slot=>slot.turned);
  const scale=sheetOpts.metric?'20 mm':'1-inch';
  updateText('measurement',n&&pages.every(page=>page.bar)?'Check the '+scale+' line with a ruler.':'Measure a test cutout with a ruler.');
  $('jpg').lastChild.textContent=testing?' Save test sheet as JPEG':n>1?' Save sheet '+(pageIndex+1)+' as JPEG':' Save sheet as JPEG';
  $('pdf').lastChild.textContent=testing?' Download test PDF':n>1?' Download PDF · '+n+' sheets':' Download PDF';
  if(!n)return;
  const stage=$('paperstage'),sc=Math.min((stage.clientWidth-30)/pw,(stage.clientHeight-22)/ph);
  if(sc<=0)return;
  c.style.width=pw*sc+'px';c.style.height=ph*sc+'px';c.width=Math.round(pw*sc*2);c.height=Math.round(ph*sc*2);
  const ctx=c.getContext('2d');ctx.scale(c.width/pw,c.height/ph);paintSheet(ctx,{...sheetOpts,pageIndex});
}
for(const id of ['paper','orientation','margin'])$(id).onchange=()=>{
  if(id==='paper')remember({paper:$('paper').value});
  pageIndex=0;plan();
};
on('previous',()=>{pageIndex--;exportStatus();preview()});on('next',()=>{pageIndex++;exportStatus();preview()});
function atCursor(e){
  if(!sheetOpts?.pages.length)return -1;
  const {pw,ph,pages,items}=sheetOpts,box=$('sheet').getBoundingClientRect();
  const u=pw*(e.clientX-box.left)/box.width,v=ph*(e.clientY-box.top)/box.height;
  const hit=pages[pageIndex].slots.findIndex(({x,y,w,h})=>{
    const dx=2*(x-u)/w,dy=2*(y-v)/h;
    return (shape==='rect'?Math.max(Math.abs(dx),Math.abs(dy)):Math.hypot(dx,dy))<=1;
  });
  if(hit<0||testing)return hit;
  const preceding=pages.slice(0,pageIndex).reduce((n,page)=>n+page.slots.length,0);
  return portraits.indexOf(items[preceding+hit]);
}
$('sheet').onpointermove=e=>{$('sheet').style.cursor=atCursor(e)<0?'default':'pointer'};
$('sheet').onclick=e=>{
  const i=atCursor(e);
  if(testing){if(i>=0)chooseFit(i);return}
  if(i>=0){pos=i;switchTab(false);canvas.focus({preventScroll:true})}
};
function exportStatus(kind){
  $('support').hidden=!kind;
  const prefix=kind==='pdf'?'PDF ready · ':kind==='jpg'?'JPEG ready · ':'';
  updateText('printStatus',prefix+'Print at Actual Size (100%)');
}
async function save(kind){
  if(busy||!sheetOpts?.pages.length)return;
  dismiss();progress('Preparing '+(kind==='jpg'?'JPEG':'PDF')+'…');await wait();
  try{
    const blob=await makePrint({...sheetOpts,kind,pageIndex,progress:(done,total)=>progress('Preparing print · '+done+' of '+total)});
    const page=testing?'-Test-fit':kind==='jpg'&&sheetOpts.pages.length>1?'-sheet-'+(pageIndex+1):'';
    download(blob,DownloadNames.make('Printable-Memories'+page,kind));
    exportStatus(kind);
  }catch(e){exportStatus();notice('Export failed. Try fewer copies or a smaller sheet.');console.error(e)}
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
  clearTimeout(resize);resize=setTimeout(()=>{if(portraits.length&&!$('editor').hidden){thumbnails();select(pos)}},120);
});
})();

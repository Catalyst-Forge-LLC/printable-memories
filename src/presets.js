// The keys and native units identify presets in saved projects. Width and
// height measure the opening. Only the ornament adds a rim by default.
globalThis.PrintSizes=(()=>{
  'use strict';
  const unitSize={mm:1,cm:10,in:25.4};
  const papers={
    '4':[101.6,152.4],'5':[127,177.8],'8':[203.2,254],us:[215.9,279.4],
    '9':[90,130],'10':[100,150],'13':[130,180],'15':[150,200],
    a6:[105,148],a5:[148,210],a4:[210,297],a3:[297,420],
    jisb5:[182,257],jpL:[89,127],jp2L:[127,178]
  };
  const metricPaper=key=>!['4','5','8','us'].includes(key);

  // Localize only the decimal mark. Keep Latin digits and full input
  // precision, with no grouping characters that could be read as decimals.
  let decimal='.';
  try{
    const fmt=new Intl.NumberFormat(globalThis.navigator?.language,{numberingSystem:'latn',useGrouping:false});
    if(fmt.formatToParts(1.5).some(p=>p.type==='decimal'&&p.value===','))decimal=',';
  }catch{/* Keep dot notation in browsers without locale data. */}
  const number=n=>String(n).replace('.',decimal);
  const presets=new Map();
  function group(title,shape,unit,name,rows){
    for(const [key,w,h=w,rim=0,label=name] of rows){
      if(presets.has(key))throw new Error('Duplicate print size key '+key);
      presets.set(key,{group:title+' ('+unit+')',shape,unit,name:label,w,h,rim});
    }
  }
  group('Wallet prints','rect','in','Wallet',[
    ['mini',1.75,2.5,0,'Mini wallet'],['wallet2',2,3],['wallet',2.5,3.5]
  ]);
  group('Oval frames','oval','mm','Oval',[
    ['ornament',31,38,1,'Ornament'],['oval10',10,14],['oval13',13,18],['oval15',15,20],
    ['oval18',18,25],['oval20',20,25],['oval25',25,35],['oval30',30,40]
  ]);
  group('Oval frames','oval','in','Oval',[
    ['oval-0.5x0.75in',.5,.75],['oval-0.625x0.875in',.625,.875],['oval-0.75x1in',.75,1],
    ['oval-1x1.25in',1,1.25],['oval-1x1.5in',1,1.5],['oval-1.25x1.5in',1.25,1.5],
    ['oval-1.25x1.75in',1.25,1.75],['oval-1.5x2in',1.5,2],['oval-2x2.5in',2,2.5],
    ['oval-2x3in',2,3],['oval-2.5x3.5in',2.5,3.5]
  ]);
  group('Round frames','circle','mm','Circle',[
    ['circle12',12],['circle15',15],['circle20',20],['circle25',25],['circle30',30],
    ['circle40',40],['circle50',50]
  ]);
  group('Round frames','circle','in','Circle',[
    ['roundHalf',.5],['roundThreeQuarter',.75],['round1',1],['round125',1.25],
    ['round15',1.5],['round175',1.75],['round2',2],['round225',2.25],['round25',2.5],['round3',3]
  ]);
  group('Square prints','rect','in','Square',[
    ['square2',2],['square3',3],['square4',4],['square5',5],['square8',8]
  ]);
  group('Photo prints','rect','in','Photo',[
    ['print34',3,4],['print35',3.5,5],['print45',4,5],['print4',4,6],
    ['print5',5,7],['print68',6,8],['print8',8,10]
  ]);
  group('Photo prints','rect','cm','Photo',[
    ['photo9',9,13],['photo10',10,15],['photo13',13,18],['photo15',15,20]
  ]);
  group('ISO prints','rect','mm','',[
    ['isoA6',105,148,0,'A6'],['isoA5',148,210,0,'A5'],['isoA4',210,297,0,'A4']
  ]);
  group('Japanese photo prints','rect','mm','',[
    ['photoL',89,127,0,'L'],['photo2L',127,178,0,'2L']
  ]);

  // Fractional inches in the frame menu match a ruler. Numeric controls
  // always receive the exact decimal measurement.
  const fractions=['','⅛','¼','⅜','½','⅝','¾','⅞'];
  function inches(n){
    const i=Math.trunc(n),f=fractions[(n-i)*8];
    return f?(i||'')+f:number(n);
  }
  function label(p,landscape=false){
    const fmt=p.unit==='in'&&p.shape!=='rect'?inches:number;
    const [w,h]=landscape?[p.h,p.w]:[p.w,p.h];
    const size=p.shape==='circle'?fmt(w):fmt(w)+' × '+fmt(h);
    return p.name+' · '+size+' '+p.unit;
  }
  function paperFor(key,w,h,margin,preferred){
    // Keep finished sizes distinct from stock. A3 is the last resort for
    // large custom prints, and the next paper size for a full A4 cutout.
    let order=['4','10','5','8','a5','us','a4','a3'];
    if(presets.get(key)?.unit==='cm')order=['9','10','13','15','a5','a4','a3'];
    else if(key==='isoA4'||key==='isoA5'||key==='isoA6')order=['a6','a5','a4','a3'];
    else if(key==='photoL'||key==='photo2L')order=['jpL','jp2L','a5','jisb5','a4','a3'];
    const short=Math.min(w,h)+2*margin,long=Math.max(w,h)+2*margin;
    // Suggest larger stock for this project without replacing the user's choice.
    const known=typeof preferred==='string'&&Object.hasOwn(papers,preferred);
    if(known)order.unshift(preferred);
    const paper=order.find(k=>short<=papers[k][0]+1e-8&&long<=papers[k][1]+1e-8)||(known?preferred:'4');
    const wallet=(key==='wallet'||key==='wallet2')&&w<h;
    return {paper,landscape:long>papers[paper][0]?w>h:wallet};
  }
  return {unitSize,papers,presets,label,paperFor,metricPaper,number};
})();

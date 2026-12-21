// All sizes and positions are millimetres. Slots and the 28 x 8 mm scale
// marker use center coordinates from the top left of the physical page.
globalThis.planSheets = function planSheets({pw, ph, w, h, shape, margin, count}) {
  const gap = 1.5, tol = 1e-8;
  if (![pw, ph, w, h, margin].every(Number.isFinite) || Math.min(pw,ph,w,h) <= 0 ||
      !Number.isSafeInteger(count) || count < 1 || margin < 0 ||
      w > pw - 2*margin + tol || h > ph - 2*margin + tol) return [];
  const curved = shape === 'oval' || shape === 'circle';

  // Center separations at contact trace an ellipse of radii w,h. Offset
  // it along its unit normal by g for a genuine Euclidean cutting gap.
  function contact(a, b, dy, g) {
    if (dy >= b+g) return 0;
    if (dy <= 0) return a+g;
    let lo = 0, hi = 1;
    for (let i=0; i<32; i++) {
      const s = (lo+hi)/2, den = Math.sqrt(b*b*(1-s*s)+a*a*s*s);
      if (s*(b+g*a/den) < dy) lo=s;
      else hi=s;
    }
    const c = Math.sqrt(1-lo*lo);
    return c*(a+g*b/Math.sqrt(b*b*c*c+a*a*lo*lo));
  }

  // Consider regular grids and both orientations of a staggered lattice.
  // In the staggered lattice, successive levels alternate the even and
  // odd columns. Every second column and every second level align.
  function patterns(n, reserve=0) {
    const X=pw-2*margin-w, Y=ph-2*margin-h-reserve;
    const options=[];
    if (Y < -tol) return options;
    for (const flip of [false,true]) {
      const [x,y,a,b] = flip ? [Y,X,h,w] : [X,Y,w,h];
      const cols=Math.min(n,1+Math.floor((x+tol)/(a+gap)));
      const rows=1+Math.floor((y+tol)/(b+gap));
      for (let c=1; c<=cols; c++) {
        options.push({capacity:c*rows, c, flip, x,y,a,b, stagger:false});
      }
      if (!curved) continue;
      const limit=Math.min(n,1+Math.floor(2*(x+tol)/(a+gap)));
      for (let c=2; c<=limit; c++) {
        const minY=contact(b,a,x/(c-1),gap);
        if (minY>y+tol) continue;
        const levels=Math.max(2,1+Math.floor((y+tol)/Math.max(minY,(b+gap)/2)));
        const capacity=Math.floor(levels/2)*c+(levels%2)*Math.ceil(c/2);
        options.push({capacity,c,flip,x,y,a,b,stagger:true});
      }
    }
    return options;
  }

  // Find the roomiest version of each viable layout, keeping some
  // additional white space at the edges as insurance against printer crop.
  function size(o,n) {
    const {c,stagger,x,y,a,b}=o;
    let levels,dx,dy,unused,reverse=false;
    if (!stagger) {
      levels=Math.ceil(n/c);
      unused=c*levels-n;
      dx=a+gap+Math.min(12,(x-(c-1)*(a+gap))/(c+3));
      dy=b+gap+Math.min(12,(y-(levels-1)*(b+gap))/(levels+3));
    } else {
      const pairs=Math.floor((n-1)/c), even=Math.ceil(c/2);
      levels=2*pairs+((n-pairs*c<=even) ? 1 : 2);
      if (levels<2) return null;
      unused=Math.floor(levels/2)*c+(levels%2)*even-n;
      if (unused>0 && levels%2 && c%2) {
        reverse=true;
        unused--;
      }
      function fits(extra) {
        dx=(x-4*extra)/(c-1);
        dy=(y-4*extra)/(levels-1);
        const g=gap+extra;
        return dx>=0 && dy>=0 && (c<3 || 2*dx+tol>=a+g) &&
          (levels<3 || 2*dy+tol>=b+g) && dx+tol>=contact(a,b,dy,g);
      }
      if (!fits(0)) return null;
      let lo=0, hi=Math.min(x/4,y/4,12);
      for (let i=0; i<25; i++) {
        const m=(lo+hi)/2;
        if (fits(m)) lo=m;
        else hi=m;
      }
      fits(lo);
      dx=Math.min(dx,a+gap+12);
      dy=Math.min(dy,b+gap+12);
    }
    const width=(c-1)*dx+a, height=(levels-1)*dy+b;
    const aspect=Math.abs(Math.log((width/(x+a))/(height/(y+b))));
    const cost=aspect+unused*1.6/n+(stagger ? (c%2 ? 0.47 : 1.0) : 0);
    return {...o,levels,dx,dy,cost,reverse};
  }

  function place(o,n,reserve) {
    const {c,levels,dx,dy,stagger,flip,reverse}=o;
    const slots=[];
    for (let r=0; r<levels; r++) {
      const start=stagger ? (r+Number(reverse))%2 : 0, step=stagger ? 2 : 1;
      const available=Math.ceil((c-start)/step);
      const take=Math.min(available,n-slots.length);
      // Partial rows may be centered freely on a grid. For staggered
      // rows the centers must stay on their original lattice points.
      const offset=stagger ? start+2*Math.floor((available-take)/2) : (c-take)/2;
      for (let i=0; i<take; i++) {
        const u=(offset+i*step-(c-1)/2)*dx, v=(r-(levels-1)/2)*dy;
        slots.push({x:pw/2+(flip?v:u),y:(ph+reserve)/2+(flip?u:v)});
      }
    }
    return slots.sort((s,t)=>s.y-t.y || s.x-t.x);
  }

  // Project occupied regions onto candidate vertical lines. Preserve
  // sufficient space for the entire calibration label and end ticks.
  function marker(slots) {
    const left=margin+14, right=pw-left, top=margin+4, bottom=ph-top;
    if (left>right || top>bottom) return null;
    const xs=new Set([pw/2,left,right]);
    for (let i=1; i<16; i++) xs.add(left+(right-left)*i/16);
    let best=null;
    for (const x of xs) {
      let start=top;
      function check(end) {
        if (end<start) return;
        const y=(start+end)/2;
        const score=Math.abs(pw/2-x)+Math.min(y,ph-y+1)/5;
        if (!best || score<best.score) best={x,y,score};
      }
      const blocked=[];
      for (const p of slots) {
        const rx=Math.max(0,Math.abs(p.x-x)-14.8)/(w/2);
        if (rx>=1) continue;
        const d=4.8+(h/2)*(curved ? Math.sqrt(1-rx*rx) : 1);
        blocked.push([p.y-d,p.y+d]);
      }
      blocked.sort((a,b)=>a[0]-b[0]);
      for (const [lo,hi] of blocked) {
        check(Math.min(bottom,lo));
        start=Math.max(start,hi);
        if (start>bottom) break;
      }
      check(bottom);
    }
    return best ? {x:best.x,y:best.y} : null;
  }

  function arrange(n) {
    let fallback=null;
    const viable=[0,10].flatMap(reserve=>patterns(n,reserve)
      .filter(o=>o.capacity>=n).map(o=>size({...o,reserve},n)).filter(Boolean));
    viable.sort((a,b)=>a.cost-b.cost+0.012*(a.reserve-b.reserve));
    for (const o of viable) {
      const slots=place(o,n,o.reserve), bar=marker(slots);
      if (bar) return {slots,bar};
      if (!fallback && !o.reserve) fallback={slots,bar:null};
    }
    return fallback;
  }

  let capacity=0;
  for (const p of patterns(count)) capacity=Math.max(capacity,p.capacity);
  if (!capacity) return [];
  const pages=[];
  let full=arrange(Math.min(capacity,count));
  if (!full) return [];
  // Use available space on the last sheet to keep a ruler on every sheet.
  // Never increase the number of sheets just to make space for the ruler.
  const nSheets=Math.ceil(count/capacity),balanced=Math.ceil(count/nSheets);
  if(!full.bar && nSheets>1 && balanced<capacity) {
    const alt=arrange(balanced),rest=count%balanced;
    if(alt?.bar && (!rest || arrange(rest)?.bar)) {
      full=alt;
      capacity=balanced;
    }
  }
  for (let left=count; left>0; left-=capacity) {
    const page=left>=capacity || left===count ? full : arrange(left);
    if (!page) return [];
    pages.push({slots:page.slots.map(p=>({...p})),bar:page.bar && {...page.bar}});
  }
  return pages;
};

// Items are in print order, with skipped crops removed and copies expanded.
// A turned slot rotates the complete finished print, never the crop inside it.
globalThis.planPrints = function planPrints(options) {
  const {pw,ph,w,h,shape,margin,items}=options;
  if (!Array.isArray(items) || !items.length || (options.count!=null && options.count!==items.length)) return [];
  const count=items.length;
  if (![pw,ph,w,h,margin].every(Number.isFinite) || Math.min(pw,ph,w,h)<=0 || margin<0) return [];
  const orientationOf=options.orientationOf??(item=>item.orientation);
  const reversed=items.map(item=>{
    const orientation=orientationOf(item);
    return w!==h && (orientation==='landscape' ? w<h : orientation==='portrait' && w>h);
  });
  const nReversed=reversed.filter(Boolean).length;

  // The original grids also make efficient fallback plans for mixed prints.
  // Keeping the slot shape uniform preserves staggered ovals and tight rulers.
  function grid(flip) {
    const width=flip?h:w, height=flip?w:h;
    const pages=globalThis.planSheets({...options,w:width,h:height,count});
    let i=0;
    for (const page of pages) for (const slot of page.slots) {
      slot.w=width;
      slot.h=height;
      slot.turned=reversed[i++]!==flip;
    }
    return pages;
  }
  if (!nReversed) return grid(false);

  // Try consecutive upright rows and columns. All dimensions stay in mm.
  // A row may grow taller as prints are added. Finish it before placing it.
  const gap=1.5, tol=1e-8;
  function upright(flip) {
    const across=(flip?ph:pw)-2*margin, down=(flip?pw:ph)-2*margin;
    const pages=[];
    let rows=[],used=0;
    function finish() {
      const slots=[];
      let v=(down-used)/2+margin;
      for (const row of rows) {
        let u=(across-row.width)/2+margin;
        for (const {width,height} of row.entries) {
          const a=u+width/2, b=v+row.height/2;
          slots.push({x:flip?b:a,y:flip?a:b,w:flip?height:width,h:flip?width:height,turned:false});
          u+=width+gap;
        }
        v+=row.height+gap;
      }
      // Reserve a 28 × 8 mm ruler above the prints if it fits. Only shift
      // by the extra space needed. The bottom margin must remain intact.
      let top=ph,bottom=0;
      for (const slot of slots) {
        top=Math.min(top,slot.y-slot.h/2);
        bottom=Math.max(bottom,slot.y+slot.h/2);
      }
      let bar=null;
      if (pw-2*margin>=28 && ph-2*margin-(bottom-top)>=9-tol) {
        const shift=Math.max(0,margin+9-top);
        for (const slot of slots) slot.y+=shift;
        bar={x:pw/2,y:margin+4};
      }
      pages.push({slots,bar});
      rows=[]; used=0;
    }
    for (const swapped of reversed) {
      const width=swapped!==flip?h:w, height=swapped!==flip?w:h;
      if (width>across+tol || height>down+tol) return [];
      let row=rows[rows.length-1];
      if (row && row.width+gap+width>across+tol) row=null;
      const extra=row ? Math.max(0,height-row.height) : height+(used?gap:0);
      if (used+extra>down+tol) {
        finish();
        row=null;
      }
      if (!row) {
        if (used) used+=gap;
        row={width:0,height:0,entries:[]};
        rows.push(row);
      }
      used+=Math.max(0,height-row.height);
      row.height=Math.max(height,row.height);
      row.width+=width+(row.width?gap:0);
      row.entries.push({width,height});
    }
    finish();
    return pages;
  }

  // Minimize sheets first, then turns. Prefer rulers when costs are equal.
  let best=[],turns=Infinity,bars=0;
  function consider(pages,turned) {
    if (!pages.length) return;
    const nBars=pages.reduce((n,p)=>n+Number(!!p.bar),0);
    if (!best.length || pages.length<best.length || (pages.length===best.length &&
        (turned<turns || (turned===turns && nBars>bars)))) {
      best=pages;
      turns=turned;
      bars=nBars;
    }
  }
  consider(grid(false),nReversed);
  consider(grid(true),count-nReversed);
  if (shape==='rect' && nReversed<count) {
    consider(upright(false),0);
    consider(upright(true),0);
  }
  return best;
};

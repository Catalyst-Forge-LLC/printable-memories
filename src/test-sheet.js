// All dimensions, deltas and page coordinates are millimeters. A delta
// changes the total width and height of a cutout, once per dimension.
globalThis.FitSheet=(()=>{
  'use strict';
  const gap=2,caption=6,tol=1e-8;
  const ruler={width:30,height:9};

  function plan({pw,ph,margin,w,h,step=1,minSide=2}){
    const width=pw-2*margin,height=ph-2*margin;
    if(![pw,ph,margin,w,h,step,minSide].every(Number.isFinite) ||
      margin<0||step<=0||minSide<=0||Math.min(w,h)<minSide-tol||
      w+step===w||h+step===h||width<w-tol||height<h-tol)return [];

    // Preserve ascending sizes in reading order. With at most six cells
    // we can try every row break, including a scale in the spare corner
    // of a 2 × 3 layout on a small sheet.
    function arrange(samples){
      let best;
      for(const cells of [[...samples,ruler],[ruler,...samples]]){
        for(let breaks=0;breaks<2**(cells.length-1);breaks++){
          const rows=[];
          let row;
          cells.forEach((cell,i)=>{
            if(!i||breaks&(1<<(i-1))){
              row={cells:[],width:0,height:0};
              rows.push(row);
            }
            if(row.cells.length)row.width+=gap;
            row.cells.push(cell);
            row.width+=cell.width;
            row.height=Math.max(row.height,cell.height);
          });
          const wide=Math.max(...rows.map(r=>r.width));
          const tall=rows.reduce((n,r)=>n+r.height+gap,-gap);
          if(wide>width+tol||tall>height+tol)continue;
          // Center a compact block, keeping the ruler on a line of its own
          // when doing so doesn't crowd the prints against the margins.
          const inline=rows.some(r=>r.cells.length>1&&r.cells.includes(ruler));
          const centered=rows.some(r=>r.cells.length===1&&r.cells[0].cut?.delta===0);
          const score=Math.max(wide/width,tall/height)+(inline ? .08 : 0)-(centered ? .02 : 0);
          if(!best||score<best.score)best={score,rows,tall};
        }
      }
      if(!best)return [];
      const {rows,tall}=best;
      const extra=Math.max(0,Math.min(4,(height-tall)/(rows.length+1),
        ...rows.map(row=>(width-row.width)/(row.cells.length+1))));
      const slots=[];
      let bar,top=(ph-tall-extra*(rows.length-1))/2;
      for(const row of rows){
        let left=(pw-row.width-extra*(row.cells.length-1))/2;
        const bottom=top+row.height-caption;
        for(const cell of row.cells){
          const x=left+cell.width/2;
          if(cell===ruler)bar={x,y:top+row.height/2};
          else slots.push({...cell.cut,x,y:bottom-cell.cut.h/2,labelY:bottom+4});
          left+=cell.width+gap+extra;
        }
        top+=row.height+gap+extra;
      }
      return [{slots,bar}];
    }

    const samples=[-2,-1,0,1,2].map(n=>{
      const delta=n*step,cut={w:w+delta,h:h+delta,delta};
      return {width:Math.max(31,cut.w),height:cut.h+caption,cut};
    }).filter(({cut})=>Math.min(cut.w,cut.h)>=minSide-tol);
    const pages=arrange(samples);
    if(pages.length||samples.length<=3)return pages;
    // Fall back to a smaller, symmetric set before asking for more paper.
    const center=samples.filter(s=>Math.abs(s.cut.delta)<=step);
    return center.length===3?arrange(center):[];
  }
  return {plan};
})();

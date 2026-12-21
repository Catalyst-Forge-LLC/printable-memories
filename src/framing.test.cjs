const test = require('node:test');
const assert = require('node:assert/strict');
test.before(async()=>{await import('./framing.js')});

const frame={ow:50.8,oh:76.2,rim:0,shape:'rect'};
test('An individual orientation transposes the opening only and does not mutate the default',()=>{
  const original={...frame,rim:1};
  assert.deepEqual(PrintFraming.oriented(original,'landscape'),{...original,ow:76.2,oh:50.8});
  assert.deepEqual(PrintFraming.oriented(original,'portrait'),{...frame,rim:1});
  assert.equal(PrintFraming.oriented(original,null),original);
  const circle={...original,shape:'circle'};
  assert.equal(PrintFraming.oriented(circle,'landscape'),circle);
  const square={...original,ow:76.2};
  assert.equal(PrintFraming.oriented(square,'landscape'),square);
});
const source={width:2400,height:1800};
const faces=[{cropX:400,cropY:330,cropHeight:170,roll:-12.8},
             {cropX:690,cropY:365,cropHeight:195,roll:10}];
function make(mode,shape=frame,list=faces){
  const p={source,mode,faces:list,face:list[0]||null};
  PrintFraming.initial(p,shape);
  return p;
}
test('Framing determines how many prints a group creates, with a fallback for missed faces',()=>{
  for(const mode of ['close','portrait','wide','group','full']){
    const rows=PrintFraming.targets(faces,mode);
    assert.equal(rows.length,['group','full'].includes(mode)?1:2);
    assert.equal(rows[0].face,faces[0]);
    assert.deepEqual(PrintFraming.targets([],mode),[{face:null,mode:'full'}]);
  }
});
test('An ornament keeps the previous opening, eye leveling and cut overlap',()=>{
  const p=make('close',{shape:'oval',ow:31,oh:38,rim:1});
  assert.equal(p.a,13);
  assert.equal(p.s,38/170);
  assert.deepEqual([p.x,p.y],[400,330]);
});
test('Wallet portrait leaves space for shoulders, wider moves back, reset clears edits',()=>{
  const tight=make('close'),portrait=make('portrait'),wide=make('wide');
  assert.ok(tight.s>portrait.s && portrait.s>wide.s);
  assert.ok(tight.y<portrait.y && portrait.y<wide.y);
  assert.equal(portrait.a,0);
  const edited={...portrait,x:100,s:2,edit:{x:100},a:90};
  PrintFraming.initial(edited,frame);
  assert.deepEqual(edited,portrait);
});
test('Together fits an off-center group inside the opening without reverting to Full photo',()=>{
  for(const shape of ['rect','circle','oval']){
    const f={shape,ow:31,oh:38,rim:1},p=make('group',f);
    assert.ok(p.s>make('full',f).s);
    assert.equal(p.a,0);
    for(const face of faces){
      for(const dx of [-.47,.47])for(const dy of [-.57,.96]){
        const x=2*(face.cropX+dx*face.cropHeight-p.x)*p.s/f.ow;
        const y=2*(face.cropY+dy*face.cropHeight-p.y)*p.s/(shape==='circle'?f.ow:f.oh);
        assert.ok((shape==='rect'?Math.max(Math.abs(x),Math.abs(y)):Math.hypot(x,y))<=1.000001);
      }
    }
  }
});
test('Full photo fits every corner, including after rotation and inside a round opening',()=>{
  for(const shape of ['rect','circle','oval']){
    const f={shape,ow:31,oh:38,rim:2};
    const p=make('full',f);
    assert.equal(p.s,make('group',f,[]).s);
    for(const angle of [0,17,90]){
      p.a=angle;p.s=0;PrintFraming.constrain(p,f);
      assert.deepEqual([p.x,p.y],[source.width/2,source.height/2]);
      const a=angle*Math.PI/180;
      for(const x of [-source.width,source.width])for(const y of [-source.height,source.height]){
        const u=(x*Math.cos(a)-y*Math.sin(a))*p.s/f.ow;
        const v=(y*Math.cos(a)+x*Math.sin(a))*p.s/(shape==='circle'?f.ow:f.oh);
        assert.ok((shape==='rect'?Math.max(Math.abs(u),Math.abs(v)):Math.hypot(u,v))<=1);
      }
    }
  }
});

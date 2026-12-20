const fs=require('node:fs')
function parse(blob){
 let p=0,o={};
 function uint(){
  let x=0,shift=0
  for(;;){
   if(p>=blob.length) throw Error("wire");
   const n=blob[p++];x+=(n&127)*2**shift
   if(n<128)return x
   shift+=7
  }
 }
 while(p<blob.length){
  const k=uint(), field=k>>3, type=k&7;
  let val
  if(!type) val=uint()
  else {
    let len=type===2 ? uint() : type===1 ? 8 : type===5 ? 4 : 0;
    if(type!==2&&!len)throw Error('type '+type)
    val=blob.subarray(p,p+len);p+=len;
  }
  (o[field]??=[]).push(val)
 }
 return o;
}
const graph=parse(parse(fs.readFileSync('face_detection_yunet_2023mar.onnx'))[7][0])
const weights=Object.fromEntries(graph[5].map(buf=>{const t=parse(buf);return [String(t[8]),{dims:t[1],raw:t[9]?.[0]}]}))
let ops=graph[1].map(buf=>{
 const n=parse(buf)
 let att={}
 for(const a of n[5]??[]){
   const v=parse(a)
   att[String(v[1])]=v[3]??v[8]??String(v[4]??'')
 }
 return {ins:n[1].map(String),out:n[2].map(String)[0],op:String(n[4]),att}
})
if (process.argv[2]==='debug') for(const o of ops)console.log(o.out,o.op,o.ins[0],o.op==='Conv'?weights[o.ins[1]].dims+' '+o.att.strides :o.ins.slice(1)+' '+JSON.stringify(o.att))
const parts=[];
for(const o of ops.filter(o=>o.op==='Conv')) {
 for(const key of o.ins.slice(1)){
  const w=weights[key]
  if(!w?.raw)throw Error(key)
  parts.push(w.raw)
 }
}
const license=fs.readFileSync('NOTICE.txt','utf8').trim();
const code=fs.readFileSync('evaluate.js','utf8')
fs.writeFileSync('detector.js',code.replace('__NOTICE__',license).replace('__B64__',Buffer.concat(parts).toString('base64')))

"use strict";
const {solve}=require("./third-answer"),fs=require("node:fs");
const {inputs,tasks,values}=JSON.parse(fs.readFileSync(0,"utf8"));
const index=new Map(inputs.map((x,i)=>[x.join(),i]));
const cache=new Map(),log=[];
function fit(spec){
  const id=JSON.stringify(spec);
  if(!cache.has(id)){
    const {test,possible}=solve(spec);cache.set(id,{possible,x:test?.x});
  }
  return cache.get(id)
}
for(const kind of ["plain","offset","threshold"])values.forEach((value,j)=>{
  const observe=x=>({x,y:value[index.get(x.join())]+(kind==="offset"?3:kind==="threshold"&&x[0]>=6?7:0)});
  tasks.forEach(([given,query],k)=>{
    for(const allowOffset of [false,true])for(const active of [false,true]){
      const rows=[observe(given)],steps=[];
      for(let turn=0;turn<3;turn++){
        const choice=fit({rows,query,allowOffset});
        steps.push(choice.possible);
        if(turn===2)break;
        const fixed=[[1,1,1],[1,2,3],[3,1,2]].find(t=>!rows.some(r=>r.x.join()===t.join()));
        rows.push(observe(active&&choice.x?choice.x:fixed))
      }
      log.push([kind,j,k,allowOffset,active,steps])
    }
  })
});
process.stdout.write(JSON.stringify(log));

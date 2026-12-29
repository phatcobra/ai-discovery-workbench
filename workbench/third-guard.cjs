// Reuse the public engine. The input simulator supplies measured y values only.
const {solve,challenge}=require("./third-answer"),fs=require("node:fs");
const {inputs,tasks,values}=JSON.parse(fs.readFileSync(0,"utf8"));
const index=new Map(inputs.map((x,i)=>[x.join(),i]));
let reports=[];
for(const kind of ["plain","offset","threshold","joint"])values.forEach((v,j)=>{
  const measure=x=>({x,y:v[index.get(x.join())]+(kind==="offset"?3:
     (kind==="threshold"&&x[0]>=6)||(kind==="joint"&&x[0]>=6&&x[1]>=4)?7:0)});
  tasks.forEach(([given,query],k)=>{
    const rows=[measure(given)],fit=()=>challenge({rows,query});
    const varied=solve({rows:[...rows,measure([2,5,7])],query}).possible;
    const plan=fit().plan;
    const check=r=>r.open.length?"open":r.possible;
    const atStart=check(fit());
    rows.push(measure(plan[0]));
    const first=check(fit());
    rows.push(...plan.slice(1).map(measure));
    const end=fit();
    reports.push([kind,j,k,plan,atStart,varied,first,end.base.possible,check(end)])
  })
});
process.stdout.write(JSON.stringify(reports));

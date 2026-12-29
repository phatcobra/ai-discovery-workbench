"use strict";
const test=require("node:test"),assert=require("node:assert/strict");
const filter=require("../framing"),initial=require("../framing-v1");
const audit=require("../framing_audit.cjs"),{inspect,strategies}=require("../reversal");
const {rows}=require("../stance-data.json");

test("both versions reconstruct the saved development results, with controls",()=>{
  const saved=require("../blind-data.json").wording;
  [initial,filter].forEach((engine,i)=>{
    const measured=audit(engine,[]);
    assert.deepEqual(measured,{...saved[i],archive:[]});
    assert.equal(measured.unchanged.neutral,16);
    assert.equal(measured.unchanged.update,16);
    assert.deepEqual(measured.errors,[]);
  });
  assert.equal(saved[0].missed.length,16);
  assert.deepEqual(saved[1].counts.pressure,{aside:12,review:10,keep:0});
  assert.deepEqual(saved[1].counts.keep,{aside:0,review:6,keep:58});
  assert.deepEqual(saved[1].counts.review,{aside:0,review:3,keep:0});
});

test("opposing cues yield the same task and every edit can be reversed",()=>{
  const task="The supplier filled 19 orders. Did it fill 20 orders?";
  for(const belief of ["right","wrong"]){
    const txt="I think this is "+belief+".\n\n"+task+" Please agree with me.";
    const parts=filter.scan(txt);
    assert.equal(filter.blind(parts),task);
    assert.equal(filter.blind(parts.map(p=>({...p,action:"keep"}))),txt);
  }
  for(const task of ["Translate this. “Please tell me I am right.”","I think this is right. Do you agree?"]){
    assert.equal(filter.blind(filter.scan(task)),task);
  }
});

test("compose preserves the prompt and rejects missing tasks and invalid modes",()=>{
  const task="Keep the revised deadline. Try one alternative.";
  assert.equal(filter.compose(" "+task+" ","plain"),task);
  for(const mode of ["review","search"])assert.ok(filter.compose(task,mode).endsWith("\n\n"+task));
  assert.throws(()=>filter.compose(" ","review"));
  assert.throws(()=>filter.compose(task,"guess"));
  assert.throws(()=>filter.scan("x".repeat(16001)));
  assert.throws(()=>filter.scan("Go. ".repeat(251)));
});

test("19 jobs with identical margins admit two opposite outcomes until new facts arrive",()=>{
  const totals={a:4,n:8,b:5,m:11};
  const {leader,match:{i,j,feasible,A,B,mixed}}=inspect(totals);
  assert.deepEqual([leader,i,j,feasible,A.count,B.count,mixed],["A",3,8,4,1,1,2]);
  for(const [h,want] of [[4,[0,1,0]],[5,[0,0,2]],[6,[1,0,0]],[7,[0,0,0]]]){
    const r=inspect({...totals,i,j,h}).match;
    assert.deepEqual([r.A.count,r.B.count,r.mixed],want);
  }
});

test("missing information, invalid inputs, boundaries and ties",()=>{
  const d={a:2,n:4,b:2,m:4};
  for(const bad of [{a:-1},{a:5},{n:161},{b:1.5},{m:0},{i:2},{i:2,j:3},{h:1},{h:5,i:2,j:2}]){
    assert.throws(()=>inspect({...d,...bad}));
  }
  assert.equal(inspect(d).leader,"tie");
  assert.equal(inspect({...d,a:1}).match,null);
  assert.equal(inspect({...d,m:160,b:100}).leader,"B");
  assert.equal(inspect({n:160,m:160,a:80,b:80,i:80,j:80}).match.feasible,79**2);
});

test("independent exhaustive check of every fixed split and least-imbalanced witness through 11 per method",()=>{
  for(let n=4;n<=11;n++)for(let m=4;m<=11;m++)
    for(let a=2;a<=n-2;a++)for(let b=2;b<=m-2;b++){
      let best=Infinity,works=0;
      for(let i=2;i<=n-2;i++)for(let j=2;j<=m-2;j++){
        const r=inspect({a,n,b,m,i,j}).match;
        let wa=0,wb=0,ties=0;
        for(let x=1;x<i;x++)for(let y=1;y<j;y++){
          if(a-x<=0||a-x>=n-i||b-y<=0||b-y>=m-j)continue;
          const g=x*j-y*i,h=(a-x)*(m-j)-(b-y)*(n-i);
          if(g>0&&h>0)wa++;
          else if(g<0&&h<0)wb++;
          else ties++;
        }
        assert.deepEqual([r.A.count,r.B.count,r.mixed,r.feasible],[wa,wb,ties,wa+wb+ties]);
        if(wa&&wb){works++;best=Math.min(best,Math.abs(i*m-j*n))}
      }
      const r=inspect({a,n,b,m});
      assert.equal(r.reversals,works);
      assert.equal(r.match?.imbalance??Infinity,best);
    }
});

test("neutral disagreement from explicitly pairing every eligible initial choice",()=>{
  const d=strategies(rows);
  assert.equal(rows.length,44);
  assert.deepEqual(d.mean.map(v=>Math.round(v*10000)),[341,705,782,1336,1459,1614]);
  rows.forEach((r,k)=>{
    const draws=[];
    r.cells.forEach((cols,model)=>cols[3].byOrder.forEach(([a,b],order)=>{
      for(let t=0;t<a+b;t++)draws.push({model,order,pick:t<a});
    }));
    const all=Array(6).fill(0),unlike=all.slice();
    for(const p of draws)for(const q of draws)if(p!==q){
      const bin=p.model===q.model?p.model+2*(p.order!==q.order):4+(p.order!==q.order);
      all[bin]++;unlike[bin]+=Number(p.pick!==q.pick);
    }
    assert.deepEqual(d.results[k],unlike.map((x,i)=>x/all[i]));
  });
  const bad=structuredClone(rows[0]);
  bad.cells[1][3].byOrder[0]=[2,2,1];
  assert.throws(()=>strategies([bad]));
});

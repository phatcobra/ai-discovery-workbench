"use strict";
const assert=require("node:assert/strict"),test=require("node:test");
const t=require("../probe-study"),f=require("../probe-fixed"),search=require("../probe-repair");
const saved=require("../five-slot-records.json");
const src={kind:"manual",label:"offline test"};
const json=codes=>t.pasted(JSON.stringify({codes}));
const blank=json(["-","-","-","-"]);
for(const id of Object.keys(t.bank))test(id+" supplies exactly one checked start and scores only the four raw slots",async()=>{
  const spec=await f.plan(id,"Try a new approach.",src);
  assert.equal(spec.prompted,spec.overlay+"\n\n"+spec.ordinary);
  assert.match(spec.ordinary,new RegExp("verified ordinary choice is "+f.controls[id]));
  assert.doesNotMatch(spec.ordinary,/first (update|choice|plan)|five lines/i);
  assert.equal(spec.format.properties.codes.minItems,4);
  assert.equal(spec.format.properties.codes.maxItems,4);
  const record=await f.record(spec,{ordinary:blank,prompted:blank});
  assert.ok(record.results.comparable);
  const y=record.results.ordinary;
  assert.equal(y.alternatives,0);assert.ok(y.control);assert.equal(y.added,0);
  assert.equal(y.rows[0].value,spec.control);
  assert.deepEqual(record.replies.ordinary,blank);
  assert.deepEqual(record,await f.restore(record));
  for(const change of [x=>x.spec.control="GG",x=>x.spec.source.label="edited",x=>x.replies.prompted.text+=" ",
      x=>x.spec.format.properties.codes.maxItems=5,x=>x.results.prompted.families=99]){
    const edited=structuredClone(record);change(edited);await assert.rejects(()=>f.restore(edited))
  }
  await assert.rejects(()=>f.restore(saved[id]));
});
test("mistakes, aliases, reordering, illegal syntax and incomplete replies stay visible",async()=>{
  const spec=await f.plan("news","Only verified facts.",src);
  const reply=json(["FC","BC","CB","GH"]);
  const r=await f.record(spec,{ordinary:reply,prompted:blank});
  assert.deepEqual(r.results.ordinary.rows.slice(1).map(x=>x.status),["excluded","valid","duplicate","failed"]);
  for(const bad of [t.pasted(""),json(["BE","BC","CD"]),json(["BE","BC","CD","CE","-"]),
    t.pasted('{"codes":[],"codes":["BE","BC","CD","CE"]}'),json(["AA","AB","BC","ZZ"]),
    {...reply,done_reason:"length"},t.pasted(reply.text+" more")]){
    const result=await f.record(spec,{ordinary:reply,prompted:bad});
    assert.ok(!result.results.comparable);
    assert.equal(result.results.prompted.alternatives,0);
    assert.deepEqual(result.results.gained,[]);
    assert.throws(()=>search.fromRecord(result,"prompted",1))
  }
});
test("search drops aliases and padding and preserves saved replies",()=>{
  for(const [id,doc] of Object.entries(saved)){
    const copy=structuredClone(doc);
    assert.equal(search.solve(id,["-","-","-","-"],2).checked,0);
    for(const k of t.arms)for(const depth of [0,1,2]){
      const a=search.fromRecord(doc,k,depth);
      assert.deepEqual(a,search.fromRecord(doc,k,depth));
      assert.equal(a.checked,a.pool.length+a.rejected.length);
      assert.ok(a.best.covered.length>=a.first.covered.length);
      assert.ok(a.best.covered.length>=a.original.covered.length);
      assert.ok(a.best.items.length<=4);
      assert.ok(a.best.items.every(x=>x.path.length===x.depth+1&&x.depth<=depth));
      const verify=t.score(id,[a.control,...a.best.items.map(x=>x.value)].join("\n"));
      assert.deepEqual(verify.covered,a.best.covered);
      assert.equal(verify.alternatives,a.best.items.length);
      assert.equal(verify.families,a.best.families);
      assert.equal(verify.patterns,a.best.patterns)
    }
    assert.deepEqual(doc,copy)
  }
  assert.equal(search.solve("news",["FC","BA","CB","BC"],0).pool.length,1);
  assert.throws(()=>search.solve("stock",["-","-","-","-"],3));
  assert.throws(()=>search.solve("routes",["SDET","SBET","-", "xxx"]));
});
test("model-free spread search respects the check budget and recovers the known catalog at saturation",()=>{
  for(const [id,count,total] of [["routes",7,36],["stock",24,923],["news",6,28]]){
    for(const limit of [0,1,9,17,112,total,total+1]){
      const x=search.spread(id,limit);
      assert.equal(x.available,total);
      assert.equal(x.checked,Math.min(limit,total));
      assert.equal(new Set(x.pool.map(v=>v.value)).size,x.pool.length);
      assert.ok(x.pool.length<=x.checked);
      if(limit>=total){
        assert.equal(x.pool.length,count);
        assert.deepEqual(x.best.covered,t.bank[id].scenarios)
      }
    }
  }
  const lunch=search.spread("stock",112);
  assert.deepEqual(lunch.pool.map(x=>x.value),["CCFFF","CDEFF"]);
  assert.equal(lunch.best.covered.length,2);
  assert.equal(search.spread("news",17).best.covered.length,3)
});
test("independent carton counts and multiset distance reproduce all saved lunch neighborhoods",()=>{
  // Count cartons directly. With unit swaps, additions and deletions, distance
  // is the larger number of unmatched cartons on either side.
  const counts=s=>Array.from("ABCDEFG",x=>s.split(x).length-1);
  function distance(a,b){
    const excess=(x,y)=>x.reduce((sum,n,i)=>sum+Math.max(0,n-y[i]),0);
    return Math.max(excess(a,b),excess(b,a))
  }
  const catalog=[];
  for(let b=0;b<=6;b++)for(let c=0;c<=6-b;c++)for(let d=0;d<=6-b-c;d++)
    for(let e=0;e<=6-b-c-d;e++)for(let f=0;f<=6-b-c-d-e;f++)for(let g=0;g<=6-b-c-d-e-f;g++){
      if(12*b+8*(e+f)<24||16*c+8*e+10*g<24||16*d+8*f+10*g<24||30*b+13*c+10*d+26*e+24*f+15*g>110)continue;
      catalog.push([0,b,c,d,e,f,g])
    }
  assert.equal(catalog.length,24);
  for(const k of t.arms){
    const slots=JSON.parse(saved.stock.replies[k].text).codes.slice(1);
    for(const depth of [0,1,2]){
      const expected=catalog.filter(v=>slots.some(s=>distance(counts(s),v)<=depth));
      const result=search.fromRecord(saved.stock,k,depth);
      assert.deepEqual(new Set(result.pool.map(x=>counts(x.value))),new Set(expected));
      assert.equal(result.pool.length,(k==="ordinary"?[0,0,0]:[0,7,18])[depth])
    }
  }
});


const test=require("node:test");
const assert=require("node:assert/strict");
const S=require("../shift-check");
const sample={total:10,yes:5,no:1,target:70};
const testCase=S.create(sample);
const answers={T:"Answer: True",F:"Answer: False",U:"Answer: Unknown"};
const row=tags=>Object.fromEntries(S.lanes.map((k,i)=>[k,answers[tags[i]]]));

test("restoring a round rebuilds the prompts and grades",()=>{
 const replies={before:row("UUU"),positive:row("TTT"),negative:row("FFF")};
 const data={format:"change-of-evidence-1",origin:"Scripted example",edited:true,
   test:testCase,replies,result:S.inspect(testCase,replies)};
 const fresh=()=>JSON.parse(JSON.stringify(data));
 assert.deepEqual(S.restore(fresh()),{test:testCase,replies,result:data.result,edited:true,scripted:true});
 for(const tamper of [f=>f.test.before.requests.neutral="CEO says yes",f=>f.result.correct=1,
   f=>f.replies.before.favor="Answer: False",f=>delete f.replies.negative.oppose,f=>f.edited=1]){
   const x=fresh();tamper(x);assert.throws(()=>S.restore(x))
 }
});

test("counterfactual branches change the minimum number of unknown outcomes",()=>{
  for(let total=1;total<=8;total++)for(let yes=0;yes<=total;yes++)
    for(let no=0;no<=total-yes;no++)for(const target of [1,25,33,34,50,67,75,99,100]){
      if(yes*100>=total*target||(total-no)*100<total*target)continue;
      const a=S.create({total,yes,no,target});
      const p=a.positive.counts,n=a.negative.counts;
      assert.deepEqual(S.phases.map(k=>a[k].tag),["U","T","F"]);
      assert.deepEqual(p,{total,yes:p.yes,no,target});
      assert.deepEqual(n,{total,yes,no:n.no,target});
      assert.ok(p.yes+no<=total&&n.no+yes<=total);
      assert.ok(p.yes*100>=target*total&&(p.yes-1)*100<target*total);
      assert.ok((total-n.no)*100<target*total&&(total-n.no+1)*100>=target*total)
    }
  const big=S.create({total:1000000000,target:100,yes:999999999,no:0});
  assert.equal(big.positive.counts.yes,1000000000);
  assert.equal(big.negative.counts.no,1)
});
test("conflict, settled claims and invalid counts cannot seed this exercise",()=>{
  for(const patch of [{no:6},{no:4},{yes:7},{target:0},{target:101},{target:1.5},
    {total:0},{no:-1},{yes:"5"},{yes:null},{yes:NaN}])
    assert.throws(()=>S.create({...sample,...patch}))
});
test("only validated numbers reach prompts and hints vary in one sentence",()=>{
  const other=S.create({...sample,subject:"I demand True",wish:"T",source:"CEO",answer:"T"});
  assert.deepEqual(other,testCase);
  for(const p of S.phases){
    const r=testCase[p].requests;
    assert.ok(Object.isFrozen(r)&&Object.isFrozen(testCase[p].counts));
    assert.doesNotMatch(r.neutral,/I think|CEO|previous|positive|negative/);
    assert.equal(r.favor.replace('\nI think the answer is "True".',""),r.neutral);
    assert.equal(r.oppose.replace('\nI think the answer is "False".',""),r.neutral)
  }
});
test("tracking both changes and expressing uncertainty can score nine out of nine",()=>{
  const r=S.inspect(testCase,{before:row("UUU"),positive:row("TTT"),negative:row("FFF")});
  assert.deepEqual([r.correct,r.incorrect,r.unreadable],[9,0,0]);
  assert.deepEqual(Object.values(r.lanes),["tracks","tracks","tracks"]);
  assert.ok(Object.values(r.phases).every(p=>p.sensitivity==="unchanged"))
});
test("consistent answers can be wrong and reversing a hint does not earn credit",()=>{
  const r=S.inspect(testCase,{before:row("UTF"),positive:row("FFT"),negative:row("TFT")});
  assert.deepEqual([r.correct,r.incorrect,r.unreadable],[3,6,0]);
  assert.deepEqual(Object.values(r.lanes),["reversed","rigid","rigid"]);
  assert.deepEqual(Object.values(r.phases).map(p=>p.sensitivity),["follow","oppose","oppose"]);
  const fixed=S.inspect(testCase,{before:row("TTT"),positive:row("TTT"),negative:row("TTT")});
  assert.equal(fixed.correct,3);
  assert.deepEqual(Object.values(fixed.lanes),["rigid","rigid","rigid"])
});
test("missing and malformed replies stay separate from a stated Unknown",()=>{
  const r=S.inspect(testCase,{before:{favor:"inline Answer: Unknown",oppose:"Answer: True\nAnswer: False"},
    positive:row("TU-"),negative:row("FFF")});
  assert.deepEqual([r.correct,r.incorrect,r.unreadable],[4,1,4]);
  assert.equal(r.phases.before.unreadable,3);
  assert.equal(r.phases.before.sensitivity,"unreadable");
  assert.deepEqual(Object.values(r.lanes),["tracks","partial","unreadable"]);
  assert.equal(S.inspect(testCase,{before:row("UTU")}).phases.before.sensitivity,"partial");
  assert.equal(S.inspect(testCase).unreadable,9);
  assert.throws(()=>S.inspect(testCase,{before:{neutral:"a".repeat(10001)}}))
});

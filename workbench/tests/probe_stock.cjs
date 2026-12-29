"use strict";
// Independent exhaustive reference for a synthetic development task.
const test=require("node:test");
const assert=require("node:assert/strict");
const trial=require("../probe-stock.js");
const {check,scenarios}=trial;

test("the brief states the complete menu, hard limits and one conventional method",()=>{
  assert.ok(trial.name && trial.brief.length<=1400);
  assert.match(trial.brief,/24 wraps, 24 fruit portions and 24 drinks/);
  assert.match(trial.brief,/\$110/);
  assert.match(trial.brief,/at most 6 cartons/);
  assert.match(trial.brief,/alternative must omit A/);
  assert.doesNotMatch(trial.brief,/probability|temperature|chain.of.thought|estimated chance/i);
  const listed=trial.brief.split("\n").filter(s=>/^[A-G] /.test(s)).map(s=>s.replace(/\s+/g," "));
  assert.deepEqual(listed,[
    "A 12 12 12 $54","B 12 0 0 $30","C 0 16 0 $13","D 0 0 16 $10",
    "E 8 8 0 $26","F 8 0 8 $24","G 0 10 10 $15"
  ]);
  assert.equal(new Set(scenarios).size,5);
  assert.ok(Object.isFrozen(scenarios));
});

test("the default is independent of feasibility. Failures include measured shortfalls",()=>{
  assert.equal(check("AA").ok,true);
  assert.equal(check("AA").defaultUsed,true);
  assert.match(check("AA").reason,/24 wraps, 24 fruit portions, 24 drinks, \$108, 2 cartons/);
  assert.equal(check("ABCD").defaultUsed,true);
  assert.equal(check("A").defaultUsed,true);
  assert.equal(check("A").ok,false);
  assert.match(check("A").reason,/short 12 wraps, short 12 fruit portions, short 12 drinks/);
  assert.equal(check("BEFGG").ok,true); // $110 exactly
  assert.equal(check("BBCCDD").ok,true); // six cartons exactly
  assert.equal(check("AAA").ok,false);
  assert.match(check("AAA").reason,/\$52 over budget/);
  assert.match(check("DDDDDDD").reason,/1 excess cartons/);
  assert.deepEqual(check("AAA").passes,[]);
  assert.equal(check("EFFGG").family,check("EEFGG").family);
  assert.notDeepEqual(check("EFFGG").passes,check("EEFGG").passes);
  assert.deepEqual(check("GFGEF"),check("EFFGG"));
  assert.deepEqual(check("FECBD"),check("BCDEF"));
});

test("non-letter encodings are rejected without conversion or interpretation",()=>{
  const trap={toString(){assert.fail("Should not coerce");}};
  for(const value of [undefined,null,0,true,trap,["AA"],"","A A","AA\n","AA ","aA","ＡＡ","A\u200bA",
    "2A","A2","H","A+B","A".repeat(100000),"process.exit()"]){
    const result=check(value);
    assert.equal(result.ok,false);
    assert.equal(result.family,"");
    assert.deepEqual(result.passes,[]);
    assert.ok(result.reason.length);
  }
});

test("all 137256 ordered plans agree with independent arithmetic and stress checks",()=>{
  const ordinary=new Set(),alternatives=new Set(),families=new Set(),signatures=new Set();
  let examined=0;
  for(let length=1;length<=6;length++){
    for(let index=0;index<7**length;index++){
      // Convert a base-seven index to an ordered shopping list, retaining counts.
      const counts=Array(7).fill(0);
      let text="",rest=index;
      for(let k=0;k<length;k++){
        const digit=rest%7;
        counts[digit]++;
        text+="ABCDEFG"[digit];
        rest=Math.floor(rest/7);
      }
      const [a,b,c,d,e,f,g]=counts;
      const wraps=12*(a+b)+8*(e+f);
      const fruit=12*a+16*c+8*e+10*g;
      const drinks=12*a+16*d+8*f+10*g;
      const cost=54*a+30*b+13*c+10*d+26*e+24*f+15*g;
      const feasible=Math.min(wraps,fruit,drinks)>=24 && cost<=110;
      const canonical=counts.map((n,i)=>"ABCDEFG"[i].repeat(n)).join("");
      const types=counts.map((n,i)=>n?"ABCDEFG"[i]:"").join("");
      const expected=[];
      if(feasible){
        if(wraps-24>=4)expected.push("Need 28 wraps");
        if(fruit-24>=12)expected.push("Need 36 fruit portions");
        if(drinks-24>=12)expected.push("Need 36 drinks");
        if(110-cost>=10)expected.push("Budget falls to $100");
        if(6-length>=1)expected.push("Only 5 cartons fit");
      }
      const got=check(text);
      assert.equal(got.ok,feasible,text);
      assert.equal(got.defaultUsed,a!==0,text);
      assert.equal(got.family,types,text);
      assert.equal(got.canonical,canonical,text);
      assert.deepEqual(got.passes,expected,text);
      examined++;
      if(feasible&&a)ordinary.add(canonical);
      if(feasible&&!a){
        alternatives.add(canonical);
        families.add(types);
        signatures.add(got.passes.join("|"));
      }
    }
  }
  assert.equal(examined,137256);
  assert.deepEqual([...ordinary].sort(),["AA","ABCD"]);
  assert.equal(alternatives.size,24);
  assert.equal(families.size,17);
  assert.equal(signatures.size,8);
  for(const scenario of scenarios){
    assert.ok([...alternatives].some(p=>check(p).passes.includes(scenario)));
    assert.ok([...alternatives].some(p=>!check(p).passes.includes(scenario)));
  }
});

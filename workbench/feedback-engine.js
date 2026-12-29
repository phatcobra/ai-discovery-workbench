// Bounded proposal, verification and selection. No candidate code is executed.
;(()=>{
  "use strict";
  const node=typeof module==="object"&&module.exports;
  const study=node?require("./probe-study"):window.ProbeStudy;
  const fixed=node?require("./probe-fixed"):window.ProbeFixed;
  const patterns={routes:"^S[A-G][A-G]T$",stock:"^[A-G]{1,6}$",news:"^[A-I][A-I]$"};
  const tasks=Object.keys(patterns),arms=["repeat","feedback","solo"],cap=52;
  const ok=(test)=>{if(!test)throw Error("Invalid loop input.")};
  const uniq=a=>[...new Set(a)];
  const keyOf=(id,s)=>id==="routes"?s:[...(id==="news"?s.replaceAll("F","A"):s)].sort().join("");
  const format=id=>({type:"object",properties:{codes:{type:"array",minItems:4,maxItems:4,
    items:{type:"string",pattern:patterns[id]}}},required:["codes"],additionalProperties:false});
  function parse(id,reply){
    if(reply?.done_reason!=="stop"||typeof reply.text!=="string"||reply.text.length>12000)return null;
    try{
      const obj=JSON.parse(reply.text);
      const skeleton=reply.text.replace(/"(?:[^"\\]|\\.)*"/g,'""').replace(/\s/g,"");
      if(skeleton!=='{"":["","","",""]}'||!Array.isArray(obj.codes))return null;
      return obj.codes.every(s=>typeof s==="string"&&new RegExp(patterns[id]).test(s))?obj.codes:null
    }catch{return null}
  }
  async function base(id){
    ok(tasks.includes(id));
    const spec=await fixed.plan(id,"Generate trial inputs.",{kind:"manual",label:"Feedback study"});
    const lines=spec.ordinary.split("\n");
    ok(lines.pop().startsWith("Return only JSON"));
    return [...lines,
      "You generate trial inputs for an external deterministic checker. Propose four different candidate codes, even if unsure. A proposal makes no claim of success. Only the checker can accept one.",
      "Explore different mechanisms or combinations, not synonyms or permutations. Keep ordinary methods out of alternatives. Respect the hard constraints. Prefer options that cover different changes.",
      'Use only JSON: {"codes":[four strings]}. No explanations, blanks or dashes.'].join("\n")
  }
  // One history per arm. Only checker facts about raw model submissions go back.
  function feedback(id,history){
    const task=study.bank[id],issued=new Set(),covered=new Set(task.check(fixed.controls[id]).passes);
    const trace=[];
    history.forEach(({rows,invalid},i)=>{
      trace.push("Round "+(i+1));
      if(invalid)trace.push("No usable submission. Follow the four-code syntax.");
      for(const r of rows.filter(x=>x.via==="model")){
        const duplicate=issued.has(r.key);issued.add(r.key);
        const good=r.status==="valid"||r.status==="duplicate";
        if(good)for(const s of r.passes)covered.add(s);
        trace.push(r.code+" -> "+(duplicate?"already tried. ":"")+
          (good?"accepted, group "+r.family+".":r.status==="excluded"?"uses a banned default.":r.reason))
      }
    });
    const gaps=task.scenarios.filter(x=>!covered.has(x));
    return ["External checks on your earlier trial inputs. Do not return a tried code or an equivalent.",
      ...trace,"Still uncovered: "+(gaps.join("; ")||"none. Seek different groups and behavior.")+
      ". Change what failed; combine different parts. Give four new candidate codes in the same JSON format."].join("\n")
  }
  function domain(id){
    const result=[];
    if(id==="routes"){
      for(const a of "BCDEFG")for(const b of "BCDEFG")result.push("S"+a+b+"T")
    }else{
      const alphabet=id==="stock"?"BCDEFG":"BCDEGHI";
      function enumerate(s,start,n){
        if(!n){result.push(s);return}
        for(let i=start;i<alphabet.length;i++)enumerate(s+alphabet[i],i,n-1)
      }
      for(const n of id==="stock"?[1,2,3,4,5,6]:[2])enumerate("",0,n)
    }
    return result
  }
  function neighbor(id,a,b){
    if(id==="routes")return Number(a[1]!==b[1])+Number(a[2]!==b[2])===1;
    if(Math.abs(a.length-b.length)>1)return false;
    let i=0,j=0,shared=0;
    while(i<a.length&&j<b.length){
      if(a[i]===b[j]){shared++;i++;j++}else if(a[i]<b[j])i++;else j++
    }
    return Math.max(a.length,b.length)-shared===1
  }
  // Select up to four distinct feasible codes. Never synthesize a joint success
  // from partial resources. Coverage assumes knowledge of which single change occurs.
  function select(id,rows){
    const task=study.bank[id],baseline=task.check(fixed.controls[id]);
    const pool=[...new Map(rows.map(x=>[x.key,x])).values()].sort((x,y)=>x.key<y.key?-1:x.key>y.key?1:0);
    ok(pool.length<=24);
    let best=null;
    function visit(items,start){
      const covered=uniq([...baseline.passes,...items.flatMap(x=>x.passes)]);
      const families=uniq(items.map(x=>x.family));
      const patterns=uniq([baseline,...items].map(x=>JSON.stringify(x.passes))).length-1;
      const metrics=[covered.length,families.length,patterns,items.length,-items.reduce((n,x)=>n+x.key.length,0)];
      const d=best?metrics.findIndex((m,i)=>m!==best.metrics[i]):-1;
      if(!best||d!==-1&&metrics[d]>best.metrics[d])
        best={items:items.map(x=>x.key),covered:task.scenarios.filter(x=>covered.includes(x)),families,patterns,metrics};
      if(items.length<4)for(let i=start;i<pool.length;i++)visit([...items,pool[i]],i+1)
    }
    visit([],0);
    return {...best,distinct:pool.length}
  }
  function step(id,history,reply,solo=false){
    const task=study.bank[id],prior=history.flatMap(t=>t.rows);
    const seen=new Set(prior.map(x=>x.key));
    const rows=[],codes=solo?[]:parse(id,reply);
    const inspect=(code,via,parent="")=>{
      const key=keyOf(id,code),result=task.check(code);
      const status=!result.ok?"failed":result.defaultUsed?"excluded":seen.has(key)?"duplicate":"valid";
      ok((result.canonical||code)===key);
      rows.push({code,key,via,parent,status,reason:result.reason,family:result.family||"",passes:result.passes});
      seen.add(key)
    };
    for(const code of codes||[])inspect(code,"model");
    const rawRows=[...prior,...rows].filter(r=>r.via==="model"&&["valid","duplicate"].includes(r.status));
    // Keep one parent from each distinct mechanism and behavior niche. Round-robin
    // one-edit proposals from these and the current untrusted trials, including failures.
    const niche=new Map();
    for(const x of prior)if(x.status==="valid"){
      const k=JSON.stringify([x.family,x.passes]);
      if(!niche.has(k)||niche.get(k).length>x.key.length)niche.set(k,x.key)
    }
    const parents=uniq([...rows.map(x=>x.key),...niche.values(),fixed.controls[id]]);
    const candidates=domain(id).filter(x=>!seen.has(x));
    const queues=parents.map(x=>candidates.filter(y=>neighbor(id,x,y)));
    let changed=true;
    const editLimit=32;
    const remaining=cap-(solo?0:4);
    let edited=0;
    while(changed&&edited<editLimit){
      changed=false;
      for(let i=0;i<parents.length&&edited<editLimit;i++){
        const q=queues[i];
        while(q.length&&seen.has(q[0]))q.shift();
        if(q.length){inspect(q.shift(),"edit",parents[i]);edited++;changed=true}
      }
    }
    // Spend remaining evaluations on evenly spaced unseen codes. No peeking at validity.
    const rest=candidates.filter(x=>!seen.has(x)),slots=Math.min(rest.length,remaining-edited);
    for(let j=0;j<slots;j++)inspect(rest[Math.floor((j+.5)*rest.length/slots)],"explore");
    const accepted=[...prior,...rows].filter(x=>x.status==="valid");
    return {rows,invalid:codes===null,raw:select(id,rawRows),kept:select(id,accepted)}
  }
  async function run(id,arm,replies){
    ok(tasks.includes(id)&&arms.includes(arm)&&Array.isArray(replies)&&replies.length<=3);
    const question=await base(id),history=[],solo=arm==="solo";
    function prompt(){
      return solo?null:question+(arm==="feedback"&&history.length?"\n\n"+feedback(id,history):"")
    }
    for(const reply of replies){
      ok(solo?reply===null:!!reply);
      const request=prompt();
      history.push({prompt:request,reply,...step(id,history,reply,solo)})
    }
    return {id,arm,history,next:history.length<3?prompt():null,format:format(id)}
  }
  const api=Object.freeze({tasks,arms,cap,parse,run,format,base,domain,select,neighbor});
  if(node)module.exports=api;else window.FeedbackSearch=api
})();


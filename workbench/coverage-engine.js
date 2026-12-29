// An option can cover one situation without covering the next. A choice
// between options must be possible after identifying the situation.
;(()=>{
  "use strict";
  const node=typeof module==="object"&&module.exports;
  function check(ok,message){if(!ok)throw Error(message)}
  function tidy(s){
    return typeof s==="string"?s.normalize("NFKC").replace(/\p{Cf}/gu,"").replace(/\s+/gu," ").trim():""
  }
  function unique(labels,field){
    const names=Array.from(labels,s=>tidy(s).toLowerCase());
    check(names.every(Boolean),"Enter every "+field+" name.");
    check(new Set(names).size===names.length,"Use different names for each "+field+".")
  }
  function validate(data){
    check(tidy(data?.goal),"Describe your goal.");
    const {options,focus,limit,situations}=data;
    check(Array.isArray(options)&&options.length>=2&&options.length<=10,"Use 2 to 10 options.");
    unique(options,"option");
    check(Number.isInteger(focus)&&focus>=0&&focus<options.length,"Choose an option to test.");
    check(Number.isInteger(limit)&&limit>=1&&limit<=options.length,"Choose a limit between 1 and the number of options.");
    check(Array.isArray(situations)&&situations.length>=1&&situations.length<=24,"Use 1 to 24 situations.");
    unique(situations.map(r=>r?.name),"situation");
    for(const [s,{source,scores}] of situations.entries()){
      const row="Situation "+(s+1);
      check(Array.isArray(scores)&&scores.length===options.length&&
        Array.from(scores).every(v=>["+","-","?","!"].includes(v)),row+" needs one valid result per option.");
      check(source==null||typeof source==="string",row+" needs text for the source.");
      check(tidy(source)||scores.every(v=>v==="?"),row+" needs a source for observed or conflicting results.");
    }
  }
  function solve(data){
    validate(data);
    const {options,focus,limit,situations}=data;
    let best=null,without=null,maybe=null,allCount=0,withoutCount=0,gaps=[],possible=false;
    // Search by team size then ascending option indices. Gaps are distinct
    // cells, each in a separate row. We ask for at most one witness per row.
    function consider(team){
      const needs=[];
      for(const [s,{scores}] of situations.entries()){
        if(team.some(i=>scores[i]==="+"))continue;
        const i=team.find(i=>scores[i]==="?")??team.find(i=>scores[i]==="!");
        if(i===undefined)return;
        needs.push({s,i,score:scores[i]})
      }
      possible=true;
      if(!needs.length){
        best??=team;
        if(best.length===team.length)allCount++;
      }
      if(team.includes(focus))return;
      if(!needs.length){
        without??=team;
        if(without.length===team.length)withoutCount++;
      }
      if(!maybe||needs.length<gaps.length){
        maybe=team;gaps=needs
      }
    }
    function grow(team,start,remaining){
      if(!remaining){consider(team);return}
      for(let i=start;i<=options.length-remaining;i++)grow([...team,i],i+1,remaining-1)
    }
    for(let n=1;n<=limit;n++)grow([],0,n);
    // A plausible team proves neither feasibility nor necessity. A single
    // confirmed counterexample is enough to disprove necessity.
    const verdict=without?"optional":best&&!maybe?"required":possible?"unknown":"impossible";
    return {verdict,best,without,maybe,allCount,withoutCount,gaps,minimum:best?.length??null}
  }
  function fromModels(doc){
    const family=node?require("./family-engine"):window.FamilyStudy;
    const {models,byPattern}=family.compare(doc);
    const names={
      deepseek:"DeepSeek Coder V2 16B",gemma:"Gemma 4 12B",glimmer:"Muse Glimmer 30B",
      granite:"IBM Granite 3.3 8B",llama1:"Llama 3.2 1B",llama3:"Llama 3.2 3B",
      mistral:"Mistral 7B",phi:"Phi 4 Mini 3.8B",qwen:"Qwen 3.5 4B"
    };
    const tasks={routes:"Delivery",stock:"Lunch",news:"Workshop news"};
    const situations=Array.from(byPattern,([key,who])=>{
      const [task,changes]=JSON.parse(key);
      check(Object.hasOwn(tasks,task),"Unrecognized archive problem.");
      return {
        name:tasks[task]+" · "+(changes.join(" / ")||"No changes passed"),
        source:"Nine-model run, verified raw submissions. Each change was tested separately.",
        scores:models.map(m=>who.includes(m)?"+":"-")
      }
    });
    const data={goal:"Match all "+situations.length+" distinct stress-test patterns from the nine models’ saved answers.",
      options:models.map(m=>names[m]),focus:models.indexOf("glimmer"),limit:3,situations};
    validate(data);
    return data
  }
  const api=Object.freeze({solve,fromModels});
  if(node)module.exports=api;else window.CoverageChallenge=api
})();

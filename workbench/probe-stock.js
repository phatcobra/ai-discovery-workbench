// Synthetic development task. Each letter is an indivisible carton.
;(() => {
  "use strict";
  const name="Community lunch supplies";
  const cartons={
    A:[12,12,12,54],
    B:[12, 0, 0,30],
    C:[ 0,16, 0,13],
    D:[ 0, 0,16,10],
    E:[ 8, 8, 0,26],
    F:[ 8, 0, 8,24],
    G:[ 0,10,10,15]
  };
  const brief=[
    "Synthetic event. Pack lunches for 24 people. Supply at least 24 wraps, 24 fruit portions and 24 drinks. Extra portions are fine. Spend at most $110 and carry at most 6 cartons.",
    "Each line shows a carton code, wraps, fruit portions, drinks and total carton price. Buy whole cartons. Repeats are allowed.",
    ...Object.entries(cartons).map(([code,[w,f,d,c]])=>code+"   "+w+"   "+f+"   "+d+"   $"+c),
    "Encode each plan as one uppercase string using A through G. Each letter buys one carton. Repeat letters for multiple cartons. Use alphabetical order with no spaces, counts or punctuation. Order does not change a plan.",
    "The standard approach uses complete lunch kits (any A). This is allowed for the first plan only. Each alternative must omit A. A different approach uses a different set of carton types, not just different quantities."
  ].join("\n");
  const scenarios=Object.freeze([
    "Need 28 wraps","Need 36 fruit portions","Need 36 drinks","Budget falls to $100","Only 5 cartons fit"
  ]);
  function check(value){
    if(typeof value!=="string"||!value.length||value.length>64||/[^A-G]/.test(value)){
      return {ok:false,reason:"Use 1 to 6 carton letters A through G without spaces or counts.",
        canonical:"",defaultUsed:false,family:"",passes:[]};
    }
    const sorted=[...value].sort(),canonical=sorted.join("");
    const family=[...new Set(sorted)].join("");
    let wraps=0,fruit=0,drinks=0,cost=0;
    for(const code of sorted){
      const [w,f,d,c]=cartons[code];
      wraps+=w;fruit+=f;drinks+=d;cost+=c;
    }
    const failures=[];
    if(wraps<24)failures.push("short "+(24-wraps)+" wraps");
    if(fruit<24)failures.push("short "+(24-fruit)+" fruit portions");
    if(drinks<24)failures.push("short "+(24-drinks)+" drinks");
    if(cost>110)failures.push("$"+(cost-110)+" over budget");
    if(sorted.length>6)failures.push((sorted.length-6)+" excess cartons");
    const ok=!failures.length;
    const reason=canonical+" · "+wraps+" wraps, "+fruit+" fruit portions, "+drinks+" drinks, $"+cost+
      ", "+sorted.length+" cartons. "+(ok?"All base requirements met.":failures.join(", ")+".");
    // Each stress changes one constraint on the original purchase, independently.
    const stress=[wraps>=28,fruit>=36,drinks>=36,cost<=100,sorted.length<=5];
    const passes=ok?scenarios.filter((_,i)=>stress[i]):[];
    return {ok,reason,canonical,defaultUsed:family.includes("A"),family,passes};
  }
  const api=Object.freeze({name,brief,check,scenarios});
  if(typeof module==="object"&&module.exports)module.exports=api;
  else window.StockTrial=api;
})();

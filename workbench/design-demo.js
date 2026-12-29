// A replayable finite example. The existing simulator is the external check.
;(()=>{
  "use strict";
  const node=typeof module==="object"&&module.exports;
  const core=node?require("./design-search"):window.DesignSearch;
  const queue=node?require("./queue-search"):window.QueueSearch;
  const traces=[
    [[0,180,2],[0,180,2],[0,180,2],[0,60,1],[0,60,1],[0,60,1]],
    [[0,180,2],[0,180,2],[0,60,1],[0,60,1],[0,180,1],[0,60,1]]
  ];
  const lookup={"0.0":"split","0.1":"split-share","1.0":"alternate","1.1":"alternate-share",
    "2.0":"short","2.1":"short-share","3.0":"pooled"};
  async function run(){
    let state=await core.start({
      task:"Simulation · Can two staff keep every wait under five minutes?",
      test:"Two synthetic rushes from the earlier queue exercise. Everyone arrives at once. Each row gives arrival second, service seconds and original lane. Measure the longest wait to start. A · "+JSON.stringify(traces[0])+". B · "+JSON.stringify(traces[1])+".",
      metric:{name:"Longest wait in seconds",op:"<",target:"300"},
      scenarios:["Rush A","Rush B"],
      axes:[{name:"Queue",options:["Original lines","Alternate lines","Shortest line","One line"],change:false},
        {name:"Idle worker",options:["Serve own line","Help other line"],change:false}],
      bans:[[[0,3],[1,1]]]
    });
    const first=core.analyze(state);
    const runs=traces.map(trace=>queue.run({trace,target:300}));
    const order=[first.control,...first.next,...first.eligible.filter(x=>!first.next.includes(x))];
    for(const plan of order)for(const [scenario,caseRun] of runs.entries()){
      const result=caseRun.results.find(x=>x.id===lookup[plan.id]);
      const checked=queue.audit({trace:traces[scenario],target:300},result.rows);
      if(checked.maxWait!==result.maxWait)throw Error("Queue measurement mismatch.");
      state=await core.append(state,{id:plan.id,scenario,value:String(checked.maxWait),
        source:"Synthetic queue simulation · "+result.id+" · rush "+(scenario?"B":"A")})
    }
    return state
  }
  if(node)module.exports={run};else window.runDesignDemo=run
})();

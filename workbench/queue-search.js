// Offline, synthetic lunch-counter exercise. The only resource is two identical
// servers. Moving between queues takes no time. Scores are for waiting to start.
;(() => {
  "use strict";
  const insist = (ok, message) => { if (!ok) throw Error(message); };
  const int = (n, lo, hi) => Number.isInteger(n) && lo <= n && n <= hi;

  function example(stressed = false) {
    const trace = Array.from({length:7}, () => [0,90,1]);
    trace.push([0,90,2]);
    if (stressed) trace.push([0,90,2]);
    return {trace, target:300};
  }

  function read(spec) {
    insist(spec && typeof spec === "object" && Object.keys(spec).length === 2 &&
      Object.hasOwn(spec,"trace") && Object.hasOwn(spec,"target"),
      "Provide just the arrival list and wait target. Staffing is fixed at two.");
    const {trace,target} = spec;
    insist(int(target,1,3600), "Enter a whole wait target from 1 to 3600 seconds.");
    insist(Array.isArray(trace) && int(trace.length,1,100), "Enter 1 to 100 students.");
    const people = Array.from(trace,(row,i) => {
      insist(Array.isArray(row) && row.length === 3 && int(row[0],0,86400) &&
        int(row[1],1,3600) && int(row[2],1,2),
        "Student "+(i+1)+" needs whole seconds for arrival (0–86400) and service (1–3600), then lane 1 or 2.");
      return {id:i+1,arrival:row[0],duration:row[1],lane:row[2]};
    });
    return {people,target};
  }

  // Separate accounting pass. Match every ID to its original work requirement,
  // even when rows are supplied out of order. Recompute all reported waits.
  function score(people,target,rows) {
    insist(Array.isArray(rows) && rows.length === people.length,"Missing or extra students.");
    const seen = new Set(), free = [0,0];
    let maxWait = 0, totalWait = 0, failures = 0;
    for (const r of [...rows].sort((a,b) => a.start-b.start)) {
      insist(int(r.id,1,people.length) && !seen.has(r.id),"Unknown or repeated student.");
      seen.add(r.id);
      const person = people[r.id-1];
      insist(r.arrival===person.arrival && r.duration===person.duration && r.lane===person.lane,
        "A student or their service time changed.");
      insist(int(r.counter,1,2) && Number.isSafeInteger(r.start) &&
        r.start >= r.arrival && r.start >= free[r.counter-1],"Invalid counter, early start or overlapping service.");
      const wait = r.start-person.arrival;
      insist(Number.isSafeInteger(r.end) && r.end===r.start+person.duration && r.wait===wait,
        "Incorrect end time or wait.");
      free[r.counter-1] = r.end;
      totalWait += wait;
      insist(Number.isSafeInteger(totalWait),"Wait total too large.");
      maxWait = Math.max(maxWait,wait);
      if (wait >= target) failures++;
    }
    return {maxWait,totalWait,failures,pass:failures===0};
  }

  function audit(spec,rows) {
    const {people,target}=read(spec);
    return score(people,target,rows);
  }

  // Three arrival rules, each with and without a single change to how idle
  // staff work. The final control uses one common first-come, first-served line.
  const assignments = [
    ["split","Original lines","Students join their original line."],
    ["alternate","Alternate lines","Assign arrivals to lines 1 and 2 in turn, starting with 1."],
    ["short","Shorter line","Join the shorter line, counting anyone being served. Ties go to line 1."]
  ];
  const policies = assignments.flatMap(([id,label,rule]) => [false,true].map(share => ({
    id:id+(share?"-share":""), parent:share?id:id==="split"?null:"split", assignment:id, share,
    label:label+(share?" + help":""),
    rule:rule+(share?" When their line is empty, staff take the first person in the other line.":" Staff serve only their own line.")
  })));
  policies.push({id:"pooled",parent:"split",assignment:"pooled",share:false,
    label:"One line",rule:"The next free counter takes the first student from a single shared line."});

  function simulate(ordered,policy) {
    const queues = [[],[]], free = [0,0], rows = [];
    let next = 0, now = ordered[0].arrival;
    while (rows.length < ordered.length) {
      // At each event, finish service, admit all arrivals in input order, then
      // dispatch counter 1 before counter 2. No policy sees future arrivals
      // or the time a student will need. Service duration is used at start only.
      while (next < ordered.length && ordered[next].arrival === now) {
        const student = ordered[next];
        const size = i => queues[i].length + Number(free[i] > now);
        const lane = policy.assignment === "split" ? student.lane-1 :
          policy.assignment === "alternate" ? next%2 :
          policy.assignment === "short" ? Number(size(0)>size(1)) : 0;
        queues[lane].push(student);
        next++;
      }
      for (const counter of [0,1]) {
        if (free[counter] > now) continue;
        let q = policy.assignment === "pooled" ? 0 : counter;
        if (!queues[q].length && policy.share) q = 1-q;
        if (!queues[q].length) continue;
        const student = queues[q].shift();
        free[counter] = now+student.duration;
        rows.push({...student,counter:counter+1,start:now,end:free[counter],wait:now-student.arrival});
      }
      if (rows.length < ordered.length) {
        now = Math.min(ordered[next]?.arrival ?? Infinity,...free.filter(t => t>now));
        insist(Number.isFinite(now),"A student was left behind.");
      }
    }
    return rows.sort((a,b) => a.id-b.id);
  }

  // Necessary capacity condition, independent of policy. In any window of
  // arrivals [a,b], all those students must start in [a,b+target). Starts
  // at the same counter are separated by at least the shortest service in
  // this group. Ignore all competing work, giving an optimistic upper bound.
  function certificate(ordered,target) {
    for (let i=0;i<ordered.length;i++) {
      const a=ordered[i].arrival;
      let shortest = Infinity;
      for (let j=i;j<ordered.length;j++) {
        shortest = Math.min(shortest,ordered[j].duration);
        const deadline = ordered[j].arrival+target;
        const perCounter = Math.ceil((deadline-a)/shortest);
        const count = j-i+1;
        if (count>2*perCounter) {
          return count+" students must start at or after "+a+"s and before "+deadline+
            "s. Each needs at least "+shortest+"s. Each counter can start at most "+
            perCounter+" in that time. Two counters can start at most "+(2*perCounter)+
            ". No scheduling rule can meet this target.";
        }
      }
    }
    return null;
  }

  function run(spec) {
    const {people,target}=read(spec);
    const ordered=[...people].sort((a,b) => a.arrival-b.arrival || a.id-b.id);
    const results=policies.map(policy => {
      const {id,label,rule,parent}=policy;
      const rows=simulate(ordered,policy);
      return {id,label,rule,parent,rows,...score(people,target,rows)};
    });
    // Minimise worst wait, then total wait, then keep earlier policy order.
    const best = [...results].sort((a,b) => a.maxWait-b.maxWait || a.totalWait-b.totalWait)[0];
    const proof=certificate(ordered,target);
    insist(!proof || !best.pass,"Capacity and simulation disagree.");
    return {trace:people.map(p=>[p.arrival,p.duration,p.lane]),target,results,baseline:results[0],best,proof};
  }

  // A development sweep, not a frequency model. Two lane and two duration
  // choices per person. Vary all six decisions independently for each field.
  function sweep(grading=null){
    const totals={both:0,onlyShared:0,onlyPooled:0,neither:0};
    const examples={},passed={},events=4**6;
    const metrics=[{name:"Longest wait in seconds",op:"<",target:"300"},{name:"Total wait in seconds",op:">=",target:"0"}];
    const versus={counts:{},examples:{}};
    for(let m=0;m<events;m++){
      const trace=Array.from({length:6},(_,i)=>{
        const digit=Math.floor(m/(4**i))%4;
        return [0,digit%2?180:60,digit<2?1:2]
      });
      const {results}=run({trace,target:300});
      for(const r of results)passed[r.id]=(passed[r.id]||0)+Number(r.pass);
      const a=results.find(r=>r.id==="split-share"),b=results.find(r=>r.id==="pooled");
      const group=a.pass?(b.pass?"both":"onlyShared"):(b.pass?"onlyPooled":"neither");
      totals[group]++;
      if(!examples[group])examples[group]={trace,shared:a.maxWait,pooled:b.maxWait}
      if(grading){
        const reference={name:b.label,source:"One-line simulation",
          measures:[b.maxWait,b.totalWait].map(x=>({value:String(x),prefer:"lower",minimum:"0"}))};
        const {status}=grading.compare(metrics,reference,[String(a.maxWait),String(a.totalWait)],"Two-line simulation");
        versus.counts[status]=(versus.counts[status]||0)+1;
        if(!versus.examples[status])versus.examples[status]={trace,shared:[a.maxWait,a.totalWait],pooled:[b.maxWait,b.totalWait]}
      }
    }
    return {events,passed,totals,examples,...(grading?{versus}:{})}
  }
  const api=Object.freeze({example,run,audit,sweep});
  if (typeof window!=="undefined") window.QueueSearch=api;
  if (typeof module!=="undefined" && module.exports) module.exports=api;
})();

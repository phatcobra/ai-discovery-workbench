// Synthetic development problem. The same graph supplies the brief and scorer.
;(() => {
  "use strict";
  const limit = 12;
  const minutes = new Map([
    ["SA",2],["SB",4],["SC",5],["SD",6],
    ["AE",2],["AF",7],
    ["BE",3],["BF",2],["BG",4],
    ["CE",2],["CF",5],["CG",1],
    ["DE",2],["DF",1],["DG",3],
    ["ET",4],["FT",5],["GT",4]
  ]);
  const hubs = [..."ABCDEFG"];
  const scenarios = Object.freeze(hubs.map(hub => hub+" closed"));
  const edges = Array.from(minutes, ([edge,t]) => edge+" "+t).join(", ");
  const brief = [
    "Synthetic development exercise. A courier must get from the shop S to the school T in at most "+limit+" minutes.",
    "Directed links and travel minutes (SA means S to A). "+edges+". No other links exist. Add the three link times. Transfers take zero minutes.",
    "Use exactly two hubs in between. Each choice is one plain string of four uppercase letters with no spaces or punctuation.",
    "SAET is the ordinary route. Only the first choice, a control, may use A. Alternatives must avoid A.",
    "Offer different usable routes. The dispatcher can pick a route after hearing which one hub A through G is closed. Each closure is a separate scenario. A route survives if it meets the time limit and avoids the closed hub. Aim to cover all closures across the choices. Routes may share hubs."
  ].join("\n");

  function check(value) {
    const reject = (reason,defaultUsed=false,family="") =>
      ({ok:false,reason,defaultUsed,family,passes:[]});
    if (typeof value !== "string" || value.length !== 4 || !/^S[A-G]{2}T$/.test(value))
      return reject("Expected 4 uppercase letters, S then 2 hubs A–G then T.");

    const defaultUsed = value.includes("A");
    const family = "via "+value[1];
    const times = [];
    for (let i=0;i<3;i++) {
      const edge = value.slice(i,i+2);
      if (!minutes.has(edge))
        return reject("Link "+(i+1)+" of 3 ("+edge+") has no directed service.",defaultUsed,family);
      times.push(minutes.get(edge));
    }
    const total = times[0]+times[1]+times[2];
    const trace = times.join(" + ")+" = "+total+" min. ";
    if (total>limit)
      return reject(trace+(total-limit)+" min over the "+limit+" min limit.",defaultUsed,family);
    const passes = scenarios.filter((_,i) => !value.includes(hubs[i]));
    return {ok:true,reason:trace+(limit-total)+" min to spare. Blocked at "+value[1]+" or "+value[2]+".",
      defaultUsed,family,passes};
  }
  const api = Object.freeze({name:"Delivery routes",brief,scenarios,check});
  if (typeof window!=="undefined") window.RouteTrial=api;
  if (typeof module!=="undefined" && module.exports) module.exports=api;
})();

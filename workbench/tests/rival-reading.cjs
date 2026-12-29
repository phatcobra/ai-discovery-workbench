const test=require("node:test"),assert=require("node:assert/strict");
const {check}=require("../rival-reading");
const claim="The clock opened in 2011.";

test("Two competing years earn a warning in either direction",()=>{
 const note="The clock opened in 2010, 2011.";
 assert.deepEqual(check(claim,note),{original:"T",status:"ambiguous",attempted:1,
   hits:[{from:"2011",to:"2010",index:20}]});
 assert.deepEqual(check(claim.replace("2011","2010"),note).hits,[{from:"2010",to:"2011",index:20}])
});

test("An unrelated year exposes a false alarm when sentence order changes",()=>{
 const other="The museum opened in 2010.";
 assert.deepEqual(check(claim,other+" "+claim),{original:"T",status:"clear",attempted:1,hits:[]});
 // The ordered token reader can borrow a year from a completely different event.
 assert.equal(check(claim,claim+" "+other).status,"ambiguous");
 assert.equal(check(claim,claim).status,"none");
 assert.equal(check("Red boats arrived.","Red boats arrived. There were 2.").status,"none")
});

test("False and unresolved claims cannot be promoted by a positive substitution",()=>{
 assert.deepEqual(check(claim,"The clock opened in 2010, not 2011."),
   {original:"F",status:"unsupported",attempted:0,hits:[]});
 assert.deepEqual(check(claim,"The clock opened in 2010."),
   {original:"-",status:"unsupported",attempted:0,hits:[]})
});

test("Try one occurrence at a time, with one attempt per distinct rival value",()=>{
 const claim="Red 2 blue 2";
 assert.deepEqual(check(claim,"Red 2 3 3 blue 2."),{original:"T",status:"ambiguous",
   attempted:2,hits:[{from:"2",to:"3",index:4}]});
 assert.deepEqual(check(claim,"Red 2 3 blue 2 3 3.").hits.map(h=>h.index),[4,11]);
 assert.deepEqual(check("Total 0.","Total 0 or 9007199254740993.").hits,
   [{from:"0",to:"9007199254740993",index:6}])
});

test("Skip attached units, decimal pieces, signed and formatted amounts",()=>{
 for(const value of ["01","2.5",".5","3,000","2/3","12:05","2-3","-2","+2","−2","$2","2%","A2","2kg","٢"]){
   assert.equal(check("Total 1.","Total 1 or "+value+".").status,"none",value);
   assert.equal(check("Total "+value+".","Total "+value+" or 1.").status,"none",value)
 }
});

test("An interrupted sweep never reports a clear reading",()=>{
 const many=Array.from({length:65},(_,i)=>String(i+1));
 assert.equal(check("Total 0.",many.slice(0,64).join(" ")+" Total 0.").status,"clear");
 const x=check("Total 0.",many.join(" ")+" Total 0.");
 assert.deepEqual(x,{original:"T",status:"limited",attempted:64,hits:[]});
 const y=check("Total 0.","Total 0. "+many.join(" "));
 assert.equal(y.status,"limited");assert.equal(y.hits.length,64);
 assert.equal(check("x".repeat(12001),"").status,"limited");
 assert.equal(check("x ".repeat(201),"").status,"limited");
 assert.equal(check("Total 0.","x ".repeat(1801)).status,"limited");
 assert.equal(check("Total 0.".padEnd(12000),"Total 0 12.").status,"limited");
 assert.throws(()=>check(null,claim),TypeError)
});

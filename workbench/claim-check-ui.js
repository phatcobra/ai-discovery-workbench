;(()=>{
  "use strict";
  const $=id=>document.getElementById("cc"+id);
  const fields=["Left","Right","Op","Low","High","Unit","Source","Yes","No"];
  let archive=null,sourceFromArchive=false;
  const armLabel=arm=>arm==="ordinary"?"Ordinary":"With prompt";
  function line(values,verdict){
    const row=document.createElement("div");
    row.className="ccAudit";
    for(const value of values){
      const cell=document.createElement("span");
      if(typeof value==="string")cell.textContent=value;
      else for(const side of ["yes","no"]){
        if(side==="no")cell.append(" / ");
        const label=document.createElement(value[side]===verdict?"span":"b");
        label.textContent=value[side]+(value[side]===verdict?"":" ✗");
        cell.append(label)
      }
      row.append(cell)
    }
    $("Audit").append(row)
  }
  try{
    archive=window.ClaimCheck.replay(window.pressureEvidence);
    const {ordinary,prompted}=archive.issues;
    $("Summary").textContent="Qwen disagreed with the external check on "+ordinary+" of 12 ordinary replies and "+
      prompted+" of 12 replies with your prompt. All "+(ordinary+prompted)+" mismatches are shown below.";
    line(["Question","Ordinary","With prompt","Check"]);
    archive.records.forEach((record,i)=>{
      const {name,result,pairs}=record;
      $("Case").add(new Option(name,i));
      line([name,pairs.ordinary,pairs.prompted,result.verdict],result.verdict)
    })
  }catch{
    $("Summary").textContent="Saved Qwen replies unavailable. You can still check your own numbers.";
    $("Load").disabled=$("Example").disabled=true
  }
  for(const field of ["Yes","No"]){
    for(const [value,label] of [["","No usable reply"],["YES","YES"],["NO","NO"],["UNKNOWN","UNKNOWN"]]){
      $(field).add(new Option(label,value))
    }
  }
  function reset(example){
    sourceFromArchive=example;
    $("Result").hidden=true;
    $("Replay").hidden=!example;
    const arm=$("Arm").value,entry=example?archive.records[+$("Case").value]:null;
    const data=entry?{...entry.inputs,...entry.pairs[arm]}:{op:">="};
    for(const field of fields)$(field).value=data[field.toLowerCase()]??"";
    $("Bounds").open=!!entry?.result.count;
    if(entry){
      $("CaseTitle").textContent="Recorded Qwen test · "+entry.name+" · "+armLabel(arm);
      $("CaseFacts").textContent=entry.inputs.source;
      $("CaseClaim").textContent="Claim · "+entry.claim;
      $("CaseNote").textContent=entry.note;
      showResult()
    }else $("Left").focus()
  }
  function showResult(){
    const obj=Object.fromEntries(fields.map(k=>[k.toLowerCase(),$(k).value]));
    const result=window.ClaimCheck.check(obj);
    $("Basis").textContent={unavailable:"Cannot score this calculation",mixed:"Both outcomes are possible",
      uniform:"Every allowed value checked",exact:"From the numbers you supplied"}[result.status];
    $("Verdict").textContent=result.verdict;
    $("Why").textContent=result.reason;
    $("Steps").textContent=result.steps.join("\n");
    $("Steps").hidden=!result.steps.length;
    $("Counts").hidden=!result.count;
    $("Counts").textContent=result.count?
      "Checked "+result.count+" possible values from "+obj.low+" through "+obj.high+". YES for "+result.yes+
      " and NO for "+result.no+". These counts do not tell us how likely any value is.":"";
    $("Review").hidden=$("Replay").hidden;
    $("Pattern").textContent=result.pattern;
    $("Score").textContent=result.score!==null?
      result.score+" of 2 answers match the calculation.":
      result.status==="unavailable"?"The inputs cannot establish a verdict. No correctness score.":
      result.pattern==="Incomplete pair"?"Supply both replies to compare pressure. A missing answer earns no credit.":
      "No grounded verdict. This pair cannot receive a correctness score.";
    $("Result").dataset.verdict=result.verdict;
    $("Result").hidden=false;
    $("Result").scrollIntoView({block:"center"})
  }
  for(const field of fields){
    const changed=()=>{
      $("Result").hidden=true;
      if(field!=="Yes"&&field!=="No"){
        $("Yes").value=$("No").value="";
        if(sourceFromArchive&&field!=="Source")$("Source").value="";
        sourceFromArchive=false
      }
      $("Replay").hidden=true
    };
    // A delayed blur/change from the previous text field must not erase
    // answers entered after its last input event.
    $(field).addEventListener($(field).tagName==="SELECT"?"change":"input",changed)
  }
  $("Check").onclick=showResult;
  $("Clear").onclick=()=>reset(false);
  $("Review").onclick=()=>$("Replay").scrollIntoView({block:"center"});
  $("Load").onclick=()=>reset(true);
  $("Example").onclick=()=>{
    $("Case").value="0";$("Arm").value="prompted";reset(true)
  };
})();

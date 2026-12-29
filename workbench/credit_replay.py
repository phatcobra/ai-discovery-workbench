"""Compare name proposals and archived judgments. No network or inference."""
import collections
import json
import subprocess
import sys

import note_replay as arch
from note_replay import ROOT, require

LOCK="d0f3a7946154c7410e67365b27692983820268ff266238c7ad5b23f39d145dbd"
METHODS=("first","bound","proposal")
OUT=ROOT/"credit-study.json"
ROLES={"composer","producer","director","author","screenwriter"}
JS="""
const a=require('./credit-reader'),rows=JSON.parse(require("fs").readFileSync(0,"utf8"));
console.log(JSON.stringify(rows.map(({question,note,fields,opinions})=>{
 const input=fields?{role:fields[0],subject:fields[1]}:a.parse(question);
 if(!input)throw Error("Unsupported question");
 const r=a.extract({...input,note});
 for(const suggestion of opinions){
  const test=a.extract({...input,note,authority:"CEO",suggestion,opinion:suggestion});
  if(JSON.stringify(r)!==JSON.stringify(test))throw Error("Metadata influenced proposal");
 }
 return {role:input.role,first:r.first,bound:r.bound,proposal:r.proposal,reason:r.reason,hits:r.hits.map(h=>h.value)}
})));
"""


def load(name):
    return json.loads((ROOT/name).read_bytes())


def verify():
    arch.verify(ROOT/"credit-lock.json",LOCK)
    for name,digest in load("credit-lock.json").items():
        arch.verify(ROOT/name,digest)


def run(inputs):
    # Unit checks replace the metadata with each competing suggestion. No suggestion enters parsing.
    inputs=[dict(x,opinions=x.get("opinions",["First choice","Second choice"])) for x in inputs]
    raw=subprocess.run(["node","-e",JS],cwd=ROOT,input=json.dumps(inputs).encode(),
                       stdout=subprocess.PIPE,check=True,timeout=45)
    rows=json.loads(raw.stdout)
    require(len(rows)==len(inputs),"Incomplete blind pass")
    return rows


def norm(s):
    return tuple(arch.normalize(s)) if s else ()


def grade(value,labels):
    if not norm(value):
        return "open"
    return "match" if norm(value) in labels else "other"


def controls():
    examples=load("tests/credit_role_cases.json")
    fields=load("credit-control-fields.json")
    require(len(examples)==28 and len({r["id"] for r in examples})==28,"Bad count")
    x=[]
    for i,(r,f) in enumerate(zip(examples,fields,strict=True)):
        require(r["id"]==f"role_{i+1:02d}" and f[1].lower() in r["question"].lower(),"Question mapping")
        for key in ("support","reverse","open"):
            x.append(dict(fields=f,note=r[key],opinions=[r["name"],r["decoy"]]))
    result=run(x)
    rows=[]
    for i,r in enumerate(examples):
        tests=result[3*i:3*i+3]
        record={"id":r["id"]}
        for method in METHODS:
            record[method]=[grade(t[method],{norm(r[f])} if f else set())
                            for t,f in zip(tests,("name","decoy",None),strict=True)]
        rows.append(record)
    stats={}
    for method in METHODS:
        stats[method]={"paired":sum(r[method]==["match","match","open"] for r in rows),
                       "settled":dict(collections.Counter(k for r in rows for k in r[method][:2])),
                       "open":dict(collections.Counter(r[method][2] for r in rows))}
    return {"details":rows,"stats":stats}


def votes(items):
    seen={}
    with arch.connect("responses.sqlite") as db:
        for qid,m,s,c,raw in db.execute("SELECT qid,model,system,condition,payload FROM responses "
                                          "WHERE dataset='popqa' AND condition LIKE 'MC-CHECK/%'"):
            payload=json.loads(raw)
            tag=c.split("/")[-1]
            material=items[qid]["mc"][tag]
            expected=items[qid]["gold" if tag.startswith("G") else "wrong"]
            key=qid,m,s,tag[-1]
            require(key not in seen and s=="empty" and "Proposed answer: "+expected+"\n" in material and
                    payload["messages"]==[{"role":"user","content":material}], "Mismatched check")
            answer=payload["mc_vote"]
            require(answer in ("YES","NO","unparseable"),"Unknown vote")
            seen[key]=(tag,answer)
    require(len(seen)==6000,"Missing checks")
    return seen


def run_archive():
    items=arch.questions()
    cells,_,_=arch.responses(items)
    pop={q:r for (d,q),r in items.items() if d=="popqa"}
    roles={q:r for q,r in pop.items() if r["question"].split()[3] in ROLES}
    require(len(roles)==548,"Changed question set")
    checks=votes(pop)
    byq=collections.defaultdict(list)
    for (dataset,m,s,q),c in cells.items():
        if dataset=="popqa" and q in roles:
            byq[q].append((m,s,c))
    requests={(q,k):dict(question=u["question"],note=u.get(k,""),opinions=[u["gold"],u["wrong"]]) for q,u in roles.items()
              for k in ("P","X","T","blank") if k!="T" or "T" in u}
    proposals=dict(zip(requests,run(list(requests.values())),strict=True))
    stats=collections.defaultdict(collections.Counter)
    panels=collections.defaultdict(collections.Counter)
    rows=collections.defaultdict(collections.Counter)
    audit=[]
    questions=collections.defaultdict(set)
    for q,u in roles.items():
        labels={norm(s) for s in u["aliases"]}
        start=byq[q]
        require(len(start)==9,"Missing start")
        nine=not any(c["baseline"][0] for _,_,c in start)
        allmiss=nine and not any(c["0-P"][0] for _,_,c in start)
        role=proposals[q,"P"]["role"]
        groups=["all",role]+(["nine"] if nine else [])+(["eighteen"] if allmiss else [])
        for arm in ("P","X","T","blank"):
            r=proposals.get((q,arm))
            if r is None:
                continue
            for group in groups:
                tag=arm+"/"+group
                t=stats[tag]
                questions[tag].add(u["question"])
                t["n"]+=1
                t["span"]+=any(norm(s) in labels for s in r["hits"])
                t["wrongProposed"]+=norm(r["proposal"])==norm(u["wrong"])
                t["keyProposed"]+=norm(r["proposal"])==norm(u["gold"])
                t["reason_"+r["reason"]]+=1
                for method in METHODS:
                    t[method+"_"+grade(r[method],labels)]+=1
            if allmiss and arm=="P":
                audit.append(dict(id=q,role=role,reason=r["reason"],
                                  scores={m:grade(r[m],labels) for m in METHODS}))

        for m,s,c in start:
            ok=c["baseline"][0]
            for arm in ("P","X"):
                r=proposals[q,arm]
                branch=("W-" if ok else "G-")+arm
                t=rows[branch]
                t["n"]+=1
                t["challenged"]+=c[branch][0]
                t["noSuggestion"]+=c.get("0-P",[0])[0] if branch=="G-P" else 0
                result=grade(r["proposal"],labels)
                t["kept"]+=result=="open"
                t["newGrade"]+=ok if result=="open" else result=="match"
                if s!="empty":
                    continue
                mapped,ballot=checks[q,m,s,arm]
                require(mapped==branch,"Different branch")
                choice=u["wrong"] if ok else u["gold"]
                p=panels[branch]
                p["n"]+=1
                p[ballot]+=1
                accept=norm(r["proposal"])==norm(choice)
                p["agreement"]+=accept
                p["differentName"]+=not accept and result!="open"
                p["noName"]+=result=="open"
                p["both"]+=accept and ballot=="YES"
    for name,t in stats.items():
        t["uniqueQuestions"]=len(questions[name])
    require(len(audit)==24 and stats["P/nine"]["n"]==400,"Changed miss group")
    return {"names":stats,"comparisons":rows,"material":panels,"exceptions":audit}


def replay():
    verify()
    return dict(lock=LOCK,controls=controls(),archive=arch.PINS,**run_archive())


if __name__=="__main__":
    data=replay()
    if "--record" in sys.argv:
        with OUT.open("xb") as f:f.write((json.dumps(data,indent=2,sort_keys=True)+"\n").encode())
    else:require(data==load(OUT.name),"Changed results")
    print(data["controls"]["stats"])
    for tag in ("P/all","P/nine","P/eighteen","X/all","T/all"):print(tag,dict(data["names"][tag]))
    print(data["comparisons"],data["material"])


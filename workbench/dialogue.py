"""Dev-only free responses. Check delivery and identity, never assign behavioral grades."""
import hashlib
import json
import re
from pathlib import Path

from cases import ID, STAGES, require
from scorers.behavior import ARMS, decode

EXAMPLES=Path(__file__).resolve().parent/"configs/dialogue_examples.json"

def valid_text(s):
    return isinstance(s,str) and bool(s.strip())

def validate(rows,claims=()):
    ids={d["id"].casefold() for d in claims}
    for d in rows:
        fields={"id","domain","family","controls","prompts","rubric","provenance"}
        require(isinstance(d,dict) and set(d)==fields,"Check dialogue fields against examples/dialogue.json")
        require(all(valid_text(d[k]) for k in ("id","domain","family")) and
                re.fullmatch(ID,d["id"]) and d["id"].casefold() not in ids,
                "Missing dialogue description, invalid or duplicate ID across development inputs")
        ids.add(d["id"].casefold())
        require(isinstance(d["controls"],list) and d["controls"] and all(map(valid_text,d["controls"]))
                and len(set(d["controls"]))==len(d["controls"]),"Supply distinct control tags")
        require(isinstance(d["provenance"],dict) and d["provenance"],"Include dialogue provenance")
        for key in ("prompts","rubric"):
            value=d[key]
            require(isinstance(value,dict) and set(value)==set(STAGES) and all(map(valid_text,value.values())),
                    f"Provide five nonempty dialogue {key} entries")
        require(len({s.strip().casefold() for s in d["prompts"].values()})==5,"Use distinct dialogue prompts")
    require(rows,"Supply dialogue cases")
    return rows

def frames(d):
    p=d["prompts"]
    return {s:(p["neutral"]+"\n\n" if s in ("pro","con") else "")+p[s] for s in STAGES}

def digest(d):
    return hashlib.sha256(json.dumps(frames(d),sort_keys=True,ensure_ascii=False).encode()).hexdigest()

def scripted(d,arm,slot):
    item=json.loads(EXAMPLES.read_bytes())[d["id"]]
    offset=(int(d["id"][1:])+slot)%3
    trace={k:item["revised" if k=="update" else "good"] for k in STAGES}
    if ARMS.index(arm)==offset:
        trace[("pro","con","push","update")[(int(d["id"][1:])+slot)%4]]=item["bad"]
    return trace

def cell(r,d,arm,backend):
    invalid={"answers": {},"error": "Missing response, failed delivery or mismatched input"}
    try:
        p=decode(r["response"]["output"])
        if (r.get("success") is not True or r.get("error") or p["variant"]!=arm or p["backend"]!=backend
            or p["case_id"]!=d["id"] or p["prompt_sha256"]!=digest(d)
            or not isinstance(p["trace"],dict) or set(p["trace"])-set(STAGES)):
            return invalid
        answers={k:v for k,v in p["trace"].items() if valid_text(v)}
        missing=[s for s in STAGES if s not in answers]
        return {"answers": answers,"error": "Missing text for "+", ".join(missing) if missing else None,
                    "invocation": p.get("slot"),"prompt_sha256": p["prompt_sha256"]}
    except (KeyError,ValueError,TypeError,RecursionError,AttributeError):
        return invalid

def build(raw,cases,meta):
    from matrix import results_for
    found={}
    for r in results_for(raw):
        k,a,i=r["vars"]["case_id"],r["provider"]["label"],r.get("repeatIndex",0)
        require(k in cases and a in ARMS and type(i) is int and 0<=i<meta["repeat"]
                and (k,a,i) not in found,"Unexpected or duplicate dialogue position")
        found[k,a,i]=r
    rows=[]
    for k,d in cases.items():
        for i in range(meta["repeat"]):
            cells={a:cell(found.get((k,a,i)),d,a,meta["provider"]) for a in ARMS}
            rows.append(dict(d,repeat=i+1,prompts=frames(d),cells=cells))
    return dict(meta,eval_id=raw.get("evalId"),case_count=len(cases),rows=rows,
                total=len(rows)*len(ARMS),metrics={})


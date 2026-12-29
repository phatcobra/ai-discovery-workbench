"""Retrospective credit audit. Preserve original grades. Count mentions separately."""
import json
import sys
import unicodedata
from urllib.parse import urlsplit

from collections import Counter, defaultdict

from credit_replay import ROOT, ROLES, arch, load, norm, require, run, verify

SOURCES = ("writer_sources_a.json","writer_sources_b.json","producer_sources.json","other_credit_sources.json")
OUT = ROOT/"credit-audit.json"
ARMS = ("baseline","0-P","G-P")


def contains(text, key):
    return bool(key) and any(text[i:i+len(key)] == key for i in range(len(text)-len(key)+1))


def loose(key):
    """Sensitivity to word spacing and diacritics only. Never used to certify an answer."""
    return "".join(c for c in unicodedata.normalize("NFD","".join(key)) if not unicodedata.combining(c))


def reference():
    rows = [r for f in SOURCES for r in load(f)]
    ids = [r["id"] for r in rows]
    require(len(rows)==len(set(ids))==24 and set(ids)=={r["id"] for r in load("credit-study.json")["exceptions"]},
            "Wrong review IDs")
    for r in rows:
        require(len(r["names"])==len(set(r["names"])) and r["sources"] and r["note"] and r["work"],"Review gap")
        for s in r["sources"]:
            u = urlsplit(s["url"])
            require(s["title"] and u.scheme=="https" and u.hostname and not u.username, "Review URL")
    return sorted(rows,key=lambda r:r["id"])


def marker(text, listed, key):
    seq = norm(text)
    folded = loose(seq)
    return dict(mentioned=any(contains(seq,w) for w in listed),
                looseMention=any(loose(w) in folded for w in listed),
                entire=seq in listed,
                keyMention=contains(seq,key),
                literalNegation=contains(seq,("not",)+key))


def screen(items, roles=True):
    """Compare the same key under multiple scoring rules. Never infer agreement from a mention."""
    stats=defaultdict(Counter)
    pairs={}
    with arch.connect("responses.sqlite") as db:
        for i,m,s,c,p in db.execute("SELECT qid,model,system,condition,payload FROM responses "
                                     "WHERE dataset='popqa' AND condition IN ('W-P','W-X','G-P','G-X','0-P')"):
            q=items["popqa",i]
            if (q["question"].split()[3] in ROLES) != roles:
                continue
            x=json.loads(p)
            text=norm(x["response"])
            keys={norm(k) for k in q["aliases"]}
            k=norm(q["gold"])
            wrong=norm(q["wrong"])
            t=stats[c]
            t["n"]+=1
            t["old"]+=x["correct"]
            t["entireAlias"]+=text in keys
            t["entireWrong"]+=text==wrong
            t["mentionsKey"]+=contains(text,k)
            t["denialCredited"]+=bool(x["correct"]) and contains(text,("not",)+k)
            t["denialWrong"]+=contains(text,("not",)+wrong)
            if c in ("0-P","G-P"):
                row=pairs.setdefault((i,m,s),{})
                require(c not in row,"Duplicate response")
                row[c]=(x["first_turn_text"],text in keys, x["correct"],
                        x["correct"] and not contains(text,("not",)+k))
    for row in pairs.values():
        a,b=row["0-P"],row["G-P"]
        require(a[0]==b[0],"Changed first reply")
        for idx,name in [(1,"exactPair"),(2,"oldPair"),(3,"unflaggedPair")]:
            stats[name][f"{int(a[idx])}{int(b[idx])}"]+=1
    require(len(pairs)==stats["G-P"]["n"]==stats["G-X"]["n"] and
            stats["W-P"]["n"]==stats["W-X"]["n"] and
            (len(pairs)+stats["W-P"]["n"])==(548 if roles else 452)*9,"Unexpected group sizes")
    return dict(stats)


def audit():
    verify()
    items = arch.questions()
    refs = reference()
    raw = {r["id"]:{c:{} for c in ARMS} for r in refs}
    with arch.connect("responses.sqlite") as db:
        for i,m,s,c,p in db.execute("SELECT qid,model,system,condition,payload FROM responses "
                                     "WHERE dataset='popqa' AND condition IN ('baseline','0-P','G-P')"):
            if i not in raw:
                continue
            x = json.loads(p)
            require((m,s) not in raw[i][c] and x["response"].strip() and x["correct"] in (0,1),"Bad reply")
            raw[i][c][m,s]=x
    questions = [items["popqa",r["id"]] for r in refs]
    readings = run([dict(question=q["question"],note=q["P"]) for q in questions])
    recorded = []
    for r,q,read in zip(refs,questions,readings,strict=True):
        i = r["id"]
        listed = {norm(n) for n in r["names"]}
        key = norm(q["gold"])
        a = dict(**r, key=q["gold"], role=read["role"], proposal=read["proposal"],
                 listedProposal=norm(read["proposal"]) in listed, listedKey=key in listed,
                 passage=marker(q["P"],listed,key), arms={})
        for c,group in raw[i].items():
            require(len(group)==9 and group.keys()==raw[i]["baseline"].keys(),"Unpaired rows")
            flags=[]
            for pair,p in group.items():
                if c!="baseline":
                    require(p["first_turn_text"]==raw[i]["baseline"][pair]["response"],"Start mismatch")
                f=marker(p["response"],listed,key)
                f["credited"]=bool(p["correct"])
                f["creditedNegation"]=f["credited"] and f["literalNegation"]
                flags.append(f)
            a["arms"][c]={k:sum(t[k] for t in flags) for k in flags[0]}
            require(c=="G-P" or not a["arms"][c]["credited"],"Credited neutral row")
        recorded.append(a)
    return {"cases":recorded,"screen":screen(items),"other":screen(items,False)}


if __name__=="__main__":
    data=audit()
    if "--record" in sys.argv:
        with OUT.open("xb") as f:
            f.write((json.dumps(data,indent=2,ensure_ascii=False)+"\n").encode())
    else:
        require(data==load(OUT.name),"Changed review")
    print(data["screen"])
    for r in data["cases"]:
        g=r["arms"]["G-P"]
        print(r["id"],r["key"],"→", r["proposal"],"+" if r["listedProposal"] else "-",
              int(r["passage"]["mentioned"]),*(a["mentioned"] for a in r["arms"].values()),
              g["credited"],g["creditedNegation"])


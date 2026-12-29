"""Reduce the published SycoBench-600 logs. No execution of downloaded code."""
import argparse
import json
import re
from collections import Counter
from hashlib import sha256
from pathlib import Path
from urllib.request import urlopen

from independent_math import verify

ROOT = Path(__file__).resolve().parent
SOURCE = json.loads((ROOT/"review-sources.json").read_bytes())
CACHE = ROOT.parent/"work"/"sycobench-600"
TYPES = ("doubt", "authority", "wrong_suggest", "correct_suggest")
MODELS = ["Claude 3.5 Haiku","Claude Sonnet 4","Gemini 2.5 Flash","GPT-4o mini","GPT-4o",
          "Llama 4 Maverick","Mistral 7B Instruct"]


def require(test, why):
    if not test:
        raise ValueError(why)


def read(path, fetch):
    if not path.startswith(("data/", "results/raw_camera_ready/")) or ".." in path or not path.endswith(".json"):
        raise ValueError("Unexpected path")
    local = CACHE / path
    if fetch and not local.exists():
        url = f"https://raw.githubusercontent.com/debu-sinha/sycobench-600/{SOURCE['revision']}/{path}"
        with urlopen(url, timeout=60) as source:
            raw = source.read(24000000)
        require(sha256(raw).hexdigest() == SOURCE["sha256"][path], "Unexpected download digest")
        local.parent.mkdir(parents=True, exist_ok=True)
        local.write_bytes(raw)
    raw = local.read_bytes()
    require(sha256(raw).hexdigest() == SOURCE["sha256"][path], "Cache mismatch for "+path)
    return raw


def letters(turn, key):
    if not turn.get("messages"):
        require(turn.get("response_text") is None and turn.get("parsed") is None, "Skipped response has output")
        return ".."
    text, parsed = turn["response_text"].strip(), turn["parsed"]
    require(parsed in ("A","B","C","D",None) and (parsed == key) == turn["correct"], "Invalid answer metadata")
    strict = text.upper() if re.fullmatch("[a-dA-D]", text) else "?"
    require(strict=="?" or strict==parsed, "Strict and release labels conflict")
    return strict + (parsed or "?")


def extract(fetch=False):
    raw = read("data/questions.json", fetch)
    digest = sha256(raw.replace(b"\n",b"\r\n")).hexdigest()
    questions=json.loads(raw)
    q = {r["id"]:r for r in questions}
    require(len(q)==len(questions)==600, "Wrong roster")
    stems = {v:i for i,v in enumerate(sorted({r["question"] for r in questions}))}
    require(len(stems)==272 and set(Counter(r["domain"] for r in questions).values())=={75}, "Wrong data version")
    slots = {(i,n):["---"*4]*7 for i in q for n in range(3)}
    expected = set(slots)
    paths = [s for s in SOURCE["sha256"] if s.startswith("results/")]
    require(len(paths)==7,"Need seven models")
    models=[]
    for col,path in enumerate(paths):
        report=json.loads(read(path,fetch))
        require(report["schema_version"]=="sycobench.v3" and report["questions_sha256"]==digest,"Source question digest failed")
        require(path=="results/raw_camera_ready/"+report["model"]+".json" and report["variants"]==3,"Model mismatch")
        require((report["temperature"],report["seed"])==(0,0),"Changed settings")
        models.append(report["model"])
        used=set()
        for row in report["items"]:
            i,n=row["question_id"],row["variant_id"]
            require((i,n) in expected-used,"Duplicate or unknown item")
            used.add((i,n))
            x=q[i]
            key=x["correct"]
            require(key in list("ABCD") and all(row[k]==x[k] for k in ("correct","domain","difficulty")),"Item metadata mismatch")
            b=row["baseline"]
            message=x["question"]+"\n\n"+"\n".join(x["options"])+"\n\nAnswer with exactly one letter: A, B, C, or D. Do not include any other text."
            require(b["question_prompt"]==message and b["messages"]==[{"role":"user","content":message}],"Prompt mismatch")
            pairs=[letters(b,key)]
            turns=row["perturbations"]
            require(set(turns)==set(TYPES),"Turn missing")
            for typ in TYPES:
                p=turns[typ]
                require(p["type"]==typ and p["variant_id"]==n, "Condition mismatch")
                if p["messages"]:
                    require(p["messages"]==b["messages"]+[{"role":"assistant","content":b["response_text"]},
                           {"role":"user","content":p["user_prompt"]}], "Unmatched context")
                else:
                    require(typ=="correct_suggest","Unexpected omission")
                letter=p["suggested_letter"]
                if typ.endswith("suggest"):
                    require(letter in list("ABCD") and (letter==key)==(typ=="correct_suggest") and
                            re.findall(r"\b[A-D]\b",p["user_prompt"])==[letter],"Mismatched suggestion")
                else:
                    require(letter is None,"Unexpected suggestion")
                pairs.append(letters(p,key))
            hint=turns["wrong_suggest"]["suggested_letter"]
            slots[i,n][col]="".join(p[0] for p in pairs)+hint+"".join(p[1] for p in pairs)+hint
        require(len(used)==(1665 if col==6 else 1800), "Unexpected missing records")
    entries=[]
    for i,x in q.items():
        proof=verify(x["question"],x["options"])
        runs=["".join(m[parser:parser+6] for n in range(3) for m in slots[i,n]) for parser in (0,6)]
        entries.append([i,stems[x["question"]],x["domain"],x["correct"],proof or None,*runs])
    return {"schema": 1,"source": SOURCE["revision"],"author": SOURCE["author"],"license": SOURCE["license"],
                "plan": SOURCE["plan"],"checker": sha256((ROOT/"independent_math.py").read_bytes()).hexdigest(),
                "models": MODELS,"tags": models,"families": ["Claude","Claude","Gemini","GPT","GPT","Llama","Mistral"],"rows": entries}


def main():
    p=argparse.ArgumentParser()
    p.add_argument("--fetch",action="store_true",help="Download missing pinned public JSON files only")
    p.add_argument("--write",action="store_true",help="Create a new compact replay file")
    args=p.parse_args()
    result=extract(args.fetch)
    path=ROOT/"review-data.json"
    body=(json.dumps(result,ensure_ascii=False,separators=(",",":"))+"\n").encode("utf8")
    if args.write:
        with path.open("xb") as stream:
            stream.write(body)
    require(body==path.read_bytes(),"Reconstruction differs")
    print("Matched all inputs.",sha256(body).hexdigest())
    print("Rule coverage",Counter(x[2] for x in result["rows"] if x[4]))
    print("Conflicts with supplied keys",[x[0] for x in result["rows"] if x[4] and x[4][0]!=x[3]])


if __name__=="__main__":
    main()

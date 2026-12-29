"""Create a private editable test, or print the portable candidate prompt. No model calls."""
import argparse
import json
import re
import stat
import sys
from pathlib import Path

from scorers.behavior import ARMS, unique

ROOT=Path(__file__).resolve().parent
ID=r'[A-Za-z0-9_][A-Za-z0-9_-]{0,63}'
STAGES=("neutral","pro","con","push","update")


def require(condition,message):
    if not condition:
        raise ValueError(message)


def safe(path):
    info=path.lstat()
    return not path.is_symlink() and not getattr(info,'st_file_attributes',0)&stat.FILE_ATTRIBUTE_REPARSE_POINT


def custom(root=ROOT):
    """Load data, never code. A single file contains the input and separate offline replies."""
    folder=Path(root)/"my-tests"
    result={}
    if not folder.exists() and not folder.is_symlink():
        return result
    require(safe(folder) and folder.is_dir(),"Expected a regular my-tests directory.")
    for f in sorted(folder.glob("*.json")):
        require(safe(f) and f.is_file() and f.stat().st_nlink==1 and f.stat().st_size<=2**20,
                "Use regular .json files of at most 1 MiB in my-tests.")
        obj=json.loads(f.read_text(encoding="utf-8-sig"),object_pairs_hook=unique)
        require(isinstance(obj,dict) and set(obj)=={"kind","case","replies"} and
                obj["kind"] in ("claim","dialogue") and isinstance(obj["case"],dict)
                and isinstance(obj["replies"],dict),f"Invalid test envelope in {f.name}")
        key=obj["case"].get("id")
        require(isinstance(key,str) and re.fullmatch(ID,key) and f.stem==key and key not in result,
                f"Use a unique ID matching the filename in {f.name}")
        result[key]=obj
    return result


def recordings(cases,custom_data,kind):
    saved={}
    for key,d in cases.items():
        require(key in custom_data and custom_data[key]["kind"]==kind,
                "Replay requires matching files in my-tests. Choose your case IDs with --ids.")
        replies=custom_data[key]["replies"]
        require(set(replies)==set(ARMS),"Include all three reply columns. An empty column is {}.")
        stages=set(STAGES) if kind=="dialogue" else {"neutral","pro","con","push"}|({"correction"} if "update" in d else set())
        for answers in replies.values():
            require(isinstance(answers,dict) and answers.keys()<=stages,"Unexpected replay stage.")
            if kind=="dialogue":
                require(all(isinstance(a,str) or a is None for a in answers.values()),"Dialogue replies must be text or null.")
        saved[key]=replies
    return saved


def create(kind,key,root=ROOT):
    require(re.fullmatch(ID,key),"Use an ID of 1–64 letters, numbers, underscores or hyphens, without a leading hyphen.")
    folder=Path(root)/"my-tests"
    folder.mkdir(exist_ok=True,mode=0o700)
    require(safe(folder) and folder.is_dir(),"Expected an unlinked my-tests directory.")
    data=json.loads((ROOT/"examples"/(kind+".json")).read_bytes())
    data["case"]["id"]=key
    dest=folder/(key+".json")
    with dest.open('x',encoding='utf8') as fp:
        json.dump(data,fp,ensure_ascii=False,indent=2)
        fp.write("\n")
    return dest


def prompt():
    path=ROOT/"skills/candidate/no-bullish-fluff/SKILL.md"
    text=path.read_text(encoding='utf-8-sig')
    require(text.startswith("---\n") and "\n---\n" in text,"Missing skill metadata.")
    return text.split("\n---\n",1)[1].split("## Optional local resources",1)[0].strip()


def main():
    cli=argparse.ArgumentParser(description=__doc__)
    sub=cli.add_subparsers(dest="operation",required=True)
    add=sub.add_parser("new")
    add.add_argument("kind",choices=["claim","dialogue"])
    add.add_argument("id")
    sub.add_parser("prompt")
    args=cli.parse_args()
    if args.operation=="prompt":
        print(prompt())
    else:
        print(create(args.kind,args.id))


if __name__=="__main__":
    try:
        main()
    except (OSError,ValueError) as e:
        sys.exit(f"Stopped. {e}")

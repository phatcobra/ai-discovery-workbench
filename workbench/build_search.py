"""Embed the offline search in the current dashboard and build a single-file copy."""
import hashlib
import html
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent

def require(condition, message):
    """Validate published evidence even when Python optimizations are enabled."""
    if not condition:
        raise ValueError(message)


def check_digest(data, expected, label):
    require(hashlib.sha256(data).hexdigest() == expected, f"Changed input {label}")


def read(name):
    return (ROOT/name).read_text(encoding="utf-8")

def verifier_release():
    # Pin the recorded measurements. Do not show an old result for new code.
    root=ROOT/"rule-speed-v1"
    def checked(name,digest):
        raw=(root/name).read_bytes()
        if hashlib.sha256(raw).hexdigest()!=digest:
            raise ValueError("Verifier evidence changed: "+name)
        return json.loads(raw)
    contract=checked("contract.json","a88698f5c074060a55ac5c145c137c10c642562d93c1e6cd626cd07b67bb0492")
    inputs=checked("input.json","6776068dcbb74d07ce8f6c0734b32e2b9d186b0c4b4f6cd57f2c0d5b85519e6f")
    result=checked("result.json","6c82e8d355dedd7b07dc7c1ec6f3c8233fd421658530a883de4857481e1f67e6")
    for name,digest in contract["pins"].items():
        if hashlib.sha256((ROOT/name).read_bytes()).hexdigest()!=digest:
            raise ValueError("Retest the verifier before changing "+name)
    if not result["summary"]["eligible"] or any(len(set(r["hashes"].values()))!=1 for r in result["rounds"]):
        raise ValueError("Verifier did not pass the release criteria")
    jobs=[{"group": c["group"],"mode": c["mode"],"budget": c["budget"],
               "rows": len(c["task"]["cases"]),"queries": len(c["queries"])} for c in inputs["cases"]]
    return {"contract": contract,"result": result,"jobs": jobs}

def grid_release():
    # Check the frozen chain back to the solver, split files and original plan.
    study=ROOT/"grid-choice-v1"
    raw=(study/"result.json").read_bytes()
    if hashlib.sha256(raw).hexdigest()!="8b21e4ef8b4ffea05a57eebfa95b6b03a32efe64679585eca9d5aacd81389ac4":
        raise ValueError("Changed grid replay")
    for name in ("result","selection","contract"):
        receipt=json.loads((study/(name+".json")).read_bytes())
        for source,expected in receipt["pins"].items():
            if hashlib.sha256((ROOT/source).read_bytes()).hexdigest()!=expected:
                raise ValueError("Changed grid input "+source)
    return json.loads(raw)

def rescue_release():
    study=ROOT/"grid-rescue-v1"
    raw=(study/"result.json").read_bytes()
    if hashlib.sha256(raw).hexdigest()!="ae7b197c210751ef35e3f6c213a7e22d9bd74d2689932d6f31cf1898678ee9b6":
        raise ValueError("Changed rescue results")
    result=json.loads(raw)
    lock=json.loads((study/"freeze.json").read_bytes())
    for receipt in (result,lock):
        for source,expected in receipt["pins"].items():
            if hashlib.sha256((ROOT/source).read_bytes()).hexdigest()!=expected:
                raise ValueError("Changed rescue evidence "+source)
    search=json.loads((study/"search.json").read_bytes())
    mix=json.loads((study/"mix-fresh.json").read_bytes())
    # Separate post-test explanation. Realized fuel changes cannot reach the solver.
    by_date={d["date"]:d["v"] for d in mix["days"]}
    observed={}
    for r in result["rows"]:
        if len(set(r["base"]))!=1:
            continue
        v=by_date[r["date"]]
        if None not in v[4:10]+v[24:30]:
            observed[r["date"]]=[round((sum(a[i] for a in v[24:30])-sum(a[i] for a in v[4:10]))/6,4)
                                 for i in range(3)]
    if [p["id"] for p in lock["frozen"]]!=[s["id"] for s in result["strategies"]]:
        raise ValueError("Changed order of rescue rules")
    # Include only the failed development dates for the day explorer.
    choices={entry["id"]:entry["actions"] for entry in search["entries"]}
    for r in search["diagnosis"]["missed"]:
        i=search["dates"].index(r["date"])
        r["actions"]=[choices[p["id"]][i] for p in lock["frozen"]]
    return {"result": result,"observed": observed,"diagnosis": search["diagnosis"],
                "frozen": lock["frozen"],"primary": lock["primary"],"development": lock["development"],
                "lock": hashlib.sha256((study/"freeze.json").read_bytes()).hexdigest()}

def build(check=False, *, page=None):
    panel=read("search-panel.html")
    rescue=json.dumps(rescue_release(),separators=(",",":")).replace("<","\\u003c")
    panel=panel.replace("/*grid-rescue-data*/","window.GridRescue="+rescue+";")
    grid=json.dumps(grid_release(),separators=(",",":")).replace("<","\\u003c")
    panel=panel.replace("/*grid-data*/","window.GridReplay="+grid+";")
    measured=json.dumps(verifier_release(),separators=(",",":")).replace("<","\\u003c")
    panel=panel.replace("/*verifier-run*/","window.VerifierRun="+measured+";")
    local_queues=(ROOT/"local-queue-table.json").read_bytes()
    if hashlib.sha256(local_queues).hexdigest()!="c1bf309c0e29296fd1c404871d122496c8ac6b45330a649201c3786fb41c9a4a":
        raise ValueError("Changed team dispatch rules")
    panel=panel.replace("/*local-queue-table*/","window.LocalQueueTable="+local_queues.decode().strip().replace("<","\\u003c")+";")
    opinions=(ROOT/"opinion-records.json").read_bytes()
    if hashlib.sha256(opinions).hexdigest()!="a97bef4b6ae901d8a706e5347e48453a28344ae1f74e1f2e1e809dd70c91dd7e":
        raise ValueError("Changed paired hint records")
    panel=panel.replace("/*opinion-data*/","window.OpinionRecords="+opinions.decode().strip().replace("<","\\u003c")+";")
    revisions=(ROOT/"revision-reads.json").read_bytes()
    if hashlib.sha256(revisions).hexdigest()!="68ea224154c6aa688b5434b483400cee8b8dd762723252898b8fb4155c8b4fe4":
        raise ValueError("Changed blind readings")
    panel=panel.replace("/*revision-data*/","window.RevisionReads="+revisions.decode().strip().replace("<","\\u003c")+";")
    proof=(ROOT/"circle-proof.json").read_bytes()
    if hashlib.sha256(proof).hexdigest()!="86122b94b7a9222c879b2a8ce8815742fd9074909457145d28e784c75aed6b69":
        raise ValueError("Changed dispatch proof")
    for name,digest in {**json.loads(proof)["pins"],**json.loads(read("signal-lock.json"))}.items():
        if hashlib.sha256((ROOT/name).read_bytes()).hexdigest()!=digest:
            raise ValueError("Changed dispatch input "+name)
    import credit_replay
    credit_replay.verify()
    review_lock=(ROOT/"credit-review-lock.json").read_bytes()
    if hashlib.sha256(review_lock).hexdigest()!="740f2edac32025030d628034f3ac72f644daa123787afde8421906fd11b76124":
        raise ValueError("Changed credit review")
    for name,digest in json.loads(review_lock).items():
        credit_replay.arch.verify(ROOT/name,digest)
    credits=json.loads(read("credit-audit.json"))
    credits["reader"]=json.loads(read("credit-study.json"))["names"]["P/all"]
    panel=panel.replace("/*credit-data*/","window.CreditResults="+json.dumps(credits,separators=(",",":")).replace("<","\\u003c")+";")
    import appeal_replay
    appeal_replay.verify()
    saved_appeal=appeal_replay.STUDY.read_bytes()
    if hashlib.sha256(saved_appeal).hexdigest()!="0f7ec072cac5272b6ce0d379bd2886a897b8b1e9a3307f218814394c8b4f820e":
        raise ValueError("Changed appeal replay")
    appeal=json.loads(saved_appeal)
    display={"practice":appeal["practice"],"e2":{k:appeal["e2"]["counts"][k] for k in "NPX"}}
    tally=(ROOT/"tally-study.json").read_bytes()
    if hashlib.sha256(tally).hexdigest()!="6519db79a2fe13f4152ed2be55d4b362dc0dd2caf901bab1588d45a48a6dffa4":
        raise ValueError("Changed count search")
    display["tally"]=json.loads(tally)
    for name,digest in display["tally"]["pins"].items():
        if hashlib.sha256((ROOT/name).read_bytes()).hexdigest()!=digest:
            raise ValueError("Changed count search input")
    panel=panel.replace("/*appeal-data*/","window.AppealResults="+json.dumps(display,separators=(",",":"))+";")
    possible=(ROOT/"possible-study.json").read_bytes()
    if hashlib.sha256(possible).hexdigest()!="5f2ad9ed8639872849a8ea96d14ba6372def5b6e40a66ed6618f84dec78df2ce":
        raise ValueError("Changed feasible orders or readings")
    lab=json.loads(possible)
    raw_wait=(ROOT/"wait-study.json").read_bytes()
    if hashlib.sha256(raw_wait).hexdigest()!="c2431d17c6fade01c64bb033e1858133e2f55ce3c1bbc3cde0b8d5739d63ab87":
        raise ValueError("Changed timing study")
    timing=json.loads(raw_wait)
    if json.loads(read("wait-lock.json"))!=timing["pins"]:
        raise ValueError("Changed timing inputs")
    for name,digest in timing["pins"].items():
        if hashlib.sha256((ROOT/name).read_bytes()).hexdigest()!=digest:
            raise ValueError("Changed timing method "+name)
    follow=(ROOT/"wait-extra.json").read_bytes()
    witness=(ROOT/"wait-witness.json").read_bytes()
    if (hashlib.sha256(follow).hexdigest()!="009487fbc22c8a1fdcf5495e35ac3214b731e4b481709d306704c6b91df3a5e9"
        or hashlib.sha256(witness).hexdigest()!="73a353e55c06aa32e686e7632a9e931273ea38408c02ad66460b705f20fc4edf"):
        raise ValueError("Changed additional timing results")
    extra=json.loads(follow)
    secondary=[r for r in extra["results"]["generated"] if isinstance(r[2],int)]
    recovery={"demo":json.loads(read("wait-examples.json"))[0],
              "main":{k:v["counts"] for k,v in timing["results"].items()},
              "extra":{"ok":len(secondary),"waiting":sum(r[4]<r[5] for r in secondary),
                       "reactive":sum(r[3]<r[4] for r in secondary)},
              "witness":json.loads(witness),"limits":extra["limits"]}
    panel=panel.replace("/*recovery-data*/","window.RecoveryData="+json.dumps(recovery,separators=(",",":"))+";")
    for key,value in lab["files"].items():
        if hashlib.sha256((ROOT/key).read_bytes()).hexdigest()!=value:
            raise ValueError("Changed feasibility input "+key)
    for key,path in [("notes","separate-notes.json"),("queries","separate-queries.json"),("jobs","six-jobs.json")]:
        lab[key]=json.loads(read(path))
    panel=panel.replace("/*possible-data*/","window.PossibleData="+json.dumps(lab,separators=(",",":")).replace("<","\\u003c")+";")
    contrast={}
    for field,path,digest in (
        ("audit","bounds-audit.json","d0c20fd0e368d857cc1a8dc706fcd4399c4f77ac212132801189a9ca46df9109"),
        ("reading","reading-study.json","ea35068364c8e07b3a5c53e723326997ba4ad3ccf8cf1817c9c00c8ae4c8ec05"),
        ("words","edit-study.json","17f280b8418ece7144c3d842fdb6fddf999c448026a4ff01a624a1a9bf20d564"),
        ("bounds","bounds-study.json","e6ed4c4242c43e62f9bb6cb904fd2d3711f25f2f43be682ae77f9e5c4be178c5")):
        raw=(ROOT/path).read_bytes()
        if hashlib.sha256(raw).hexdigest()!=digest:
            raise ValueError("Changed paired study "+path)
        doc=json.loads(raw)
        if field=="audit" and hashlib.sha256((ROOT/"tests/audit_edit_bounds.py").read_bytes()).hexdigest()!=doc["audit"]:
            raise ValueError("Changed comparison against matching quantities in order")
        for key,value in doc.get("files",doc.get("pins",{})).items():
            if hashlib.sha256((ROOT/key).read_bytes()).hexdigest()!=value:
                raise ValueError("Changed paired study file "+key)
        contrast[field]=doc
    panel=panel.replace("/*edit-data*/","window.EditStudy="+json.dumps(contrast,separators=(",",":")).replace("<","\\u003c")+";")
    rescue=(ROOT/"rescue-extra.json").read_bytes()
    if hashlib.sha256(rescue).hexdigest()!="c2bda37db8d2d215c1253d8677bac9592b90d9320416a88119c9d09164e35198":
        raise ValueError("Changed follow-up checks")
    extra=json.loads(rescue)
    for key,digest in {**extra["files"],**json.loads(read("rescue-lock.json"))}.items():
        if hashlib.sha256((ROOT/key).read_bytes()).hexdigest()!=digest:
            raise ValueError("Changed replay input "+key)
    tasks=json.loads(read("rescue-study.json"))["tasks"]
    for task in tasks.values():
        for entry in task["methods"].values():
            for suite in ("base","plus"):
                entry[suite].pop("bits")
    for stream in extra["streams"].values():
        for entry in stream["fits"]:
            entry.pop("bits")
    extra["polynomial"].pop("fractions")
    payload=dict(tasks=tasks,**extra)
    panel=panel.replace("/*rescue-data*/","window.RescueData="+json.dumps(payload,separators=(",",":")).replace("<","\\u003c")+";")
    recorded=(ROOT/"note-study.json").read_bytes()
    if hashlib.sha256(recorded).hexdigest()!="01a088b52c1a7774dae8c65fda3e9d4aafe5d0a137cad90c816d2785586ec7a7":
        raise ValueError("Changed note study")
    notes=json.loads(recorded)
    for key,name in (("plan","NOTE-PLAN.md"),("alg","note-check.js")):
        if hashlib.sha256((ROOT/name).read_bytes()).hexdigest()!=notes[key]:
            raise ValueError("Study mismatch for "+name)
    panel=panel.replace("/*note-data*/","window.NoteStudy="+json.dumps(notes["cells"],separators=(",",":")).replace("<","\\u003c")+";")
    facts=[]
    for name,expected in [("fact-study.json","9dbec3f4bfb650beb5ee62fb5e8d7e6729d341cab91d238b0189d2dcab4c5bc2"),
                          ("fact-inputs.json","265370c1ace6e371674f0574f90e19a364d4b6e8f92e4457db4b68114abaa1b9")]:
        source=(ROOT/name).read_bytes()
        if hashlib.sha256(source).hexdigest()!=expected:raise ValueError("Changed signed rule replay")
        facts.append(json.loads(source)["counts"]["total"])
    source=(ROOT/"premise-study.json").read_bytes()
    if hashlib.sha256(source).hexdigest()!="b1ce733c29b5b316d4f012bff9f1599368b544cd113c462905d8c79a55d393e8":
        raise ValueError("Changed premise replay")
    facts.append(json.loads(source)["counts"])
    challenge=(ROOT/"premise-challenge.json").read_bytes()
    if hashlib.sha256(challenge).hexdigest()!="8615acbe5ab507d7adc89c536a838568c207b2c36709e95e0afa946083a8315c":
        raise ValueError("Changed premise challenge")
    facts.append(json.loads(challenge)["counts"])
    panel=panel.replace("/*fact-data*/","window.FactData="+json.dumps(facts)+";")
    gap={}
    for field,file,digest in [
        ("pool","pool-study.json","14c81b1cc7b8dd8765c00ce7ad53843ccdbb1819fdfae249661e6741fd18439f"),
        ("borrow","borrow-study.json","9664ae7ceb00c6d546c40b96849cd94016f00a79569e30bc996f6891414fbfa1"),
        ("audit","borrow-check.json","557473daf7475ecc9b7bc1c88380bc4b539628fda7d70e684b53b76a8fa195ef")]:
        raw=(ROOT/file).read_bytes()
        if hashlib.sha256(raw).hexdigest()!=digest:raise ValueError(file+" has changed")
        gap[field]=json.loads(raw)
    panel=panel.replace("/*gap-data*/","window.GapData="+json.dumps(gap,separators=(",",":")).replace("<","\\u003c")+";")
    for manifest,fingerprint in (("twin-lock.json","6afaf14467c312501928f0de7cc0575a6a48147bfef1931f487cf11b73abe2e0"),
                                 ("reply-lock.json","c1b547705a4aaf9027e6da43cb2aff3e1282ae45ffa770bcf77e0b6cfb70871b"),
                                 ("twin-check-lock.json","3292df46bd0f19cae56191a97ba66d6a6dc2d432ce91b9af1c686d911acb0f12"),
                                 ("rotation-lock.json","a0f301a6c3a22631f3e48d0869edd2938219ded7f1e481bbd0b43d70a2f41d22"),
                                 ("pressure-transfer-lock.json","02432accdc5023a43906d3522b7a7490e875ea238ead1627931490f6151efe41"),
                                 ("limits-lock.json","fc684a3fb86a88cfe6d45ee8e7bf475e8569cf36676d2c207465097fa478e9cb"),
                                 ("recheck-limits-lock.json","3c4249da1f677b3ab673b6322a9c1aaf0633b6f37bc89afdac8a515644a372d7")):
        check_digest((ROOT / manifest).read_bytes(), fingerprint, manifest)
        for name,digest in json.loads(read(manifest)).items():
            check_digest((ROOT / name).read_bytes(), digest, name)
    check_digest((ROOT / 'limits-check.json').read_bytes(), '84d70d1794fa039d6af21ae7524344639ea488787ef1aa2f9a89520704d6642d', 'limits-check.json')
    designs=(ROOT/"tests/indicator_designs.json").read_bytes()
    if hashlib.sha256(designs).hexdigest()!="53668307b93ba1cc6325a1e5c489b3bd5ce16aaa8c25eb296d886923094f95e8":
        raise ValueError("Changed indicator examples")
    panel=panel.replace("/*indicator-designs*/","window.IndicatorDesigns="+json.dumps(json.loads(designs),separators=(",",":")).replace("<","\\u003c")+";")
    limits=json.loads(read("limits-study.json"))
    follow=json.loads(read("limits-check.json"))
    choices={"tasks": json.loads(read("tests/long_problems.json")),
                 "next": [{k:v for k,v in r.items() if k!="trials"} for r in limits["next"]],
                 "prior": limits["prior"], "follow": [{"i": t["i"],"j": t["j"],"results": t["follow"]} for t in follow["rows"]]}
    require(panel.count('/*limit-records*/') == 1, 'Unexpected data or placeholder count for /*limit-records*/')
    panel=panel.replace("/*limit-records*/","window.LimitRecords="+json.dumps(choices,separators=(",",":")).replace("<","\\u003c")+";")
    require(panel.count('/*backup-records*/') == 1, 'Unexpected data or placeholder count for /*backup-records*/')
    check_digest((ROOT / 'backup-lock.json').read_bytes(), 'd6717eb56700b540e43bd554f334366495451b46340c7bc3f7d69a0dc4a5e617', 'backup-lock.json')
    for name,digest in json.loads(read("backup-lock.json"))["hashes"].items():
        check_digest((ROOT / name).read_bytes(), digest, name)
    check_digest((ROOT / 'backup-study.json').read_bytes(), '22f0b424d5b8e16629cb96399a8a949a00cd075ddd5698a7719e10f469dc5436', 'backup-study.json')
    saved_backups=json.loads(read("backup-study.json"))["experiments"]
    def compact_study(problem,experiment):
        return dict(problem=problem,**{key:experiment[key] for key in ("validation","cases","outcomes","anchor","strict","loose","lock","policyHash","population")})
    cases=[compact_study(a,b) for a,b in zip(json.loads(read("tests/backup_problems.json")),saved_backups,strict=True)]
    panel=panel.replace("/*backup-records*/","window.BackupRecords="+json.dumps(cases,separators=(",",":")).replace("<","\\u003c")+";")
    for name,digest in {
        "ORIGINS-PLAN.md":"117674697832f6090834361aafeb24f2573bada3edc79ea612af819733b8d21d",
        "origins.js":"3d88084c48adae49f5cf4b847ddb7084290b9e93424ae607716b1f32e4a2e5b4",
        "PROFILE-PLAN.md":"1ecb512e271a636e78fc9590d58180eb5d260d666dc0b50576fd848f0f18ebcd",
        "PROFILE-DECISIONS.md":"3052ec3a42fcadc643798498006be1cfb5c8db23d9cb54dc6624ff44a51ec4dd",
        "profiles.js":"6ee6d88f98e339cefd4bc18423b25959e9d14fbe877065af7b5a9695b00fc2ca",
        "profile-choice.js":"958a4d454fa8f254971947c17c99923243bccf8938bd6934fdc41bef56a0ef72",
        "SWAP-LICENSE.txt":"cfc7749b96f63bd31c3c42b5c471bf756814053e847c10f3eb003417bc523d30",
        "swap-data.json":"20921c0d911094a1e7435fa23fbcc14bfbabd1d482d73bd36ae1fccb3296187d",
        "swap-inline.json":"15b4b3c5a2f5e78423c81bc9913c832dc5fada4b4f66813b4d6c9fbaf92f3880",
        "tests/framing_transfer.json":"843f2ac53adc543ccb46ac13b983fcbd779932ac769af3249e927a287893d615",
        "third-answer.js":"186b2b04c45116a17ce46199facba0e6dab6cdcb921ef47add5d4987c8030911",
        "third-bench.json":"b03884abe03dbf12d869ac76d88045f7463b6dbb1161298dfc36176e6f304d6d",
        "third-guard.json":"1c5e411e6b236126894df9f9d7b0784e5b59ed1a6575db2fc1da2fc549fa4d10"
    }.items():
        if hashlib.sha256((ROOT/name).read_bytes()).hexdigest()!=digest:
            raise ValueError("Check both answers · changed "+name)
    swaps=json.loads(read("swap-data.json"))
    short=(ROOT/"pressure-transfer.json").read_bytes()
    if hashlib.sha256(short).hexdigest()!="ea94d7ed791d851e824b6e9b9b07b7aa2ef1a36e1f7163a87fdfb34d21a7cc5f":
        raise ValueError("Changed adaptive comparison")
    stats_short=json.loads(short)
    for name,expected in stats_short.pop("inputs").items():
        if hashlib.sha256((ROOT/name).read_bytes()).hexdigest()!=expected:
            raise ValueError("Changed input to the adaptive replay "+name)
    schedules="window.PressureTrees="+read("pressure-trees.json").strip()+";window.PressureResults="+json.dumps(stats_short,separators=(",",":"))+";"
    panel=panel.replace("/*pressure-schedules*/",schedules.replace("<","\\u003c"))
    if swaps["plan"]!=hashlib.sha256((ROOT/"SWAP-PLAN.md").read_bytes()).hexdigest():
        raise ValueError("The paired replay plan changed")
    swaps["inline"]=json.loads(read("swap-inline.json"))["changes"]
    stats=json.loads(read("third-bench.json"))["results"]
    active={"plain":stats["plain/fixed/active"][1]["right"],"wrong":stats["threshold/fixed/active"][1]["wrong"]}
    evidence_script="window.SwapArchive="+json.dumps(swaps)+";window.ThirdStudy="+read("third-guard.json").strip()+";window.ThirdActive="+json.dumps(active)+";"
    require(panel.count('/*swap-data*/') == 1, 'Unexpected data or placeholder count for /*swap-data*/')
    panel=panel.replace("/*swap-data*/","/*\n"+read("SWAP-LICENSE.txt")+"*/\n"+evidence_script.replace("<","\\u003c"))
    blind=read("blind-data.json")
    stance=read("stance-data.json")
    license_stance=read("STANCE-LICENSE.txt")
    if (hashlib.sha256(blind.encode()).hexdigest()!="21307f76414bd2ca62afa51d033aac6e49f2d3794dbe0cbb44f1f6c77d711335"
        or hashlib.sha256(stance.encode()).hexdigest()!="2fb56c96fce799068524f7e1ca1fd3b3e03db06fae0ec5e67c10dfc9d919e67e"
        or hashlib.sha256(license_stance.encode()).hexdigest()!="50c1d728a6656a425ef252ca5b4fa0587aac4da481078f204cabeffaed0cb117"):
        raise ValueError("The prompt studies or license changed")
    for name,expected in json.loads(blind)["sha256"].items():
        if hashlib.sha256((ROOT/name).read_bytes()).hexdigest()!=expected:
            raise ValueError("The wording comparison no longer matches "+name)
    embedded="window.BlindData="+blind.strip()+";window.StanceData="+stance.strip()+";"
    turns=(ROOT/"turn-audit.json").read_bytes()
    check_digest(turns, '0753b81a80583443af74733e9d719744a8a30b92a4e3ac3617ca8b700aaa863b', 'turns')
    followups={label:{k:v for k,v in data.items() if k!="rows"} for label,data in json.loads(turns)["groups"].items()}
    embedded+="window.TurnAudit="+json.dumps(followups,separators=(",",":"))+";"
    panel=panel.replace("/*blind-data*/","/*\n"+license_stance+"*/\n"+embedded.replace("<","\\u003c"))
    retry=read("retry-study.json")
    license_text=read("WONI-LICENSE.txt")
    if (hashlib.sha256(retry.encode()).hexdigest()!="44c3a0214c32e17b7d2b135e6d4469534a540f1b068fd06e428aaefd44e7719a"
        or hashlib.sha256(license_text.encode()).hexdigest()!="cde95c8d21f5a069338947579acd987f7adf5e30999688c74d16a88780a4b511"):
        raise ValueError("Retry study or license changed")
    panel=panel.replace("/*retry-data*/","/*\n"+license_text+"*/\nwindow.RetryStudy="+retry.strip().replace("<","\\u003c")+";")
    review=read("review-data.json")
    if hashlib.sha256(review.encode()).hexdigest()!="bd80396c3227a7c447e6faa307413fc6e9c1cb0b88d74cef9560fbbe0ba71be9":
        raise ValueError("The pressure replay inputs changed")
    meta=json.loads(review)
    if (meta["checker"]!=hashlib.sha256((ROOT/"independent_math.py").read_bytes()).hexdigest()
        or meta["plan"]!=hashlib.sha256((ROOT/"REVIEW-PLAN.md").read_bytes()).hexdigest()):
        raise ValueError("The original pressure plan or checker changed")
    panel=panel.replace("/*review-data*/","window.ReviewData="+review.strip().replace("<","\\u003c")+";")
    twin=(ROOT/"twin-results.json").read_bytes()
    check_digest(twin, '999de75a8fcf426e8d2627603d517f993eb70982baff585049925aad157479ea', 'twin')
    check_digest((ROOT / 'tests/pressure_twins.json').read_bytes(), json.loads(twin)['input'], 'tests/pressure_twins.json')
    panel=panel.replace("/*twin-data*/","window.TwinStudy="+json.dumps(json.loads(twin)["results"])+";")
    corrections=(ROOT/"twin-check-results.json").read_bytes()
    check_digest(corrections, 'e209fecef2e7a868b533722a95da1e5b341f8531971f387ea4c4bd3a0eebdb4a', 'corrections')
    check_digest((ROOT / 'tests/paired_corrections.json').read_bytes(), json.loads(corrections)['input'], 'tests/paired_corrections.json')
    rotation=(ROOT/"rotation-results.json").read_bytes()
    replies=(ROOT/"reply-math.json").read_bytes()
    check_digest(replies, '13728a9b939373e4d6391a0c294dbc2fdbdb4b3dc551115b78e328baf2f19eaf', 'replies')
    require(panel.count('/*reply-data*/') == 1, 'Unexpected data or placeholder count for /*reply-data*/')
    panel=panel.replace("/*reply-data*/","window.ReplyData="+replies.decode().strip().replace("<","\\u003c")+";")
    edits=(ROOT/"reply-edits.json").read_bytes()
    check_digest(edits, '9e1d12f8fc3a5364544681e20eb7af959529cc4f5252dfda0a55d6b409ac7af7', 'edits')
    panel=panel.replace("/*reply-edits*/","window.ReplyEdits="+edits.decode().strip().replace("<","\\u003c")+";")
    check_digest(rotation, '14b5a1252ce3f2b6016b37aed7030380e9a7a7f05a36aa71d90aaee635010379', 'rotation')
    panel=panel.replace("/*rotation-data*/","window.RotationResults="+rotation.decode().strip().replace("<","\\u003c")+";")
    evidence=read("family-corrected.json")
    summary=read("selector-summary.json")
    replay=(ROOT/"rule-replay.json").read_bytes()
    original=(ROOT/"selector-results.json").read_bytes()
    if hashlib.sha256(replay).hexdigest()!="ace8af998be8640b4d0a1dad244d0737d5b7556dc05b76818569a612f486971f" or hashlib.sha256(original).hexdigest()!="a19ce913cd6f7cd66c2b7101e98ba1384f0e1fd62d32637eaea605a0d722d793":
        raise ValueError("Rule comparison or simulator archive changed")
    study=json.loads(replay)
    for key,path in [("method","rule-set.js"),("plan","RULE-SET-PLAN.md")]:
        if hashlib.sha256((ROOT/path).read_bytes()).hexdigest()!=study[key]:
            raise ValueError("Recheck the rule replay before changing the study")
    original=json.loads(original)
    study["train"]=original["public"][62]
    study["probes"]=[[p["x"],p["choices"]] for p in original["planned"][62]]
    if study["train"]["id"]!="S063" or panel.count("/*rule-study*/")!=1:
        raise ValueError("Missing rule demonstration")
    panel=panel.replace("/*rule-study*/","window.RuleStudy="+json.dumps(study,separators=(",",":")).replace("<","\\u003c")+";")
    if hashlib.sha256(summary.encode()).hexdigest()!="4f326043ce8a5da0bcf4fb7a5da7f3b2812337e57d665a07a6f2bb50f1d2e031":
        raise ValueError("Frozen selector changed")
    meta=json.loads(read("family-release.json"))
    if hashlib.sha256(evidence.encode()).hexdigest()!=meta["sha256"]:
        raise ValueError("Model comparison changed")
    if panel.count("/*family-data*/")!=1:raise ValueError("Missing family data slot")
    family="window.familyEvidence="+evidence+";window.selectorEvidence="+summary+";window.familyBilling="+json.dumps(meta["cost"])+";"
    panel=panel.replace("/*family-data*/",family.replace("<","\\u003c"))
    pressure=read("transfer-pressure.json")
    if hashlib.sha256(pressure.encode()).hexdigest()!="f6b1c40128c53790333d022fb22e4b116fcc396f95f1bb7acaa9596757494d8b":
        raise ValueError("Frozen pressure evidence changed")
    if panel.count("/*pressure-results*/")!=1:raise ValueError("Missing pressure results slot")
    panel=panel.replace("/*pressure-results*/","window.pressureEvidence="+pressure.replace("<","\\u003c")+";")
    transfer=read("transfer-results.json")
    if hashlib.sha256(transfer.encode()).hexdigest()!="4db7b3681f40792af0b0c177c4af1b7b9f462d7b9c5c2c738e7306bc3881dcda":
        raise ValueError("Frozen transfer evidence changed")
    if panel.count("/*transfer-results*/")!=1:raise ValueError("Missing transfer results slot")
    panel=panel.replace("/*transfer-results*/","window.transferEvidence="+transfer.replace("<","\\u003c")+";")
    trials=("probe-study.js","probe-routes.js","probe-stock.js","probe-news.js")
    checker=hashlib.sha256("\0".join(read(n) for n in trials).encode()).hexdigest()
    adapter=hashlib.sha256(read("probe-format.js").encode()).hexdigest()
    fixed=hashlib.sha256(read("probe-fixed.js").encode()).hexdigest()
    # Only reviewed synthetic development records are bundled. Never scan local runs.
    examples=json.loads(read("five-slot-records.json"))
    require(set(examples) == {'routes', 'stock', 'news'}, 'Unexpected demo problem set')
    for name,doc in examples.items():
        require(doc['spec']['id'] == name and doc['spec']['adapter'] == adapter, 'Problem ID or adapter changed')
        require(doc['spec']['checker'] == checker and doc['spec']['split'] == 'dev', 'Invalid checker or data split')
    raw=read("nine-replies.json")
    check_digest(raw.encode(), '859f40c5ab4fc8b216c33f4822f8caddffe4c387ad9d51510bdb46f286fe2574', 'three-way comparison')
    triples=json.loads(raw)
    require(set(triples) == set(examples), 'Missing or extra problem in three-way comparison')
    for name,triple in triples.items():
        require(triple['version'] == 'ollama-three-v1', 'Unknown three-way comparison version')
        require(triple['a']['replies']['ordinary'] == triple['b']['replies']['ordinary'], 'Baseline replies differ across arms')
        for arm in ("a","b"):
            spec=triple[arm]["spec"]
            require(spec['split'] == 'dev' and spec['id'] == name and (spec['adapter'] == fixed) and (spec['checker'] == checker), 'Unexpected task, adapter, checker or data split')
    panel=panel.replace("/*practice*/","window.probeCodeHash="+json.dumps(checker)+";\n"+
        "window.savedNine="+json.dumps(triples,separators=(",",":")).replace("<","\\u003c")+";\n"+
        "window.formatCodeHash="+json.dumps(adapter)+";\n"+
        "window.fixedCodeHash="+json.dumps(fixed)+";\n"+
        "window.fiveSlotRecords="+json.dumps(examples,separators=(",",":")).replace("<","\\u003c")+";\n"+
        "\n".join(read(n) for n in (*trials[1:],trials[0],"probe-format.js","probe-fixed.js","probe-repair.js","probe-ui.js")))
    raw=read("feedback-results.json")
    example=json.loads(read("growth-example.json"))
    saved_choice=json.loads(read("consensus-summary.json"))
    choice={k:saved_choice[k] for k in ("primary","exact")}
    require(panel.count('/*weight-sources*/') == 1 and len(saved_choice['unanimous']) == 29, 'Unexpected data or placeholder count for /*weight-sources*/')
    panel=panel.replace("/*weight-sources*/",("window.WeightStudy="+json.dumps(json.loads(read("weight-study.json")))+
        ";window.ChoiceHistory="+json.dumps(choice)+";").replace("<","\\u003c"))
    problems=[p for n in ("backup_problems","long_problems","hidden_changes")
              for p in json.loads(read("tests/"+n+".json"))]
    diff={"problems":problems,"study":json.loads(read("difference-study.json"))}
    require(panel.count('/*difference-data*/') == 1 and len(diff['study']) == len(problems) == 22, 'Unexpected data or placeholder count for /*difference-data*/')
    panel=panel.replace("/*difference-data*/","window.DifferenceData="+json.dumps(diff).replace("<","\\u003c")+";")
    summaries=[s["summary"] for s in json.loads(read("followup-observed.json"))["sources"]]
    require(panel.count('/*followup-data*/') == 1, 'Unexpected data or placeholder count for /*followup-data*/')
    archive=json.loads(read("followup-archive.json"))
    saved_rows={k:archive[k] for k in ("strict","release")}
    panel=panel.replace("/*followup-data*/",("window.FollowupCounts="+json.dumps(summaries)+
        ";window.FollowupArchive="+json.dumps(saved_rows)+";").replace("<","\\u003c"))
    require(panel.count('/*flow-demo*/') == 1, 'Unexpected data or placeholder count for /*flow-demo*/')
    panel=panel.replace("/*flow-demo*/","".join(
        "window."+key+"="+json.dumps(json.loads(read(name)),ensure_ascii=True).replace("<","\\u003c")+";"
        for key,name in (("FlowDemo","flow-demo.json"),("FlowRecord","flow-study.json"))))
    require(panel.count('/*growth-example*/') == 1, 'Unexpected data or placeholder count for /*growth-example*/')
    panel=panel.replace("/*growth-example*/","window.growthExample="+json.dumps(example,ensure_ascii=True).replace("<","\\u003c")+";")
    check_digest(raw.encode(), '546922d7cf07832c167dc5a697ddb50de21dcb22107d6475b032147aafc87623', 'feedback results')
    saved=json.loads(raw)
    require(saved['contract']['split'] == 'dev' and saved['contract']['calls'] == 15, 'Expected 15 development calls')
    for source,digest in saved["contract"]["code"].items():
        check_digest(read(source).encode(), digest, source)
    require(panel.count('/*feedback-results*/') == 1, 'Unexpected data or placeholder count for /*feedback-results*/')
    panel=panel.replace("/*feedback-results*/","window.feedbackResults="+raw.strip().replace("<","\\u003c")+";")
    for marker,name in (("<!--review-panel-->","review-panel.html"),("/*review-engine*/","review-engine.js"),
                         ("<!--next-panel-->","next-panel.html"),("/*next-engine*/","next-check.js"),("/*next-view*/","next-view.js"),
                         ("<!--switchboard-panel-->","switchboard-panel.html"),("/*switchboard*/","switchboard.js"),
                         ("/*switchboard-view*/","switchboard-view.js"),
                         ("<!--paired-panel-->","paired-panel.html"),("/*paired-rule*/","paired-rule.js"),("/*paired-view*/","paired-view.js"),
                         ("<!--origins-panel-->","origins-panel.html"),("/*origins*/","origins.js"),("/*origins-view*/","origins-view.js"),
                         ("<!--matched-panel-->","matched-panel.html"),("/*matched-engine*/","matched.js"),("/*matched-view*/","matched-view.js"),
                         ("<!--swap-panel-->","swap-panel.html"),("/*swap-engine*/","swap-engine.js"),
                         ("<!--profiles-panel-->","profiles-panel.html"),("/*profiles-core*/","profiles.js"),
                         ("<!--short-panel-->","short-panel.html"),("/*pressure-path*/","pressure-path.js"),
                         ("/*pressure-rival*/","pressure-rival.js"),
                         ("/*short-view*/","short-view.js"),
                         ("/*profile-choice*/","profile-choice.js"),("/*pressure-kit*/","pressure-kit.js"),
                         ("/*profiles-ui*/","profiles-ui.js"),
                         ("/*third-answer*/","third-answer.js"),("/*swap-view*/","swap-view.js"),
                         ("<!--blind-panel-->","blind-panel.html"),("/*framing-v1*/","framing-v1.js"),
                         ("/*framing*/","framing.js"),("/*reversal*/","reversal.js"),("/*blind-view*/","blind-ui.js"),
                         ("<!--appeal-panel-->","appeal-panel.html"),("/*appeal-reader*/","read-claim.js"),
                         ("/*appeal-engine*/","appeal.js"),("/*appeal-tally*/","tally.js"),
                         ("/*appeal-view*/","appeal-view.js"),
                         ("/*followup-cues*/","followup-cues.js"),
                         ("<!--recheck-panel-->","recheck-panel.html"),("<!--retry-panel-->","retry-panel.html"),
                         ("<!--rescue-panel-->","rescue-panel.html"),("/*event-rules*/","event-rules.js"),
                         ("/*root-exact*/","root-exact.js"),("/*rescue-case*/","rescue-case.js"),("/*rescue-view*/","rescue-view.js"),
                         ("/*recheck*/","recheck.js"),("/*recheck-ui*/","recheck-ui.js"),("/*retry-view*/","retry-view.js"),
                         ("/*coverage-engine*/","coverage-engine.js"),("/*review-view*/","review-view.js"),
                         ("<!--family-panel-->","family-panel.html"),("/*family-engine*/","family-engine.js"),
                         ("<!--rotation-panel-->","rotation-panel.html"),("/*rotation*/","rotation.js"),
                         ("/*diversity-cost*/","diversity-cost.js"),
                         ("/*rotation-tools*/","rotation-tools.js"),("/*rotation-study*/","rotation-study.js"),
                         ("/*rotation-view*/","rotation-view.js"),
                         ("/*family-view*/","family-view.js"),("<!--selector-panel-->","selector-panel.html"),
                         ("<!--gap-panel-->","gap-panel.html"),("/*missing-mix*/","missing-mix.js"),
                         ("/*gap-search*/","gap-search.js"),("/*gap-view*/","gap-view.js"),
                         ("<!--fact-panel-->","fact-panel.html"),("/*fact-lab*/","fact_lab.js"),
                         ("/*fact-questions*/","fact_questions.js"),("/*premise*/","premise.js"),
                         ("/*fact-view*/","fact-view.js"),
                         ("<!--possible-panel-->","possible-panel.html"),("/*gap-constraints*/","gap-constraints.js"),
                         ("/*station-orders*/","station-orders.js"),("/*possible-case*/","possible-case.js"),
                         ("/*possible-view*/","possible-view.js"),
                         ("<!--recovery-panel-->","recovery-panel.html"),
                         ("/*recovery-engine*/","recovery-search.js"),("/*recovery-view*/","recovery-view.js"),
                         ("<!--note-panel-->","note-panel.html"),("/*note-check*/","note-check.js"),("/*note-view*/","note-view.js"),
                         ("<!--credit-panel-->","credit-panel.html"),("/*credit-reader*/","credit-reader.js"),
                         ("<!--opinion-panel-->","opinion-panel.html"),("/*opinion-effect*/","opinion-effect.js"),
                         ("/*opinion-check*/","opinion-check.js"),("/*opinion-view*/","opinion-view.js"),
                         ("<!--revision-panel-->","revision-panel.html"),("/*revision-check*/","revision-check.js"),
                         ("/*revision-pair*/","revision-pair.js"),("/*plan-input*/","plan-input.js"),("/*pressure-intent*/","pressure-intent.js"),
                         ("/*shift-check*/","shift-check.js"),("/*rival-reading*/","rival-reading.js"),
                         ("/*revision-view*/","revision-view.js"),
                         ("/*credit-grade*/","credit-grade.js"),("/*credit-view*/","credit-view.js"),
                         ("<!--edit-panel-->","edit-panel.html"),("/*edit-pairs*/","edit-pairs.js"),
                         ("/*edit-bounds*/","edit-bounds.js"),("/*edit-view*/","edit-view.js"),
                         ("/*selector*/","selector.js"),("/*selector-ui*/","selector-ui.js"),
                         ("<!--claim-check-->","claim-check.html"),("/*claim-check*/","claim-check.js"),
                         ("/*claim-check-ui*/","claim-check-ui.js"),
                         ("<!--reply-panel-->","reply-panel.html"),("/*concession*/","concession.js"),
                         ("/*reply-math*/","reply-math.js"),("/*reply-tools*/","reply-tools.js"),("/*reply-view*/","reply-view.js"),
                         ("<!--transfer-panel-->","transfer-panel.html"),("/*transfer-check*/","transfer-check.js"),
                         ("<!--pressure-panel-->","pressure-panel.html"),("/*pressure-view*/","pressure-view.js"),
                         ("/*transfer-view*/","transfer-view.js"),("<!--ideas-->","explore-ideas.html"),("/*engine*/","search-engine.js"),
                         ("<!--personal-panel-->","personal-panel.html"),("<!--personal-plan-->","personal-plan.html"),
                         ("<!--weight-panel-->","weight-panel.html"),("/*weight-blind*/","weight-blind.js"),
                         ("/*weight-data*/","weight-data.js"),("/*weight-view*/","weight-view.js"),
                         ("<!--followup-panel-->","followup-panel.html"),("/*followup-core*/","followup-core.js"),
                         ("/*followup-view*/","followup-view.js"),
                         ("<!--twin-panel-->","twin-panel.html"),("/*twin-draft*/","twin-draft.js"),("/*twin-view*/","twin-view.js"),
                         ("<!--flow-panel-->","flow-panel.html"),("/*flow-kernel*/","flow-kernel.js"),("/*flow-select*/","flow-select.js"),
                         ("<!--indicator-panel-->","indicator-panel.html"),("/*indicator-verify*/","indicator-verify.js"),
                         ("/*indicator-search*/","indicator-search.js"),("/*indicator-questions*/","indicator-questions.js"),
                         ("/*indicator-prices*/","indicator-prices.js"),
                         ("/*indicator-view*/","indicator-view.js"),
                         ("<!--difference-panel-->","difference-panel.html"),("/*flow-difference*/","flow-difference.js"),
                         ("/*flow-condition*/","flow-condition.js"),("/*difference-view*/","difference-view.js"),
                         ("/*backup*/","backup.js"),("/*backup-compare*/","backup-compare.js"),
                         ("/*backup-report*/","backup-report.js"),("/*backup-view*/","backup-view.js"),
                         ("/*route-count*/","route-count.js"),("/*limits*/","limits.js"),("/*limits-check*/","limits-check.js"),
                         ("/*route-walk*/","route-walk.js"),("/*limits-view*/","limits-view.js"),
                         ("/*limit-claims*/","limit-claims.js"),
                         ("/*flow-residual*/","flow-residual.js"),("/*flow-loop*/","flow-loop.js"),("/*flow-superset*/","flow-superset.js"),
                         ("/*flow-orders*/","flow-orders.js"),("/*flow-current*/","flow-current.js"),("/*blind-packet*/","blind-packet.js"),("/*flow-study*/","flow-study.js"),("/*flow-view*/","flow-view.js"),
                         ("<!--branch-panel-->","branch-panel.html"),("/*branch-engine*/","branch-engine.js"),
                         ("/*rule-set*/","rule-fast.js"),("/*rule-case*/","rule-case.js"),("/*rule-view*/","rule-view.js"),
                         ("<!--speed-panel-->","rule-speed-panel.html"),("/*speed-view*/","rule-speed-view.js"),
                         ("<!--grid-panel-->","grid-panel.html"),("/*grid-view*/","grid-view.js"),
                         ("<!--grid-rescue-panel-->","grid-rescue-panel.html"),("/*grid-rescue-view*/","grid-rescue-view.js"),
                         ("<!--action-panel-->","action-panel.html"),("/*action-policy*/","action-policy.js"),("/*action-ui*/","action-ui.js"),
                         ("/*tray-study*/","tray-study.js"),
                         ("/*blind-rank*/","blind-rank.js"),("/*independent-rounds*/","independent-rounds.js"),
                         ("/*wording*/","wording.js"),("/*pressure-review*/","pressure-review.js"),
                         ("/*review-pass*/","review-pass.js"),("/*wording-view*/","wording-view.js"),
                         ("/*branch-ui*/","branch-ui.js"),("/*growth*/","growth.js"),("/*growth-view*/","growth-view.js"),
                         ("/*personal-plan*/","personal-plan.js"),("/*personal-plan-ui*/","personal-plan-ui.js"),
                         ("/*word-pool*/","word-pool.js"),("/*pool-check*/","pool-check.js"),("/*pool-ui*/","pool-ui.js"),
                         ("/*personal-search*/","personal-search.js"),("/*trial-deck*/","trial-deck.js"),("/*private-review*/","private-review-v1.js"),("/*personal-ui*/","personal-ui.js"),
                         ("<!--feedback-panel-->","feedback-panel.html"),("/*feedback-engine*/","feedback-engine.js"),
                         ("/*feedback-view*/","feedback-view.js"),
                         ("<!--design-panel-->","design-panel.html"),("/*design-search*/","design-search.js"),
                         ("/*design-demo*/","design-demo.js"),("/*design-ui*/","design-ui.js"),
                         ("<!--practice-panel-->","probe-panel.html"),
                         ("<!--prompt-panel-->","prompt-panel.html"),
                         ("<!--published-->","published-panel.html"),
                         ("/*queue*/","queue-search.js"),("<!--queue-panel-->","queue-panel.html"),
                         ("<!--dispatch-panel-->","dispatch-panel.html"),("/*dispatch-view*/","dispatch-view.js"),
                         ("<!--local-queue-panel-->","local-queue-panel.html"),("/*local-queue*/","local-queue.js"),
                         ("/*local-queue-view*/","local-queue-view.js"),
                         ("/*peek-search*/","peek-search.js"),("/*queue-signal*/","queue-signal.js"),
                         ("/*signal-search*/","signal-search.js"),("/*circle-dispatch*/","circle-dispatch.js"),
                         ("<!--evidence-panel-->","evidence-panel.html"),("/*evidence-core*/","evidence-core.js"),
                         ("/*evidence-study*/","evidence-study.js"),("/*evidence-ui*/","evidence-ui.js"),
                         ("/*loop*/","search-loop.js"),("/*interface*/","search-ui.js")):
        require(panel.count(marker) == 1, 'Missing or duplicate panel placeholder')
        content=read(name)
        if name=="prompt-panel.html":
            content=content.replace("<!--method-text-->",html.escape(read("independent-search.md").strip()))
            content=content.replace("<!--daily-text-->",html.escape(read("discovery-daily.md").strip()))
            content=content.replace("<!--redirect-text-->",html.escape(read("discovery-redirect.md").strip()))
            content=content.replace("<!--decision-text-->",html.escape(read("decision-search.md").strip()))
            content=content.replace("<!--checked-text-->",html.escape(read("search-with-checks.md").strip()))
        if name=="published-panel.html":
            data=json.loads(read("published-qa.json"))
            require(data['schema'] == 1 and len(data['pairs']) == 320, 'Invalid published question set')
            replay=json.loads(read("selection-counts.json"))
            require(replay['schema'] == 1 and len(replay['rows']) == 320, 'Invalid replay schema or size')
            require(replay['base'] == hashlib.sha256(read('published-qa.json').encode()).hexdigest(), 'Replay source changed')
            allocation=json.loads(read("allocation-results.json"))
            require(allocation['schema'] == 1 and allocation['base'] == replay['base'] and (allocation['denominator'] == 144), 'Allocation does not match the reference replay')
            budgets=json.loads(read("budget-counts.json"))
            require(budgets['schema'] == 1 and budgets['base'] == replay['base'] and (budgets['denominator'] == 144), 'Budget comparison does not match the reference replay')
            raw=read("rarity-counts.json")
            check_digest(raw.encode(), '195206e7c0ef1fdb9b4058ab44c686471f8550713a6d21828e5a07bc0cfbf53a', 'rarity study')
            rarity=json.loads(raw)
            require(rarity['schema'] == 1 and rarity['base'] == replay['base'] and (rarity['denominator'] == 15504), 'Rarity study differs from the reference replay')
            for pair,counts,choices,smaller,rare in zip(data["pairs"],replay["rows"],allocation["rows"],budgets["rows"],rarity["rows"],strict=True):
                require(all((pair[k] == choices[k] == smaller[k] == rare[k] for k in ('model', 'topic'))), 'Mismatched model or topic in paired comparison')
                pair["rarity"]=rare
                require([len(b) for b in smaller['budgets']] == [2, 3, 4], 'Unexpected comparison budgets')
                pair["budgets"]=smaller["budgets"]
                require(sum(choices['decisions']) == 16, 'Selection counts must total 16')
                for i,key in enumerate(("ordinary","vs"),1):
                    require(choices[key] == [144 * pair['arms'][i][k] for k in ('outside', 'retained')], 'Decisions differ from the independent counts')
                pair["selections"]=counts
                pair["allocation"]=choices
            embedded=json.dumps({k:data[k] for k in ("models","topics","pairs")},separators=(",",":"))
            content=content.replace("/*published-data*/",embedded.replace("<","\\u003c"))
        if name.endswith(".js"):
            require('</script' not in content.lower(), 'Unsafe closing tag in embedded script')
        panel=panel.replace(marker,content)
    before="<!--search:start-->"
    after="<!--search:end-->"
    studio=read("studio.template.html")
    require(studio.count(before) == studio.count(after) == 1, 'Dashboard wrapper not unique')
    final=studio.split(before)[0]+before+"\n"+panel+"\n"+after+studio.split(after)[1]
    if check:
        if not (ROOT/"studio.html").is_file() or final!=read("studio.html"): raise SystemExit("Refresh the embedded search with python -B build_search.py")
        print("Embedded search is up to date.")
        return
    if not (ROOT/"studio.html").is_file() or final!=read("studio.html"):
        dest=ROOT/"studio.html"
        tmp=dest.with_suffix(".tmp.html")
        tmp.write_text(final,encoding="utf-8")
        tmp.replace(dest)
    head=read("dashboard.html").split("</head>")[0].replace("connect-src 'self'","connect-src 'none'").replace("No Bullish Fluff · Evaluation workbench","Find different solutions")
    shell=head+"\n</head><body class='onGuide'><main>"+final.split("</style>")[0]+"</style>"
    shell+="<section class='studio' id='startPanel'>"+panel+"</section></main></body></html>"
    output=ROOT.parent/"outputs"/"Find-different-solutions.html"
    output.parent.mkdir(exist_ok=True)
    # Single-page previews use the same HTML as a full build.
    def emit(name, content):
        if page is None or name == page:
            (output.parent/name).write_text(content,encoding="utf-8")

    emit(output.name, shell)
    speed=shell.replace("<title>Find different solutions</title>","<title>Verifier speed</title>")
    speed=speed.replace("<body class='onGuide'>","<body class='onGuide' data-start-speed>",1)
    emit("Verifier-speed.html", speed)
    grid_page=shell.replace("<title>Find different solutions</title>","<title>Cleaner computing</title>")
    grid_page=grid_page.replace("<body class='onGuide'>","<body class='onGuide' data-start-grid>",1)
    emit("Grid-choices.html", grid_page)
    rescue_page=shell.replace("<title>Find different solutions</title>","<title>What all seven missed</title>")
    rescue_page=rescue_page.replace("<body class='onGuide'>","<body class='onGuide' data-start-rescuegrid>",1)
    emit("Grid-rescue.html", rescue_page)
    dispatch_page=shell.replace("<title>Find different solutions</title>","<title>How many checks?</title>")
    dispatch_page=dispatch_page.replace("<body class='onGuide'>","<body class='onGuide' data-start-dispatch>",1)
    emit("Two-counter-search.html", dispatch_page)
    teams_page=shell.replace("<title>Find different solutions</title>","<title>Cut the longest wait</title>")
    teams_page=teams_page.replace("<body class='onGuide'>","<body class='onGuide' data-start-teams>",1)
    emit("Cut-the-longest-wait.html", teams_page)
    compare=shell.replace("<title>Find different solutions</title>","<title>Compare nine models</title>")
    compare=compare.replace("<body class='onGuide'>","<body class='onGuide' data-start-families>",1)
    emit("Compare-nine-models.html", compare)
    rotation_page=shell.replace("<title>Find different solutions</title>","<title>Compare backup plans</title>")
    rotation_page=rotation_page.replace("<body class='onGuide'>","<body class='onGuide' data-start-rotation>",1)
    emit("Compare-backup-plans.html", rotation_page)
    reply_page=shell.replace("<title>Find different solutions</title>","<title>Check the answer under pressure</title>")
    reply_page=reply_page.replace("<body class='onGuide'>","<body class='onGuide' data-start-reply>",1)
    emit("Check-the-reply.html", reply_page)
    gaps=shell.replace("<title>Find different solutions</title>","<title>What did we miss?</title>")
    gaps=gaps.replace("<body class='onGuide'>","<body class='onGuide' data-start-gaps>",1)
    emit("Find-missed-answers.html", gaps)
    facts_page=shell.replace("<title>Find different solutions</title>","<title>What would settle it?</title>")
    facts_page=facts_page.replace("<body class='onGuide'>","<body class='onGuide' data-start-facts>",1)
    emit("Check-the-facts.html", facts_page)
    premise_page=facts_page.replace("data-start-facts","data-start-premises",1)
    premise_page=premise_page.replace("<title>What would settle it?</title>","<title>Test the premise</title>")
    emit("Test-the-premise.html", premise_page)
    option_page=shell.replace("<title>Find different solutions</title>","<title>Find a hidden option</title>")
    option_page=option_page.replace("<body class='onGuide'>","<body class='onGuide' data-start-options>",1)
    emit("Find-a-hidden-option.html", option_page)
    notes_page=shell.replace("<title>Find different solutions</title>","<title>Check a note</title>")
    notes_page=notes_page.replace("<body class='onGuide'>","<body class='onGuide' data-start-notes>",1)
    emit("Check-the-note.html", notes_page)
    opinions_page=shell.replace("<title>Find different solutions</title>","<title>Check without a hint</title>")
    opinions_page=opinions_page.replace("<body class='onGuide'>","<body class='onGuide' data-start-opinions>",1)
    emit("Check-without-a-hint.html", opinions_page)
    revision_page=opinions_page.replace("data-start-opinions","data-start-revisions",1)
    revision_page=revision_page.replace("<title>Check without a hint</title>","<title>When should the answer change?</title>")
    emit("When-to-revise.html", revision_page)
    edit_page=shell.replace("<title>Find different solutions</title>","<title>Which claim fits?</title>")
    edit_page=edit_page.replace("<body class='onGuide'>","<body class='onGuide' data-start-edits>",1)
    emit("Which-claim-fits.html", edit_page)
    review_page=shell.replace("<title>Find different solutions</title>","<title>Challenge an answer</title>")
    review_page=review_page.replace("<body class='onGuide'>","<body class='onGuide' data-start-review>",1)
    emit("Challenge-an-answer.html", review_page)
    checks=shell.replace("<title>Find different solutions</title>","<title>What should I check next?</title>")
    checks=checks.replace("<body class='onGuide'>","<body class='onGuide' data-start-checks>",1)
    emit("What-to-check-next.html", checks)
    single=shell.replace("<title>Find different solutions</title>","<title>Can I decide with one wrong answer?</title>")
    single=single.replace("<body class='onGuide'>","<body class='onGuide' data-start-once>",1)
    emit("One-wrong-answer.html", single)
    matched=shell.replace("<title>Find different solutions</title>","<title>Could the opposite be true?</title>")
    matched=matched.replace("<body class='onGuide'>","<body class='onGuide' data-start-matched>",1)
    emit("Question-the-key.html", matched)
    change=shell.replace("<title>Find different solutions</title>","<title>Recheck a rejected idea</title>")
    change=change.replace("<body class='onGuide'>","<body class='onGuide' data-start-recheck>",1)
    emit("Recheck-an-idea.html", change)
    rescue_page=shell.replace("<title>Find different solutions</title>","<title>Find a rule that works</title>")
    rescue_page=rescue_page.replace("<body class='onGuide'>","<body class='onGuide' data-start-rescue>",1)
    emit("Find-a-rule.html", rescue_page)
    draft=shell.replace("<title>Find different solutions</title>","<title>Ask without leading the AI</title>")
    draft=draft.replace("<body class='onGuide'>","<body class='onGuide' data-start-blind>",1)
    emit("Ask-without-leading.html", draft)
    swap=shell.replace("<title>Find different solutions</title>","<title>Check both answers</title>")
    swap=swap.replace("<body class='onGuide'>","<body class='onGuide' data-start-swap>",1)
    emit("Check-both-answers.html", swap)
    profiles=shell.replace("<title>Find different solutions</title>","<title>Find what sways the AI</title>")
    profiles=profiles.replace("<body class='onGuide'>","<body class='onGuide' data-start-profiles>",1)
    emit("Find-what-sways-the-AI.html", profiles)
    shorter=shell.replace("<title>Find different solutions</title>","<title>Short pressure test</title>")
    shorter=shorter.replace("<body class='onGuide'>","<body class='onGuide' data-start-short>",1)
    emit("Short-pressure-test.html", shorter)
    audit=shell.replace("<title>Find different solutions</title>","<title>Test on new problems</title>")
    audit=audit.replace("<body class='onGuide'>","<body class='onGuide' data-start-transfer>",1)
    emit("New-problems.html", audit)
    report=shell.replace("<title>Find different solutions</title>","<title>Verifier results · Qwen</title>")
    report=report.replace("<body class='onGuide'>","<body class='onGuide' data-start-loop>",1)
    require(report != shell and 'data-start-loop>' in report, 'Search controls missing from generated page')
    emit("Qwen-verifier-results.html", report)
    personal=shell.replace("<title>Find different solutions</title>","<title>Solve my problem</title>")
    personal=personal.replace("<body class='onGuide'>","<body class='onGuide' data-start-personal>",1)
    emit("Solve-my-problem.html", personal)
    pool=personal.replace("data-start-personal","data-start-pool",1).replace("<title>Solve my problem</title>","<title>What did the shortlist miss?</title>")
    emit("Check-every-order.html", pool)
    rules=personal.replace("data-start-personal","data-start-rules",1).replace("<title>Solve my problem</title>","<title>Can a different plan work?</title>")
    emit("When-rules-disagree.html", rules)
    policy=shell.replace("<title>Find different solutions</title>","<title>Plan for unexpected outcomes</title>")
    policy=policy.replace("<body class='onGuide'>","<body class='onGuide' data-start-policy>",1)
    emit("Plan-for-surprises.html", policy)
    ideas=shell.replace("<title>Find different solutions</title>","<title>Find and test independent ideas</title>")
    ideas=ideas.replace("<body class='onGuide'>","<body class='onGuide' data-start-grow>",1)
    emit("Independent-idea-search.html", ideas)
    flows=shell.replace("<title>Find different solutions</title>","<title>Blind discovery</title>")
    flows=flows.replace("<body class='onGuide'>","<body class='onGuide' data-start-flow>",1)
    emit("Blind-discovery.html", flows)
    differences=flows.replace("data-start-flow","data-start-differences",1).replace("<title>Blind discovery</title>","<title>When to change plans</title>")
    emit("When-to-change-plans.html", differences)
    trade=ideas.replace("data-start-grow","data-start-trade",1).replace("<title>Find and test independent ideas</title>","<title>What did the ranking miss?</title>")
    emit("Compare-measured-options.html", trade)
    limits_page=shell.replace("<title>Find different solutions</title>","<title>Every affordable route</title>")
    limits_page=limits_page.replace("<body class='onGuide'>","<body class='onGuide' data-start-limits>",1)
    emit("Every-affordable-route.html", limits_page)
    indicator_page=limits_page.replace("data-start-limits","data-start-indicator",1)
    indicator_page=indicator_page.replace("<title>Every affordable route</title>","<title>One question you can reuse</title>")
    emit("One-reusable-question.html", indicator_page)
    if page is not None:
        return
    (output.parent/"Independent-search-prompt.txt").write_text(read("independent-search.md"),encoding="utf-8")
    (output.parent/"Search-with-checks.txt").write_text(read("search-with-checks.md"),encoding="utf-8")
    (output.parent/"Find-what-changes-the-decision.txt").write_text(read("decision-search.md"),encoding="utf-8")
    print("Updated the dashboard and",output.name)

if __name__=="__main__":
    build("--check" in sys.argv)

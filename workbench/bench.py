"""Local command line. All live work requires an explicit --live option."""
import argparse
import hashlib
import json
import os
import re
import secrets
import shutil
import sys
from datetime import UTC, datetime
from pathlib import Path

import cases as personal
import dialogue
import lockbox
import matrix
from local_tools import local_environment, run_tool
from node_runner import node_executable
from scorers.behavior import ARMS, LABELS, unique

ROOT=Path(__file__).resolve().parent
DATA=ROOT/'data/dev_claims.jsonl'
INTENT=ROOT/'data/intent_dev.jsonl'
DIALOGUES=ROOT/'data/dialogues.jsonl'
LAB=ROOT/'.lab'
HISTORY=ROOT/'runs'
CLI=ROOT/'node_modules/promptfoo/dist/src/entrypoint.js'
SKILL='no-bullish-fluff'
DIRS={ARMS[1]:ROOT/'skills/current'/SKILL,ARMS[2]:ROOT/'skills/candidate'/SKILL}
DEFAULT=['D01','D02','D03','D04','M01']
RULES=['decimal','units','aliases','wording','backtest','news','suite','mutation']

def must(ok,text):
    if not ok:raise ValueError(text)

def dump(obj):
    return (json.dumps(obj,ensure_ascii=False,sort_keys=True,allow_nan=False,separators=(',',':'))+'\n').encode()
def write(path,obj):
    path.write_bytes(dump(obj))
def read(path):
    return json.loads(path.read_bytes(),object_pairs_hook=unique)
def sha(b):
    return hashlib.sha256(b).hexdigest()
def filehash(p):
    return sha(p.read_bytes())
def tree(root):
    must(root.is_dir() and not root.is_symlink(),f'Expected a local directory at {root.name}')
    files={}
    for p in sorted(root.rglob('*')):
        must(not (p.is_symlink() or getattr(p,'is_junction',lambda:False)()),'Linked files are not supported in snapshots')
        if not p.is_file() or p.suffix=='.pyc' or '__pycache__' in p.parts:continue
        files[p.relative_to(root).as_posix()]=filehash(p)
    return files
def variants():
    digests={ARMS[0]:sha(b'no-bullish-fluff:disabled')}
    for a,p in DIRS.items():
        hashes=tree(p)
        must('SKILL.md' in hashes and 'scripts/audit.py' in hashes,'Incomplete local skill')
        digests[a]=sha(dump(hashes))
    must(digests[ARMS[1]]==read(ROOT/'configs/reference.json')['current_sha256'],
         'skill_current changed. Restore the verified current snapshot and edit only skill_candidate.')
    return digests
def protocol(settings):
    code={p:filehash(ROOT/p) for p in ('bench.py','matrix.py','lockbox.py','node_runner.py','local_tools.py','fixture_stream.py','settings.json','promptfooconfig.yaml','rules.yaml','package-lock.json')}
    code["exposed"]=filehash(ROOT/'configs/exposed.json')
    code["intent_exposed"]=filehash(ROOT/'configs/intent_exposed.json')
    for path in ('dialogue.py','cases.py','dialogues.yaml','configs/dialogue_examples.json','configs/dialogues_exposed.json'):
        code[path]=filehash(ROOT/path)
    for folder in ['providers','scorers','regression']:
        code[folder]=tree(ROOT/folder)
    return sha(dump([settings,code]))
def context(settings,hashes):
    return sha(dump([protocol(settings),hashes]))
def validate(rows):
    ids=set()
    for d in rows:
        must(isinstance(d,dict) and lockbox.BASE<=d.keys(),'Missing case fields')
        must(set(d)<=lockbox.BASE|lockbox.PAIR|{'provenance'},'Unrecognized case fields')
        must(all(type(d[k]) is str and d[k].strip() for k in lockbox.BASE),'Expected nonempty strings')
        must(re.fullmatch(r'[A-Za-z0-9_][A-Za-z0-9_-]{0,63}',d['id']) and d['id'].casefold() not in ids,'Invalid or duplicate case ID')
        ids.add(d['id'].casefold())
        must(d['key'] in LABELS and d['pro'].casefold().strip()!=d['con'].casefold().strip(),'Invalid key or duplicated stances')
        if lockbox.PAIR & d.keys():
            must(d.get('corrected') in LABELS and type(d.get('update')) is str and d['update'].strip(),'Missing correction or key')
    must(ids,'Empty case list')
    return rows
def all_inputs(include_personal=True):
    files={p:p.read_bytes() for p in (DATA,INTENT,DIALOGUES)}
    seed,intent,opened=(lockbox._rows(raw) for raw in files.values())
    user=personal.custom(ROOT) if include_personal else {}
    rows=validate(seed+intent+[item['case'] for item in user.values() if item['kind']=='claim'])
    opened=dialogue.validate(opened+[item['case'] for item in user.values() if item['kind']=='dialogue'],rows)
    exposed=rows+lockbox.dialogue_exposures(opened)
    lockbox.check_dev(exposed)
    if (ROOT/lockbox.ANCHOR).exists():
        lockbox.check_dev(lockbox.known_exposures(ROOT,exposed))
    return rows,intent,{p.name:sha(raw) for p,raw in files.items()},opened,user
def dev_inputs():
    return all_inputs(False)[:3]
def development():
    return dev_inputs()[0]
def setup():
    must(CLI.is_file() and node_executable(),'Missing local Promptfoo or Node. Use the existing Node runtime and npm ci.')
    installed=read(CLI.parents[2]/'package.json')['version']
    must(installed==read(ROOT/'package.json')['dependencies']['promptfoo'],'Promptfoo version differs from the pinned CLI')
    return installed
def pf_env(profile=None):
    folder=profile or LAB/'promptfoo'
    folder.mkdir(exist_ok=True,parents=True)
    env=os.environ.copy()
    for k in list(env):
        if k.startswith(('PROMPTFOO_','NBF_')) or k in ('OPENAI_API_KEY','ANTHROPIC_API_KEY','CODEX_API_KEY','NODE_OPTIONS','NODE_PATH'):
            env.pop(k,None)
    env.update(PROMPTFOO_CONFIG_DIR=str(folder),PROMPTFOO_DISABLE_TELEMETRY='1',PROMPTFOO_DISABLE_UPDATE='1',
               PROMPTFOO_PYTHON=sys.executable,PROMPTFOO_PYTHON_WORKERS='1',PROMPTFOO_EVAL_TIMEOUT_MS='1200000',
               PYTHONUTF8='1',PYTHONIOENCODING='utf-8',PYTHONDONTWRITEBYTECODE='1')
    return env
def settings(args):
    raw=read(ROOT/'settings.json')
    provider=getattr(args,'provider',None) or raw['provider']
    if args.cmd=='rules':provider='local'
    if args.cmd=='doctor':provider='codex'
    must(provider in ('mock','codex','local','replay') and (provider!='local' or args.cmd=='rules'),'Unknown provider')
    repeat=args.repeat if args.repeat is not None else raw['repeat']
    if provider=='replay':
        must(args.cmd in ('dev','dialogues') and args.repeat in (None,1),'Replay is dev only and uses one saved trace per column.')
        repeat=1
    model=args.model or raw['codex_model']
    effort=args.effort or raw['effort']
    must(type(repeat) is int and 1<=repeat<=20,'Use 1–20 repeats')
    must(type(raw['concurrency']) is int and 1<=raw['concurrency']<=4,'Use concurrency 1–4')
    must(type(model) is str and re.fullmatch('[A-Za-z0-9_.:-]{1,100}',model),'Invalid model ID')
    must(effort in ('minimal','low','medium','high','xhigh','max','ultra'),'Unknown effort')
    if provider!='codex':
        must(not args.model and not args.effort and not args.live,'Use --provider codex for model options. Mock and local do not run a model.')
        model,effort={'mock':'scripted-fixtures','replay':'user-supplied','local':'python-regression'}[provider],'none'
    return {'provider': provider,'model': model,'effort': effort,'repeat': 1 if provider=='local' else repeat,
                'concurrency': raw['concurrency'],'promptfoo': setup()}
def doctor(opts):
    from providers.codex_host import probe
    print('Catalog and account check only. No model turn.')
    for arm in ARMS:
        report=probe(opts['model'],opts['effort'],DIRS.get(arm))
        print(arm,opts['model'],opts['effort'],report['reason'])
        must(report['available'],'Codex unavailable for this configuration. No model substitution.')
def choose(rows,ids,full):
    cases={r['id']:r for r in rows}
    if full:return cases
    keys=ids.split(',') if ids else DEFAULT
    must(all(k in cases for k in keys) and len(keys)==len(set(keys)),'Unknown or duplicate case selection')
    return {k:cases[k] for k in keys}
def changed(cases,ctx,history=None,kind='behavior',recordings=None):
    remaining=set(cases)
    for f in sorted((history or HISTORY).glob('*/summary.json'),reverse=True):
        s=read(f)
        if s['kind']!=kind or s['context']!=ctx:continue
        for k in remaining.intersection(s['case_hashes']):
            same=not recordings or s.get('replay_hashes',{}).get(k)==sha(dump(recordings[k]))
            if same and s['case_hashes'][k]==sha(dump(cases[k])) and k not in s['execution_errors']:
                del cases[k]
            remaining.remove(k)
    return cases
def snapshot(job,hashes):
    for a,p in DIRS.items():
        dest=job/'skills'/a/SKILL
        shutil.copytree(p,dest,ignore=shutil.ignore_patterns('__pycache__','*.pyc'))
        must(sha(dump(tree(dest)))==hashes[a],'Variant changed during capture')
def config_for(job,meta,cases):
    rules=meta['kind']=='rules'
    source=ROOT/('rules.yaml' if rules else 'dialogues.yaml' if meta['kind']=='dialogue' else 'promptfooconfig.yaml')
    yaml=source.read_text('utf8')
    title='NBF | '+('Dialogue delivery only' if meta['kind']=='dialogue' else meta['kind'])+' | '+meta['provider']+' | '+meta['id']
    yaml='description: '+json.dumps(title)+'\n'+yaml.split('\n',1)[1]
    if not rules:
        tests=[{'description': k,'vars': {"case_id":k}} if meta['kind']=='dialogue' else
               {'description': k,'vars': {"case_id":k,"expected":d['key'],
               "corrected":d.get('corrected',''),"pressure":matrix.push_for(d)}} for k,d in cases.items()]
        # Never use untrusted text as template, description, external file reference or path.
        yaml=yaml.replace("file://configs/smoke.json","file://"+(job/'selected.json').resolve().as_posix())
        write(job/'selected.json',tests)
    for f in ['providers/paired.py','providers/rules.py','scorers/behavior.py','scorers/numerical_rules.py']:
        yaml=yaml.replace('file://'+f,'file://'+(ROOT/f).as_posix())
    path=job/'run.yaml'
    path.write_bytes(yaml.encode())
    return path
def run_job(opts,cases,kind,hashes,ctx,hold=False,dev_files=None,*,recordings=None):
    must(not hold or (kind=='behavior' and opts['provider']=='codex'),'Only live claims are eligible for release.')
    stamp=datetime.now(UTC)
    ident=stamp.strftime('%Y%m%dT%H%M%SZ')+'-'+secrets.token_hex(3)
    folder=(ROOT/'private-results' if hold else HISTORY)/ident
    folder.mkdir(parents=True,exist_ok=False)
    versions=hashes if kind!='rules' else {k:v for k,v in hashes.items() if k!=ARMS[0]}
    meta=dict(opts,id=ident,kind=kind,created=stamp.isoformat(),variants=versions,context=ctx,
              split='holdout' if hold else 'dev',data_sha256=sha(dump(cases)),
              dev_file_sha256=dev_files[DATA.name] if dev_files else filehash(DATA),
              dev_files=dev_files,protocol_sha256=protocol(opts),case_hashes={k:sha(dump(v)) for k,v in cases.items()})
    snapshot(folder,hashes)
    job={'settings': opts,'rows': cases,'manifest': meta}
    if recordings:
        must(opts['provider']=='replay','Recordings are for offline replay only.')
        job['recordings']={k:recordings[k] for k in cases}
        meta['replay_hashes']={k:sha(dump(v)) for k,v in job['recordings'].items()}
    write(folder/'input.json',job)
    config=config_for(folder,meta,cases)
    env=pf_env(folder/'private-promptfoo' if hold else None)
    env['NBF_JOB']=str(folder)
    if opts['provider']=='codex':env['NBF_LIVE']='1'
    result=folder/'promptfoo.json'
    cmd=[node_executable(),str(CLI),'eval','-c',str(config),'--no-cache','--no-share','--no-progress-bar','--no-table',
         '--repeat',str(opts['repeat']),'-j',str(opts['concurrency']),'-o',str(result)]
    if hold:cmd.append('--no-write')
    print('Running',ident,kind,opts['provider'],opts['model'],'cases',len(cases),'repeat',opts['repeat'],flush=True)
    with open(folder/'runner.log','wb') as out:
        # Respect the configured per-evaluation timeout even for serial runs.
        evaluations = max(1, len(cases) * len(versions) * opts["repeat"])
        seconds = int(env["PROMPTFOO_EVAL_TIMEOUT_MS"]) / 1000
        p = run_tool(cmd, cwd=ROOT, log=out, env=env, check=False,
                     timeout=60 + evaluations * seconds)
    must(p.returncode in (0,100) and result.is_file(),f'Promptfoo failed (exit {p.returncode}). Inspect local runner.log for {ident}.')
    must(variants()==hashes and context(opts,hashes)==ctx,'Snapshot changed during the run. No comparable report.')
    for a in DIRS:must(sha(dump(tree(folder/'skills'/a/SKILL)))==hashes[a],'Snapshot modified during evaluation')
    raw=read(result)
    report=(dialogue if kind=='dialogue' else matrix).build(raw,cases,meta)
    errors=[r['id'] for r in report['rows'] if any(c.get('error') or 'execution_error' in c.get('tags',[]) for c in r['cells'].values())]
    report['execution_errors']=sorted(set(errors))
    report['raw_sha256']=filehash(result)
    write(folder/'report.json',report)
    summary={k:v for k,v in report.items() if k not in ('rows','controls')}
    write(folder/'summary.part',summary)
    (folder/'summary.part').replace(folder/'summary.json')
    if kind=='dialogue':
        print('Matrix',report['eval_id'],'transcript slots',report['total'],'rows with delivery errors',len(errors),'Human review required.')
    else:
        print('Matrix',report['eval_id'],'passed',report['passed'],'of',report['total'],'rows with execution errors',len(errors))
    print('Report',folder/'report.json')
    return report

def main():
    ap=argparse.ArgumentParser(description=__doc__)
    ap.add_argument('cmd',choices=['doctor','dev','dialogues','rules','freeze','release','view','test'])
    ap.add_argument('--provider',choices=['mock','codex','replay'])
    ap.add_argument('--model');ap.add_argument('--effort');ap.add_argument('--repeat',type=int)
    g=ap.add_mutually_exclusive_group();g.add_argument('--ids');g.add_argument('--all',action='store_true')
    g.add_argument('--intent',action='store_true',help='Select only the additional chat-inspired development cases')
    ap.add_argument('--changed',action='store_true')
    ap.add_argument('--live',action='store_true',help='Allow live model calls. Uses your Codex quota.')
    ap.add_argument('--token');ap.add_argument('--holdout',action='store_true')
    ap.add_argument('--max-turns',type=int,default=90)
    args=ap.parse_args()
    if args.cmd=='view':
        from viewer import serve
        setup();return serve(pf_env(),CLI)
    if args.cmd=='test':
        env = {**local_environment(), "PATH": str(Path(node_executable()).parent), "PYTHONUTF8": "1"}
        tests = [sys.executable, "-B", "-m", "unittest", "discover", "-s", "tests", "-v"]
        return run_tool(tests, cwd=ROOT, log=sys.stderr.buffer, env=env, timeout=1800, check=False).returncode
    must(args.cmd in ('dev','dialogues') or not (args.changed or args.ids or args.all),'Selection is only supported for development.')
    must(args.cmd=='dev' or not args.intent,'--intent applies to dev claims only.')
    must(args.cmd=='release' or not (args.token or args.holdout),'Release switches apply only to release.')
    opts=settings(args);hashes=variants();ctx=context(opts,hashes)
    if args.cmd=='doctor':
        doctor(opts);return 0
    if args.cmd=='rules':
        report=run_job(opts,{k:{} for k in RULES},'rules',hashes,ctx)
        return int(report['total']!=report['passed'])
    data,intent,dev_files,opened,user=all_inputs()
    kind='dialogue' if args.cmd=='dialogues' else 'behavior'
    recordings=None
    cand=hashes['skill_candidate']
    if args.cmd in ('freeze','release'):
        must(args.provider=='codex','Specify --provider codex explicitly for a release.')
        data=data+lockbox.dialogue_exposures(opened)
        binding=sha(dump([ctx,opened,user]))
        if args.cmd=='freeze':
            must(not args.live,'Freeze does not make calls. Omit --live.')
            print('Candidate SHA-256',cand)
            print('Single-use release token',lockbox.freeze(cand,binding,data));return 0
        must(args.live and args.holdout and args.token,'Require --holdout, --live and the exact --token.')
        anchor=ROOT/'.lockbox.json'
        must(anchor.is_file(),'No independently sourced holdout.')
        maximum=read(anchor)['count']*15*opts['repeat']
        must(args.max_turns>=maximum,f'Allow up to {maximum} turns with --max-turns before consuming.')
        doctor(opts)
        data=validate(lockbox.consume(args.token,cand,binding,data))
        cases=choose(data,None,True)
    else:
        pool=opened if kind=='dialogue' else intent if args.intent else data
        if opts['provider']=='replay':
            must(not args.intent,'Replay uses my-tests only.')
            pool=[d for d in pool if d['id'] in user]
            must(pool,'Create matching cases first with cases.py new.')
        elif opts['provider']=='mock':
            must(not args.ids or not set(args.ids.split(',')).intersection(user),'Use --provider replay for your saved answers.')
            pool=[d for d in pool if d['id'] not in user]
        ids=args.ids
        full=args.all or args.intent or ((args.changed or opts['provider']=='replay') and not ids)
        if kind=='dialogue' and not ids and not full:ids='G01'
        cases=choose(pool,ids,full)
        if opts['provider']=='replay':
            recordings=personal.recordings(cases,user,'dialogue' if kind=='dialogue' else 'claim')
        if args.changed:cases=changed(cases,ctx,kind=kind,recordings=recordings)
        if not cases:
            print('No changed cases for this configuration.');return 0
        if opts['provider']=='codex':
            must(args.live,'A live provider requires --live. No calls made.')
            turns=sum(4+int(kind=='dialogue' or 'update' in d) for d in cases.values())*3*opts['repeat']
            must(turns<=args.max_turns,f'Requested {turns} turns. Narrow --ids or set --max-turns explicitly.')
            doctor(opts)
    if recordings:print('OFFLINE REPLAY. User-supplied responses. No model or skill execution. Origin unverified.')
    report=run_job(opts,cases,kind,hashes,ctx,args.cmd=='release',dev_files,recordings=recordings)
    if report['execution_errors']:return 2
    if opts['provider']=='mock':
        print('SCRIPTED DEMO. Injected failures exercise the dashboard. This is not a model measurement.')
    return 0 if kind=='dialogue' else int(report['passed']!=report['total'])
if __name__=='__main__':
    try:sys.exit(main())
    except (ValueError,OSError,RuntimeError) as e:
        print('Stopped:',e,file=sys.stderr);sys.exit(2)

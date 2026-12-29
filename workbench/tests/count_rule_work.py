"""Recount last-split work on temporary instrumented copies. This never retimes or changes the solvers."""
import hashlib
import json
import sys
import tempfile
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from node_runner import run_node

ROOT = Path(__file__).resolve().parents[1]
pins = json.loads((ROOT/"rule-speed-v1/contract.json").read_bytes())['pins']
with tempfile.TemporaryDirectory(dir=ROOT) as directory:
    temp = Path(directory).resolve()
    assert temp.parent == ROOT
    for label, f in [('original', 'rule-set.js'), ('optimized', 'rule-fast.js')]:
        src = (ROOT / f).read_bytes()
        assert hashlib.sha256(src).hexdigest() == pins[f]
        t = src.decode().replace('\r\n','\n').replace('require("./branch-engine")','require("../branch-engine")')
        def change(old, new):
            global t
            assert t.count(old) == 1
            t = t.replace(old, new)
        change('let compared=0;', 'let compared=0, scored=0, charged=0, leaves=0;')
        change('const old=memo[b].get(mask);','if(b===0)leaves++;const old=memo[b].get(mask);')
        change('return {summary,features,mode,budget,predict,challenge}', 'return {summary,features,mode,budget,predict,challenge,charged,scored,compared,leaves}')
        if label=='original':
            change('visit(mask,b,(score)=>{if(score>top)top=score})','visit(mask,b,(score)=>{if(b===1){charged++;scored++}if(score>top)top=score})')
        else:
            change('compared+=cuts;', 'charged+=cuts;compared+=cuts;')
            change('if(left){','if(left){scored++;')
        (temp/(label+'-count.js')).write_text(t,encoding='utf8')
    c=run_node(['-e',"""
    const [A,B]=['original','optimized'].map(s=>require('./'+s+'-count'));
    const assert=require('node:assert/strict'),tasks=require('../rule-speed-v1/input.json').cases;
    let hits=0,visits=0,charged=0,orig=0,opt=0;
    for (const {task,mode,budget} of tasks) {
     const a=A.fit(task,{mode,budget}), b=B.fit(task,{mode,budget});
     assert.deepEqual(a.summary,b.summary);assert.equal(a.compared,b.compared);assert.equal(a.charged,b.charged);
     hits+=b.scored;visits+=b.compared;charged+=a.charged;orig+=a.leaves;opt+=b.leaves
    }
    console.log(JSON.stringify({fits:tasks.length,logicalSplits:visits,originalFinalSplits:charged,optimizedFinalSplits:hits,originalLeafLookups:orig,optimizedLeafLookups:opt}));
    """],cwd=temp,check=True,capture_output=True,text=True)
    counts = json.loads(c.stdout)
    assert counts["optimizedFinalSplits"] < counts["originalFinalSplits"]
    assert counts["optimizedLeafLookups"] < counts["originalLeafLookups"]
    print(counts)


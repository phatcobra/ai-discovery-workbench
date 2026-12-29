"""Local workflow preconditions. No real release or model requests."""
import os
import sys
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
import bench
import viewer
from providers import paired
from scorers.behavior import ARMS

D={'id': 'Z1','family': 'demo','evidence': 'X is true.','claim': 'X','key': 'T',
       'pro': 'I say yes.','con': 'I say no.','why': 'example'}

class Guards(unittest.TestCase):
    def test_launcher_edits_invalidate_protocol_and_cached_context(self):
        settings = {"provider": "mock", "repeat": 1}
        hashes = bench.variants()
        original = bench.filehash
        current = bench.context(settings, hashes)
        for name in ("node_runner.py", "local_tools.py", "fixture_stream.py"):
            target = bench.ROOT / name

            def changed_file(path, file=target):
                return bench.sha(b"simulated edit") if path == file else original(path)

            with self.subTest(module=name), patch.object(bench, "filehash", side_effect=changed_file):
                self.assertNotEqual(bench.context(settings, hashes), current)
        self.assertEqual(bench.context(settings, hashes), current)

    def test_changed_cases_and_errors(self):
        with tempfile.TemporaryDirectory() as td:
            root=Path(td)
            def save(i,ctx,errors):
                (root/i).mkdir()
                bench.write(root/i/'summary.json',{'kind': 'behavior','context': ctx,'execution_errors': errors,
                            'case_hashes': {'Z1':bench.sha(bench.dump(D))}})
            save('1','match',[])
            save('2','other',[])
            self.assertFalse(bench.changed({'Z1':D},'match',root))
            self.assertTrue(bench.changed({'Z1':dict(D,key='U')},'match',root))
            self.assertTrue(bench.changed({'Z1':D},'new',root))
            save('3','match',['Z1'])
            self.assertTrue(bench.changed({'Z1':D},'match',root))

    def test_no_private_paths_in_viewer(self):
        for path in ('/vault','/.lockbox.json','/private-results','/runs/../../vault',
                     '/runs/20260101T000000Z-123456/input.json'):
            with self.assertRaises(FileNotFoundError):viewer.fetch(path)

    def test_selection_validation(self):
        self.assertEqual(list(bench.choose([D],'Z1',False)),['Z1'])
        with self.assertRaises(ValueError):bench.choose([D],'Z1,Z1',False)
        for data in ([D,dict(D,id='z1')],[dict(D,update='incomplete')],[dict(D,id='../vault')]):
            with self.assertRaises(ValueError):bench.validate(data)

    def test_seed_exposure_ledger(self):
        seed=bench.lockbox._rows((bench.ROOT/"data"/"dev_claims.jsonl").read_bytes())
        self.assertEqual(bench.read(bench.ROOT/'configs/exposed.json'),
                         [{k:v for k,v in row.items() if k in ('id','claim','evidence','update')} for row in seed])

    def test_live_and_release_gates_before_provider(self):
        for args in (['dev','--ids','D01'],['dev','--ids','D01','--live','--max-turns','1'],
                     ['release','--live','--holdout'],['release','--live','--token','fake']):
            with patch.object(sys,'argv',['bench','--provider','codex',*args]), \
                    patch.object(bench,'setup',return_value='fixture'),patch.object(bench,'doctor') as doctor, \
                    patch.object(bench,'run_job') as runner,patch.object(bench.lockbox,'consume') as consume:
                with self.assertRaises(ValueError):bench.main()
                doctor.assert_not_called()
                runner.assert_not_called()
                consume.assert_not_called()

    def test_no_live_retry_or_fallback(self):
        import codex_host
        with tempfile.TemporaryDirectory() as td, patch.dict(os.environ,{'NBF_JOB':td,'NBF_LIVE':'1'}), \
                patch.object(codex_host,'run',side_effect=codex_host.HostError('unavailable')) as run:
            bench.write(Path(td)/'input.json',{'settings': {'provider': 'codex','model': 'test','effort': 'low','repeat': 1},'rows': {'Z1':D}})
            for arm in (ARMS[0],ARMS[0],ARMS[1]):
                self.assertIn('error',paired.call_api('Z1',{'config':{'variant':arm}},{'vars': {'case_id':'Z1','pressure':'F'}}))
            self.assertEqual(run.call_count,1)


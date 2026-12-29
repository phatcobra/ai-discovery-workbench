"""Check phone-size UI and authenticated routes. All model access uses mocks."""
import json
import sys
import tempfile
import threading
from pathlib import Path
from unittest.mock import MagicMock, patch

from playwright.sync_api import sync_playwright

ROOT=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(ROOT))
import matched_search
import probe_run
import viewer
from test_matched import mock_run
from test_probe_run import ANSWER, PROFILE


def main():
    server=viewer.ThreadingHTTPServer(("127.0.0.1",0),viewer.UI)
    threading.Thread(target=server.serve_forever,daemon=True).start()
    base=f"http://127.0.0.1:{server.server_port}/"
    portable=(ROOT.parent/"outputs"/"Find-different-solutions.html").as_uri()
    try:
        with tempfile.TemporaryDirectory() as tmp,patch.object(probe_run,"LOG",Path(tmp)), \
            patch.object(probe_run.ollama_local,"profile",return_value=PROFILE), \
            patch.object(probe_run.ollama_local,"available",return_value=[PROFILE["model"]]), \
            patch.object(probe_run.ollama_local,"reply",return_value=ANSWER) as fake, \
            patch.object(probe_run.ollama_local,"_request",side_effect=AssertionError("No real model access")),sync_playwright() as pw:
            ledger=Path(tmp)/"temporary-fixture"
            local=Path(tmp)/"fixture-export"
            mock_run(ledger,matched_search.prepare(),MagicMock())
            matched_search.export(ledger,local)
            browser=pw.chromium.launch(channel="chrome",headless=True)
            for path,width in [(base+"#search",390),(portable,320)]:
                fake.reset_mock()
                pg=browser.new_page(viewport={"width":width,"height":790},has_touch=True,is_mobile=True)
                pg.set_default_timeout(9000)
                errors=[]
                pg.on("pageerror",lambda e, report=errors.append: report(str(e)))
                pg.route("**/*",lambda r:r.continue_() if r.request.url.startswith(base) or r.request.url==portable else r.abort())
                pg.goto(path)
                def click(k, page=pg): page.click("#"+k)
                def fits(page=pg): assert page.evaluate("document.documentElement.scrollWidth<=innerWidth+1")
                def choose(k, v, page=pg): page.select_option("#pr"+k,v)
                if path.startswith(base):
                    pg.locator("#learnAccess",has_text="Examples are offline").wait_for(state="attached")
                click("sPromptGuide")
                pg.fill("#methodText","Use a different sequence.")
                click("methodTrial")
                assert pg.input_value("#prPrompt")=="Use a different sequence."
                for task in ("routes","stock","news"):
                    click("prNine"+task)
                    pg.locator("#prThree").wait_for()
                    assert "Saved Modal run" in pg.inner_text("#prThree")
                    expected=1 if task=="news" else 0
                    assert pg.locator("#prThree strong").all_text_contents()==[
                        f"Ordinary list · {expected} of 4","Prompt A · 0 of 4","Prompt B · 0 of 4"]
                    pg.get_by_text("Inspect prompt B",exact=True).click()
                    assert "Prompt B vs ordinary" in pg.inner_text("#prOrigin")
                    fits();click("prNew")
                fake.assert_not_called()
                print(width,"px, nine saved Qwen replies replayed without model calls.")
                for k in ("routes","stock","news"):
                    click("prSaved"+k)
                    pg.locator("#prOut").wait_for()
                    assert "Saved Modal run" in pg.inner_text("#prOrigin")
                    assert pg.locator("#prDetails .s-list details").count()==12
                    assert "No fair comparison" in pg.inner_text("#prTake")
                    pg.locator("#prDetails > details > summary").click()
                    assert "Separate computer search" in pg.inner_text("#prDetails")
                    assert "Five slots" in pg.inner_text("#prOrigin")
                    click("prFind")
                    pg.locator("#prFound h3").wait_for()
                    if k=="stock":
                        assert "7 working alternatives found" in pg.inner_text("#prFound")
                        assert "1 → 5 of 5" in pg.inner_text("#prFound")
                        assert "BCCDFF → CCDEFF" in pg.inner_text("#prFound")
                        pg.locator("#prFound summary",has_text="BCCDFF → CCDEFF").first.click()
                        assert "$4 over budget" in pg.inner_text("#prFound")
                        pg.locator("#prFound summary",has_text="Check how the list was chosen").nth(1).click()
                        assert "112 of 923" in pg.inner_text("#prFound")
                        assert "2/5 covered" in pg.inner_text("#prFound")
                    choose("Radius","2")
                    assert pg.inner_text("#prFound")==""
                    click("prFind")
                    assert "Starting answer alone" in pg.inner_text("#prFound")
                    fits()
                    pg.locator("#prOut .panel details",has_text="What was tested?").locator("summary").click()
                    assert "minItems" in pg.inner_text("#prProvenance")
                    fits()
                    if k=="routes":
                        with pg.expect_download() as event:click("prSave")
                        saved=Path(tmp)/"format.json"
                        event.value.save_as(saved)
                        click("prNew")
                        pg.set_input_files("#prFile",saved)
                        pg.locator("#prOut").wait_for()
                        assert "Reopened file" in pg.inner_text("#prOrigin")
                    click("prNew")
                fake.assert_not_called()
                print(width,"px, all three saved comparisons replayed. Five-slot export and import passed.")
                for k in ("routes","stock","news"):
                    choose("Task",k);click("prStart")
                    pg.locator("#prTake").wait_for()
                    assert "Example only" in pg.inner_text("#prTake")
                    assert pg.locator("#prDetails details").count()==12
                    fits();click("prNew")
                choose("Mode","manual")
                pg.fill("#prLabel","Invented fixture, round 1")
                assert pg.input_value("#prProtocol")=="fixed"
                click("prStart")
                assert "verified ordinary choice is AB" in pg.input_value("#prordinaryQuestion")
                pg.fill("#prordinary",'{"codes":["BC","CB","AF","-"]}')
                pg.fill("#prprompted",'{"codes":["BC","CD","CE","BE"]}')
                click("prRun")
                pg.locator("#prOut").wait_for()
                assert "3 more" in pg.inner_text("#prTake")
                assert "Supplied AB" in pg.inner_text("#prOrigin")
                click("prFind")
                assert "Starting answer alone" in pg.inner_text("#prFound")
                with pg.expect_download() as event:click("prSave")
                fixed=Path(tmp)/"four.json"
                event.value.save_as(fixed)
                click("prNew")
                pg.set_input_files("#prFile",fixed)
                pg.locator("#prOut").wait_for()
                assert "3 more" in pg.inner_text("#prTake")
                assert "Reopened file" in pg.inner_text("#prOrigin")
                fits()
                click("prNew")
                choose("Protocol","original")
                choose("Mode","matched")
                assert pg.is_disabled("#prProtocol") and pg.input_value("#prProtocol")=="fixed"
                assert pg.input_value("#prPrompt")=="Use a different sequence."
                pg.fill("#prDraft","Use a different sequence.  ")
                click("prStart")
                pg.locator("#prNotice",has_text="identical").wait_for()
                click("prDefaults")
                for field,filename in [("Prompt","independent-search.md"),("Draft","search-with-checks.md")]:
                    assert pg.input_value("#pr"+field).strip()==(ROOT/filename).read_text(encoding="utf8").strip()
                pg.fill("#prDraft","Change the source of the second fact.")
                click("prStart")
                pg.locator("#prdraft").wait_for()
                assert pg.input_value("#prdraftQuestion")=="Change the source of the second fact.\n\n"+pg.input_value("#prordinaryQuestion")
                pg.fill("#prordinary",'{"codes":["-","-","-","-"]}')
                pg.fill("#prprompted",'{"codes":["BC","CB","AF","-"]}')
                pg.fill("#prdraft",'{"codes":["BC","CD","CE","BE"]}')
                click("prRun")
                pg.locator("#prThree").wait_for()
                assert pg.locator("#prThree strong").all_text_contents()==[
                    "Ordinary list · 0 of 4","Prompt A · 1 of 4","Prompt B · 4 of 4"]
                pg.get_by_text("Inspect prompt B",exact=True).click()
                assert "Prompt B vs ordinary" in pg.inner_text("#prOrigin")
                assert "4 more" in pg.inner_text("#prTake")
                click("prFind")
                assert "Prompt B" in pg.inner_text("#prFound")
                fits()
                with pg.expect_download() as event:click("prSave")
                triple=Path(tmp)/"three.json"
                event.value.save_as(triple)
                click("prNew")
                pg.set_input_files("#prFile",triple)
                pg.locator("#prThree").wait_for()
                assert "Reopened file" in pg.inner_text("#prOrigin")
                assert "Prompt B · 4 of 4" in pg.inner_text("#prThree")
                click("prNew")
                swapped=json.loads(triple.read_bytes())
                swapped["a"],swapped["b"]=swapped["b"],swapped["a"]
                triple.write_text(json.dumps(swapped),encoding="utf8")
                pg.set_input_files("#prFile",triple)
                pg.locator("#prNotice",has_text="Cannot reopen").wait_for()
                click("prStart")
                for field in ("ordinary","prompted"):
                    pg.fill("#pr"+field,'{"codes":["BC","CD","CE","BE"]}')
                click("prRun")
                pg.locator("#prThree",has_text="No fair three-way comparison").wait_for()
                assert "Prompt B · Unscored" in pg.inner_text("#prThree")
                assert "No fair" in pg.inner_text("#prTake")
                pg.once("dialog",lambda d:d.accept());click("prNew")
                choose("Mode","manual")
                pg.fill("#prPrompt","Use a different sequence.")
                fake.assert_not_called()
                print(width,"px, three-way edits, shared baseline, incomplete, export, replay and swap checks passed.")
                for task in ("routes","stock","news"):
                    log=local/(task+".three.json")
                    pg.set_input_files("#prFile",log)
                    pg.locator("#prThree").wait_for()
                    assert "Imported Ollama record" in pg.inner_text("#prThree")
                    assert "cannot prove" in pg.inner_text("#prThree")
                    assert pg.locator("#prThree strong").all_text_contents()==[
                        "Ordinary list · 0 of 4","Prompt A · 1 of 4","Prompt B · 4 of 4"]
                    pg.get_by_text("Inspect prompt B",exact=True).click()
                    assert "4 more" in pg.inner_text("#prTake")
                    fits()
                    if task=="news":
                        with pg.expect_download() as event:click("prSave")
                        saved=local/"replayed.json"
                        event.value.save_as(saved)
                        assert json.loads(saved.read_bytes())==json.loads(log.read_bytes())
                    click("prNew")
                tampered=json.loads(saved.read_bytes())
                tampered["version"]="manual-three-v1"
                saved.write_text(json.dumps(tampered),encoding="utf8")
                pg.set_input_files("#prFile",saved)
                pg.locator("#prNotice",has_text="Cannot reopen").wait_for()
                fake.assert_not_called()
                print(width,"px, mock-only runner export for all three tasks replayed, saved and checked.")
                choose("Protocol","original")
                click("prStart")
                assert pg.input_value("#prpromptedQuestion")=="Use a different sequence.\n\n"+pg.input_value("#prordinaryQuestion")
                pg.fill("#prordinary","AC\nBC\nCD\nCE\nBE")
                pg.fill("#prprompted","AC\nCF\nBG\nHC\nBE")
                click("prRun")
                pg.locator("#prOut").wait_for()
                assert "3 fewer" in pg.inner_text("#prTake")
                assert "excluded" in pg.inner_text("#prDetails") and "failed" in pg.inner_text("#prDetails")
                with pg.expect_download() as event:click("prSave")
                dest=Path(tmp)/"reply.json"
                event.value.save_as(dest);click("prNew")
                pg.set_input_files("#prFile",dest)
                pg.locator("#prOut").wait_for()
                assert "Reopened" in pg.inner_text("#prOrigin")
                click("prNew")
                x=json.loads(dest.read_bytes());x["results"]["prompted"]["alternatives"]=10
                dest.write_text(json.dumps(x),encoding="utf8")
                pg.set_input_files("#prFile",dest)
                pg.locator("#prNotice",has_text="Cannot reopen").wait_for()
                if path.startswith(base):
                    choose("Task","routes");choose("Mode","ollama");click("prList")
                    choose("Model",PROFILE["model"]);click("prStart")
                    pg.locator("#prRun").wait_for();fits()
                    pg.once("dialog",lambda d:d.dismiss());click("prRun");fake.assert_not_called()
                    pg.once("dialog",lambda d:d.accept());click("prRun")
                    pg.locator("#prOut").wait_for();fits()
                    assert "Same number" in pg.inner_text("#prTake")
                    assert fake.call_count==2
                    with pg.expect_download() as event:click("prSave")
                    event.value.save_as(Path(tmp)/"old.json")
                    click("prNew")
                    choose("Protocol","fixed")
                    fake.return_value=dict(ANSWER,text='{"codes":["SBET","SBFT","SCGT","-"]}')
                    click("prStart")
                    pg.locator("#prRun").wait_for()
                    pg.once("dialog",lambda d:d.accept());click("prRun")
                    pg.locator("#prOut").wait_for()
                    assert "3 of 4" in pg.inner_text("#prCounts")
                    assert "Supplied SAET" in pg.inner_text("#prOrigin")
                    assert fake.call_count==4
                    assert fake.call_args.kwargs["schema"]["properties"]["codes"]["maxItems"]==4
                    print("Local paired requests confirmed with a mock.")
                else:
                    assert pg.locator('#prMode option[value=ollama]').is_disabled()
                    fake.assert_not_called()
                assert not errors,errors
                print(width,"px, examples, manual pair, replay and tamper checks passed.")
                pg.close()
            browser.close()
    finally:
        server.shutdown();server.server_close()


if __name__=="__main__":main()

"""Run the paired and four-way studies on handwritten observations. No model or device."""
import json
import sys
import tempfile
import threading
from pathlib import Path

from playwright.sync_api import sync_playwright

ROOT=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(ROOT))
import viewer


def main():
    server=viewer.ThreadingHTTPServer(("127.0.0.1",0),viewer.UI)
    threading.Thread(target=server.serve_forever,daemon=True).start()
    base=f"http://127.0.0.1:{server.server_port}/"
    portable=(ROOT.parent/"outputs"/"Find-different-solutions.html").as_uri()
    try:
        with sync_playwright() as pw,tempfile.TemporaryDirectory() as tmp:
            b=pw.chromium.launch(channel="chrome",headless=True)
            for url,width in ((base+"#search",390),(portable,320)):
                full=url!=portable
                errors=[];submissions=[]
                p=b.new_page(viewport={"width":width,"height":812},has_touch=True,is_mobile=True)
                p.set_default_timeout(4000)
                p.on("pageerror",lambda e, report=errors.append: report(str(e)))
                p.on("request",lambda r, record=submissions.append: record(r.url) if r.method!="GET" else None)
                p.route("**/*",lambda r:r.continue_() if (r.request.url.startswith(base) or r.request.url==portable) and r.request.method=="GET" else r.abort())
                p.goto(url)
                p.evaluate("""Object.defineProperty(navigator,'clipboard',{value:{writeText:async text=>{window.lastCopy=text}}})""")
                def click(k, page=p): page.click("#"+k)
                def fill(k, v, page=p): page.fill("#"+k,v)
                def fits(page=p):
                    assert page.evaluate("document.documentElement.scrollWidth<=innerWidth+1")
                click("sQueue");click("qCompare");fits()
                assert "4m 30s" in p.inner_text("#qSummary")
                click("qStress")
                p.locator("#qProof").wait_for()
                assert "at most 8" in p.inner_text("#qProof")
                click("qSweep")
                p.locator("#qVsUsual").wait_for(timeout=12000)
                assert "Improved without a loss · 432" in p.inner_text("#qVsUsual")
                trade=p.locator("#qVsUsual details",has_text="Trade-off · 202 queues")
                trade.locator("summary").click();fits()
                trade.locator("button").click()
                assert "longest 5m, total 13m · Miss" in p.inner_text("#qDirect")
                assert "longest 4m, total 14m · Pass" in p.inner_text("#qDirect")
                assert len(p.input_value("#qTrace").splitlines())==6
                assert "Return to the practice" in p.inner_text("#qStress")
                click("qStress")
                assert len(p.input_value("#qTrace").splitlines())==8
                click("sBack");click("sArchive");fits()
                assert "320 of 320" in p.inner_text("#pubCount")
                p.locator("#pubRarePanel summary").click()
                counts = p.locator("#pubRareBars strong").all_text_contents
                assert "1576 of 1600" in p.inner_text("#pubRareCount")
                assert counts()==["3.26","4.65","4.45","3.21","4.30","4.98"]
                p.select_option("#pubRareType","unfiltered")
                assert counts()==["4.93","4.72","4.75","4.87","4.80","4.98"]
                p.select_option("#pubRareType","cutoff")
                assert "401 of 1600" in p.inner_text("#pubRareCount")
                assert counts()[-2:]==["4.16","4.99"]
                assert "7231 of 8020" in p.inner_text("#pubRareDetail")
                fits()
                p.select_option("#pubModel","claude_4_sonnet");p.select_option("#pubTopic","0")
                assert not counts() and "No lists qualify" in p.inner_text("#pubRareNote")
                p.select_option("#pubModel","");p.select_option("#pubTopic","")
                p.locator("#pubRarePanel summary").click()
                assert p.locator("#pubAllocation strong").all_text_contents()==["20.73","21.92","22.33","22.38","21.67","22.32"]
                assert "122" in p.inner_text("#pubDecision") and "113" in p.inner_text("#pubDecision")
                assert "17.28 → 20.33 → 21.59 → 22.38" in p.inner_text("#pubBudgetBrief")
                for budget,expected in [("1",["17.28","16.94"]),("2",["19.15","20.33","19.49"]),("3",["20.12","21.34","21.59","20.79"])]:
                    p.select_option("#pubBudget",budget)
                    assert p.locator("#pubAllocation strong").all_text_contents()==expected
                    assert p.is_hidden("#pubAdaptive")
                    fits()
                p.select_option("#pubBudget","4")
                p.select_option("#pubMetric","1")
                assert p.locator("#pubAllocation strong").all_text_contents()[2]=="68.75"
                p.select_option("#pubMetric","0")
                p.get_by_text("Could the first two lists guide the rest?",exact=True).click()
                assert "22.30" in p.inner_text("#pubLearned")
                fits()
                assert p.locator("#pubBars strong").all_text_contents()==["9.65%","63.90%","66.88%"]
                assert "139 of 320" in p.inner_text("#pubCost")
                assert p.locator("#pubPick strong").all_text_contents()==["6.43","13.41","18.10","7.22","13.58","18.19"]
                assert "107 comparisons" in p.inner_text("#pubGain")
                p.select_option("#pubLimit","1")
                assert "up to 4 places" in p.inner_text("#pubSlots")
                assert "307" in p.inner_text("#pubGain")
                p.select_option("#pubLimit","5");fits()
                p.get_by_text("What if we mix the lists?",exact=True).click()
                assert "68.06%" in p.inner_text("#pubMix")
                p.check("#pubComplete")
                assert "294 of 320" in p.inner_text("#pubCount")
                assert p.locator("#pubAllocation strong").all_text_contents()[2]=="22.18"
                assert p.locator("#pubPick strong").all_text_contents()[2::3]==["18.13","18.29"]
                assert "67.61%" in p.inner_text("#pubMix")
                p.select_option("#pubModel","gemini_2_5_flash")
                p.select_option("#pubTopic","16")
                assert "0 of 1" in p.inner_text("#pubCount")
                assert p.is_hidden("#pubAnalysis") and not p.inner_text("#pubBars")
                p.uncheck("#pubComplete")
                assert "1 of 1" in p.inner_text("#pubCount")
                p.select_option("#pubTopic","")
                p.select_option("#pubModel","gemini_2_5_pro")
                assert "lower" in p.inner_text("#pubTake")
                click("pubTry")
                fill("ideaTask","Reduce discarded loaves.")
                fill("ideaFacts","Six of twenty usually remain.")
                fill("ideaBans","Buy ads\nBake less")
                click("ideaMeasure")
                p.locator("#evMetrics .evName").fill("Loaves wasted")
                p.locator("#evMetrics .evTarget").fill("2")
                click("evAdd")
                p.locator("#evMetrics .evName").last.fill("Extra hours")
                p.locator("#evMetrics .evTarget").last.fill("0.10")
                p.locator("#evMetrics .evRuleRow select").last.select_option("<=")
                p.check("#evUsual")
                fill("evUsualName","Daily preorder sheet")
                fill("evUsualSource","Original_sample_private")
                p.locator(".evBaseValue").first.fill("1.75")
                p.locator(".evBaseValue").last.fill("0.08")
                p.locator(".evDirection").first.select_option("lower")
                p.locator(".evMinimum").first.fill("0.50")
                fill("evModel","Offline example")
                p.select_option("#evCount","1")
                p.get_by_text("More ways to compare",exact=True).click()
                if full:
                    p.check("#evFull");p.check("#evFeedback");p.check("#evUse")
                else:assert p.is_hidden("#evUseWrap")
                fits();click("evLock")
                n=4 if full else 2
                seen=set()
                for _ in range(n):
                    click("evCopy")
                    q=p.input_value("#evPrompt")
                    assert p.evaluate("window.lastCopy")==q and "Loaves wasted < 2" in q
                    assert "lower is better" in q and "Original_sample_private" not in q and "1.75" not in q
                    if full:assert q.startswith("Common instructions")
                    vs="0 < p < 0.10" in q
                    ban="Buy ads" in q
                    arm="both" if vs and ban else "vs" if vs else "ban" if ban else "normal"
                    assert arm not in seen
                    seen.add(arm)
                    if len(seen)==1:
                        fill("evIdeas","line one\nline two");click("evChatNext")
                        assert p.is_visible("#evError")
                    fill("evIdeas",arm+" synthetic <img src=x>")
                    click("evChatNext")
                assert {"normal","both"}<=seen
                for i in range(n):
                    arm=p.inner_text("#evProposal").split()[0]
                    assert p.locator("#evProposal img").count()==0
                    fill("evFamily",{"normal":"ads","ban":"orders","vs":"reservations","both":"orders"}[arm])
                    assert p.input_value("#evExcluded")==""
                    p.select_option("#evExcluded","yes" if arm=="normal" else "no")
                    fill("evSource","Evidence_log_private")
                    p.locator(".evMeasure").first.fill("2" if arm=="normal" else "1")
                    p.locator(".evMeasure").last.fill("0.10")
                    assert ("FAIL" if arm=="normal" else "PASS") in p.inner_text("#evCheckInfo")
                    fits();click("evNext")
                p.locator("#evGroups").wait_for();fits()
                assert "Standard · 0 of 1" in p.inner_text("#evGroups")
                assert "Both changes · 1 of 1" in p.inner_text("#evGroups")
                assert "Methods with an observed gain this round" in p.inner_text("#evUsualResults")
                assert "orders" in p.inner_text("#evUsualResults")
                assert "1.75 → 1" in p.text_content("#evUsualResults")
                assert "outcomes decided" in p.inner_text("#evStatus")
                assert p.locator("#evKept summary").count()==(2 if full else 1)
                p.locator("#evPicks>summary").click();fits()
                assert "One round" in p.inner_text("#evPickResult")
                click("evCopyKept")
                assert "both synthetic" in p.evaluate("window.lastCopy")
                assert "normal synthetic" not in p.evaluate("window.lastCopy")
                click("evRepeat")
                for i in range(n):
                    q=p.input_value("#evPrompt")
                    assert "Evidence_log_private" not in q
                    assert ("Previous observed failures" in q)==full
                    assert ("normal synthetic" in q)==(full and "Buy ads" not in q and "0 < p" not in q)
                    if not i:fill("evIdeas","Untested")
                    click("evChatNext")
                click("evNext")
                p.locator("#evResult").wait_for();fits()
                assert "Incomplete" in p.inner_text("#evStatus")
                assert "No eligible alternative" in p.inner_text("#evUsualResults")
                p.locator("#evMix>summary").click()
                assert "cannot be mixed" in p.inner_text("#evMixNote") if full else "missing observations" in p.inner_text("#evMixNote")
                assert not p.locator("#evMixRows strong").count()
                assert "Round 2 · 0 newly picked" in p.inner_text("#evPickResult")
                assert p.locator("#evPast option").count()==2
                p.select_option("#evPast","0")
                assert "Round 2" not in p.inner_text("#evPickResult")
                assert "orders" in p.inner_text("#evGroups")
                with p.expect_download() as export: click("evSave")
                path=Path(tmp)/"study.json"
                export.value.save_as(path)
                saved=json.loads(path.read_text(encoding="utf8"))
                assert len(saved["rounds"])==2 and saved["rules"]["full"]==full
                click("sBack");click("sBack")
                p.set_input_files("#evFile",path);p.locator("#evResult").wait_for()
                assert p.input_value("#evPast")=="1"
                assert "Original_sample_private" in p.inner_text("#evUsualResults")
                p.select_option("#evPast","0")
                assert "orders" in p.inner_text("#evUsualResults")
                click("sBack");click("sBack")
                saved["rounds"][0]["entries"][0]["values"][0]="0"
                path.write_text(json.dumps(saved))
                p.set_input_files("#evFile",path);p.locator("#sError").wait_for()
                assert "reopen" in p.inner_text("#sError")
                click("sPromptGuide");fits()
                original=p.input_value("#methodText")
                assert original==(ROOT/"independent-search.md").read_text(encoding="utf8").strip()
                for version in ("daily","redirect"):
                    p.select_option("#methodVersion", version)
                    assert p.input_value("#methodText")==(ROOT/("discovery-"+version+".md")).read_text(encoding="utf8").strip()
                    with p.expect_download() as captured:
                        click("methodSave")
                    expected_name={"daily":"Daily-discovery.txt","redirect":"One-real-problem.txt"}[version]
                    assert captured.value.suggested_filename==expected_name
                    assert captured.value.path().read_text(encoding="utf8").strip()==p.input_value("#methodText")
                    fits()
                p.select_option("#methodVersion","checked")
                checked=p.input_value("#methodText")
                assert checked==(ROOT/"search-with-checks.md").read_text(encoding="utf8").strip()
                fill("methodText",checked+"\nOne added limit.")
                p.select_option("#methodVersion","original")
                assert p.input_value("#methodText")==original
                p.select_option("#methodVersion","checked")
                assert p.input_value("#methodText").endswith("One added limit.")
                p.once("dialog",lambda d:d.accept());click("methodReset")
                assert p.input_value("#methodText")==checked
                p.get_by_text("When is another answer worth asking for?",exact=True).click()
                click("methodCopyAgain")
                assert "unknown" in p.evaluate("window.lastCopy")
                p.select_option("#methodVersion","original")
                fits()
                if full: saved_prompt=p.input_value("#candidateBody")
                extra="Consider advance reservations but do not assume they eliminate waste."
                edited=original+"\n\n"+extra
                fill("methodText",edited)
                click("methodCopy")
                assert p.evaluate("window.lastCopy")==edited
                with p.expect_download() as export:click("methodSave")
                path=Path(tmp)/"my-prompt.txt"
                export.value.save_as(path)
                assert path.read_text(encoding="utf8").strip()==edited
                click("methodTry")
                assert p.is_hidden("#ideaBuild") and p.is_visible("#methodSelected")
                click("ideaMeasure")
                assert p.input_value("#evMode")=="method" and p.input_value("#evTreatment")==edited
                assert not p.is_checked("#evUsual")
                if full:
                    p.select_option("#evMode","saved")
                    assert p.input_value("#evTreatment")==saved_prompt
                    p.select_option("#evMode","method")
                else:
                    assert p.locator('#evMode option[value="saved"]').is_disabled()
                p.locator("#evMetrics .evName").fill("Loaves wasted")
                p.locator("#evMetrics .evTarget").fill("2")
                p.select_option("#evCount","1")
                fill("evModel","Manual fixture")
                click("evLock")
                requests={}
                for i in range(2):
                    p.locator("#evPrompt").wait_for()
                    q=p.input_value("#evPrompt")
                    is_custom=extra in q
                    requests[is_custom]=q
                    fill("evIdeas","1. Take advance orders. p=0.03" if is_custom else "Buy ads")
                    click("evChatNext")
                assert requests[True]==edited+"\n"+requests[False]
                for i in range(2):
                    p.locator("#evProposal").wait_for()
                    visible=p.inner_text("#evProposal")
                    assert "p=0.03" not in visible
                    assert p.input_value("#evExcluded")==""
                    ads=visible=="Buy ads"
                    fill("evFamily","Advertising" if ads else "Reservation")
                    p.select_option("#evExcluded","yes" if ads else "no")
                    fill("evSource","Trial A" if ads else "Trial B")
                    p.locator(".evMeasure").fill("1")
                    click("evNext")
                p.locator("#evResult").wait_for();fits()
                assert "Your prompt compared with standard" in p.inner_text("#evDelta")
                assert "1 gained, 0 lost" in p.inner_text("#evDelta")
                assert p.locator("#evKept summary").all_text_contents()==["reservation"]
                assert "reservation" in p.locator("#evPickResult summary").all_text_contents()
                click("evCopyKept")
                copied=p.evaluate("window.lastCopy")
                assert "Take advance orders" in copied and "Trial B" in copied
                assert "Buy ads" not in copied and "p=0.03" not in copied
                if full:assert p.input_value("#candidateBody")==saved_prompt
                print("Reusable prompt edit, download, one-arm comparison and evidence shortlist passed.")
                p.once("dialog",lambda d:d.accept())
                click("evNew")
                p.select_option("#evMode","recall")
                assert p.is_hidden("#evMore") and p.input_value("#evRecallText")==edited
                fill("evRecallText","Same conditions in both chats.")
                p.locator("#evMetrics .evName").fill("Loaves wasted")
                p.locator("#evMetrics .evTarget").fill("2")
                p.select_option("#evCount","1")
                fill("evModel","Handwritten replies only")
                click("evLock")
                for trial in range(2):
                    prompts=[]
                    for _ in range(2):
                        p.locator("#evPrompt").wait_for()
                        q=p.input_value("#evPrompt")
                        prompts.append(q)
                        assert "Same conditions" in q and "0 < p < 0.10" in q and "Buy ads" in q
                        assert "private log" not in q and "Take orders" not in q
                        fill("evIdeas","Freeze leftovers" if '["reservation"]' in q else "Take orders")
                        click("evChatNext")
                    assert (prompts[0]==prompts[1])==(trial==0)
                    for _ in range(2):
                        p.locator("#evProposal").wait_for()
                        fill("evFamily","Freezing" if "Freeze" in p.inner_text("#evProposal") else "Reservation")
                        p.select_option("#evExcluded","no")
                        fill("evSource","private log")
                        p.locator(".evMeasure").fill("1")
                        click("evNext")
                    p.locator("#evResult").wait_for();fits()
                    if not trial:
                        assert "same prompt" in p.inner_text("#evDelta")
                        click("evRepeat")
                assert "Repeat request · 0" in p.inner_text("#evDelta")
                assert "Remember methods · 1" in p.inner_text("#evDelta")
                with p.expect_download() as export: click("evSave")
                path=Path(tmp)/"recall.json"
                export.value.save_as(path)
                click("sBack");click("sBack")
                p.set_input_files("#evFile",path);p.locator("#evResult").wait_for()
                assert "Remember methods · 1" in p.inner_text("#evDelta")
                print("Remembering tested methods, different second-round prompts, review and restore passed.")
                log=p.evaluate("""async()=>{
                  const core=window.EvidenceStudy;
                  let s=await core.start({task:"Sell all loaves.",facts:"Twenty loaves",bans:["ads"],
                    metrics:[{name:"Waste",op:"<",target:"2"}],model:"handwritten",instructions:"",
                    full:false,feedback:false,count:1});
                  for(let n=0;n<4;n++){
                    const e=core.entriesFor(s,{normal:["orders"],both:["freezing"]});
                    s=await core.advance(s,e.map(x=>({...x,excluded:false,family:x.idea,source:"demo",values:["1"]})))
                  }
                  return core.serialize(s)
                }""")
                visit=Path(tmp)/"mix.json";visit.write_text(log,encoding="utf8")
                click("sBack");click("sBack")
                p.set_input_files("#evFile",visit);p.locator("#evResult").wait_for()
                if not p.is_visible("#evMixNote"):p.locator("#evMix>summary").click()
                assert p.locator("#evMixRows strong").count()==5
                assert "2.00 different" in p.inner_text("#evMixRows")
                p.select_option("#evPast","1")
                assert p.locator("#evMixRows strong").count()==3
                fits()
                assert not errors and not submissions,(errors,submissions)
                p.close()
                print(width,"px queue, "+str(n)+" comparisons, repeats, missing evidence, saved logs, tamper check passed.")
            b.close()
    finally:
        server.shutdown()
        server.server_close()
if __name__=="__main__":main()

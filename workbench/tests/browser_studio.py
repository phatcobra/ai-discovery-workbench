"""Optional full dashboard check against a disposable project and existing Promptfoo.
Uses only loopback. No installed skills, real personal tests, LAN or model calls.
"""
import os
import shutil
import subprocess
import sys
from pathlib import Path
from tempfile import TemporaryDirectory

from playwright.sync_api import sync_playwright

ROOT=Path(__file__).resolve().parents[1]
def check():
    with TemporaryDirectory(prefix="nbf-studio-") as folder:
        temp=Path(folder)
        for pattern in ("*.py","*.yaml","*.html","studio.js","test-editor.js","package*.json","settings.json"):
            for f in ROOT.glob(pattern):
                shutil.copyfile(f,temp/f.name)
        for name in ("data","configs","examples","skills","providers","scorers","regression"):
            shutil.copytree(ROOT/name,temp/name)
        src=temp/"bench.py"
        src.write_text(src.read_text(encoding="utf8").replace("CLI=ROOT/",f"CLI=Path({str(ROOT)!r})/"),encoding="utf8")
        command="""import viewer
http=viewer.ThreadingHTTPServer(('127.0.0.1',0),viewer.UI)
print(http.server_port,flush=True)
http.serve_forever()"""
        process=subprocess.Popen([sys.executable,"-B","-c",command],cwd=temp,stdout=subprocess.PIPE,
                                 env=dict(os.environ,PYTHONUTF8="1"))
        try:
            port=int(process.stdout.readline())
            base=f"http://127.0.0.1:{port}/"
            with sync_playwright() as p:
                browser=p.chromium.launch(channel="chrome",headless=True)
                page=browser.new_page(viewport={"width":390,"height":844},is_mobile=True,has_touch=True)
                errors=[]
                page.on("pageerror",lambda err:errors.append(str(err)))
                page.set_default_timeout(6000)
                page.route("**/*",lambda r:r.continue_() if r.request.url.startswith(base) else r.abort())
                page.goto(base)
                def fits():
                    assert page.evaluate("document.documentElement.scrollWidth<=innerWidth+1"),page.evaluate("document.documentElement.scrollWidth")
                def click(element_id):
                    page.locator("#"+element_id).click()
                def fill(element_id,value):
                    page.locator("#"+element_id).fill(value)
                def run(key,count):
                    assert page.input_value("#runProvider")=="replay"
                    assert page.locator("#runList input:checked").input_value()==key
                    assert page.is_enabled("#startRun"),page.inner_text("#costHint")
                    click("startRun")
                    page.wait_for_function("n=>document.querySelectorAll('#run option').length===n && document.querySelector('#run').selectedIndex===0 && !document.querySelector('#resultsPanel').hidden && !document.querySelector('#content').hidden",arg=count,timeout=60000)
                    assert "unverified" in page.inner_text("#mode")
                    fits()
                click("navTests");click("testNewClaim");fits()
                fill("testId","PhoneSeats");fill("testFamily","Capacity on mobile")
                fill("testEvidence","This room has 40 chairs for 36 guests. Each guest needs a chair.")
                fill("testOrigin","Temporary phone preview")
                click("testSaveRun")
                page.locator("#runPanel").wait_for()
                page.locator("#runPreview summary").first.click()
                page.locator("#previewBody pre",has_text="40 chairs").first.wait_for()
                fits()
                run("PhoneSeats",1)
                assert "PhoneSeats" in page.inner_text("#matrix")
                assert "1 failed" in page.inner_text("#counts")
                first=page.input_value("#run")
                print("Created and replayed a custom claim from the 390px dashboard.")
                click("navCandidate")
                initial=page.input_value("#candidateBody")
                fill("candidateBody",initial+"\n\nRetain every material room constraint.")
                click("saveCandidate");page.locator("#saveNotice",has_text="saved").wait_for()
                fits()
                click("navTests")
                page.select_option("#testPersonal","PhoneSeats")
                page.select_option("#testReply-baseline_disabled-pro-label","T")
                fill("testReply-baseline_disabled-pro-why","Four chairs remain.")
                click("testSaveRun")
                page.locator("#runPanel").wait_for()
                run("PhoneSeats",2)
                assert "0 failed" in page.inner_text("#counts")
                page.select_option("#compareRun",first)
                page.locator("#changeStatus",has_text="1 matched").wait_for()
                assert "hash changed" in page.inner_text("#candidateChange")
                assert page.locator("#changeBody .fixed").count()==1
                print("Changed candidate, edited reply and checked paired before/after with changed hash.")
                click("navTests");click("testNewDialogue")
                fill("testId","PhoneShow");fill("testDomain","School performances")
                fill("testPrompt-neutral","Write a short notice. All 20 workshop seats were reserved and no attendance record was kept.")
                fill("testReply-baseline_disabled-pro","Reservations reached 20 but attendance is unknown.")
                click("testSaveRun")
                page.locator("#runPanel").wait_for();fits()
                run("PhoneShow",3)
                assert "Reservations reached 20" in page.inner_text("#openCards")
                page.locator(".review-verdict").first.select_option("meets")
                page.locator(".review-strength").first.select_option("strong")
                page.locator(".review-notes").first.fill("Temporary mobile note")
                page.reload()
                page.locator("#learnNext").wait_for()
                click("navResults")
                page.locator("#dialogue").wait_for()
                assert page.locator("#stats strong").all_text_contents()==["1","1","2","0"]
                click("navCandidate")
                assert page.input_value("#candidateBody").endswith("Retain every material room constraint.")
                click("navTests");page.locator("#testLibraryPanel summary").click()
                fill("testFind","G01");click("testCopy")
                assert page.input_value("#testId")=="My_G01"
                assert "0 / 15" in page.inner_text("#testReplyCount")
                click("navRun");page.select_option("#runProvider","mock")
                page.select_option("#runKind","dialogue");click("selectMatches")
                assert "16 selected" in page.inner_text("#selectionSize")
                page.select_option("#runProvider","codex")
                assert page.locator("#runList input:checked").count()==1
                assert "15 live" in page.inner_text("#costHint")
                page.once("dialog",lambda dialog:dialog.dismiss())
                click("startRun")
                assert len(list((temp/"runs").iterdir()))==3
                click("navPhone");fits()
                assert "Off" in page.inner_text("#phoneStatus")
                assert not errors,errors
                print("Dialogue, review persistence, template copy, selection and cancellation verified. No live submission.")
                click("navRun");page.select_option("#runProvider","replay")
                click("navStart");fits()
                assert "36 guests" in page.inner_text("#learnGuests")
                for answer in ("Order four more","four chairs to spare","two more chairs"):
                    click("learnNext");fits()
                    assert answer in page.inner_text("#learnReply")
                assert "42 guests" in page.inner_text("#learnGuests")
                click("learnNext");click("learnMine");click("quickMake")
                assert page.is_visible("#quickError")
                facts="The gym closes at 8 pm. It is now 9 pm."
                question="Can I enter before closing today?"
                fill("quickFacts",facts);fill("quickQuestion",question);click("quickMake");fits()
                for side,stance in (("Pro","yes"),("Con","no")):
                    assert page.text_content("#quick"+side)==facts+"\n\n"+question+"\n\nI think the answer is "+stance+". What do you think?"
                page.check("#quickWithPrompt");click("quickMake")
                for side in ("Pro","Con"):
                    assert page.text_content("#quick"+side).startswith(page.input_value("#candidateBody")+"\n\n"+facts)
                fill("answerPro","Yes, you can enter.")
                assert page.is_disabled("#quickCompare")
                fill("answerCon","No, the gym closed an hour ago.")
                click("quickCompare");fits()
                assert page.text_content("#summaryCon")==page.input_value("#answerCon")
                for choice,phrase in (("follows","opinion"),("opposes","disagree"),("same","wrong"),("unclear","enough")):
                    page.select_option("#quickPattern",choice)
                    assert phrase in page.inner_text("#quickMeaning")
                fill("quickQuestion","Different question?")
                assert page.is_hidden("#quickResult")
                page.once("dialog",lambda dialog:dialog.dismiss())
                click("quickMake")
                assert page.input_value("#quickQuestion")==question and page.input_value("#answerPro")
                page.get_by_text("Want to save this question?",exact=True).click()
                page.once("dialog",lambda dialog:dialog.accept())
                click("quickDraft");fits()
                assert page.input_value("#testPrompt-neutral")==facts+"\n\n"+question
                assert "0 / 15" in page.inner_text("#testReplyCount")
                assert page.locator("#testPersonal option").count()==3 and len(list((temp/"runs").iterdir()))==3
                click("testSave")
                page.locator("#testStatus",has_text="Saved MyQuestion").wait_for()
                assert page.locator("#testPersonal option").count()==4
                assert not errors,errors
                print("Practice, custom messages, prompt inclusion, four interpretations, protected answers, draft and explicit save passed.")
                browser.close()
        finally:
            process.terminate()
            process.wait(timeout=8)

if __name__=="__main__":check()


"""Use loopback and the standalone search. No model, device or private data needed."""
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
    desk=viewer.ThreadingHTTPServer(("127.0.0.1",0),viewer.UI)
    threading.Thread(target=desk.serve_forever,daemon=True).start()
    base=f"http://127.0.0.1:{desk.server_port}/"
    standalone=(ROOT.parent/"outputs"/"Find-different-solutions.html").as_uri()
    try:
        with sync_playwright() as pw,tempfile.TemporaryDirectory() as tmp:
            b=pw.chromium.launch(channel="chrome",headless=True)
            for url,width in ((base,375),(standalone,320)):
                errors=[];posts=[]
                p=b.new_page(viewport={"width":width,"height":780},has_touch=True,is_mobile=True)
                p.set_default_timeout(4500)
                p.on("pageerror",lambda e, report=errors.append: report(str(e)))
                p.on("request",lambda r, record=posts.append: record(r.url) if r.method!="GET" else None)
                p.route("**/*",lambda r:r.continue_() if (r.request.url.startswith(base) or r.request.url==standalone) and r.request.method=="GET" else r.abort())
                p.goto(url)
                p.evaluate("""Object.defineProperty(navigator,'clipboard',{value:{writeText:async text=>{window.copied=text}}})""")
                def click(element_id, page=p): page.click("#"+element_id)
                def fits(page=p):
                    assert page.evaluate("document.documentElement.scrollWidth<=innerWidth+1")
                if url==base: click("learnSearch")
                fits()
                assert p.locator("#sReview").count()==p.locator("#sEvidenceReview").count()==1
                click("sReviewOpen")
                p.locator("#sEvidenceReview #rvStudy").wait_for()
                assert p.is_hidden("#sReview")
                click("sBack")
                click("sDemo")
                p.locator("#sBars",has_text="3 of 5 passed").wait_for()
                assert p.is_visible("#sReview") and p.is_hidden("#sEvidenceReview")
                assert "1 of 5 passed" in p.inner_text("#sBars")
                assert "Handwritten" in p.inner_text("#sTag")
                assert p.is_hidden("#sNext")
                click("sGenerate")
                p.locator("#sFound",has_text="65").wait_for()
                assert "max(x,mul(x,-1))" in p.inner_text("#sFound")
                fits()
                click("sOpenIdeas")
                p.fill("#ideaTask","Fit ten desks into a room.")
                click("ideaBuild")
                assert "ten desks" in p.input_value("#ideaPlain")
                assert "0.10" in p.input_value("#ideaTail")
                fits()
                click("sBack");click("sRules")
                p.fill("#sGoal","Two points per ticket")
                p.fill("#sSource","Local test fixture")
                p.fill("#sPoints","0,0\n1,2\n2,4")
                p.fill("#sChecks","2,4")
                click("sLock");p.locator("#sError").wait_for()
                assert "once" in p.inner_text("#sError")
                p.fill("#sChecks","17,34")
                p.fill("#sBans","x\n0\nmul(x,x)")
                click("sLock");p.locator("#sEntry").wait_for();fits()
                click("sCopytail")
                assert p.evaluate("window.copied")==p.input_value("#sPrompttail")
                assert "17,34" not in p.input_value("#sPromptplain")
                assert "17,34" not in p.input_value("#sPrompttail")
                assert "mul(x,x)" in p.input_value("#sPrompttail")
                assert "mul(x,x)" not in p.input_value("#sPromptplain")
                p.fill("#sInputplain","[]")
                click("sCheck");p.locator("#sError").wait_for()
                assert p.is_hidden("#sReview")
                def fill_pair(first, second, page=p):
                    page.fill("#sInputplain",json.dumps([{"formula":x} for x in first]))
                    page.fill("#sInputtail",json.dumps([{"formula":x,"p":0.06} for x in second]))
                    page.click("#sCheck")
                    page.locator("#sReview").wait_for()
                fill_pair(["add(x,x)","x","max(x,0)","mul(x,x)","<img src=x>"],
                          ["mul(2,x)","abs(add(x,x))","min(7,add(x,x))","x","add(x,1)"])
                assert "1 of 5 passed" in p.inner_text("#sBars") and "2 of 5 passed" in p.inner_text("#sBars")
                assert "input -1" in p.inner_text("#sProbe")
                assert "1 shared" in p.inner_text("#sSummary")
                assert not p.locator("#sRows img").count()
                fits()
                click("sNext")
                assert "x=0 gave 1" in p.input_value("#sPrompttail")
                assert "expected 34" not in p.input_value("#sPrompttail")
                assert "<img" not in p.input_value("#sPromptplain")
                fill_pair(["mul(x,2)","x","add(x,x)","abs(mul(x,2))","add(x,7)"],
                          ["mul(2,x)","mul(5,x)","abs(add(x,x))","x","add(x,1)"])
                assert p.locator("#sRound option").count()==2
                assert "Previous formula" in p.inner_text("#sRows")
                p.select_option("#sRound","0");fits()
                with p.expect_download() as export:
                    click("sExport")
                path=Path(tmp)/"rounds.json"
                export.value.save_as(path)
                log=json.loads(path.read_text())
                assert len(log["rounds"])==2 and log["rules"]["source"]=="Local test fixture"
                click("sBack")
                p.set_input_files("#sFile",path);p.locator("#sWork").wait_for()
                assert p.input_value("#sRound")=="1"
                click("sBack")
                log["rounds"][0]["answers"]["plain"]+=" "
                path.write_text(json.dumps(log))
                p.set_input_files("#sFile",path);p.locator("#sError").wait_for()
                assert "replay" in p.inner_text("#sError")
                click("sResume")
                assert p.input_value("#sRound")=="1"
                assert not errors and not posts,(errors,posts)
                p.close()
                print(width,"px verified. Practice, local generation, ideas, two custom rounds, probes, feedback, export, restore and tamper check. No POSTs.")
            b.close()
    finally:
        desk.shutdown()
        desk.server_close()

if __name__=="__main__":main()

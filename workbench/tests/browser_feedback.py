"""Phone-size checks. Allow local read requests only. No model calls."""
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
    home=f"http://127.0.0.1:{server.server_port}/"
    standalone=(ROOT.parent/"outputs"/"Qwen-verifier-results.html").as_uri()
    result=json.loads((ROOT/"feedback-results.json").read_bytes())
    try:
        with sync_playwright() as pw,tempfile.TemporaryDirectory() as scratch:
            browser=pw.chromium.launch(channel="chrome",headless=True)
            for url,width in ((home+"#loop",390),(standalone,320)):
                p=browser.new_page(viewport={"width": width,"height": 830},has_touch=True,is_mobile=True)
                errors=[];forbidden=[]
                def limit(route, *, forbidden=forbidden):
                    if route.request.method=="GET" and (route.request.url==standalone or route.request.url.startswith(home)):
                        return route.continue_()
                    forbidden.append(route.request.method)
                    route.abort()
                p.route("**/*",limit)
                p.on("pageerror",lambda e, report=errors.append: report(str(e)))
                p.set_default_timeout(6500)
                p.goto(url)
                p.locator("#sFeedbackRun").wait_for()
                assert p.locator("#flScores b").all_text_contents()==["4 / 36","3 / 36"]
                assert p.locator("#flCompare strong").all_text_contents()==["12 / 15","11 / 15","14 / 15","13 / 15","15 / 15"]
                p.click("#flFailed")
                assert "4 of 4 inputs repeated exactly" in p.inner_text("#flProposals")
                assert "short 8 wraps" in p.input_value("#flPrompt")
                p.click("#flSaved")
                assert "All changes covered" in p.inner_text("#flChoices")
                assert p.is_hidden("#flPromptBox")
                for i,task in enumerate(result["tasks"]):
                    p.select_option("#flTask",str(i))
                    for k,h in task["arms"].items():
                        p.select_option("#flArm",k)
                        for n,r in enumerate(h):
                            p.select_option("#flRound",str(n+1))
                            assert p.locator("#flChoices details").count()==len(r["kept"]["items"])
                            assert p.locator("#flChecks details").count()==len(r["rows"])
                            if k!="solo":
                                assert p.input_value("#flPrompt")==r["prompt"]
                                assert p.input_value("#flReply")==r["reply"]["text"]
                            assert p.evaluate("document.documentElement.scrollWidth<=innerWidth+1")
                p.select_option("#flTask","1")
                p.select_option("#flArm","feedback")
                p.locator("#sFeedbackRun summary",has_text="Inspect every check").click()
                p.select_option("#flFilter","failed")
                assert p.locator("#flChecks details").count()==sum(x["status"]=="failed" for x in result["tasks"][1]["arms"]["feedback"][-1]["rows"])
                p.click("#flVerify")
                p.locator("#flStatus",has_text="Reproduced all 698").wait_for()
                with p.expect_download() as export:p.click("#flExport")
                path=Path(scratch)/"results.json"
                export.value.save_as(path)
                assert json.loads(path.read_bytes())==result
                p.click("#sBack");p.click("#sFeedbackOpen")
                p.locator("#sFeedbackRun").wait_for()
                assert not forbidden and not errors,(forbidden,errors)
                print(width,"px, 27 round views, matching scores, repeat, solution, filters, local replay, export and navigation passed")
                p.close()
            browser.close()
    finally:
        server.shutdown()
        server.server_close()


if __name__=="__main__":main()

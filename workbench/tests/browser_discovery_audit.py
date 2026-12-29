"""Manually authored open problem at phone widths. All network except local GETs denied."""
import json
import sys
import tempfile
import threading
from pathlib import Path

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
import viewer


def main():
    server = viewer.ThreadingHTTPServer(("127.0.0.1", 0), viewer.UI)
    threading.Thread(target=server.serve_forever, daemon=True).start()
    base = f"http://127.0.0.1:{server.server_port}/"
    out = ROOT.parent / "outputs"
    portable = (out / "Find-different-solutions.html").as_uri()
    try:
        with sync_playwright() as pw, tempfile.TemporaryDirectory() as temp:
            browser = pw.chromium.launch(channel="chrome", headless=True)
            for url, width in ((base+"#search", 390), (portable, 320)):
                p = browser.new_page(viewport={"width":width, "height":844}, is_mobile=True, has_touch=True)
                p.set_default_timeout(4500)
                errors, writes = [], []
                p.on("pageerror", lambda e, report=errors.append: report(str(e)))
                p.on("request", lambda r, record=writes.append: record(r.url) if r.method != "GET" else None)
                p.route("**/*", lambda r: r.continue_() if (r.request.url.startswith(base) or r.request.url == portable)
                        and r.request.method == "GET" else r.abort())
                p.goto(url)
                p.click("#sIdeas")
                p.fill("#ideaTask", "Get returned books back onto shelves.")
                p.fill("#ideaFacts", "Two people are on duty.")
                p.fill("#ideaBans", "Add workers")
                p.click("#ideaMeasure")
                p.fill("#evMetrics .evName", "Minutes per cart")
                p.fill("#evMetrics .evTarget", "5")
                p.fill("#evModel", "Written example")
                p.select_option("#evCount", "1")
                p.click("#evLock")
                for idea in ("Sort books by aisle.", "1. Sort books by aisle. p=.03"):
                    p.fill("#evIdeas", idea)
                    p.click("#evChatNext")
                assert p.inner_text("#evProposal") == "Sort books by aisle."
                p.fill("#evFamily", "Aisle sorting")
                p.select_option("#evExcluded","no")
                p.fill("#evSource","Cart 41")
                p.fill(".evMeasure","4")
                p.click("#evShareReading")
                p.locator("#evAudit").wait_for()
                audit = p.inner_text("#evAudit")
                assert "2 proposals" in audit and "1 distinct text" in audit and "1 cited test" in audit, audit
                assert "Proposed by multiple groups" in audit
                assert "0 gained, 0 lost" in p.inner_text("#evDelta")
                assert p.evaluate("document.documentElement.scrollWidth<=innerWidth+1")
                if width==390 and "--preview" in sys.argv:
                    p.locator("#evStatus").evaluate("e=>{e.scrollIntoView({block:'start'});scrollBy(0,-80)}")
                    p.wait_for_timeout(300)
                    p.screenshot(path=out/"Shared-method.png")
                with p.expect_download() as d:
                    p.click("#evSave")
                file = Path(temp)/"round.json"
                d.value.save_as(file)
                data = json.loads(file.read_text(encoding="utf-8"))
                assert data["rules"]["trialIds"]
                entries = data["rounds"][0]["entries"]
                assert len(entries)==2 and all(e["source"]=="Cart 41" and e["values"]==["4"] for e in entries)
                assert len({e["idea"] for e in entries})==2
                p.set_input_files("#evFile", ROOT/"tests"/"prior-duplicate.json")
                p.get_by_text("Conflicting readings for",exact=False).first.wait_for()
                p.get_by_text("Compare rounds",exact=True).click()
                assert "0 rounds compared" in p.inner_text("#evHistory"), p.text_content("#evHistory")
                assert "0 distinct reviewed" in p.inner_text("#evKeptSummary")
                assert p.evaluate("document.documentElement.scrollWidth<=innerWidth+1")
                p.set_input_files("#evFile", file)
                p.get_by_text("Proposed by multiple groups",exact=False).first.wait_for()
                assert audit==p.inner_text("#evAudit")
                assert not errors and not writes,(errors,writes)
                print(width,"px · handwritten pair, shared reading, old conflict, export and import passed")
                p.close()
            browser.close()
    finally:
        server.shutdown()
        server.server_close()


if __name__=="__main__":
    main()

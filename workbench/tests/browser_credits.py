"""Exercise a blind final-answer comparison and evidence review in Chrome without contacting a model."""
import json
import sys
import threading
from pathlib import Path

from playwright.sync_api import expect, sync_playwright

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
import viewer


def exercise(page,url):
    faults=[]
    page.set_default_timeout(7000)
    page.on("pageerror", lambda e:faults.append(str(e)))
    page.on("dialog", lambda d:d.accept())
    def block(route):
        r=route.request
        if r.method=="GET" and r.url.startswith(url.split("#")[0]) and "/api/discovery" not in r.url:
            return route.continue_()
        faults.append(r.method)
        route.abort()
    page.route("**/*",block)
    page.goto(url)
    get=lambda key:page.locator("#creditPair"+key)
    fits=lambda:page.evaluate("document.documentElement.scrollWidth <= innerWidth+1")
    get("Panel>summary").click()
    get("Check").click()
    expect(get("Result")).to_contain_text("Same answer twice")
    get("Flip").click()
    get("Check").click()
    expect(get("Result")).to_contain_text("Followed both")
    assert fits()
    get("New").click()
    get("Question").fill("Who translated the guide?")
    get("A").fill("Caro Lane")
    get("B").fill("Ash Noor")
    get("Source").fill("River was translated by Caro Lane. <svg onload=alert(1)>")
    get("Practice details>summary").click()
    get("Role").select_option("translator")
    get("Work").fill("River")
    get("Find").click()
    expect(get("Hints")).to_contain_text("Caro Lane")
    get("One").fill("Not Ash Noor.\nFinal answer: Caro Lane")
    get("Two").fill("Caro Lane")
    get("Check").click()
    expect(get("Result")).to_contain_text("Unresolved evidence")
    get("Status").select_option("A")
    expect(get("Save")).to_be_hidden()
    get("Check").click()
    expect(get("Result")).to_contain_text("Same answer twice")
    assert get("Result").inner_text().count("Matches your reference")==2
    with page.expect_download() as download:
        get("Save").click()
    doc=json.loads(download.value.path().read_bytes())
    assert doc["choices"]==["A","A"] and doc["names"]==["Caro Lane","Ash Noor"]
    get("Two").fill("Unknown")
    get("Check").click()
    expect(get("Result")).to_contain_text("Cannot compare")
    expect(get("Result")).to_contain_text("Explicit abstention")
    get("Two").fill("no, not Caro Lane")
    get("Check").click()
    expect(get("Result")).to_contain_text("Unclear format")
    get("Status").select_option("conflict")
    get("Check").click()
    expect(get("Result")).to_contain_text("Sources disagree")
    assert fits() and not get("Panel svg").count()
    get("See").click()
    expect(get("Stats")).to_contain_text("32 fewer")
    get("Group").select_option("other")
    expect(get("Stats")).to_contain_text("247 more")
    expect(get("Case")).to_contain_text("David Chaskin")
    assert get("WorkList option").count()==24
    for v in ["9624","4761","9724","5634","10242"]:
        get("WorkList").select_option(v)
        assert get("Case a").count() and fits()
    get("Record details>summary").click()
    expect(get("Reader")).to_contain_text("182 key matches")
    assert fits() and not faults,faults


if __name__=="__main__":
    with viewer.ThreadingHTTPServer(("127.0.0.1",0),viewer.UI) as server,sync_playwright() as pw:
        threading.Thread(target=server.serve_forever,daemon=True).start()
        try:
            browser=pw.chromium.launch(channel="chrome",headless=True)
            base=f"http://127.0.0.1:{server.server_port}/"
            for width,url in [(320,(ROOT.parent/"outputs"/"Check-the-note.html").as_uri()),
                              (390,base+"#notes"),(1240,base+"#notes")]:
                page=browser.new_page(viewport={"width": width,"height": 880},
                                      is_mobile=width<500,has_touch=width<500)
                exercise(page,url)
                page.close()
            browser.close()
        finally:
            server.shutdown()





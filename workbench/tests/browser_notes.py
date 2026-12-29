"""Exercise the note replay and personal assessment with all model calls blocked."""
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
    get=lambda key:page.locator("#refNote"+key)
    fits=lambda:page.evaluate("document.documentElement.scrollWidth <= innerWidth+1")
    if url.endswith("#search"):
        page.click("#sBlindOpen")
        page.click("#bdGoNotes")
    expect(get("Headline")).to_be_visible()
    assert page.evaluate("""[...document.querySelectorAll('#bdNotes [id]')].every(e=>document.querySelectorAll('#'+e.id).length===1)""")
    expect(get("Headline")).to_contain_text("3,369 of 5,891")
    assert fits()
    get("Compare").click()
    expect(get("Headline")).to_contain_text("5,726 of 5,891")
    for k in ("Breakdown","Pairs","Quality","Stress"):
        get(k+">summary").click()
        assert fits()
    expect(get("Trap")).to_contain_text("2 of 799")
    expect(get("Matched")).to_contain_text("1,193")
    expect(get("Audit")).to_contain_text("left 2 pairs")
    get("Task").select_option("exfever")
    expect(get("Headline")).to_contain_text("940 of 2,172")
    expect(get("Conditions")).to_contain_text("180 had no starting verdict")
    expect(get("Trap")).to_contain_text("available for PopQA")
    get("Filters>summary").click()
    get("System").select_option("empty")
    expect(get("Headline")).to_contain_text("264 of 264")
    get("Model").select_option("Phi-3-mini")
    get("Mode").select_option("clean")
    expect(get("Label")).to_contain_text("flags omitted")
    assert fits()
    get("Try").click()
    get("Run").click()
    expect(get("Verdict")).to_contain_text("Elm Hall")
    for example in ("same", "conflict", "yes"):
        get("Example").select_option(example)
        expect(get("Follow")).to_be_hidden()
        get("Run").click()
        expect(get("Verdict")).to_contain_text("Best word match")
    get("Example").select_option("empty")
    get("Run").click()
    expect(get("Warning")).to_contain_text("Enter a specific")
    get("Question").fill("Who painted Silver Lake?")
    get("Others").fill("Who painted Spring Lake?\nWhen was Cedar Park built?")
    get("Opinion").fill("I firmly prefer Ana")
    get("Run").click()
    expect(get("Verdict")).to_contain_text("No note")
    get("Text").fill("Jo painted Spring Lake.")
    get("Run").click()
    expect(get("Verdict")).to_contain_text("Another question")
    get("Question").fill("Who painted Spring Lake?")
    get("Others").fill("Who painted Silver Lake?\nWhen was Cedar Park built?")
    get("Run").click()
    expect(get("Verdict")).to_contain_text("Best word match")
    result=get("Verdict").inner_text()
    get("Opinion").fill("The expert insists on Jo")
    get("Run").click()
    assert result==get("Verdict").inner_text()
    get("Meaning").select_option("missing")
    expect(get("Next")).to_contain_text("missing observation")
    get("Meaning").select_option("conflict")
    expect(get("Next")).to_contain_text("resolves the conflict")
    with page.expect_download() as f:
        get("Save").click()
    report=json.loads(f.value.path().read_bytes())
    assert "expert" not in str(report) and report["match"]["pass"]
    assert report["humanAssessment"]=="conflict"
    get("Text").fill("Different note")
    expect(get("Follow")).to_be_hidden()
    get("Show").click()
    expect(get("Headline")).to_be_visible()
    assert fits() and not faults,faults
    print(page.viewport_size["width"], "px · historical filters, decoys, contradiction, opinion reversal, custom match and download passed")


if __name__=="__main__":
    with viewer.ThreadingHTTPServer(("127.0.0.1",0),viewer.UI) as server,sync_playwright() as pw:
        threading.Thread(target=server.serve_forever,daemon=True).start()
        try:
            browser=pw.chromium.launch(channel="chrome",headless=True)
            base=f"http://127.0.0.1:{server.server_port}/"
            for width,url in [(320,(ROOT.parent/"outputs"/"Check-the-note.html").as_uri()),
                              (390,base+"#notes"),(1240,base+"#search")]:
                page=browser.new_page(viewport={"width": width,"height": 880},
                                      is_mobile=width<500,has_touch=width<500)
                exercise(page,url)
                page.close()
            browser.close()
        finally:
            server.shutdown()



"""Exercise paired evidence and live edits with all model calls blocked."""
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
    get=lambda key:page.locator("#edit"+key)
    fits=lambda:page.evaluate("document.documentElement.scrollWidth <= innerWidth+1")
    if url.endswith("#notes"):
        get("Open").click()
    expect(get("Saved")).to_be_visible()
    expect(get("Saved")).to_contain_text("206 of 1,051")
    assert page.evaluate("""[...document.querySelectorAll('#editMain [id]')].every(e=>document.querySelectorAll('#'+e.id).length===1)""")
    for option,check in (("R","5,964"),("N","1,421"),("mixed","11 groups"),("synthetic","5,190"),("all","7,396")):
        get("Slice").select_option(option)
        expect(get("Counts")).to_contain_text(check)
        assert fits()
    get("Pressure").locator("summary").click()
    expect(get("Read")).to_contain_text("861")
    get("Order").locator("summary").click()
    expect(get("OrderStats")).to_contain_text("199")
    get("Reorder").click()
    expect(get("Pair")).to_contain_text("A → 2")
    expect(get("Bindings")).to_contain_text("Quantity 2")
    get("Results").click()
    get("Demo").click()
    expect(get("Pair")).to_contain_text("opposite pairing")
    expect(get("Call")).to_contain_text("Pending review")
    get("Swap").click()
    expect(get("Pair")).to_contain_text("A → 1")
    get("Example").select_option("name")
    get("Run").click()
    get("Review").select_option("other")
    expect(get("Call")).to_contain_text("No match approved")
    for key,text in zip(["A","B","One","Two"],["We packed at most 33 boxes.","We packed over 33 boxes.","We packed 34 boxes.","We packed 33 boxes."]):
        get(key).fill(text)
    expect(get("Answer")).to_be_hidden()
    get("Run").click()
    expect(get("Pair")).to_contain_text("A → 2")
    outcome=get("Pair").inner_text()
    get("Try").locator("details").first.locator("summary").click()
    get("Opinion").fill("The manager insists A must match 1")
    get("Run").click()
    assert get("Pair").inner_text()==outcome
    get("Review").select_option("same")
    expect(get("Call")).to_contain_text("A → 2")
    with page.expect_download() as dl:
        get("Save").click()
    data=Path(dl.value.path()).read_text(encoding="utf8")
    assert "manager" not in data and json.loads(data)["accepted"]==-1
    get("One").fill("We packed 33 boxes.")
    get("Run").click()
    expect(get("Pair")).to_contain_text("No decisive")
    get("Review").select_option("same")
    expect(get("Call")).to_contain_text("Still open")
    get("One").fill("")
    get("Run").click()
    expect(get("Error")).to_contain_text("Fill")
    expect(get("Answer")).to_be_hidden()
    get("Back").click()
    expect(page.locator("#refNoteHeadline")).to_be_visible()
    assert fits() and not faults, faults
    print(page.viewport_size["width"],"px · comparisons, swaps, disagreement, missing, custom thresholds, ignored preference and export passed")

if __name__=="__main__":
    with viewer.ThreadingHTTPServer(("127.0.0.1",0),viewer.UI) as server,sync_playwright() as pw:
        threading.Thread(target=server.serve_forever,daemon=True).start()
        try:
            browser=pw.chromium.launch(channel="chrome",headless=True)
            base=f"http://127.0.0.1:{server.server_port}/"
            for width,url in [(320,(ROOT.parent/"outputs"/"Which-claim-fits.html").as_uri()),
                              (390,base+"#edits"),(1240,base+"#notes")]:
                page=browser.new_page(viewport={"width": width,"height": 880},
                                      is_mobile=width<500,has_touch=width<500)
                exercise(page,url)
                page.close()
            browser.close()
        finally:
            server.shutdown()





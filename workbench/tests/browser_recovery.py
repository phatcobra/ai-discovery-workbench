"""Exercise a deliberate wait and an actual fault recovery in Chrome without contacting a model."""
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
    get=lambda key:page.locator("#recoverTick"+key)
    fits=lambda:page.evaluate("document.documentElement.scrollWidth <= innerWidth+1")
    if url.endswith("#facts"):
        page.locator("#poOpen").click()
    get("Panel").locator(":scope > summary").click()
    get("Guess").select_option(index=1)
    get("Try").click()
    expect(get("Finding")).to_contain_text("5 more cases")
    expect(get("Trade")).to_contain_text("D2 from 5 to 13")
    expect(get("Trade")).to_contain_text("A1 from 5 to 4")
    assert fits()
    get("Play").locator(":scope > summary").click()
    get("Test").click()
    expect(get("Path")).to_contain_text("At time 9")
    expect(get("Path").locator(".poTrack span")).to_have_count(40)
    assert fits()
    get("Method").select_option("early")
    get("Test").click()
    expect(get("Path")).to_contain_text("misses the deadline")
    def export():
        with page.expect_download() as event:
            get("Save").click()
        return event.value.path().read_bytes()
    first=export()
    assert b"Always start early" not in first and b"guess" not in first.lower()
    doc=json.loads(first)
    assert doc["recoveries"]["best"][13]["at"]==9 and doc["recoveries"]["best"][13]["extra"]==13
    get("Guess").select_option(index=2)
    get("Run").click()
    assert export()==first
    get("Short").click()
    expect(get("Finding")).to_contain_text("Starting early")
    expect(get("Bars")).to_contain_text("71")
    get("Ft").click()
    expect(get("Bars")).to_contain_text("98")
    get("Edit").click()
    get("End").fill("54")
    expect(get("Result")).to_be_hidden()
    get("Run").click()
    expect(get("Error")).to_contain_text("No plan fits")
    get("Jobs").fill("0:1 1:1\n0:1")
    get("End").fill("4")
    get("Run").click()
    expect(get("Finding")).to_contain_text("finish by 4")
    custom=json.loads(export())
    assert custom["jobs"]==[[[0,1],[1,1]],[[0,1]]]
    get("Review").locator("summary").click()
    expect(get("Study")).to_contain_text("3,000")
    expect(get("Study")).to_contain_text("2913")
    get("ExtraDemo").click(timeout=20000)
    expect(get("Finding")).to_contain_text("1 more case overall",timeout=20000)
    expect(get("Trade")).to_contain_text("A3 from 0 to 4")
    get("Edit").click()
    get("Import").click()
    expect(get("Result")).to_be_hidden()
    expect(get("End")).to_have_value("55")
    get("Jobs").fill("0:2 bad")
    get("Run").click()
    expect(get("Error")).to_contain_text("job line 1")
    assert fits() and not faults,faults
    print(page.viewport_size["width"],"px · wait, loss, interactive repair, changed costs, blinded exports and custom schedule passed")

if __name__=="__main__":
    with viewer.ThreadingHTTPServer(("127.0.0.1",0),viewer.UI) as server,sync_playwright() as pw:
        threading.Thread(target=server.serve_forever,daemon=True).start()
        try:
            browser=pw.chromium.launch(channel="chrome",headless=True)
            base=f"http://127.0.0.1:{server.server_port}/"
            for width,url in [(320,(ROOT.parent/"outputs"/"Find-a-hidden-option.html").as_uri()),
                              (390,base+"#options"),(1240,base+"#facts")]:
                page=browser.new_page(viewport={"width": width,"height": 880},
                                      is_mobile=width<500,has_touch=width<500)
                exercise(page,url)
                page.close()
            browser.close()
        finally:
            server.shutdown()





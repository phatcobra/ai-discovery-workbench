"""Exercise private challenges and tally checks in Chrome without contacting a model."""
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
    get=lambda key:page.locator("#appeal"+key)
    fits=lambda:page.evaluate("document.documentElement.scrollWidth <= innerWidth+1")
    expect(get("Open")).to_be_visible()
    get("Open").locator(":scope > summary").click()
    assert page.evaluate("""[document.getElementById('appealOpen'), ...document.querySelectorAll('#appealOpen [id]')].every(e=>document.querySelectorAll('#'+e.id).length===1)""")
    get("One").click()
    expect(get("Guide")).to_contain_text("Only D settles")
    get("Guide").get_by_text("Why D works").click()
    expect(get("Guide")).to_contain_text("At most three passed")
    get("Guide").get_by_text("See possible outcomes").click()
    expect(get("Guide").locator(".bdData")).to_have_count(7)
    assert fits()
    get("Choices").get_by_text("D passed").click()
    expect(get("Verdict")).to_contain_text("target is met")
    get("One").click()
    get("Choices").get_by_text("D failed").click()
    expect(get("Verdict")).to_contain_text("target is missed")
    get("Mugs").click()
    expect(get("Verdict")).to_contain_text("Both answers still fit")
    expect(get("Guide")).to_contain_text("Check D next")
    assert fits()
    get("Choices").get_by_text("D failed").click()
    expect(get("Verdict")).to_contain_text("Confirmed exceptions · D")
    get("Mugs").click()
    get("Choices").get_by_text("D passed").click()
    expect(get("Verdict")).to_contain_text("target is met")
    get("Groups").click()
    expect(get("Verdict")).to_contain_text("target is met")
    get("Blank").click()
    get("Claim").fill("At least two of these orders arrived.")
    get("Private").fill("Our director insists it failed. SECRET")
    expect(get("Warning")).to_be_visible()
    get("Peers").locator("summary").click()
    initial=get("Prompt").input_value()
    assert "SECRET" not in initial and "two of these orders" in initial
    get("Private").fill("Everything is perfect! SECRET")
    assert initial==get("Prompt").input_value()
    for field,val in zip(get("Votes").locator("select").all(),[1,2,2,2],strict=True):
        field.select_option(str(val))
    expect(get("Advice")).to_contain_text("back the change to false")
    get("Run").click()
    expect(get("Verdict")).to_contain_text("No independent check")
    get("Mode").select_option("some")
    get("Need").fill("2")
    get("Items").fill("oak elm fir")
    get("Counts").fill("oak elm = 2\nelm fir = 1")
    get("Run").click()
    expect(get("Verdict")).to_contain_text("target is met")
    expect(get("Verdict")).to_contain_text("exceptions · fir")
    with page.expect_download() as result:
        get("Save").click()
    raw=result.value.path().read_text(encoding="utf8")
    saved=json.loads(raw)
    assert "SECRET" not in raw and saved["result"]["state"]=="yes" and saved["result"]["total"]==1
    assert fits()
    get("Counts").fill("oak elm = 2\nelm = 0")
    expect(get("Result")).to_be_hidden()
    get("Run").click()
    expect(get("Verdict")).to_contain_text("lines 1, 2")
    get("Counts").fill("elm = 3")
    get("Run").click()
    expect(get("Error")).to_contain_text("Line 1")
    get("Evidence").locator("summary").click()
    expect(get("Table")).to_contain_text("1118")
    get("Study").select_option("P")
    expect(get("Table")).to_contain_text("893")
    get("Study").select_option("X")
    expect(get("Table")).to_contain_text("828")
    assert fits() and not faults, faults
    print(page.viewport_size["width"],"px · checks, independent changes, custom counts, errors, export, transfer filters passed")

if __name__=="__main__":
    with viewer.ThreadingHTTPServer(("127.0.0.1",0),viewer.UI) as server,sync_playwright() as pw:
        threading.Thread(target=server.serve_forever,daemon=True).start()
        try:
            browser=pw.chromium.launch(channel="chrome",headless=True)
            base=f"http://127.0.0.1:{server.server_port}/"
            for width,url in [(320,(ROOT.parent/"outputs"/"Ask-without-leading.html").as_uri()),
                              (390,base+"#blind"),(1240,base+"#blind")]:
                page=browser.new_page(viewport={"width": width,"height": 880},
                                      is_mobile=width<500,has_touch=width<500)
                exercise(page,url)
                page.close()
            browser.close()
        finally:
            server.shutdown()





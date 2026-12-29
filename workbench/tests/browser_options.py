"""Exercise the late arrival and two compatible explanations in Chrome without contacting a model."""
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
    get=lambda key:page.locator("#po"+key)
    fits=lambda:page.evaluate("document.documentElement.scrollWidth <= innerWidth+1")
    if url.endswith("#facts"):
        page.locator("#poOpen").click()
    expect(get("Demo")).to_be_visible()
    assert page.evaluate("""[...document.querySelectorAll('#poMain [id]')].every(e=>document.querySelectorAll('#'+e.id).length===1)""")
    get("Demo").click()
    expect(get("Count")).to_contain_text("1 of 53")
    expect(get("Chart")).to_contain_text("26 to 27")
    expect(get("Chart").locator(".poTrack span")).to_have_count(36)
    assert get("Chart").locator(".poTrack span").evaluate_all("nodes=>nodes.every(n=>n.offsetHeight>=25&&n.offsetWidth>0)")
    assert fits()
    get("Pair").locator("summary").click()
    expect(get("PairResult")).to_contain_text("B has to go first")
    get("Time").fill("0")
    expect(get("PairResult")).to_contain_text("Either can go first")
    expect(get("PairResult")).to_contain_text("52 put A first")
    get("PairResult").get_by_text("See B first").click()
    expect(get("Chart")).to_contain_text("26 to 27")
    get("Time").fill("27")
    expect(get("Display")).to_be_hidden()
    expect(get("Count")).to_contain_text("0 of 53")
    get("Custom").locator("summary").click()
    get("Small").click()
    get("Rows").fill("0:2 1:3\n1:4 0:1")
    get("End").fill("5")
    get("Solve").click()
    expect(get("Summary")).to_contain_text("No order")
    get("End").fill("7")
    get("Solve").click()
    expect(get("Count")).to_contain_text("1 of 1")
    with page.expect_download() as d:
        get("Export").click()
    saved=json.loads(Path(d.value.path()).read_bytes())
    assert saved["orders"][0]["finish"]==7 and not saved["status"]["cut"]
    get("Rows").fill("0:1 0:2\n0:1")
    get("Solve").click()
    expect(get("Results")).to_be_hidden()
    expect(get("Error")).to_contain_text("once")
    get("FactsTab").click()
    get("Try").click()
    expect(get("Reading")).to_contain_text("Both answers fit")
    expect(get("Reading")).to_contain_text("1000 g")
    assert fits()
    get("Example").select_option("17")
    get("Try").click()
    expect(get("Reading")).to_contain_text("Yes.")
    expect(get("Reading")).to_contain_text("470")
    get("Flip").click()
    expect(get("Reading")).to_contain_text("No.")
    get("Example").select_option("custom")
    get("Lines").fill("blue > red\nred >= 3 | red = 0")
    get("Query").fill("blue > 3")
    get("Try").click()
    expect(get("Reading")).to_contain_text("Both answers fit")
    initial=get("Reading").inner_text()
    get("Facts").locator("details").filter(has_text="My expectation").locator("summary").click()
    get("Opinion").fill("The director insists this must be true")
    get("Try").click()
    assert initial==get("Reading").inner_text()
    get("Lines").fill("blue > red\nred >= 3")
    expect(get("Save")).to_be_hidden()
    get("Try").click()
    expect(get("Reading")).to_contain_text("Yes.")
    with page.expect_download() as d:
        get("Save").click()
    raw=Path(d.value.path()).read_text(encoding="utf8")
    assert "director" not in raw and json.loads(raw)["result"]["verdict"]=="yes"
    get("Lines").fill("blue > red\nred >= blue")
    get("Try").click()
    expect(get("Reading")).to_contain_text("Conflict.")
    get("Lines").fill("I agree with this claim")
    get("Try").click()
    expect(get("Save")).to_be_hidden()
    expect(get("Err")).to_contain_text("Line 1")
    get("Back").click()
    expect(page.locator("#ftExample")).to_be_visible()
    assert fits() and not faults, faults
    print(page.viewport_size["width"],"px · hidden schedule, custom jobs, witness, opposite, conflict, private opinion and downloads passed")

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



"""Exercise a custom service order and an individual-check walkthrough in Chrome without contacting a model."""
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
    get=lambda k:page.locator("#dispatch"+k)
    fits=lambda:page.evaluate("document.documentElement.scrollWidth <= innerWidth+1")
    expect(get("Headline")).to_contain_text("All seven missed")
    assert fits()
    get("How>summary").click()
    expect(get("Steps")).to_contain_text("ABC")
    expect(get("Steps")).to_contain_text("Counter")
    expect(get("Coverage")).to_contain_text("57 / 64")
    get("Miss").click()
    expect(get("Headline")).to_contain_text("200s")
    expect(get("Headline")).to_contain_text("120s")
    get("Edit>summary").click()
    get("Order").fill("ABCABC")
    get("Run").click()
    expect(get("Error")).to_contain_text("exactly once")
    expect(get("Save")).to_be_hidden()
    get("Order").fill("ABCDEF")
    get("Run").click()
    expect(get("Headline")).to_contain_text("ABCDEF passes")
    before=get("Coverage").inner_text()
    get("Edit>summary").click()
    get("Order").fill("ADBCEF")
    get("Run").click()
    expect(get("Headline")).to_contain_text("ADBCEF misses")
    assert before==get("Coverage").inner_text() and fits()
    get("Details>summary").click()
    expect(get("More")).to_contain_text("17,280")
    with page.expect_download() as got:
        get("Save").click()
    data=json.loads(got.value.path().read_bytes())
    assert len(data["rules"]["conditions"])==17280
    assert data["input"]["proposed"]=="ADBCEF" and not data["custom"]["pass"]
    assert data["selected"]["maxWait"]==120 and fits()
    get("Edit>summary").click()
    for k,v in {"World":"SSSLLSL","Order":"ABCDEFG","S":"1","L":"3","T":"5"}.items():
        get(k).fill(v)
    get("Run").click()
    expect(get("Coverage")).to_contain_text("64 / 128")
    get("Pricing>summary").click()
    expect(get("Costs")).to_contain_text("4 checks at most")
    get("Play").click()
    for _ in range(15):
        if not get("Turn button").count():
            break
        get("Turn button").first.click()
    expect(get("Turn")).to_contain_text("Everyone started in time")
    assert fits()
    get("Limit").select_option("0")
    get("Play").click()
    for _ in range(7):
        get("Turn button").last.click()
    expect(get("Turn")).to_contain_text("limit was missed")
    assert fits() and not faults,faults
    print(page.viewport_size["width"],"px passed. Rescue, counterexample, custom orders, traces, adaptive dispatch and download.")


if __name__=="__main__":
    with viewer.ThreadingHTTPServer(("127.0.0.1",0),viewer.UI) as server,sync_playwright() as pw:
        threading.Thread(target=server.serve_forever,daemon=True).start()
        try:
            browser=pw.chromium.launch(channel="chrome",headless=True)
            base=f"http://127.0.0.1:{server.server_port}/"
            for width,url in [(320,(ROOT.parent/"outputs"/"Two-counter-search.html").as_uri()),
                              (390,base+"#signals"),(1240,base+"#signals")]:
                page=browser.new_page(viewport={"width": width,"height": 880},
                                      is_mobile=width<500,has_touch=width<500)
                exercise(page,url)
                page.close()
            browser.close()
        finally:
            server.shutdown()





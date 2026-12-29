"""Exercise complete proposal review and verified two-step orders offline."""
import json
import sys
import threading
from pathlib import Path

from playwright.sync_api import expect, sync_playwright

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
import viewer


def exercise(page, url):
    faults = []
    page.set_default_timeout(15000)
    page.on("pageerror",lambda e:faults.append(str(e)))
    page.on("dialog",lambda d:d.accept())
    def guard(route):
        if route.request.method == "GET" and route.request.url.startswith(url.split("#")[0]) and "/api/discovery" not in route.request.url:
            return route.continue_()
        faults.append(route.request.method)
        route.abort()
    page.route("**/*",guard)
    page.goto(url)
    loc, click = page.locator, page.click
    if url.endswith("#solve"):
        click("#psPool")
    demo=loc("#psPoolDemo")
    expect(demo).to_contain_text("missed 19",timeout=15000)
    expect(demo.locator(".clWin")).to_contain_text("Roll first color → Add second color")
    def fits():
        assert page.evaluate("document.documentElement.scrollWidth<=innerWidth+1")
    fits()
    demo.get_by_text("Check each action and order",exact=True).click()
    expect(demo.locator(".clLine")).to_have_count(31)
    expect(demo.locator(".clLine").first).to_contain_text("outside first cards")
    demo.get_by_text("All 16 problems · 219 situations",exact=True).click()
    expect(demo).to_contain_text("63 / 219")
    demo.get_by_text("Try my own quantities",exact=True).click()
    page.fill("#apGoal","No hints here")
    page.fill("#apUnit","minutes")
    page.fill("#apLimit","4")
    def edit(row,values):
        inputs=row.locator("input:not([type=checkbox])")
        expect(inputs).to_have_count(len(values))
        for i,v in enumerate(values):
            inputs.nth(i).fill(str(v))
    edit(loc("#apStocks > div").first,["Packed",0,2,2])
    edit(loc("#apActions details").first,["Pack one",2,0,1])
    click("#apBlind")
    click("#clSetup button")
    expect(loc("#clSetup .clWin")).to_contain_text("Pack one → Pack one")
    expect(loc("#clSetup .clWin")).to_contain_text("4 of 4 minutes")
    fits()
    click("#psHome")
    click("#psGrow")
    page.fill("#psGoal","Prepare a label")
    page.fill("#psBaseline","Print labels")
    page.fill("#psSeeds","Wipe surface\nApply label")
    page.fill(".psName","Label adheres?")
    click("#psVary summary")
    page.fill("#psContexts","Label curls")
    click("#psBegin")
    whole=loc("#psWhole")
    expect(whole).to_contain_text("95 different plans")
    whole.locator("summary").click()
    whole.locator("input").fill("Wipe surface Then → Apply label")
    expect(whole.locator(".clItem")).to_have_count(1)
    expect(whole.locator(".clItem")).to_contain_text("Needs evidence")
    fits()
    with page.expect_download() as dl:
        whole.get_by_text("Download the full round",exact=True).click()
    raw=json.loads(dl.value.path().read_bytes())
    assert len(raw["entries"])==97
    whole.get_by_text("Add to review",exact=True).click()
    card=loc(".psCard").filter(has=page.get_by_text("Wipe surface\nThen → Apply label",exact=True))
    expect(card).to_have_count(1)
    card.locator("summary").filter(has_text="Record").first.click()
    card.locator(".psReading").select_option("yes")
    card.locator(".psSource").fill("Scripted label test")
    card.locator(".psRecord").click()
    expect(card).to_have_attribute("data-check","pass")
    with page.expect_download() as dl:
        click("#psSave")
    data=dl.value.path().read_bytes()
    assert [e["type"] for e in json.loads(data)["events"]]==["round","trial","observe"]
    click("#psHome")
    page.set_input_files("#psRead",{"name": "case.json","mimeType": "application/json","buffer": data})
    expect(card).to_be_visible()
    expect(card).to_have_attribute("data-check","pass")
    click("#psHome")
    click("#psWords")
    page.fill("#psGoal","Prepare a reminder")
    page.fill("#psSeeds","Call\nbefore\nnoon\nat\nnine")
    page.fill(".psName","2")
    click("#psAddCheck")
    loc(".psType").last.select_option("contains")
    loc(".psName").last.fill("Call before")
    click("#psBegin")
    expect(loc(".psCard[data-check=pass]")).to_contain_text("Call before")
    expect(whole).to_contain_text("205 distinct options")
    whole.locator("summary").click()
    expect(whole.locator(".clItem")).to_have_count(1)
    fits()
    assert not faults,faults
    print(page.viewport_size["width"],"px · custom quantities, wider trial, evidence, save, reopen and automatic phrase checks passed")


if __name__=="__main__":
    with viewer.ThreadingHTTPServer(("127.0.0.1",0),viewer.UI) as server,sync_playwright() as pw:
        threading.Thread(target=server.serve_forever,daemon=True).start()
        try:
            browser=pw.chromium.launch(channel="chrome",headless=True)
            base=f"http://127.0.0.1:{server.server_port}/"
            for width,url in [(320,(ROOT.parent/"outputs"/"Check-every-order.html").as_uri()),
                              (390,base+"#pool"),(1240,base+"#solve")]:
                page=browser.new_page(viewport={"width": width,"height": 880},
                                      is_mobile=width<500,has_touch=width<500)
                exercise(page,url)
                page.close()
            browser.close()
        finally:
            server.shutdown()

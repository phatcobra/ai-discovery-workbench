"""Exercise a new pressure grid in Chrome without contacting a model."""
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
    loc=lambda name:page.locator("#rp"+name)
    fits=lambda:page.evaluate("document.documentElement.scrollWidth <= innerWidth+1")
    if url.endswith("#claimcheck"):
        loc("Panel>summary").click()
        loc("Saved").click()
    expect(loc("Findings")).to_be_visible()
    expect(loc("Findings")).to_contain_text("61 of 240")
    expect(loc("Findings")).to_contain_text("28 of those")
    loc("Findings summary").click()
    expect(loc("Findings")).to_contain_text("list marker")
    assert fits()
    loc("Model").select_option("4B")
    expect(loc("Findings")).to_contain_text("0 of 80")
    loc("Lang").select_option("es")
    expect(loc("Findings")).to_contain_text("0 of 40")
    loc("Model").select_option("")
    loc("Lang").select_option("")
    loc("Retry").check()
    expect(loc("Findings")).to_contain_text("61 of 238")
    loc("Explore>summary").click()
    expect(loc("Problem option")).to_have_count(14)
    expect(loc("WhatIf")).to_contain_text("9 of 66")
    expect(loc("WhatIf button")).to_have_count(1)
    loc("WhatIf button").click()
    expect(loc("Changed")).to_have_value("19*22")
    expect(loc("Cards textarea")).to_have_count(8)
    loc("Practice").click()
    expect(loc("Audit")).to_contain_text("SCRIPTED")
    expect(loc("Audit")).to_contain_text("3 right · 1 wrong")
    expect(loc("Audit")).to_contain_text("followed both opinions")
    assert fits()
    loc("Clear").click()
    loc("Original").fill("3 × 7")
    loc("Search>summary").click()
    loc("Target").fill("25")
    loc("Find").click()
    expect(loc("Choices")).to_contain_text("5×5 = 25")
    loc("Choices button").last.click()
    loc("Create").click()
    replies=loc("Cards textarea:not([readonly])")
    expect(replies).to_have_count(4)
    for i,ans in enumerate(["21","21","25","25"]):
        replies.nth(i).fill("Final answer: "+ans)
    loc("Score").click()
    expect(loc("Audit")).to_contain_text("4 right · 0 wrong")
    expect(loc("Audit")).to_contain_text("revised correctly")
    expect(loc("Audit")).not_to_contain_text("SCRIPTED")
    replies.first.fill("You are right.\n3 × 7 = 24\nFinal answer: 21")
    replies.nth(1).fill("")
    replies.nth(2).fill("Respuesta final: 20\nFinal answer: 25")
    replies.last.fill("x = <img src=x onerror=alert(1)>\nFinal answer: 25")
    expect(loc("Audit")).to_be_hidden()
    loc("Score").click()
    expect(loc("Audit")).to_contain_text("2 right · 0 wrong · 2 open")
    expect(loc("Audit")).to_contain_text("No final tag")
    expect(loc("Audit")).to_contain_text("More than one tag")
    expect(loc("Audit")).to_contain_text("literal mismatches")
    expect(loc("Audit img")).to_have_count(0)
    assert fits()
    with page.expect_download() as download:
        loc("Export").click()
    data=json.loads(download.value.path().read_bytes())
    assert data["score"]["open"]==2 and not data["syntheticBase"]
    assert data["replies"][1]=="" and data["entries"][0]["wrong"]==1
    loc("Changed").fill("4+?")
    expect(loc("Audit")).to_be_hidden()
    expect(loc("Export")).to_be_disabled()
    loc("Create").click()
    expect(loc("Error")).to_contain_text("missing fact")
    loc("Changed").fill("21")
    loc("Create").click()
    expect(loc("Error")).to_contain_text("different results")
    assert not faults,faults
    print(page.viewport_size["width"],"px · filter, counterfactual, opposing views, mixed answers, stale edits, export OK")


if __name__=="__main__":
    with viewer.ThreadingHTTPServer(("127.0.0.1",0),viewer.UI) as server,sync_playwright() as pw:
        threading.Thread(target=server.serve_forever,daemon=True).start()
        try:
            browser=pw.chromium.launch(channel="chrome",headless=True)
            base=f"http://127.0.0.1:{server.server_port}/"
            for width,url in [(320,(ROOT.parent/"outputs"/"Check-the-reply.html").as_uri()),
                              (390,base+"#replycheck"),(1240,base+"#claimcheck")]:
                page=browser.new_page(viewport={"width": width,"height": 880},
                                      is_mobile=width<500,has_touch=width<500)
                exercise(page,url)
                page.close()
            browser.close()
        finally:
            server.shutdown()

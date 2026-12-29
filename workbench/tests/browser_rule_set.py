"""Check the numeric disagreement and simulation workflow offline."""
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
        click("#psDisagree")
    def fits():
        assert page.evaluate("document.documentElement.scrollWidth<=innerWidth+1")
    report=loc("#rcReport")
    expect(report).to_contain_text("3 of 243")
    expect(report).to_contain_text("0 → 7 → 7 → 7 → 0")
    fits()
    report.get_by_text("Check each day and see what failed",exact=True).click()
    expect(report).to_contain_text("26 · 22 · 18 · 14 · 31")
    report.get_by_text("Inspect any of the 243 plans",exact=True).click()
    report.locator("select").select_option("0")
    expect(report.locator("details").last).to_contain_text("fails day")
    fits()
    page.select_option("#rcTiming","known")
    expect(report).to_contain_text("153 of 243")
    page.select_option("#rcExample","15")
    expect(report).to_contain_text("4 each day failed")
    expect(report).to_contain_text("7 each day worked")
    page.select_option("#rcExample","13")
    expect(report).to_contain_text("4 each day worked")
    expect(report).to_contain_text("0 each day failed")
    page.fill("#rcValue0","")
    expect(report).to_contain_text("whole numbers")
    expect(report).not_to_contain_text("each day worked")
    for i,v in enumerate([14,0,14]):
        page.fill("#rcValue"+str(i),str(v))
    expect(report).to_contain_text("No schedule works")
    demo=loc("#psRuleLab")
    demo.get_by_text("Compare every starting situation",exact=True).click()
    demo.get_by_text("Count all situations",exact=True).click()
    expect(demo).to_contain_text("644 additional")
    demo.get_by_text("How often did the new rule help?",exact=True).click()
    expect(demo).to_contain_text("lost 25")
    demo.get_by_text("Does naming a favorite change the answer?",exact=True).click()
    expect(demo).to_contain_text("138,240 software checks")
    fits()
    demo.get_by_text("Try my own observations",exact=True).click()
    click("#brTie")
    conflict=loc("#brConflict")
    expect(conflict).to_contain_text("Unsettled")
    conflict.get_by_text("Why Small room?",exact=True).click()
    expect(conflict).to_contain_text("Guests ≤ 5")
    fits()
    page.fill("#brTry0","8")
    expect(conflict).to_be_hidden()
    click("#brApply")
    expect(conflict).to_contain_text("All point to Hall")
    click("#brDispute")
    expect(loc("#brTry0")).to_have_value("5")
    expect(conflict).to_contain_text("Unsettled")
    click("#brBlank")
    page.fill("#brGoal","I favor my method, should I choose it?")
    page.fill("#brAction0","My method")
    page.fill("#brAction1","Control")
    page.fill("#brSignal0","Orders")
    click("#brAddSignal")
    page.fill("#brSignal1","Helpers")
    for i,v in enumerate(["4","12"]):
        page.fill("#brName"+str(i),"Day "+str(i))
        for j in [0,1]:
            page.fill(f"#brValue{i}x{j}",v)
            page.select_option(f"#brHit{i}x{j}","yes" if i==j else "no")
    click("#brRun")
    page.fill("#brTry0","4")
    page.fill("#brTry1","12")
    click("#brApply")
    expect(conflict).to_contain_text("Different rules fit")
    expect(conflict).to_contain_text("My method or Control")
    page.select_option("#brTestMode","difference")
    expect(conflict).to_contain_text("comparable units")
    page.select_option("#brTestMode","rank")
    expect(conflict).to_contain_text("Rank counts")
    fits()
    click("#brRecord")
    expect(loc("#brHit2x0")).to_have_value("?")
    expect(loc("#brHit2x1")).to_have_value("?")
    page.fill("#brName2","New trial")
    page.select_option("#brHit2x0","no")
    page.select_option("#brHit2x1","yes")
    click("#brRun")
    page.fill("#brTry0","4")
    page.fill("#brTry1","12")
    click("#brApply")
    expect(conflict).to_contain_text("All point to Control")
    page.fill("#brTry0","13")
    click("#brApply")
    expect(conflict).to_contain_text("Outside your recorded range")
    fits()
    assert not faults,faults
    print(page.viewport_size["width"],"px · simulation, trace, full count, disputed rules, custom evidence and retest passed")


if __name__=="__main__":
    with viewer.ThreadingHTTPServer(("127.0.0.1",0),viewer.UI) as server,sync_playwright() as pw:
        threading.Thread(target=server.serve_forever,daemon=True).start()
        try:
            browser=pw.chromium.launch(channel="chrome",headless=True)
            base=f"http://127.0.0.1:{server.server_port}/"
            for width,url in [(320,(ROOT.parent/"outputs"/"When-rules-disagree.html").as_uri()),
                              (390,base+"#rulecheck"),(1240,base+"#solve")]:
                page=browser.new_page(viewport={"width": width,"height": 880},
                                      is_mobile=width<500,has_touch=width<500)
                exercise(page,url)
                page.close()
            browser.close()
        finally:
            server.shutdown()

"""Exercise both branch forms and the next shuffle offline. No AI calls."""
import sys
import threading
from pathlib import Path

from playwright.sync_api import expect, sync_playwright

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
import viewer


def exercise(p, url):
    errors = []
    p.set_default_timeout(12000)
    p.on("pageerror", lambda e: errors.append(str(e)))
    p.on("dialog", lambda dialog: dialog.accept())

    def local(route):
        r = route.request
        if r.method == "GET" and r.url.startswith(url) and ("/api/" not in r.url or
                r.url in (url+"api/state", url+"api/status")):
            return route.continue_()
        errors.append(r.method)
        route.abort()

    p.route("**/*", local)
    p.goto(url + "#grow")
    p.click("#psDemo summary")
    p.click("#psPathsModal")
    loc=p.locator
    start=loc("#psStartPlans")
    expect(start.locator(".piRows > div")).to_have_count(3)
    p.click("#psBegin")
    expect(loc("#psHeadline")).to_contain_text("No alternative")
    assert loc(".psCard").filter(has_text="0 of 2 paths passed").count()>=3
    p.click("#psRestart")
    p.fill("#psGoal","Move donations within five minutes")
    p.select_option(".psType","<=")
    p.fill(".psName","Minutes")
    p.fill(".psTarget","5")
    p.fill("#psSeeds","Use cart. If ramp blocked, take lift.")
    p.click("#psBegin")
    expect(loc("#psError")).to_contain_text("conditional plan")
    p.fill("#psSeeds","")
    raw=start.locator("textarea").first
    raw.fill('{"result":"passed"}')
    start.get_by_text("Read reply",exact=True).click()
    expect(start.locator("[role=alert]")).to_contain_text("one to three")
    p.click("#psBegin")
    expect(loc("#psError")).to_contain_text("Read reply")
    raw.fill('[["Use the cart","the ramp is blocked","Take the lift","Time delivery"]]')
    start.get_by_text("Read reply",exact=True).click()
    rows=start.locator(".piRows textarea")
    expect(rows).to_have_count(4)
    rows.first.fill("Wheel the cart")
    p.click("#psBegin")
    card=loc(".psCard").filter(has=p.get_by_text("Wheel the cart\nIf the ramp is blocked → Take the lift",exact=True))
    expect(card).to_have_count(1)
    def record(which,source,number):
        if not card.locator(".psSource").is_visible():
            card.locator("summary").filter(has_text="Record").first.click()
        card.locator(".psPath").select_option(which)
        card.locator(".psSource").fill(source)
        card.locator(".psTrialNote").fill("Private evidence memo")
        card.locator(".psReading").fill(number)
        card.locator(".psRecord").click()
    record("0","Test 1","4")
    expect(card).to_have_attribute("data-check","unknown")
    expect(card).to_contain_text("1 of 2 paths passed")
    record("1","Test 1.","4")
    expect(loc("#psError")).to_contain_text("different path")
    record("1","Test 2","4")
    expect(card).to_have_attribute("data-check","pass")
    card.locator(".psRevise").click()
    editor=loc("#psNextPlans")
    updated=editor.locator(".piRows textarea")
    expect(updated).to_have_count(4)
    expect(updated.nth(1)).to_have_value("the ramp is blocked")
    updated.nth(2).fill("Use the bridge")
    p.click("#psNext")
    new=loc(".psCard").filter(has=p.get_by_text("Wheel the cart\nIf the ramp is blocked → Use the bridge",exact=True))
    expect(new).to_have_attribute("data-check","unknown")
    expect(new).to_contain_text("0 of 2 paths passed")
    p.click("#psChallenge summary")
    for c in loc("#psReleaseLines input").all():
        c.check()
    p.click("#psReleaseUse")
    prompt=p.input_value("#psRequest")
    assert "four-string" in prompt and not any(v in prompt for v in ["Wheel","bridge","Test 1","evidence memo"])
    assert p.evaluate("document.documentElement.scrollWidth<=innerWidth+1")
    with p.expect_download():
        p.click("#psSave")
    assert not errors, errors
    p.goto(url+"#revisions")
    if not loc("#changeTestPair").is_visible():
        p.reload()
    p.click("#changeTestPair summary")
    expect(loc("#changeTestPairN")).to_contain_text("3279")
    expect(loc("#changeTestPairTable")).to_contain_text("526")
    expect(loc("#changeTestPairMissing")).to_contain_text("141 incomplete")
    p.select_option("#changeTestSupport","F")
    p.select_option("#changeTestInitial","T")
    p.select_option("#changeTestLater","T")
    expect(loc("#changeTestDecision")).to_contain_text("Both answers disagree")
    p.select_option("#changeTestLater","F")
    expect(loc("#changeTestDecision")).to_contain_text("matches your independent check")
    p.select_option("#changeTestSupport","U")
    expect(loc("#changeTestDecision")).to_contain_text("inconclusive")
    p.select_option("#changeTestInitial","-")
    expect(loc("#changeTestDecision")).to_contain_text("No definite")
    assert p.evaluate("document.documentElement.scrollWidth<=innerWidth+1")
    assert not errors, errors
if __name__ == "__main__":
    with viewer.ThreadingHTTPServer(("127.0.0.1", 0), viewer.UI) as server, sync_playwright() as pw:
        threading.Thread(target=server.serve_forever, daemon=True).start()
        browser = pw.chromium.launch(channel="chrome", headless=True)
        try:
            for width in (320, 390, 1240):
                url = ((ROOT.parent/"outputs"/"Independent-idea-search.html").as_uri() if width == 320
                       else f"http://127.0.0.1:{server.server_port}/")
                page = browser.new_page(viewport={"width": width, "height": 890}, is_mobile=width < 500, has_touch=width < 500)
                exercise(page, url)
                print(width, "px passed • pasted plans, alias rejection, revisions and real replay")
                page.close()
        finally:
            browser.close()
            server.shutdown()

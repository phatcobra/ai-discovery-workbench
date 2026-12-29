"""Check the recorded speed panel on the offline file and an isolated local dashboard."""
import json
import sys
import threading
from pathlib import Path

from playwright.sync_api import expect, sync_playwright

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
import viewer


def check(page, url, width):
    faults = []
    page.on("pageerror", lambda e: faults.append(str(e)))

    def guard(route):
        req = route.request
        if req.method == "GET" and req.url.startswith(url.split("#")[0]) and "/api/discovery" not in req.url:
            return route.continue_()
        faults.append(req.method)
        route.abort()

    page.route("**/*", guard)
    page.set_default_timeout(8000)
    page.goto(url)
    if url.endswith("#start"):
        page.click("#learnSpeed")
    loc = page.locator
    expect(loc("#rsFactor")).to_have_text("1.91×")
    expect(loc("#rsExact")).to_have_text("96 of 96 workloads matched exactly")
    expect(loc("#rsProof")).to_contain_text("2,376 queries")
    expect(loc("#rsOld")).to_have_text("2.943 s")
    expect(loc("#rsNew")).to_have_text("1.538 s")
    page.click("#rsLoss")
    expect(loc("#rsSlower .rsRow")).to_have_count(20)
    page.locator("#sSpeed summary").nth(1).click()
    page.locator("#sSpeed summary").nth(2).click()
    for i, expected in enumerate(("1.91", "1.07", "1.59", "1.78", "1.96", "1.54", "1.89", "2.00")):
        page.select_option("#rsPick", str(i))
        expect(loc("#rsFactor")).to_have_text(expected+"×")
        expect(loc("#rsRounds .rsRow")).to_have_count(6)
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth+1")
    with page.expect_download() as pending:
        page.click("#rsExport")
    report = json.loads(pending.value.path().read_bytes())
    assert report["result"] == json.loads((ROOT/"rule-speed-v1/result.json").read_bytes())
    assert len(report["jobs"]) == 96
    assert page.evaluate("window.RuleSet.fit instanceof Function")
    page.click("#sBack")
    page.click("#sSpeedOpen")
    expect(loc("#sSpeed")).to_be_visible()
    assert not faults, faults
    print(width, "px passed: speed, exactness, slower cases, six rounds, filters, export and navigation")


if __name__ == "__main__":
    with viewer.ThreadingHTTPServer(("127.0.0.1", 0),viewer.UI) as server, sync_playwright() as pw:
        threading.Thread(target=server.serve_forever,daemon=True).start()
        try:
            browser = pw.chromium.launch(channel="chrome", headless=True)
            base = f"http://127.0.0.1:{server.server_port}/"
            offline = (ROOT.parent/"outputs"/"Verifier-speed.html").as_uri()
            for width, url in [(320, offline), (390, base+"#start"), (1240, base+"#speed")]:
                p = browser.new_page(viewport={"width":width,"height":880},
                                     is_mobile=width<500,has_touch=width<500)
                check(p, url, width)
                p.close()
            browser.close()
        finally:
            server.shutdown()


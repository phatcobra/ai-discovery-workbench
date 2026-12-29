"""Exercise the offline report, the Start button and direct links without any live inference."""
import json
import sys
import threading
from pathlib import Path

from playwright.sync_api import expect, sync_playwright

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
import viewer


def check(p, url):
    errors = []
    p.on("pageerror", lambda e: errors.append(str(e)))

    def guard(route):
        r = route.request
        if r.method == "GET" and r.url.startswith(url.split("#")[0]) and "/api/discovery" not in r.url:
            return route.continue_()
        errors.append(r.method)
        route.abort()

    p.route("**/*", guard)
    p.set_default_timeout(16000)
    p.goto(url)
    if url.endswith("#start"):
        p.click("#learnRescue")
    q = p.locator
    expect(q("#sRescue")).to_be_visible(timeout=15000)
    expect(q("#gxGood")).to_have_text("3 / 11")
    expect(q("#gxBad")).to_have_text("7")
    expect(q("#gxChart .gxBar")).to_have_count(5)
    expect(q("#gxPast")).to_contain_text("14 days")
    expect(q("#gxRepeat")).to_contain_text("106 of 134")
    result = json.loads((ROOT/"grid-rescue-v1/result.json").read_bytes())
    for i, s in enumerate(result["strategies"]):
        p.select_option("#gxRule", str(i))
        expect(q("#gxStatus")).to_contain_text(s["id"])
        for key, n in [("catch", s["caught"]), ("harm", s["harmed"]), ("left", 11-s["caught"]),
                       ("dev", 17), ("all", 145), ("miss", 11)]:
            p.select_option("#gxFilter", key)
            expect(q("#gxDate option")).to_have_count(n)
            assert q("#gxNone").is_visible() == (n == 0)
            assert q("#gxDate").is_enabled() == (n != 0)
        assert p.evaluate("document.documentElement.scrollWidth<=innerWidth+1")
    p.select_option("#gxRule", "0")
    p.select_option("#gxFilter", "dev")
    p.select_option("#gxDate", "2025-08-11")
    expect(q("#gxObserved")).to_contain_text("Incomplete")
    p.select_option("#gxFilter", "catch")
    p.select_option("#gxDate", "2026-04-10")
    expect(q("#gxOutcome")).to_contain_text("Caught")
    expect(q("#gxPM")).to_have_text("92.67")
    p.select_option("#gxFilter", "harm")
    p.select_option("#gxDate", "2026-04-18")
    expect(q("#gxOutcome")).to_contain_text("False alarm")
    for summary in q("#sRescue details summary").all():
        summary.click()
    expect(q("#gxSchedules .gxLine")).to_have_count(14)
    assert p.evaluate("document.documentElement.scrollWidth<=innerWidth+1")
    with p.expect_download() as dl:
        p.click("#gxExport")
    assert json.loads(dl.value.path().read_bytes())["result"] == result
    p.click("#sRescueOriginal")
    expect(q("#sGrid")).to_be_visible()
    expect(q("#sRescue")).to_be_hidden()
    p.click("#sRescueFromGrid")
    expect(q("#sRescue")).to_be_visible()
    p.click("#sBack")
    p.click("#sRescueOpen")
    expect(q("#sRescue")).to_be_visible()
    assert not errors, errors
    print(p.viewport_size["width"], "px · all five rules, six filters, examples, export and navigation passed")


if __name__ == "__main__":
    with viewer.ThreadingHTTPServer(("127.0.0.1", 0), viewer.UI) as server, sync_playwright() as pw:
        threading.Thread(target=server.serve_forever, daemon=True).start()
        try:
            browser = pw.chromium.launch(channel="chrome", headless=True)
            base = f"http://127.0.0.1:{server.server_port}/"
            offline = (ROOT.parent/"outputs"/"Grid-rescue.html").as_uri()
            for width, url in [(320, offline), (390, base+"#start"), (1240, base+"#rescuegrid")]:
                page = browser.new_page(viewport={"width":width,"height":880},
                                        is_mobile=width<500,has_touch=width<500)
                check(page, url)
                page.close()
            browser.close()
        finally:
            server.shutdown()



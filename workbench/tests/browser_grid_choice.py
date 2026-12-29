"""Exercise the offline report, the Start button and direct links without any live inference."""
import json

from browser_views import ROOT, run_views
from playwright.sync_api import expect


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
        p.click("#learnGrid")
    q = p.locator
    expect(q("#sGrid")).to_be_visible(timeout=15000)
    expect(q("#gcSolo")).to_have_text("0 / 17")
    expect(q("#gcWrong")).to_have_text("2")
    expect(q("#gcMargin")).to_contain_text("0.11%")
    expect(q("#gcRanks .gcLine")).to_have_count(8)
    expect(q("#gcDate option")).to_have_count(17)
    expect(q("#gcChoice")).to_contain_text("Missed")
    expect(q("#gcPairing")).to_have_text("14 wins · 12 losses · 339 ties")
    result = json.loads((ROOT/"grid-choice-v1/result.json").read_bytes())
    for i, base in enumerate(result["baselines"]):
        p.select_option("#gcRival", str(i))
        for key, total in [("win", base["wins"]), ("loss", base["losses"]), ("fallback", 57),
                           ("save", 0), ("only", 2), ("all", 365)]:
            p.select_option("#gcFilter", key)
            expect(q("#gcDate option")).to_have_count(total)
            assert q("#gcEmpty").is_visible() == (total == 0)
            assert q("#gcDate").is_enabled() == (total > 0)
        assert p.evaluate("document.documentElement.scrollWidth<=innerWidth+1")
    p.select_option("#gcFilter", "only")
    p.select_option("#gcDate", "2025-09-24")
    expect(q("#gcContrast")).to_contain_text("37.67 gCO₂/kWh higher")
    p.select_option("#gcFilter", "win")
    p.select_option("#gcDate", "2025-03-04")
    expect(q("#gcContrast")).to_contain_text("99.17 gCO₂/kWh lower")
    p.locator("#sGrid details").last.locator("summary").click()
    with p.expect_download() as dl:
        p.click("#gcExport")
    data = json.loads(dl.value.path().read_bytes())
    del data["units"]
    assert data == result
    p.click("#sBack")
    p.click("#sSpeedOpen")
    expect(q("#sSpeed")).to_be_visible()
    expect(q("#sGrid")).to_be_hidden()
    p.click("#sBack")
    p.click("#sGridOpen")
    expect(q("#sGrid")).to_be_visible()
    assert not errors, errors
    print(p.viewport_size["width"], "px OK, seven comparisons, daily filters, recorded values, export and navigation")


if __name__ == "__main__":
    run_views(check, "Grid-choices.html", "#start", "#grid")

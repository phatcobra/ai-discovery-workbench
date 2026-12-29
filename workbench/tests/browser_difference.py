"""Exercise the complete decision workflow, local viewer and portable page."""
import json
import sys
import threading
from pathlib import Path

from playwright.sync_api import expect, sync_playwright

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
import viewer


def exercise(page, url):
    errors = []
    page.set_default_timeout(7500)
    page.on("pageerror", lambda exc: errors.append(str(exc)))

    def restrict(route):
        if route.request.method == "GET" and route.request.url.startswith(url.split("#")[0]):
            route.continue_()
        else:
            errors.append("Unexpected request")
            route.abort()

    page.route("**/*", restrict)
    page.goto(url)
    loc = page.locator
    click = page.click
    fill = page.fill

    def fits():
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth + 1")

    expect(loc("#dfPanel")).to_be_visible()
    expect(loc("#dfTop")).to_contain_text("375 combinations")
    expect(loc("#dfInspect")).to_contain_text("Only 1 of 121")
    loc("#dfInspect details").last.locator("summary").click()
    expect(loc("#dfInspect")).to_contain_text("too much to store")
    expect(loc("#dfInspect")).to_contain_text("not enough to take")
    fits()
    click("#dfStart")
    expect(loc("#dfInspect")).to_contain_text("Pay four blue")
    click("#dfRare")
    click("#dfWhen>summary")
    expect(loc("#dfBox")).to_contain_text("all 8 combinations")
    expect(loc("#dfBox")).to_contain_text("16 of 16 extra cases")
    expect(loc("#dfBox")).to_contain_text("319 of 375")
    click("#dfBox button:first-of-type")
    expect(loc("#dfInspect")).to_contain_text("Another plan becomes possible")
    click("#dfRare")
    click("#dfWhat>summary")
    numbers = loc("#dfNumbers input")
    numbers.last.fill("4")
    click("#dfCheck")
    expect(loc("#dfInspect")).to_contain_text("No guaranteed")
    numbers.last.fill("61")
    click("#dfCheck")
    expect(loc("#dfInputError")).to_contain_text("limits")
    numbers.last.fill("5")
    click("#dfCheck")
    expect(loc("#dfInspect")).to_contain_text("5 of 5")
    click("#dfCompare>summary")
    fill("#dfA", "4")
    click("#dfPair")
    expect(loc("#dfPairOutput")).to_contain_text("excluded")
    fill("#dfA", "1")
    fill("#dfB", "3 2 3")
    click("#dfPair")
    expect(loc("#dfPairOutput")).to_contain_text("Closest case for B")
    click("#dfSwap")
    expect(loc("#dfA")).to_have_value("3 2 3")
    page.select_option("#dfScope", "goals")
    expect(loc("#dfPairOutput")).to_be_empty()
    click("#dfPair")
    expect(loc("#dfPairOutput")).to_contain_text("combinations")
    fits()
    with page.expect_download() as download:
        click("#dfSave")
    obj = json.loads(download.value.path().read_bytes())
    assert obj["lastPair"]["goals"] is True
    assert len(obj["report"]["records"]) == 121 and obj["condition"]["size"] == "8"
    assert obj["shown"]["s"]["limit"] == 5
    page.select_option("#dfSource", "16")
    click("#dfWhy>summary")
    expect(loc("#dfSplit")).to_contain_text("Only B works · 12")
    page.select_option("#dfRadius", "1")
    expect(loc("#dfSplit")).to_contain_text("No pair")
    click("#dfStudyBox>summary")
    expect(loc("#dfStudy button")).to_have_count(22)
    loc("#dfStudy button").nth(8).click()
    expect(loc("#dfTop")).to_contain_text("72 combinations")
    fits()

    click("#dfMine")
    fill("#apGoal", "Finish three items. My boss expects <b>both</b> to fail.")
    fill("#apUnit", "hours")
    fill("#apLimit", "6")

    def row(box, values):
        fields = box.locator("input:not([type=checkbox])")
        expect(fields).to_have_count(len(values))
        for i, value in enumerate(values):
            fields.nth(i).fill(str(value))

    row(loc("#apStocks > div").first, ["Completed", 0, 3, 5])
    row(loc("#apActions details").first, ["Finish one", 2, 0, 1])
    click("#apBlind")
    click("#dfCurrent")
    expect(loc("#dfSource")).to_have_value("mine")
    expect(loc("#dfInspect")).to_contain_text("Only 1 of 5")
    expect(loc("#dfInspect")).to_contain_text("Finish one")
    expect(loc("#dfContext b b")).to_have_count(0)
    click("#dfClose")
    expect(loc("#fgSetup")).to_be_visible()
    expect(loc("#fgProblem")).to_contain_text("Finish three")
    fits()
    assert not errors, errors


def main():
    with viewer.ThreadingHTTPServer(("127.0.0.1", 0), viewer.UI) as http, sync_playwright() as pw:
        threading.Thread(target=http.serve_forever, daemon=True).start()
        browser = pw.chromium.launch(channel="chrome", headless=True)
        try:
            for width, url in [(320, f"http://127.0.0.1:{http.server_port}/#differences"),
                               (390, (ROOT.parent / "outputs" / "When-to-change-plans.html").as_uri()),
                               (1240, (ROOT.parent / "outputs" / "Blind-discovery.html").as_uri()+"#differences")]:
                page = browser.new_page(viewport={"width": width, "height": 880},
                                        is_mobile=width < 500, has_touch=width < 500)
                exercise(page, url)
                page.close()
                print(width, "px passed. Rules, ordering, changes, saved comparisons, personal problem.")
        finally:
            browser.close()
            http.shutdown()


if __name__ == "__main__":
    main()

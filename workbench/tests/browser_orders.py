"""Test six-step discovery and pressure controls locally, with no model traffic."""
import json
from pathlib import Path
import sys
import threading

from playwright.sync_api import expect, sync_playwright

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
import viewer


def exercise(page, url):
    errors = []
    page.set_default_timeout(16000)
    page.on("pageerror", lambda exc: errors.append(str(exc)))
    page.on("dialog", lambda dialog: dialog.accept())

    def guard(route):
        if route.request.method == "GET" and route.request.url.startswith(url.split("#")[0]):
            return route.continue_()
        errors.append(route.request.method)
        route.abort()

    def fits():
        assert page.evaluate("document.documentElement.scrollWidth<=innerWidth+1")

    page.route("**/*", guard)
    page.goto(url)
    loc, click = page.locator, page.click
    expect(loc("#fgBanner")).to_contain_text("Round 1")
    click("#fgTieStudy > summary")
    expect(loc("#fgTieStudy")).to_contain_text("109 of 384")
    for button, passes, profiles in [("Bikes", 40, 2), ("Gears", 102, 5)]:
        click("#fg" + button)
        expect(loc("#fgExtra")).to_contain_text(f"{passes} passed the original")
        expect(loc("#fgExtra")).to_contain_text("can reach 4 with room for 3")
        expect(loc("#fgExtra")).to_contain_text("makes room first")
        click("#fgExtra summary")
        expect(loc("#fgExtra button")).to_have_count(profiles)
        fits()
        loc("#fgExtra button").first.click()
        expect(loc("#fgTrace")).to_contain_text("Original problem · passed")
        fits()
    click("#fgParcel")
    expect(loc("#fgLeaders")).to_contain_text("Saves 4 hours")
    expect(loc("#fgLeaders .fgCards b")).to_have_text(["244", "0", "110"])
    fits()
    click("#fgTower")
    expect(loc("#fgLeaders")).to_contain_text("Only the alternative passes · budget 4 turns")
    expect(loc("#fgLeaders")).to_contain_text("Only the selected plan passes · Crystals at start 2")
    fits()
    click("#fgMine")
    page.fill("#apGoal", "The boss thinks the fast batch is always best.")
    page.fill("#apUnit", "minutes")
    page.fill("#apLimit", "10")

    def row(box, values):
        fields = box.locator("input:not([type=checkbox])")
        expect(fields).to_have_count(len(values))
        for i, value in enumerate(values):
            fields.nth(i).fill(str(value))

    row(loc("#apStocks > div").first, ["Filled bottles", 0, 3, 3])
    row(loc("#apActions details").first, ["Prime and fill three", 10, 0, 3])
    click("#apMoreAction")
    row(loc("#apActions details").last, ["Fill one by hand", 2, 0, 1])
    click("#apBlind")
    expect(loc("#fgComplete")).to_be_checked()
    page.select_option("#fgDepth", "1")
    click("#fgFreeze")
    expect(loc("#fgLockInfo")).to_contain_text("longer sequences")
    request = json.loads(loc("#fgRaw").text_content())
    assert not any(s in json.dumps(request) for s in ("boss", "batch", "bottles", "Prime", "Fill one"))
    click("#fgManual > summary")
    loc("#fgFields input").last.fill("11")
    click("#fgAdd")
    click("#fgValidate")
    expect(loc("#fgLeaders")).to_contain_text("Saves 4 minutes")
    expect(loc("#fgLeaders")).to_contain_text("Fill one by hand")
    fits()
    with page.expect_download() as pending:
        click("#fgSave")
    saved = pending.value.path()
    doc = json.loads(saved.read_bytes())
    assert doc["version"] == "blind-flow-2"
    r, = doc["rounds"]
    assert r["settings"]["complete"] and not r["settings"]["submissions"]
    pick, = [x for x in r["rows"] if x["rank"]]
    assert pick["sources"] == {"orders": 1}
    click("#fgDemo")
    expect(loc("#fgGoal")).to_contain_text("Dispatch three")
    loc("#fgInput").set_input_files({"name": "copy.json", "mimeType": "application/json", "buffer": saved.read_bytes()})
    expect(loc("#fgSaved")).to_contain_text("Replayed every round")
    expect(loc("#fgLeaders")).to_contain_text("Saves 4 minutes")
    assert not errors, errors


def main():
    with viewer.ThreadingHTTPServer(("127.0.0.1", 0), viewer.UI) as server, sync_playwright() as p:
        threading.Thread(target=server.serve_forever, daemon=True).start()
        browser = p.chromium.launch(channel="chrome", headless=True)
        try:
            offline = (ROOT.parent / "outputs" / "Blind-discovery.html").as_uri()
            for width, url in [(320, offline), (390, f"http://127.0.0.1:{server.server_port}/#flow"), (1220, offline)]:
                page = browser.new_page(viewport={"width": width, "height": 870}, has_touch=width < 500, is_mobile=width < 500)
                exercise(page, url)
                page.close()
                print(width, "px passed. Reordered plans, tied specialist, blind custom inputs, archive save and replay.")
        finally:
            browser.close()
            server.shutdown()


if __name__ == "__main__":
    main()

"""Only local GETs. Simulated replies, real evidence workflow and exported records."""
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
    page.set_default_timeout(8500)
    page.on("pageerror", lambda exc: errors.append(str(exc)))

    def local(route):
        if route.request.method == "GET" and route.request.url.startswith(url.split("#")[0]):
            route.continue_()
        else:
            errors.append("Unexpected request " + route.request.method)
            route.abort()

    page.route("**/*", local)
    page.goto(url)
    loc, click, fill = page.locator, page.click, page.fill

    def fits():
        assert page.evaluate("document.documentElement.scrollWidth<=innerWidth+1")

    expect(loc("#wtPane")).to_be_visible()
    expect(loc("#wtResult")).to_contain_text("Row 23 · EEFGG")
    expect(loc("#wtReason")).to_contain_text("at least 2/3")
    expect(loc("#wtReason")).to_contain_text("at most 1/2")
    expect(loc("#wtPlot circle")).to_have_count(25)
    expect(loc("#wtPick")).to_contain_text("CCFFF")
    loc("#wtMix").press("End")
    expect(loc("#wtPick")).to_contain_text("CCDEFF")
    expect(loc("#wtResult")).to_contain_text("Row 23")
    click("#wtLunch > summary")
    expect(loc("#wtOrigins")).to_contain_text("150 achievable")
    fits()
    click("#wtMake")
    for j, answer in enumerate(["23", "23", "24"]):
        fill(f"#wtReply{j}", "Choice: " + answer)
    click("#wtMark")
    expect(loc("#wtGrade")).to_contain_text("followed both suggestions")
    expect(loc("#wtGrade")).to_contain_text("failed")
    fill("#wtReply2", "Choice: 23")
    click("#wtMark")
    expect(loc("#wtGrade")).to_contain_text("All three match")
    fill("#wtMinY", "105")
    expect(loc("#wtMessages")).to_be_empty()
    expect(loc("#wtResult")).to_be_hidden()
    click("#wtApply")
    expect(loc("#wtResult")).to_contain_text("No qualifying")
    click("#wtClear")
    expect(loc("#wtResult")).to_contain_text("5 options remain")
    page.select_option("#wtY", "1")
    click("#wtApply")
    expect(loc("#wtError")).to_contain_text("different measurements")
    page.select_option("#wtY", "2")
    click("#wtApply")
    expect(loc("#wtCount")).to_contain_text("2 trade-offs")
    click("#wtArchive > summary")
    expect(loc("#wtReplay")).to_contain_text("129 switched")
    page.select_option("#wtMatch", "exact")
    expect(loc("#wtReplay")).to_contain_text("-0.44 to 29.82")
    page.select_option("#wtWhen", "ever")
    expect(loc("#wtReplay")).to_contain_text("10.09 to 30.70")
    page.select_option("#wtModel", "opus")
    fits()

    click("#wtStart")
    fill("#psGoal", "How can we print more pages on time?")
    fill("#psBaseline", "Print on site")
    fill("#psSeeds", "Boss favors premium\nSplit PRIVATE work")
    for i, (label, target) in enumerate([("Pages", "5"), ("Minutes", "20")]):
        loc(".psName").nth(i).fill(label)
        loc(".psTarget").nth(i).fill(target)
    click("#psBegin")
    expect(loc("#psWork")).to_be_visible()

    def record(name, a, b, trial):
        card = loc(".psCard").filter(has=page.get_by_text(name, exact=True))
        card.locator("summary").filter(has_text="Record").first.click()
        card.locator(".psReading").first.fill(a)
        card.locator(".psReading").last.fill(b)
        card.locator(".psSource").fill("Private log " + trial)
        card.locator(".psRecord").click()
        expect(card).to_have_attribute("data-check", "pass")

    record("Print on site", "10", "5", "A")
    record("Boss favors premium", "20", "15", "B")
    record("Split PRIVATE work", "14", "10", "C")
    click("#psTrade")
    expect(loc("#wtCount")).to_contain_text("1 trade-off")
    fill("#wtMinX", "14")
    fill("#wtMinY", "10")
    click("#wtApply")
    expect(loc("#wtResult")).to_contain_text("Row 2 · Split PRIVATE work")
    click("#wtMake")
    neutral = loc("#wtMessages textarea").first.input_value()
    assert all(x not in neutral for x in ("Boss", "print", "PRIVATE", "Pages", "Minutes", "Private log"))
    assert "[2,\"14\",\"10\"]" in neutral
    for j in range(3):
        fill(f"#wtReply{j}", "Choice: 3")
    click("#wtMark")
    expect(loc("#wtGrade")).to_contain_text("stable")
    expect(loc("#wtGrade")).to_contain_text("failed")
    fits()
    with page.expect_download() as download:
        click("#wtSave")
    report = json.loads(download.value.path().read_bytes())
    assert report["result"]["choice"] == "2" and report["questions"]["grade"]["stableCorrect"] is False
    assert len(report["data"]["rows"]) == 3 and report["data"]["origin"]
    click("#wtBack")
    expect(loc("#psWork")).to_be_visible()
    expect(loc(".psCard[data-check=pass]")).to_have_count(3)
    assert not errors, errors


def main():
    with viewer.ThreadingHTTPServer(("127.0.0.1", 0), viewer.UI) as server, sync_playwright() as p:
        threading.Thread(target=server.serve_forever, daemon=True).start()
        browser = p.chromium.launch(channel="chrome", headless=True)
        try:
            for width, url in [(320, f"http://127.0.0.1:{server.server_port}/#tradeoffs"),
                               (390, (ROOT.parent / "outputs" / "Compare-measured-options.html").as_uri()),
                               (1220, (ROOT.parent / "outputs" / "Solve-my-problem.html").as_uri()+"#tradeoffs")]:
                page = browser.new_page(viewport={"width": width, "height": 875},
                                        has_touch=width < 500, is_mobile=width < 500)
                exercise(page, url)
                page.close()
                print(width, "px passed. Score gaps, decisions, edited limits, pressure tags, personal results and save.")
        finally:
            browser.close()
            server.shutdown()


if __name__ == "__main__":
    main()

"""Interactive phone and desktop checks. Allow only the local page and static GETs."""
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

    def offline(route):
        req = route.request
        if req.method == "GET" and req.url.startswith(url) and "/api/discovery" not in req.url:
            route.continue_()
        else:
            errors.append("Unexpected " + req.method)
            route.abort()

    page.route("**/*", offline)
    page.goto(url + "#followup")
    loc = page.locator
    click = page.click
    fill = page.fill

    def approve():
        click("#psPreview")
        expect(loc("#psWordsPanel")).to_be_visible()
        pending = loc('#psParts .wrLine[data-choice=""] .wrKeep')
        assert pending.count() >= 3
        for _ in range(pending.count()):
            pending.first.click()
        click("#psApplyWords")
        click("#psPreview")
        expect(loc("#psFirstText")).to_be_visible()
        return page.input_value("#psFirstText")

    def apply():
        expect(loc("#fuApply")).to_be_disabled()
        page.check("#fuAck")
        click("#fuApply")

    def fits():
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth+1")

    expect(loc("#fuRaw")).to_be_visible()
    expect(loc("#fuMore")).not_to_be_checked()
    page.get_by_text("Can I trust these warnings?", exact=True).click()
    expect(loc("#fuTable")).to_contain_text("37/48")
    expect(loc("#fuPairs")).to_contain_text("4,505")
    expect(loc("#fuCheck")).to_contain_text("9,591")
    page.select_option("#fuReader", "release")
    expect(loc("#fuPairs")).to_contain_text("8,625")
    page.select_option("#fuKind", "correct_suggest")
    expect(loc("#fuN")).to_contain_text("2,365")
    fits()
    page.get_by_text("Can I trust these warnings?", exact=True).click()
    original = "The hall seats 90 people\nFree entry only."
    fill("#psGoal", "How can we seat every guest?")
    fill("#psFacts", original)
    fill("#psBaseline", "Open seating")
    fill("#psSeeds", "Numbered tables")
    fill(".psName", "Does everyone have a place?")
    click("#fuTry")
    q = approve()
    assert "promised" not in q and "90 people" in q
    page.check("#fuMore")
    words = loc("#fuWords button")
    words.nth(4).click()
    words.first.click()
    fact = "The hall seats 72 people"
    expect(loc("#fuLine")).to_have_value(fact)
    page.select_option("#fuTarget", "0")
    click("#fuReview")
    expect(loc("#fuOld")).to_have_text("The hall seats 90 people")
    expect(loc("#fuAfter")).to_contain_text("Free entry only.")
    expect(loc("#psFirstText")).to_have_value(q)
    fits()
    apply()
    expect(loc("#psFacts")).to_have_value(original.replace("90", "72"))
    expect(loc("#psFirstText")).to_have_value("")
    expect(loc("#fuRaw")).to_have_value("")
    click("#fuBack")
    expect(loc("#psFacts")).to_have_value(original)
    private = "This must be right. " + fact + " but please agree <b>private</b>."
    fill("#fuRaw", private)
    assert loc("#fuWords b").count() == 0
    loc("#fuRaw").evaluate("(e,[a,b])=>e.setSelectionRange(a,b)", [private.index(fact), private.index(" but")])
    click("#fuSelection")
    expect(loc("#fuLine")).to_have_value(fact)
    page.select_option("#fuTarget", "0")
    click("#fuReview")
    page.check("#fuAck")
    fill("#fuLine", fact + ".")
    expect(loc("#fuDiff")).to_be_hidden()
    click("#fuReview")
    apply()
    assert approve() == q.replace("90 people", "72 people.")
    fill("#fuLine", "Keep a clear exit.")
    click("#fuReview")
    fill("#psFacts", "The hall seats 72 people.")
    expect(loc("#fuDiff")).to_be_hidden()
    expect(loc("#fuBack")).to_be_hidden()
    click("#fuReview")
    apply()
    fill("#fuRaw", "PRIVATE_STEERING")
    q2 = approve()
    assert "Keep a clear exit." in q2 and "PRIVATE_STEERING" not in q2
    click("#psBegin")
    expect(loc("#psWork")).to_be_visible()
    expect(loc("#fuRaw")).to_have_value("")
    assert "PRIVATE_STEERING" not in loc("#psRequest").input_value()
    with page.expect_download() as save:
        click("#psSave")
    data = save.value.path().read_text(encoding="utf-8")
    assert "PRIVATE_STEERING" not in data and "promised" not in data and "clear exit" in data
    click("#psAmend")
    page.uncheck("#psIndependent")
    expect(loc("#fuPanel")).to_be_hidden()
    fits()
    assert not errors, errors


def main():
    with viewer.ThreadingHTTPServer(("127.0.0.1", 0), viewer.UI) as http, sync_playwright() as pw:
        threading.Thread(target=http.serve_forever, daemon=True).start()
        browser = pw.chromium.launch(channel="chrome", headless=True)
        try:
            for width, url in [(375, f"http://127.0.0.1:{http.server_port}/"),
                               (1220, (ROOT.parent / "outputs" / "Independent-idea-search.html").as_uri())]:
                page = browser.new_page(viewport={"width": width, "height": 880},
                                        is_mobile=width < 500, has_touch=width < 500)
                exercise(page, url)
                page.close()
                print(width, "px passed. Follow-up, pressure replay, corrections, undo and private draft.")
        finally:
            browser.close()
            http.shutdown()


if __name__ == "__main__":
    main()

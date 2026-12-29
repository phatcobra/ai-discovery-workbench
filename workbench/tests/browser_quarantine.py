"""Exercise the unflagged fact review without requesting model output."""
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
    page.set_default_timeout(7000)
    page.on("pageerror", lambda exc: errors.append(str(exc)))

    def local_only(route):
        req = route.request
        if req.method == "GET" and req.url.startswith(url) and "/api/discovery" not in req.url:
            return route.continue_()
        errors.append(req.method)
        route.abort()

    page.route("**/*", local_only)
    page.goto(url + "#grow")
    loc = page.locator
    expect(loc("#psIndependent")).to_be_checked()
    expect(loc("#psFactHelp")).to_be_visible()
    link = loc("#psFactHelp a")
    expect(link).to_have_attribute("href", "#facts")
    expect(link).to_have_attribute("target", "_blank")
    fact = "The east room seats 16."
    disputed = "It has space for all 24 guests."
    limit = "No standing."
    original = " ".join([fact, disputed, limit])
    edited = fact + " " + limit
    goal = "How can we seat 24 guests?"
    page.fill("#psGoal", goal)
    page.fill("#psFacts", original)
    page.fill("#psBaseline", "Reserve two rooms")
    page.fill("#psSeeds", "Offer two sessions")
    page.fill(".psName", "Did each person get a seat?")

    def set_aside():
        page.click("#psReviewFacts")
        line = loc("#psParts .wrLine").filter(has_text=disputed)
        expect(line.locator(".wrCue")).to_have_count(0)
        expect(line).to_contain_text("Set aside if unverified")
        line.get_by_role("button", name="Set aside", exact=True).click()
        expect(loc("#psFacts")).to_have_value(original)
        remaining = loc('#psParts .wrLine[data-choice=""] .wrKeep')
        for _ in range(remaining.count()):
            remaining.first.click()
        page.click("#psApplyWords")
        expect(loc("#psFacts")).to_have_value(edited)
        page.click("#psOriginalFacts summary")
        expect(loc("#psOriginalText")).to_have_text(original)
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth+1")
        page.click("#psPreview")
        expect(loc("#psFirstText")).to_be_visible()
        assert_clean(page.input_value("#psFirstText"))

    def assert_clean(text):
        assert goal in text and edited in text and disputed not in text

    set_aside()
    page.click("#psRestoreWords")
    expect(loc("#psFacts")).to_have_value(original)
    expect(loc("#psFirstText")).to_have_value("")
    expect(loc("#psOriginalText")).to_have_text("")
    set_aside()
    page.click("#psBegin")
    expect(loc("#psWork")).to_be_visible()
    assert_clean(page.input_value("#psRequest"))
    expect(loc("#psOriginalText")).to_have_text("")
    page.fill("#psMore", "Use a second venue")
    page.click("#psNext")
    expect(loc("#psRound")).to_contain_text("Round 2")
    assert_clean(page.input_value("#psRequest"))
    with page.expect_download() as download:
        page.click("#psSave")
    saved = json.loads(download.value.path().read_bytes())
    assert saved["rules"]["facts"] == edited and disputed not in str(saved)
    assert not errors, errors


if __name__ == "__main__":
    with viewer.ThreadingHTTPServer(("127.0.0.1", 0), viewer.UI) as server, sync_playwright() as pw:
        threading.Thread(target=server.serve_forever, daemon=True).start()
        browser = pw.chromium.launch(channel="chrome", headless=True)
        try:
            for width, url in [
                (320, f"http://127.0.0.1:{server.server_port}/"),
                (1220, (ROOT.parent / "outputs" / "Independent-idea-search.html").as_uri()),
            ]:
                page = browser.new_page(viewport=dict(width=width, height=880),
                                        is_mobile=width < 500, has_touch=width < 500)
                exercise(page, url)
                page.close()
                print(width, "px passed. Disputed fact withheld, original restored, limits preserved through round 2 and export.")
        finally:
            browser.close()
            server.shutdown()

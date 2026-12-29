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
    p.set_default_timeout(6000)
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
    p.fill("#psGoal", "How can we move donations to the shelves?")
    p.fill("#psFacts", "Two volunteers.")
    p.fill("#psBaseline", "Cart")
    p.fill("#psSeeds", "Ramp\nStairs")
    p.select_option(".psType", "<")
    p.fill(".psName", "time")
    p.fill(".psTarget", "5")
    p.click("#psPreview")
    expect(p.locator("#psWordsPanel")).to_be_visible()
    for button in p.locator("#psParts .wrKeep").all():
        button.click()
    p.click("#psApplyWords")
    p.check("#psShuffle")
    p.click("#psBegin")
    dialog = p.locator("#psDeck")
    expect(dialog).to_be_visible()
    seen = None
    for _ in range(int(p.inner_text("#psDeckCount").split()[-1])):
        if seen is not None or not dialog.locator(".psPath").count():
            p.click("#psDeckSkip")
            continue
        seen = p.inner_text("#psDeckTrial")
        dialog.locator(".psPath").select_option("0")
        dialog.locator(".psReading").fill("4")
        dialog.locator(".psSource").fill("Simulated A")
        p.click("#psDeckNext")
    assert seen
    expect(dialog).to_be_hidden()
    card = p.locator(".psCard").filter(has=p.get_by_text(seen, exact=True)).first
    expect(card).to_have_attribute("data-check", "unknown")
    expect(card.locator(".psCoverage")).to_contain_text("1 of 2 paths passed")
    for reading, status in (("4", "pass"), ("5", "mixed")):
        card.locator("summary").filter(has_text="Record").first.click()
        card.locator(".psPath").select_option("1")
        card.locator(".psReading").fill(reading)
        card.locator(".psSource").fill("Simulated B " + reading)
        card.locator(".psRecord").click()
        expect(card).to_have_attribute("data-check", status)
    assert p.evaluate("document.documentElement.scrollWidth<=innerWidth+1")
    p.click("#psNext")
    expect(dialog).to_be_visible()
    expect(p.locator("#psWork")).to_be_hidden()
    for _ in range(int(p.inner_text("#psDeckCount").split()[-1])):
        p.click("#psDeckSkip")
    expect(dialog).to_be_hidden()
    expect(p.locator("#psRound")).to_contain_text("Round 2")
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
                print(width, "px passed • one path, both paths, conflict, second shuffle")
                page.close()
        finally:
            browser.close()
            server.shutdown()

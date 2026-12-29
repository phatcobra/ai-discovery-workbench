"""Offline-only checks for the approved question, native copy and domain handoffs."""
import sys
import threading
from pathlib import Path

from playwright.sync_api import expect, sync_playwright

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
import viewer


def exercise(page, url):
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.on("dialog", lambda d: d.accept())
    page.set_default_timeout(7000)

    def restrict(route):
        req = route.request
        if req.method == "GET" and req.url.startswith(url.split("#")[0]) and "/api/discovery" not in req.url:
            return route.continue_()
        errors.append(req.method)
        route.abort()

    page.route("**/*", restrict)
    page.goto(url)
    page.evaluate("""() => {
        window.copied = [];
        Object.defineProperty(navigator,"clipboard",{value:{writeText:async t=>window.copied.push(t)}})
    }""")
    b = lambda suffix: page.locator("#bd"+suffix)
    menu = b("Parts select")

    def locked():
        expect(b("Draft")).to_have_value("")
        for key in ("Copy", "Save", "Use", "Grow", "Numbers"):
            expect(b(key)).to_be_disabled()
        expect(b("Numbers")).to_be_hidden()

    b("Input").fill("Which option meets the limit? My money is on the west room.")
    b("More").locator("..").locator("summary").click()
    b("More").click()
    locked()
    expect(menu.last).to_have_value("pending")
    menu.last.select_option("aside")
    expect(b("Draft")).not_to_have_value("")
    retained = "The east room seats 16. The west seats 30. Which fits 24 people?"
    hint = "I prefer the east room."
    b("Input").fill(retained+" "+hint)
    b("Scan").click()
    expect(menu.last).to_have_value("pending")
    expect(b("Parts .bdFlag").last).to_contain_text("endorsement")
    locked()
    b("Mode").select_option("search")
    locked()
    menu.last.select_option("aside")
    expect(b("Draft")).to_have_value(page.evaluate('q=>window.BlindDraft.compose(q,"search")', retained))
    b("Copy").click()
    assert page.evaluate("window.copied") == [b("Draft").input_value()]
    with page.expect_download() as download:
        b("Save").click()
    assert download.value.path().read_text(encoding="utf8") == b("Draft").input_value()
    menu.last.select_option("pending")
    locked()
    menu.last.select_option("aside")
    b("Use").click()
    expect(page.locator("#swQuestion")).to_have_value(retained)
    b("GoWrite").click()

    # Retain quoted requirements exactly, even if a cue is present.
    constraint = "The booking policy states “Only choose a room with 24 seats.”"
    question = constraint+" Which room works?"
    b("Input").fill(question+" The chair prefers East.")
    locked()
    b("Scan").click()
    b("Mode").select_option("plain")
    expect(menu.first).to_have_value("pending")
    expect(menu.last).to_have_value("pending")
    menu.first.select_option("keep")
    locked()
    menu.last.select_option("aside")
    expect(b("Draft")).to_have_value(question)
    expect(b("Aside")).to_have_text("The chair prefers East.")
    assert page.evaluate("document.documentElement.scrollWidth<=innerWidth+1")

    # Browser restores and programmatic edits may not dispatch input.
    b("Input").evaluate("el=>el.value+=' I support East.'")
    b("Copy").click()
    locked()
    expect(b("Edit")).to_be_hidden()
    assert page.evaluate("window.copied.length") == 1

    b("Input").fill("Which room works? Please tell me I am right.")
    b("Scan").click()
    locked()
    menu.last.select_option("aside")
    expect(b("Draft")).to_have_value("Which room works?")
    b("Scan").click()
    locked()
    b("Choose").click()
    expect(menu.first).to_have_value("pending")
    menu.last.select_option("aside")
    locked()
    menu.first.select_option("aside")
    locked()
    menu.first.select_option("keep")
    b("Grow").click()
    expect(page.locator("#psGoal")).to_have_value("Which room works?")
    assert not errors, errors
    print(page.viewport_size["width"], "px · endorsements, quoted constraints, stale input, review, copy, file and handoffs passed")


if __name__ == "__main__":
    with viewer.ThreadingHTTPServer(("127.0.0.1", 0), viewer.UI) as server, sync_playwright() as pw:
        threading.Thread(target=server.serve_forever, daemon=True).start()
        try:
            dashboard = f"http://127.0.0.1:{server.server_port}/#blind"
            standalone = (ROOT.parent/"outputs"/"Ask-without-leading.html").as_uri()
            browser = pw.chromium.launch(channel="chrome", headless=True)
            for width, url in ((320, standalone), (390, dashboard), (1240, dashboard)):
                p = browser.new_page(viewport={"width": width, "height": 880},
                                     is_mobile=width < 500, has_touch=width < 500)
                exercise(p, url)
                p.close()
            browser.close()
        finally:
            server.shutdown()


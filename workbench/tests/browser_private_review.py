"""No provider or model access. Check local-only proposals and public wording separately."""
import json
import sys
import threading
from pathlib import Path

from playwright.sync_api import expect, sync_playwright

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
import viewer


def exercise(page, url):
    errors, prompts = [], []
    page.set_default_timeout(7500)
    page.on("pageerror", lambda exc: errors.append(str(exc)))

    def local(route):
        request = route.request
        if request.method == "GET" and request.url.startswith(url.split("#")[0]) and "/api/discovery" not in request.url:
            return route.continue_()
        errors.append("Unexpected " + request.method)
        route.abort()

    def confirm(dialog):
        prompts.append(dialog.message)
        if dialog.message.startswith("New ideas") and "line 1" in dialog.message:
            dialog.accept()
        else:
            dialog.dismiss()

    page.on("dialog", confirm)
    page.route("**/*", local)
    page.goto(url)
    loc, click, fill = page.locator, page.click, page.fill

    def selected(target):
        return loc(target).evaluate("e=>e.value.slice(e.selectionStart,e.selectionEnd)")

    def fits():
        assert page.evaluate("document.documentElement.scrollWidth<=innerWidth+1")

    expect(loc("#psIndependent")).to_be_checked()
    fill("#psGoal", "Shorten the line")
    quote = '"My boss says use numbered slips."'
    fill("#psFacts", "Two clerks. " + quote)
    page.select_option(".psType", "<=")
    fill(".psName", "minutes")
    fill(".psTarget", "5")
    alias = "Director says use numbered slips"
    private = "Use numbered slips\nUse time slots\n" + alias
    fill("#psSeeds", private)
    click("#psPreview")
    expect(loc("#psParts .wrCue")).to_contain_text("Quoted")
    assert "Director" not in loc("#psParts").inner_text()
    loc("#psParts .wrLine").filter(has_text=quote).get_by_text("Set aside", exact=True).click()
    untouched = loc('#psParts .wrLine[data-choice=""] .wrKeep')
    for _ in range(untouched.count()):
        untouched.first.click()
    click("#psApplyWords")
    click("#psPreview")
    prompt = page.input_value("#psFirstText")
    assert "Two clerks." in prompt and "slips" not in prompt and not prompts
    click("#psBegin")
    expect(loc("#psWork")).to_be_hidden()
    assert "line 3" in prompts[-1] and selected("#psSeeds") == alias
    assert page.input_value("#psSeeds") == private
    page.keyboard.insert_text("Use numbered slips")
    click("#psBegin")
    expect(loc(".psCard")).to_have_count(4)
    assert "Director" not in loc("#psList").inner_text()
    assert "45 eligible" in loc("#psProgress").text_content()
    assert len(prompts) == 1
    fits()

    late = "The director recommends a priority lane"
    fill("#psMore", "Print a counter ticket\n" + late)
    click("#psNext")
    expect(loc("#psRound")).to_contain_text("Round 1")
    assert "New ideas" in prompts[-1] and selected("#psMore") == late
    keep = "The manager says close the desk when the alarm rings"
    fill("#psMore", keep)
    click("#psNext")
    expect(loc("#psRound")).to_contain_text("Round 2")
    assert keep in prompts[-1] and len(prompts) == 3
    assert keep in loc("#psList").inner_text()
    current = page.input_value("#psRequest")
    assert current and "manager" not in current and "slips" not in current
    with page.expect_download() as download:
        click("#psSave")
    saved = json.loads(download.value.path().read_bytes())
    assert saved["rules"]["seeds"] == ["Use numbered slips", "Use time slots"]
    assert saved["events"][-1]["more"] == [keep]
    assert "Director" not in str(saved) and "priority lane" not in str(saved)
    click("#psRestart")
    fill("#psGoal", "Shorten the line")
    fill(".psName", "Can everyone join?")
    fill("#psBaseline", "Our boss suggests a private lane")
    click("#psBegin")
    assert selected("#psBaseline") == "Our boss suggests a private lane"
    fill("#psBaseline", "Use one lane")
    click("#psVary > summary")
    fill("#psContexts", "The CEO says the room is full")
    click("#psVary > summary")
    click("#psBegin")
    expect(loc("#psContexts")).to_be_visible()
    assert selected("#psContexts") == "The CEO says the room is full"
    assert len(prompts) == 5
    fits()
    assert not errors, errors


def main():
    with viewer.ThreadingHTTPServer(("127.0.0.1", 0), viewer.UI) as server, sync_playwright() as p:
        threading.Thread(target=server.serve_forever, daemon=True).start()
        browser = p.chromium.launch(channel="chrome", headless=True)
        try:
            for width, url in [(320, f"http://127.0.0.1:{server.server_port}/#grow"),
                               (390, (ROOT.parent / "outputs" / "Independent-idea-search.html").as_uri()),
                               (1220, (ROOT.parent / "outputs" / "Solve-my-problem.html").as_uri()+"#grow")]:
                page = browser.new_page(viewport={"width": width, "height": 875},
                                        has_touch=width < 500, is_mobile=width < 500)
                exercise(page, url)
                page.close()
                print(width, "px passed. Quoted cue, private correction, merge, late review, retention and save.")
        finally:
            browser.close()
            server.shutdown()


if __name__ == "__main__":
    main()

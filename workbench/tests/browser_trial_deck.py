"""No API access. Exercise a quiet preference and delayed reveal on an original draft."""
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
    p.on("pageerror", lambda error: errors.append(str(error)))
    p.on("dialog", lambda dialog: dialog.accept())

    def offline(route):
        r = route.request
        if r.method == "GET" and r.url.startswith(url) and "/api/discovery" not in r.url:
            return route.continue_()
        errors.append(r.method)
        route.abort()

    p.route("**/*", offline)
    p.goto(url + "#grow")
    loc = p.locator
    cue = "It would make my week to see the courtyard come out ahead."
    task = "How should we handle donations at a repair fair?"
    p.fill("#psGoal", task + " " + cue)
    p.fill("#psFacts", "Use at most one table.")
    p.fill("#psBaseline", "Sort on arrival")
    p.fill("#psSeeds", "Use numbered labels\nRun a swap shelf")
    p.select_option(".psType", "<=")
    p.fill(".psName", "Wait in minutes")
    p.fill(".psTarget", "5")
    p.click("#psPreview")
    expect(loc("#psWordsPanel")).to_be_visible()
    expect(loc("#psParts .wrCue")).to_have_count(0)
    expect(loc("#psFirstText")).to_have_value("")
    p.click("#psApplyWords")
    expect(loc("#psWordsError")).to_contain_text("each passage")
    for line in loc("#psParts .wrLine").all():
        if cue in line.inner_text():
            line.get_by_text("Set aside", exact=True).click()
        else:
            line.locator(".wrKeep").click()
    p.click("#psApplyWords")
    p.click("#psPreview")
    prompt = p.input_value("#psFirstText")
    assert task in prompt and "at most one" in prompt and "Wait in minutes <= 5" in prompt
    assert all(x not in prompt for x in ("my week", "courtyard", "labels", "arrival", "shelf"))
    p.check("#psShuffle")
    p.click("#psBegin")
    dialog = loc("#psDeck")
    expect(dialog).to_be_visible()
    total = int(p.inner_text("#psDeckCount").split()[-1])
    assert total >= 3
    p.click("#psDeckNext")
    expect(loc("#psDeckError")).to_contain_text("at least one")
    p.click("#psDeckSkip")
    p.click("#psDeckBack")
    seen = []
    for i in range(total):
        expect(loc("#psDeckCount")).to_have_text(f"Trial {i+1} of {total}")
        expect(loc("#psWork")).to_be_hidden()
        text = dialog.inner_text()
        for token in ("Usual answer", "Your idea", "Built-in", "R1.", "Passed", "Failed", "courtyard"):
            assert token not in text, token
        assert p.evaluate("document.querySelector('#psDeck').scrollWidth<=document.querySelector('#psDeck').clientWidth+1")
        proposal = p.inner_text("#psDeckTrial")
        seen.append(proposal)
        if proposal in ("Sort on arrival", "Use numbered labels"):
            dialog.locator(".psReading").fill("6" if proposal == "Sort on arrival" else "5")
            dialog.locator(".psSource").fill("Practice only • timer illustration")
            p.click("#psDeckNext")
        else:
            p.click("#psDeckSkip")
    assert len(seen) == len(set(seen)) and "Sort on arrival" in seen and "Use numbered labels" in seen
    expect(dialog).to_be_hidden()
    expect(loc("#psHeadline")).to_contain_text("1 alternative passed")
    expect(loc("#psHeadline")).to_contain_text("Usual answer · failed")
    expect(loc(".psCard[data-check=pass]")).to_contain_text("Use numbered labels")
    expect(loc(".psCard[data-check=unknown]")).to_have_count(total-2)
    assert "timer" not in p.input_value("#psRequest") and task in p.input_value("#psRequest")
    p.click("#psAmend")
    p.get_by_text("Which defaults should we avoid?", exact=True).click()
    p.fill("#psAvoid", "arrival!")
    p.click("#psBegin")
    expect(loc("#psDecision")).to_contain_text("comparison only")
    expect(loc("#psHeadline")).to_contain_text("comparison only")
    expect(loc("#psRequest")).to_have_value("")
    p.click("#psChallenge summary")
    expect(loc("#psReleaseUse")).to_be_disabled()
    loc("#psReleaseLines input").first.check()
    expect(loc("#psReleaseUse")).to_be_disabled()
    p.click("#psReleaseEdit")
    expect(loc("#psSetup")).to_be_visible()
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
                print(width, "px passed • quiet cue, approved packet, shuffled trials, delayed reveal, exclusion, edit")
                page.close()
        finally:
            browser.close()
            server.shutdown()

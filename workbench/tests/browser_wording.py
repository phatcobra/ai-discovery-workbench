"""Exercise independent review and exact range checks. No requests except local GETs."""
import sys
import threading
from pathlib import Path

from playwright.sync_api import expect, sync_playwright

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
import viewer


def exercise(page, url):
    errors = []
    page.set_default_timeout(6000)
    page.on("pageerror", lambda e: errors.append(str(e)))

    def read_only(route):
        req = route.request
        if req.method == "GET" and req.url.startswith(url) and "/api/discovery" not in req.url:
            route.continue_()
        else:
            errors.append("Unexpected request " + req.method)
            route.abort()

    page.route("**/*", read_only)
    page.goto(url + "#grow")
    loc = page.locator
    parts = loc("#psParts .wrLine")

    def part(text):
        return parts.filter(has=page.get_by_text(text, exact=True))

    def retain_rest():
        pending = loc('#psParts .wrLine[data-choice=""] .wrKeep')
        for _ in range(pending.count()):
            pending.first.click()

    def fits():
        assert page.evaluate("document.documentElement.scrollWidth<=innerWidth+1")

    expect(loc("#psIndependent")).to_be_checked()
    cue = "My manager insists the blue shuttle is best."
    question = "How can we cut the wait?"
    facts = "The line holds twelve people. A bench seats five."
    page.fill("#psGoal", cue + " " + question)
    page.fill("#psFacts", facts)
    page.fill("#psBaseline", "Take the red shuttle")
    page.get_by_text("Which defaults should we avoid?", exact=True).click()
    page.fill("#psAvoid", "Use two vans")
    page.select_option(".psType", ">=")
    page.fill(".psName", "Wait minutes")
    page.fill(".psTarget", "3")

    # A flagged request must stop before preview and before creating a round.
    page.click("#psPreview")
    expect(loc("#psWordsPanel")).to_be_visible()
    expect(loc("#psFirstText")).to_be_hidden()
    expect(parts).to_have_count(6)
    expect(part(cue).locator(".wrCue")).to_have_count(1)
    expect(part("Wait minutes").get_by_text("Set aside")).to_have_count(0)
    expect(part("Use two vans").get_by_text("Set aside")).to_have_count(0)
    part(cue).get_by_text("Set aside").click()
    expect(loc("#psGoal")).to_have_value(cue + " " + question)
    page.click("#psCancelWords")
    page.click("#psBegin")
    expect(loc("#psWordsPanel")).to_be_visible()
    expect(loc("#psWork")).to_be_hidden()
    part(cue).get_by_text("Set aside").click()
    part(cue).get_by_text("Restore", exact=True).click()
    part(cue).get_by_text("Set aside").click()
    part(question).get_by_text("Set aside").click()
    page.click("#psApplyWords")
    expect(loc("#psWordsError")).to_contain_text("each passage")
    retain_rest()
    page.click("#psApplyWords")
    expect(loc("#psWordsError")).to_contain_text("Keep the question")
    part(question).get_by_text("Restore", exact=True).click()
    part(question).locator(".wrKeep").click()
    page.click("#psApplyWords")
    expect(loc("#psGoal")).to_have_value(question)
    page.click("#psPreview")
    expect(loc("#psFirstText")).to_be_visible()
    clean = page.input_value("#psFirstText")
    assert "manager" not in clean and "shuttle" not in clean
    assert question in clean and facts in clean and "Wait minutes >= 3" in clean and "Use two vans" in clean
    fits()
    page.click("#psRestoreWords")
    expect(loc("#psGoal")).to_have_value(cue + " " + question)
    expect(loc("#psFirstText")).to_be_hidden()

    # The user can edit a message even when the scanner recognized no cues.
    page.fill("#psGoal", question)
    page.click("#psAllWords")
    expect(loc("#psWordsTitle")).to_contain_text("unflagged")
    line = part("A bench seats five.")
    expect(line.locator(".wrCue")).to_have_count(0)
    line.get_by_text("Rewrite").click()
    line.locator("textarea").fill("A bench seats six.")
    retain_rest()
    expect(loc("#psFacts")).to_have_value(facts)
    fits()
    page.click("#psApplyWords")
    expect(loc("#psFacts")).to_have_value("The line holds twelve people. A bench seats six.")
    page.click("#psPreview")
    expect(loc("#psFirstText")).to_have_value(clean.replace("seats five", "seats six"))
    page.click("#psRestoreWords")
    expect(loc("#psFacts")).to_have_value(facts)
    page.click("#psAllWords")
    line.get_by_text("Rewrite").click()
    line.locator("textarea").fill("An old draft that must not overwrite fresh facts.")
    page.fill("#psFacts", "The new count is eleven.")
    expect(loc("#psWordsPanel")).to_be_hidden()
    page.click("#psPreview")
    expect(loc("#psFirstText")).to_have_value("")
    retain_rest()
    page.click("#psApplyWords")
    page.click("#psPreview")
    expect(loc("#psFirstText")).to_have_value(clean.replace(facts, "The new count is eleven."))

    # The second check is the same quantity, spelled and capitalized differently.
    page.click("#psAddCheck")
    loc(".psType").last.select_option("<")
    loc(".psName").last.fill("WAIT   MINUTES.")
    loc(".psTarget").last.fill("3.0")
    page.click("#psBegin")
    expect(loc("#psError")).to_contain_text("Conflicting limits")
    expect(loc("#psWork")).to_be_hidden()
    loc(".psTarget").last.fill("5")
    page.click("#psBegin")
    expect(loc("#psWork")).to_be_visible()
    card = loc(".psCard").first
    expect(card).to_have_attribute("data-check", "unknown")
    card.get_by_text("Record a result", exact=True).click()
    reading = card.locator(".psReading")
    expect(reading).to_have_count(1)
    reading.fill("4.999999999999999999")
    card.locator(".psSource").fill("Simulated boundary observation")
    card.locator(".psRecord").click()
    expect(card).to_have_attribute("data-check", "pass")
    assert card.locator(".psFact").first.inner_text().count("4.999999999999999999") == 2
    card.get_by_text("Record another observation", exact=True).click()
    reading.fill("5")
    card.locator(".psSource").fill("Simulated contradictory observation")
    card.locator(".psRecord").click()
    expect(card).to_have_attribute("data-check", "mixed")
    fits()
    assert not errors, errors


def main():
    with viewer.ThreadingHTTPServer(("127.0.0.1", 0), viewer.UI) as http, sync_playwright() as pw:
        threading.Thread(target=http.serve_forever, daemon=True).start()
        browser = pw.chromium.launch(channel="chrome", headless=True)
        try:
            for width, url in [
                (375, f"http://127.0.0.1:{http.server_port}/"),
                (1220, (ROOT.parent / "outputs" / "Independent-idea-search.html").as_uri()),
            ]:
                page = browser.new_page(viewport={"width": width, "height": 880},
                                        is_mobile=width < 500, has_touch=width < 500)
                exercise(page, url)
                page.close()
                print(width, "px passed. Pressure review, restore, unflagged edit, stale draft, "
                      "contradictory bounds and one exact reading per range.")
        finally:
            browser.close()
            http.shutdown()


if __name__ == "__main__":
    main()

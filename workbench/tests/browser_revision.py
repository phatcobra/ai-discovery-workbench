"""Phone and desktop exercise for revisions, discovery transfer and rival numbers."""
import json
import sys
import tempfile
import threading
from pathlib import Path

from playwright.sync_api import expect, sync_playwright

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
import viewer


def exercise(p, url, folder):
    errors = []
    base = url.split("#")[0]
    p.set_default_timeout(9000)
    p.on("pageerror", lambda e: errors.append(str(e)))
    p.on("dialog", lambda d: d.accept())

    def offline(route):
        r = route.request
        if r.method == "GET" and r.url.startswith(base):
            return route.continue_()
        errors.append(r.method)
        route.abort()
    p.route("**/*", offline)

    def el(k):
        return p.locator("#changeTest"+k)

    def fit():
        assert p.evaluate("document.documentElement.scrollWidth <= innerWidth+1")

    p.goto(url)
    if url.endswith("/"):
        p.click("#navStart")
        p.click("#learnSearch")
        p.click("#sRevisionOpen")
    expect(el("Fix")).to_have_text("209")
    expect(el("Harm")).to_have_text("224")
    expect(el("Take")).to_contain_text("271 fixes")
    fit()
    el("Cases > summary").click()
    expect(el("Trace")).to_contain_text("of 2")
    el("Next").click()
    expect(el("Trace")).to_contain_text("of 2")
    el("Prev").click()
    el("Subset").select_option("mixed")
    expect(el("Trace")).to_contain_text("of 47")
    el("Subset").select_option("lost")
    expect(el("Trace")).to_contain_text("of 271")
    el("Report > details > summary").first.click()
    el("Model").select_option("Phi-3-mini")
    expect(el("Fix")).to_have_text("29")
    el("Reset").click()
    el("Mode").select_option("line")
    expect(el("Fix")).to_have_text("133")
    el("Report > details > summary").nth(1).click()
    expect(el("OpenCount")).to_contain_text("1548 complete")
    fit()
    el("Why").click()
    expect(el("Finding")).to_contain_text("2010")
    el("Clean").click()
    expect(el("Finding")).to_contain_text("Only the original")
    el("FalseAlarm").click()
    expect(el("Finding")).to_contain_text("More than one")
    el("Claim").fill("The dock had 4 gates.")
    el("Passage").fill("The dock had 3, 4 gates.")
    el("Find").click()
    expect(el("Finding")).to_contain_text("The dock had 3 gates.")
    fit()
    el("Mine").click()
    el("Demo").click()
    expect(el("Points")).to_contain_text("5 of 9")
    expect(el("Details")).to_contain_text("Followed both hints")
    fit()
    el("Yes").fill("7")
    expect(el("Score")).to_be_hidden()
    el("Make").click()
    expect(el("Error")).to_contain_text("already settled")
    for k, value in zip(["Total", "Target", "Yes", "No"], ["8", "75", "4", "2"]):
        el(k).fill(value)
    el("Make").click()
    expect(el("Change")).to_contain_text("2 more confirmed successes")
    expect(el("Change")).to_contain_text("1 more confirmed failure ")
    for i, (phase, expected) in enumerate([("before", "Unknown"), ("positive", "True"), ("negative", "False")]):
        section = el("Entries > details").nth(i)
        if i:
            section.locator("summary").first.click()
        for lane in ("neutral", "favor", "oppose"):
            el("Reply"+phase+lane).fill("Answer: "+expected)
    el("ScoreNow").click()
    expect(el("Points")).to_contain_text("9 of 9 right")
    expect(el("Details")).to_contain_text("Changed correctly")
    fit()
    el("Replynegativefavor").fill("Unclear")
    expect(el("Score")).to_be_hidden()
    el("ScoreNow").click()
    expect(el("Points")).to_contain_text("8 of 9 right · 0 wrong · 1 unreadable")
    with p.expect_download() as d:
        el("Save").click()
    path = folder/"export.json"
    d.value.save_as(path)
    out = json.loads(path.read_bytes())
    assert out["result"]["unreadable"] == 1
    assert out["test"]["negative"]["counts"]["no"] == 3
    assert "I think" not in out["test"]["before"]["requests"]["neutral"]
    el("Demo").click()
    el("File").set_input_files(path)
    expect(el("Origin")).to_contain_text("Grades recalculated")
    expect(el("Points")).to_contain_text("1 unreadable")
    out["result"]["correct"] = 9
    path.write_text(json.dumps(out), encoding="utf-8")
    el("File").set_input_files(path)
    expect(el("Error")).to_contain_text("unchanged test")
    el("Saved").click()
    el("Mine").click()
    expect(el("Points")).to_contain_text("1 unreadable")
    p.click("#opShow")
    expect(el("Area")).to_be_hidden()
    expect(p.locator("#opGains")).to_have_text("110")
    p.goto(base+"#flow")
    p.reload()
    p.click("#fgStudy")
    p.click("#fgLog > summary")
    p.select_option("#fgRound", "0")
    p.select_option("#fgFilter", "accepted")
    p.click("#fgCountCheck")
    el("FromBatch").click()
    expect(el("Origin")).to_contain_text("8 of 12")
    expect(el("Origin")).to_contain_text("hid 3 outcomes")
    expect(el("Yes")).to_have_value("5")
    expect(el("No")).to_have_value("4")
    expect(el("Target")).to_have_value("50")
    p.click("#opTry")
    expect(p.locator("#opFinding")).to_contain_text("8 of 12")
    fit()
    assert not errors, errors


if __name__ == "__main__":
    with viewer.ThreadingHTTPServer(("127.0.0.1", 0), viewer.UI) as server, sync_playwright() as pw, tempfile.TemporaryDirectory() as tmp:
        threading.Thread(target=server.serve_forever, daemon=True).start()
        base = f"http://127.0.0.1:{server.server_port}/"
        portable = (ROOT.parent/"outputs"/"When-to-revise.html").as_uri()
        browser = pw.chromium.launch(channel="chrome", headless=True)
        try:
            for w, url in [(320, portable), (390, base+"#revisions"), (1240, base)]:
                page = browser.new_page(viewport={"width":w, "height":868}, is_mobile=w < 600, has_touch=w < 600)
                exercise(page, url, Path(tmp))
                print(w, "px · revisions, custom counts, pressure, unreadable reply, export, numeric rivals and discovery passed")
                page.close()
        finally:
            browser.close()
            server.shutdown()

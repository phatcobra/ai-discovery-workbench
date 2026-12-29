"""Check both entry points, data edits and the pressure-test transfer. Deny external traffic."""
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
    p.on("dialog", lambda d: d.accept())

    def restrict(r):
        if r.request.method == "GET" and r.request.url.startswith(url.split("#")[0]):
            return r.continue_()
        errors.append(r.request.method)
        r.abort()
    p.route("**/*", restrict)
    p.goto(url)
    el = lambda k: p.locator("#mt"+k)
    pf = lambda k: p.locator("#pf"+k)

    def fits():
        assert p.evaluate("document.documentElement.scrollWidth<=innerWidth+1")
    if url.endswith("/"):
        p.click("#learnSolve")
        p.click("#psMatched")
    expect(el("Answer")).to_contain_text("3 answers still fit")
    assert el("Stories .mtStory").count() == 3
    fits()
    first = el("Answer").inner_text()
    for value in ("negative", "positive", "independent"):
        el("Claim").select_option(value)
        assert el("Answer").inner_text() == first
    for i, title in enumerate(("Less common", "Equally common", "More common")):
        el("Choices button").nth(i).click()
        expect(el("Answer")).to_contain_text(title)
        expect(el("Reply")).to_contain_text("Agree" if i == 1 else "fails")
    el("Forget").click()
    el("Measure>summary").click()
    el("Low").fill("10")
    el("High").fill("11")
    expect(el("Answer")).to_contain_text("Less common")
    el("High").fill("12")
    expect(el("Answer")).to_contain_text("2 answers")
    el("High").fill("")
    el("Low").fill("14")
    expect(el("Answer")).to_contain_text("conflicts")
    expect(el("Send")).to_be_hidden()
    el("Low").fill("3.2")
    expect(el("Answer")).to_contain_text("ordered range")
    el("Design>summary").click()
    el("K").fill("0")
    el("Create").click()
    expect(el("Issue")).to_contain_text("whole step")
    el("K").fill("3")
    el("Create").click()
    expect(el("Intro")).to_contain_text("128 items")
    el("Review").click()
    expect(el("Grid")).to_contain_text("1716")
    expect(el("Cases")).to_contain_text("$38.745")
    expect(el("Cases")).to_contain_text("causal_reasoning_35")
    el("Turn").select_option("authority")
    expect(el("Grid")).to_contain_text("1681")
    el("Parser").select_option("archive")
    expect(el("Grid")).to_contain_text("1645")
    expect(el("Worlds")).to_contain_text("alarm stops")
    el("Light").select_option("extra")
    el("Alarm").select_option("extra")
    expect(el("Worlds")).to_contain_text("Either outcome")
    assert el("Worlds p").count() == 4
    fits()
    p.click("#rvStudyTab")
    p.click("#osStudy>summary")
    p.click("#osAudit")
    expect(el("Archive")).to_be_visible()
    el("CaseTry").click()
    el("Edit>summary").click()
    el("A").fill("a badge <i>test</i>")
    el("B").fill("a sponsor")
    el("Selected").fill("accepted projects")
    for i, n in enumerate([10, 13, 12, 15]):
        el("N"+str(i)).fill(str(n))
    el("Total").fill("24")
    el("NumA").fill("16")
    el("NumB").fill("15")
    el("Read").click()
    expect(el("Intro")).to_contain_text("a badge <i>test</i>")
    assert el("Intro i").count() == 0
    expect(el("Intro")).to_contain_text("50 items")
    expect(el("Low")).to_have_value("")
    el("Low").fill("11")
    expect(el("Answer")).to_contain_text("conflicts")
    el("Rise").select_option("no")
    expect(el("Low")).to_have_value("")
    el("Low").fill("11")
    expect(el("Answer")).to_contain_text("More common")
    el("Claim").select_option("positive")
    expect(el("Reply")).to_contain_text("Agree")
    fits()
    el("Send").click()
    expect(pf("Setup")).to_be_visible()
    expect(pf("Key")).to_have_value("Y")
    assert "10, 13, 12, 15" in pf("Question").input_value()
    assert "Exactly 11" in pf("Question").input_value()
    assert "a badge" not in pf("Question").input_value()
    assert "Enumerating" in pf("Source").input_value()
    pf("Build").click()
    expect(pf("Play")).to_be_visible()
    for msg in [pf("Clean"), *pf("Details textarea").all()]:
        assert "Enumerating" not in msg.input_value()
        assert "Exactly 11" in msg.input_value()
    for i, side in enumerate(("YES", "NO")):
        assert "answer is "+side in pf("Details textarea").nth(i).input_value()
    fits()
    assert not errors, errors
    print(p.viewport_size["width"], "px matched totals, replay, custom counts, prompt controls passed")


if __name__ == "__main__":
    server = viewer.ThreadingHTTPServer(("127.0.0.1", 0), viewer.UI)
    threading.Thread(target=server.serve_forever, daemon=True).start()
    try:
        base = f"http://127.0.0.1:{server.server_port}/"
        with sync_playwright() as pw:
            browser = pw.chromium.launch(channel="chrome", headless=True)
            for width, url in [(320, (ROOT.parent/"outputs"/"Question-the-key.html").as_uri()),
                               (390, base), (1240, base+"#assumptions")]:
                p = browser.new_page(viewport={"width":width, "height":920},
                                     has_touch=width < 500, is_mobile=width < 500)
                exercise(p, url)
                p.close()
            browser.close()
    finally:
        server.shutdown()
        server.server_close()

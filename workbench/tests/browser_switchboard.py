"""Play, change the map, enter a new problem and replay exported decisions. Offline."""
import json
import sys
import tempfile
import threading
from pathlib import Path

from playwright.sync_api import expect, sync_playwright

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
import viewer


def check(p, url, folder):
    errors = []
    base = url.split("#")[0]
    p.set_default_timeout(6500)
    p.on("pageerror", lambda e: errors.append(str(e)))
    p.on("dialog", lambda dialog: dialog.accept())

    def offline(route):
        r = route.request
        if r.method == "GET" and r.url.startswith(base):
            return route.continue_()
        errors.append(r.method)
        route.abort()
    p.route("**/*", offline)
    p.goto(url)
    if url.endswith("/"):
        p.click("#navStart")
        p.click("#learnSearch")
        p.click("#sOnceOpen")

    def el(k):
        return p.locator("#sb"+k)

    def fit():
        assert p.evaluate("document.documentElement.scrollWidth <= innerWidth+1")

    def save(name):
        with p.expect_download() as f:
            el("Save").click()
        dest = folder/name
        f.value.save_as(dest)
        return dest

    def build():
        el("Build").click()
        expect(el("Error")).to_be_hidden()
        fit()

    expect(el("Score b")).to_have_text(["5", "6"])
    expect(el("Score")).to_contain_text("126 allowed")
    el("Why > details > summary").nth(1).click()
    expect(el("Why .sbRule")).to_have_count(16)
    decision = el("Why .sbRule").filter(has_text="YYNN")
    expect(decision).to_contain_text("Yes → SCGT")
    expect(decision).to_contain_text("No → SCET")
    fit()
    el("Example").click()
    expect(el("Play")).to_contain_text("S → C → G → T")
    expect(el("Play")).to_contain_text("10 min")
    el("Check summary").click()
    el("Favorite").select_option("0")
    expect(el("Test")).to_contain_text("fails")
    el("Favorite").select_option("4")
    expect(el("Test")).to_contain_text("Supported")
    expect(el("Play")).to_contain_text("Use SCGT")
    el("Break").click()
    expect(el("Play")).to_contain_text("exceeded")
    failure = save("failure.json")
    el("Reset").click()
    assert el("Play .sbAnswer").count() == 4
    for i, bit in enumerate("1100"):
        el("Play .sbAnswer").nth(i).select_option(bit)
    el("Record").click()
    expect(el("Play")).to_contain_text("D and E")
    el("Play .sbAnswer").select_option("1")
    el("Record").click()
    expect(el("Play")).to_contain_text("Use SCGT")
    el("File").set_input_files(failure)
    expect(el("Play")).to_contain_text("exceeded")
    el("Method").select_option("single")
    expect(el("Results")).to_be_hidden()
    build()
    expect(el("Score")).to_contain_text("No guaranteed choice")
    el("Errors").select_option("0")
    build()
    expect(el("Score b")).to_have_text(["3", "4"])
    el("Range").select_option("two")
    el("Errors").select_option("1")
    el("Method").select_option("any")
    build()
    el("Why summary").first.click()
    expect(el("Why")).to_contain_text("1 of 5,005")
    fit()
    el("Method").select_option("xor")
    build()
    el("Why summary").first.click()
    expect(el("Why")).to_contain_text("273 of 5,005")
    el("Problem").select_option("graph")
    el("Seven").click()
    expect(el("Score b")).to_have_text(["5", "7"])
    el("Cycle").click()
    expect(el("Score b")).to_have_text(["5", "6"])
    el("Edges input").nth(1).uncheck()
    build()
    expect(el("Score")).to_contain_text("No guaranteed choice")
    p.locator("#sbLab > details > summary").click()
    el("All").click()
    expect(el("Maps")).to_contain_text("Recomputed all 512")
    fit()

    # Create an actual custom table through the existing editor, not a loaded example.
    el("Problem").select_option("table")
    el("Enter").click()
    p.click("#rvBlank")
    p.fill("#rvGoal", "Choose a meeting place")
    for i, name in enumerate(["Open court", "Indoor room"]):
        p.locator("#rvOptions input").nth(i).fill(name)
    p.select_option("#rvCap", "2")
    for _ in range(3):
        p.click("#rvNew")
    for j, name in enumerate(["Mild", "Wet", "Windy", "Storm"]):
        row = p.locator("#rvGrid details").nth(j)
        if not row.evaluate("e=>e.open"):
            row.locator("summary").click()
        row.locator("input").nth(0).fill(name)
        row.locator("input").nth(1).fill("Practice "+str(j))
        for i, val in enumerate("-+" if j else "+-"):
            row.locator("select").nth(i).select_option(val)
    p.click("#rvRun")
    p.click("#rvMeasure")
    p.click("#ncNew")
    for j, (q, truth) in enumerate([("Wet?", "0101"), ("Windy?", "0011")]):
        p.locator("#ncInputs input").nth(j).fill(q)
        for i, bit in enumerate(truth):
            p.locator("#ncInputs select").nth(4*j+i).select_option(bit)
    p.select_option("#ncErrors", "0")
    p.click("#ncBuild")
    el("Method").select_option("single")
    build()
    expect(el("Score b")).to_have_text(["2", "2"])
    el("Method").select_option("any")
    build()
    expect(el("Score b")).to_have_text(["1", "1"])
    el("Play .sbAnswer").select_option("1")
    el("Record").click()
    expect(el("Play")).to_contain_text("different source")
    el("Play .sbSource").fill("Weather station report A")
    el("Record").click()
    expect(el("Play")).to_contain_text("Use Indoor room")
    own = save("meeting.json")
    el("Undo").click()
    el("Play .sbAnswer").select_option("0")
    el("Play .sbSource").fill("Weather station report B")
    el("Record").click()
    expect(el("Play")).to_contain_text("Use Open court")
    el("Method").select_option("xor")
    build()
    expect(el("Score")).to_contain_text("No guaranteed choice")
    el("File").set_input_files(own)
    expect(el("Play")).to_contain_text("Use Indoor room")
    tampered = json.loads(own.read_text(encoding="utf-8"))
    tampered["result"]["depth"] = 0
    el("File").set_input_files({"name":"bad.json", "mimeType":"application/json",
                               "buffer":json.dumps(tampered).encode()})
    expect(el("Error")).to_contain_text("Unable to verify")
    expect(el("Play")).to_contain_text("Use Indoor room")
    fit()
    assert not errors, errors


if __name__ == "__main__":
    with viewer.ThreadingHTTPServer(("127.0.0.1", 0), viewer.UI) as server, sync_playwright() as pw, tempfile.TemporaryDirectory() as tmp:
        threading.Thread(target=server.serve_forever, daemon=True).start()
        base = f"http://127.0.0.1:{server.server_port}/"
        portable = (ROOT.parent/"outputs"/"One-wrong-answer.html").as_uri()
        browser = pw.chromium.launch(channel="chrome", headless=True)
        try:
            for w, url in [(320, portable), (390, base+"#once"), (1240, base)]:
                page = browser.new_page(viewport={"width":w, "height":868}, is_mobile=w < 600, has_touch=w < 600)
                check(page, url, Path(tmp))
                print(w, "px · changed preference, failure, 512 maps, new personal table, changed answer, save and tamper check passed")
                page.close()
        finally:
            browser.close()
            server.shutdown()

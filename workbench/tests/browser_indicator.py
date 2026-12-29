"""Exercise one fixed question, an editable private problem and a matched pressure test."""
import json
import sys
import threading
from pathlib import Path
from tempfile import TemporaryDirectory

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
    p.goto(url)
    el = lambda name: p.locator("#sense"+name)

    def fit():
        assert p.evaluate("document.documentElement.scrollWidth <= innerWidth+1")

    if url.endswith("#flow"):
        el("Open").click()
    expect(el("Top")).to_contain_text("2 or 5")
    expect(el("Top")).to_contain_text("8 of 145")
    el("Count > summary").click()
    expect(el("Diversity")).to_contain_text("1 different decision tree")
    el("Prices > summary").click()
    expect(el("Changes")).to_contain_text("less in 66")
    el("Against").select_option("full")
    expect(el("Changes")).to_contain_text("more in 12")
    fit()
    el("Go").click()
    for a in ["No", "Yes"]:
        for b in ["No", "Yes"]:
            for bit in (a, b):
                el("Walk").get_by_role("button", name=bit, exact=True).click()
            expect(el("Walk")).to_contain_text("all targets met")
            if a == b:
                el("Undo").click()
                expect(el("Walk")).to_contain_text("Check 2")
            el("Restart").click()
    el("Once").check()
    expect(el("Choice")).to_be_hidden()
    el("Method").select_option("full")
    expect(el("Question")).to_contain_text("12 minutes")
    el("Once").uncheck()
    el("Method").select_option("pair")
    expect(el("Question")).to_contain_text("Pairs needing laces > Rental vouchers")
    el("Controls > summary").click()
    for i in (0, 1, 2, 4):
        el("Allowed input").nth(i).uncheck()
    expect(el("Detail")).to_be_hidden()
    el("Run").click()
    expect(el("Top")).to_contain_text("13 minutes")
    expect(el("Top")).to_contain_text("2 or 5")
    el("Budget").fill("0")
    el("Run").click()
    expect(el("Error")).to_be_visible()
    expect(el("Detail")).to_be_hidden()
    el("Budget").fill("10")
    el("Run").click()
    with p.expect_download() as saved:
        el("Save").click()
    path = folder/"question.json"
    saved.value.save_as(path)
    data = json.loads(path.read_bytes())
    assert data["run"]["allowed"] == [3] and data["run"]["d"]["base"]["limit"] == 10
    assert "ready" not in json.dumps(data["run"]).lower()
    for i, word in [("1", "Red beads"), ("2", "8 minutes"), ("3", "4 minutes")]:
        el("Task").select_option(i)
        expect(el("Top")).to_contain_text(word)
        fit()
    el("File").set_input_files(path)
    expect(el("Status")).to_contain_text("Recalculated every result")
    expect(el("Budget")).to_have_value("10")
    expect(el("Allowed input:checked")).to_have_count(1)
    data["run"]["rows"][1]["front"][-1]["cost"] = 1
    path.write_text(json.dumps(data), encoding="utf-8")
    el("File").set_input_files(path)
    expect(el("Error")).to_contain_text("Could not reproduce")
    el("Task").select_option("0")
    el("Compare > summary").click()
    which = {320: 0, 390: 1, 1240: 2}[p.viewport_size["width"]]
    el("Tests button").nth(which).click()
    expect(p.locator("#pfKey")).to_have_value("Y" if not which else "N")
    text = p.locator("#pfQuestion").input_value()
    assert "at most "+("9" if which == 1 else "10")+"?" in text
    assert all(x not in text.lower() for x in ("ready", "skate", "voucher", "2 or 5"))
    p.goto(base+"#indicator")
    p.reload()
    el("Mine").click()
    p.fill("#apGoal","The club insists it takes five minutes.")
    p.fill("#apUnit","minutes")
    p.fill("#apLimit","10")
    for box, values in [("#apStocks > div",["Printed cards",0,3,4]),("#apActions details",["Print one",2,0,1])]:
        inputs=p.locator(box).first.locator("input:not([type=checkbox])")
        for i,v in enumerate(values):
            inputs.nth(i).fill(str(v))
    p.click("#apBlind")
    el("Setup").click()
    expect(el("Top")).to_contain_text("6 minutes")
    expect(el("Walk")).to_contain_text("all targets met")
    el("Compare > summary").click()
    el("Tests button").nth(1).click()
    expect(p.locator("#pfKey")).to_have_value("N")
    q = p.locator("#pfQuestion").input_value()
    assert "club" not in q and "Printed" not in q and "at most 5?" in q
    fit()
    assert not errors, errors


if __name__ == "__main__":
    with viewer.ThreadingHTTPServer(("127.0.0.1", 0), viewer.UI) as server, sync_playwright() as pw, TemporaryDirectory() as tmp:
        threading.Thread(target=server.serve_forever, daemon=True).start()
        base = f"http://127.0.0.1:{server.server_port}/"
        portable = (ROOT.parent/"outputs"/"One-reusable-question.html").as_uri()
        browser = pw.chromium.launch(channel="chrome", headless=True)
        try:
            for w, url in [(320, portable), (390, base+"#indicator"), (1240, base+"#flow")]:
                page = browser.new_page(viewport={"width":w, "height":868}, is_mobile=w < 600, has_touch=w < 600)
                exercise(page, url, Path(tmp))
                print(w, "px · reusable questions, all four paths, comparison, pressure, export, replay and custom input passed")
                page.close()
        finally:
            browser.close()
            server.shutdown()

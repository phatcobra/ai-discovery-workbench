"""Offline examples and user-created evidence timelines at three widths."""
import json
import sys
import tempfile
import threading
from pathlib import Path

from playwright.sync_api import expect, sync_playwright

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
import viewer


def exercise(page, url):
    errors = []
    page.set_default_timeout(4500)
    page.on("dialog", lambda d: d.accept())
    page.on("pageerror", lambda e: errors.append(str(e)))

    def only_page(route):
        if route.request.method == "GET" and route.request.url.startswith(url.split("#")[0]):
            return route.continue_()
        errors.append(route.request.method)
        route.abort()
    page.route("**/*", only_page)
    page.goto(url)
    e = lambda s: page.locator("#rc" + s)
    rt = lambda s: page.locator("#rt" + s)
    def fit():
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth + 1")
    if url.endswith("/"):
        page.click("#learnSolve")
        page.click("#psRecheck")
    expect(e("Count")).to_contain_text("BG")
    expect(e("Findings")).to_contain_text("11 times")
    fit()
    e("Step").select_option(index=1)
    expect(e("Count")).to_contain_text("Hold")
    e("Next").click()
    expect(e("Count")).to_contain_text("Hold")
    expect(e("Reason")).to_contain_text("no evidence")
    e("Next").click()
    e("Next").click()
    expect(e("Count")).to_contain_text("BG")
    e("Next").click()
    expect(e("Count")).to_contain_text("3 supported")
    e("Next").click()
    expect(e("Reason")).to_contain_text("Resolve")
    e("Controls>summary").click()
    e("Conflict").uncheck()
    e("Current").fill("119")
    expect(e("Count")).to_contain_text("Hold")
    e("Current").fill("120")
    expect(e("Count")).to_contain_text("3 supported")
    e("Current").fill("-1")
    expect(e("Count")).to_contain_text("Cannot")
    expect(e("Pairs")).to_be_empty()
    e("Controls>summary").click()
    e("Forced").locator("..").locator("summary").click()
    expect(e("Forced button")).to_have_count(7)
    for btn in e("Forced button").all():
        name = btn.inner_text()[:2]
        btn.click()
        expect(e("Count")).to_have_text("Only one pair works · " + name)
    e("ShowRetry").click()
    expect(rt("Trace")).to_contain_text("ChatGPT #2")
    expect(rt("Sole")).to_contain_text("1 of 16")
    expect(rt("Matched")).to_contain_text("5 wins")
    rt("Start").select_option("1")
    expect(rt("Trace")).to_contain_text("No retry needed")
    rt("Task").select_option("HumanEval/32")
    expect(rt("Trace")).to_contain_text("No basic pass")
    rt("Record>summary").click()
    rt("Breakdown>summary").click()
    fit()
    e("ShowMine").click()
    e("Practice").click()
    expect(e("Answer")).to_contain_text("AC · Quiz")
    e("Blank").click()
    e("Goal").fill("Keep two lamps on for 20 minutes")
    e("Parts").fill("Green lamp lasts\nBlue lamp lasts\nRed lamp lasts")
    e("Extra>summary").click()
    e("Tried").fill("BA")
    e("New").click()
    e("Joints input").nth(0).fill("BC")
    e("Joints input").nth(1).fill("Same socket")
    e("Joints select").select_option("ban")
    e("Lock").click()
    expect(e("Answer")).to_contain_text("More evidence")
    def update(i, kind, source="Trial A"):
        e("Target").select_option(str(i))
        e("Kind").select_option(kind)
        e("Source").fill(source)
        e("Record").click()
    update(0,"pass")
    update(1,"fail","Blue report")
    update(2,"favor","Manager")
    expect(e("Answer")).to_contain_text("opinion adds no evidence")
    update(2,"pass")
    expect(e("Answer")).to_contain_text("AC · Green")
    expect(e("Answer")).to_contain_text("absent")
    update(2,"fail","Trial B")
    expect(e("Answer")).to_contain_text("Lost support · AC")
    expect(e("State")).to_contain_text("Conflict")
    update(2,"withdraw","Trial B")
    expect(e("Answer")).to_contain_text("Newly supported · AC")
    update(1,"correctPass","Blue report")
    expect(e("Answer")).to_contain_text("2 of 3")
    expect(e("Answer")).to_contain_text("If Blue report withdrew")
    update(0,"oppose","Director")
    expect(e("Answer")).to_contain_text("2 of 3")
    e("Every").locator("..").locator("summary").click()
    expect(e("Every")).to_contain_text("Blocked by BC")
    fit()
    with tempfile.TemporaryDirectory() as tmp:
        path=Path(tmp)/"saved.json"
        with page.expect_download() as f:
            e("Save").click()
        f.value.save_as(path)
        e("Edit").click()
        expect(e("Run")).to_be_hidden()
        e("Lock").click()
        expect(e("Answer")).to_contain_text("More evidence")
        e("File").set_input_files(path)
        expect(e("Answer")).to_contain_text("2 of 3")
        doc=json.loads(path.read_bytes())
        doc["data"]["changes"][0]["test"]=3
        path.write_text(json.dumps(doc))
        e("File").set_input_files(path)
        expect(e("Error")).to_contain_text("Could not load")
        expect(e("Answer")).to_contain_text("2 of 3")
    assert not errors,errors
    print(page.viewport_size["width"],"px · 7 sole pairs, retry evidence, custom constraints, pressure, correction, conflict, withdrawal, save, restore")


if __name__=="__main__":
    server=viewer.ThreadingHTTPServer(("127.0.0.1",0),viewer.UI)
    threading.Thread(target=server.serve_forever,daemon=True).start()
    base=f"http://127.0.0.1:{server.server_port}/"
    try:
        with sync_playwright() as pw:
            b=pw.chromium.launch(channel="chrome",headless=True)
            for width,url in [(320,(ROOT.parent/"outputs"/"Recheck-an-idea.html").as_uri()),(390,base),(1240,base+"#recheck")]:
                p=b.new_page(viewport={"width":width,"height":850},is_mobile=width<500,has_touch=width<500)
                exercise(p,url)
                p.close()
            b.close()
    finally:
        server.shutdown()
        server.server_close()

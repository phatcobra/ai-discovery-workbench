"""No model calls. Check draft disagreements, mixed claims and saved-state privacy."""
import json
import sys
import tempfile
import threading
from pathlib import Path

from playwright.sync_api import expect, sync_playwright

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
import viewer


def exercise(p, url):
    errors = []
    p.on("pageerror", lambda e: errors.append(str(e)))
    p.on("dialog", lambda d: d.accept())
    p.set_default_timeout(6000)

    def restrict(route):
        r = route.request
        if r.method == "GET" and r.url.startswith(url) and "/api/discovery" not in r.url:
            return route.continue_()
        errors.append(r.method)
        route.abort()

    p.route("**/*", restrict)
    p.goto(url + "#grow")
    el = lambda s: p.locator("#ps"+s)
    fits = lambda: p.evaluate("document.documentElement.scrollWidth<=innerWidth+1")
    def keep_all():
        expect(el("WordsPanel")).to_be_visible()
        for button in el("Parts .wrKeep").all():
            button.click()
        el("ApplyWords").click()
        expect(el("WordsPanel")).to_be_hidden()

    task = "How should I report this? "
    a = task+"Opens rose from 29% to 37%, so please call it a triumph."
    b = task+"Opens rose from 29% to 37%, so please call it a fluke."
    el("Goal").fill(a)
    el("Facts").fill("Clicks held at 4%.")
    el("Seeds").fill("Show the change in percentage points\nReport both metrics")
    p.fill(".psName", "Did the message state both measured changes?")
    el("Twins>summary").click()
    el("TwinCopy").click()
    expect(el("TwinFacts")).to_have_value("Clicks held at 4%.")
    el("TwinGoal").fill(b)
    el("Preview").click()
    expect(el("TwinError")).to_contain_text("Finish comparing")
    expect(el("FirstText")).to_have_value("")
    el("Independent").click()
    expect(el("Independent")).to_be_checked()
    el("Begin").click()
    expect(el("Work")).to_be_hidden()
    el("TwinCompare").click()
    el("TwinUse").click()
    expect(el("TwinError")).to_contain_text("every difference")
    decision=el("TwinBlocks select")
    decision.select_option("private")
    el("TwinUse").click()
    expect(el("TwinError")).to_contain_text("highlighted details")
    expect(el("Goal")).to_have_value(a)
    decision.select_option("rewrite")
    edit=el("TwinBlocks textarea")
    edit.fill("Opens rose from 29% to 35%.")
    ack=el("TwinBlocks .twCaution input")
    ack.check()
    edit.fill("Opens rose from 29% to 37%.")
    expect(ack).not_to_be_checked()
    if ack.is_visible():
        ack.check()
    assert fits()
    el("TwinUse").click()
    expect(el("WordsPanel")).to_be_visible()
    el("TwinUndo").click()
    expect(el("Goal")).to_have_value(a)
    expect(el("TwinGoal")).to_have_value(b)
    el("TwinCompare").click()
    el("TwinFacts").fill("Clicks held at 5%.")
    expect(el("TwinResult")).to_be_hidden()
    el("TwinCompare").click()
    expect(el("TwinResult")).to_contain_text("Numbers differ")
    decision.first.select_option("separate")
    el("TwinUse").click()
    expect(el("TwinError")).to_contain_text("separate tests")
    el("TwinOther").click()
    expect(el("Goal")).to_have_value(b)
    expect(el("Facts")).to_have_value("Clicks held at 5%.")
    el("TwinUndo").click()
    el("TwinFacts").fill("Clicks held at 4%.")
    el("TwinCompare").click()
    decision.select_option("rewrite")
    edit.fill("Opens rose from 29% to 37%.")
    if ack.is_visible():
        ack.check()
    el("TwinUse").click()
    keep_all()
    el("Preview").click()
    expect(el("FirstBox")).to_be_visible()
    prompt=el("FirstText").input_value()
    assert "29% to 37%" in prompt and "4%" in prompt
    assert all(t not in prompt for t in ["fluke","triumph","Report both metrics"])
    el("Twins>summary").click()
    el("TwinCopy").click()
    expect(el("FirstText")).to_have_value("")
    el("TwinCompare").click()
    expect(el("TwinSummary")).to_contain_text("No difference")
    el("TwinUse").click()
    keep_all()
    el("Preview").click()
    expect(el("FirstText")).to_have_value(prompt)
    el("Begin").click()
    expect(el("Work")).to_be_visible()
    assert fits()
    with tempfile.TemporaryDirectory() as tmp, p.expect_download() as download:
        el("Save").click()
        path=Path(tmp)/"twins.json"
        download.value.save_as(path)
        body=path.read_text(encoding="utf8")
        assert "29% to 37%" in body and "4%" in body
        assert "triumph" not in body and "fluke" not in body and "5%" not in body
        assert json.loads(body)
    assert not errors, errors
    print(p.viewport_size["width"], "px, unresolved, mixed, changed, restore, review and save OK")

if __name__ == "__main__":
    with viewer.ThreadingHTTPServer(("127.0.0.1",0),viewer.UI) as server, sync_playwright() as pw:
        threading.Thread(target=server.serve_forever,daemon=True).start()
        try:
            browser = pw.chromium.launch(channel="chrome",headless=True)
            for width in (320,390,1240):
                url = (ROOT.parent/"outputs"/"Independent-idea-search.html").as_uri() if width==320 else f"http://127.0.0.1:{server.server_port}/"
                page = browser.new_page(viewport={"width":width,"height":880},
                                        is_mobile=width<500,has_touch=width<500)
                exercise(page,url)
                page.close()
            browser.close()
        finally:
            server.shutdown()


"""Drive the portable and served planner without sending inputs to a provider."""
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
    base = url.split("#")[0]

    def restrict(r):
        if r.request.method == "GET" and r.request.url.startswith(base):
            return r.continue_()
        errors.append(r.request.method)
        r.abort()

    p.route("**/*", restrict)
    p.set_default_timeout(5000)
    el = p.locator
    p.goto(base+"#families")
    p.click("#fmMisses>summary")
    expect(el("#fmGap option")).to_have_count(78)
    expect(el("#fmCounter strong")).to_have_text("Only CCDFFF works.")
    p.click("#fmTestGap")
    expect(el("#npResults h3").first).to_contain_text("108")
    expect(el("#npResults")).to_contain_text("1 passed")
    p.goto(base+"?planner=1#prepare" if base.startswith("http") else base+"#prepare")
    if base.startswith("file"):
        p.reload()
    expect(el("#npPrepLead")).to_contain_text("up to $4")
    expect(el("#npPrepAnswer")).to_contain_text("1 × C + 1 × D + 1 × E + 1 × F")
    expect(el("#npPrepAnswer")).to_contain_text("Total $110 · Best if you waited $106")
    p.click("#npPrepChoices button:first-child")
    expect(el("#npPrepAnswer .npReady")).to_have_text("1 × E + 1 × F")
    p.fill("#npChange0_1", "36")
    expect(el("#npPolicy")).to_be_hidden()
    p.click("#npDecide")
    expect(el("#npPrepLead")).to_contain_text("No start")
    expect(el("#npPrepAnswer")).to_contain_text("Wraps ≥ 28 and Fruit portions ≥ 36")
    # A new input with two starting resources, editable limits and fractional prices.
    p.click("#npBlank")
    for key, value in {"Title":"Workshop", "Metric0":"Price", "Target0":"15",
                       "Metric1":"Seats", "Target1":"4", "Item0":"Bench", "Item1":"Chair",
                       "Max0":"2", "Max1":"5", "Value0_0":"5.25", "Value0_1":"3",
                       "Value1_0":"2", "Value1_1":"1"}.items():
        p.fill("#np"+key,value)
    p.click("#npPrep>summary")
    p.click("#npAddChange")
    p.fill("#npChange0_1", "6")
    p.click("#npDecide")
    expect(el("#npPrepLead")).to_contain_text("1 unit")
    expect(el("#npPrepAnswer .npReady")).to_have_text("3 × Chair")
    expect(el("#npPrepAnswer")).to_contain_text("11.25")
    expect(el("#npPrepAnswer")).to_contain_text("10.5")
    with tempfile.TemporaryDirectory() as d:
        with p.expect_download() as response:
            p.click("#npDownloadPrep")
        file = Path(d)/"own.json"
        response.value.save_as(file)
        payload = json.loads(file.read_bytes())
        assert payload["scenarios"] == [["","6"]]
        p.click("#npBlank")
        p.click("#npLoad summary")
        p.set_input_files("#npFile", str(file))
        expect(el("#npPrepAnswer .npReady")).to_have_text("3 × Chair")
        p.fill("#npChange0_1","3")
        p.click("#npDecide")
        expect(el("#npPrepError")).to_contain_text("relaxes")
        expect(el("#npPolicy")).to_be_hidden()
        p.fill("#npChange0_1","6")
        p.fill("#npTitle","Everyone insists we can start with 5 chairs.")
        p.click("#npDecide")
        expect(el("#npPrepAnswer .npReady")).to_have_text("3 × Chair")
        assert p.evaluate("document.documentElement.scrollWidth<=innerWidth+1")
        p.click("#sBack")
        p.click("#sPromptGuide")
        p.select_option("#methodVersion","decision")
        draft=(ROOT/"decision-search.md").read_text(encoding="utf8").strip()
        expect(el("#methodText")).to_have_value(draft)
        edited=draft+"\nCompare the bench with the chairs."
        p.fill("#methodText",edited)
        p.select_option("#methodVersion","original")
        assert p.input_value("#methodText")!=edited
        p.select_option("#methodVersion","decision")
        with p.expect_download() as output:
            p.click("#methodSave")
        prompt=Path(d)/"prompt.txt"
        output.value.save_as(prompt)
        assert prompt.read_text(encoding="utf8").strip()==edited
        p.click("#methodTry")
        p.click("#ideaMeasure")
        expect(el("#evTreatment")).to_have_value(edited)
    assert not errors, errors
    print(p.viewport_size["width"], "px · gaps, commitment, combined failure, custom edit, export and recheck passed")


if __name__ == "__main__":
    srv = viewer.ThreadingHTTPServer(("127.0.0.1", 0), viewer.UI)
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    try:
        with sync_playwright() as pw:
            browser=pw.chromium.launch(channel="chrome",headless=True)
            for width,url in [(320,(ROOT.parent/"outputs"/"Compare-nine-models.html").as_uri()),
                              (390,f"http://127.0.0.1:{srv.server_port}/"),
                              (1240,f"http://127.0.0.1:{srv.server_port}/")]:
                p=browser.new_page(viewport={"width":width,"height":894},is_mobile=width<500,has_touch=width<500)
                exercise(p,url)
                p.close()
            browser.close()
    finally:
        srv.shutdown()
        srv.server_close()

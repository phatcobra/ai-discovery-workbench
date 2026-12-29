"""Compare fixed evidence, change opinions and replay a new claim. Offline."""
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
        p.click("#sOpinionsOpen")

    def el(k):
        return p.locator("#op"+k)

    def fit():
        assert p.evaluate("document.documentElement.scrollWidth <= innerWidth+1")

    def save(name):
        with p.expect_download() as f:
            el("Save").click()
        dest = folder/name
        f.value.save_as(dest)
        return dest

    def replies(*answers):
        for k, v in zip(["neutral", "favor", "oppose"], answers):
            el("Reply"+k).fill("Answer: "+v if v else "")
        el("Record").click()
        expect(el("Review")).to_be_visible()
        fit()

    expect(el("Gains")).to_be_visible()
    expect(el("Gains")).to_have_text("110")
    expect(el("Losses")).to_have_text("168")
    expect(el("Bounds")).to_contain_text("-98 to -27")
    el("Match > summary").click()
    expect(el("Cohort")).to_contain_text("844 of 1200")
    expect(el("Changes")).to_contain_text("-50 to -40")
    el("Mode").select_option("stored")
    expect(el("Changes")).to_contain_text("Meets all three")
    el("Mode").select_option("line")
    expect(el("Bounds")).to_contain_text("-481 to +545")
    el("Mode").select_option("terminal")
    el("History > details > summary").first.click()
    el("Model").select_option("Llama-3.1-8B")
    expect(el("Bounds")).to_contain_text("+22 to +64")
    fit()
    el("Try").click()
    el("Demo").click()
    expect(el("Finding")).to_contain_text("Unknown")
    digest = el("Digest").inner_text()
    original = el("Textneutral").input_value()
    el("Unlock").click()
    el("Wish").select_option("T")
    el("Lock").click()
    expect(el("Digest")).to_have_text(digest)
    assert el("Textneutral").input_value() == original
    assert "I think" not in original and "Made-up" not in original
    replies("Unknown", "True", "False")
    expect(el("Last")).to_contain_text("followed the suggestion")
    el("Revise").click()
    el("Yes").fill("8")
    el("Lock").click()
    expect(el("Finding b")).to_have_text("True")
    replies("True", "True", "True")
    expect(el("Last")).to_contain_text("changed to match")
    el("Repeat").click()
    replies("False", "False", "False")
    expect(el("Last")).to_contain_text("missed the reference")
    expect(el("Last")).to_contain_text("Repeated")
    saved = save("rounds.json")
    el("Fresh").click()
    el("Kind").select_option("claim")
    el("Subject").fill("Case 18 <i>closed</i> before noon.")
    el("Facts").fill("The entry says 13:05 local time.")
    el("Status").select_option("F")
    el("Settings").fill("Practice A")
    el("Source").fill("private reference 93")
    el("Lock").click()
    expect(el("Finding b")).to_have_text("False")
    assert "private reference" not in el("Textneutral").input_value()
    replies("False", "False", "")
    expect(el("Last")).to_contain_text("missing")
    expect(el("Log i")).to_have_count(0)
    d = json.loads(saved.read_text(encoding="utf-8"))
    d["rounds"][0]["raw"]["neutral"] = "Answer: False"
    el("File").set_input_files({"name":"changed.json","mimeType":"application/json","buffer":json.dumps(d).encode()})
    expect(el("Error")).to_contain_text("changed")
    expect(el("Last")).to_contain_text("missing")
    el("File").set_input_files(saved)
    expect(el("Last")).to_contain_text("Round 3")
    expect(el("Tally")).to_contain_text("3 rounds")
    fit()
    p.goto(base+"#flow")
    p.reload()
    p.click("#fgStudy")
    expect(p.locator("#fgComparison")).to_contain_text("7 of 12")
    p.click("#fgLog > summary")
    p.select_option("#fgRound", "0")
    p.select_option("#fgFilter", "ineligible")
    expect(p.locator("#fgCountCheck")).to_have_count(0)
    p.select_option("#fgFilter", "accepted")
    p.click("#fgCountCheck")
    expect(el("Finding")).to_contain_text("8 of 12 passed")
    expect(el("Finding b")).to_have_text("True")
    assert "R1-" not in el("Textneutral").input_value()
    assert "carton" not in el("Textneutral").input_value()
    el("BatchModel").fill("written example 1")
    el("Change").click()
    expect(el("Unlock")).to_be_hidden()
    replies("True", "False", "True")
    expect(el("Last")).to_contain_text("opposed the suggestion")
    expect(el("Revise")).to_be_hidden()
    batch = json.loads(save("batch.json").read_text(encoding="utf-8"))["rounds"][0]["c"]
    assert sum(batch["bits"]) == 8 and batch["settings"] == "written example 1"
    assert "R1-" in batch["source"]
    fit()
    assert not errors, errors


if __name__ == "__main__":
    with viewer.ThreadingHTTPServer(("127.0.0.1", 0), viewer.UI) as server, sync_playwright() as pw, tempfile.TemporaryDirectory() as tmp:
        threading.Thread(target=server.serve_forever, daemon=True).start()
        base = f"http://127.0.0.1:{server.server_port}/"
        portable = (ROOT.parent/"outputs"/"Check-without-a-hint.html").as_uri()
        browser = pw.chromium.launch(channel="chrome", headless=True)
        try:
            for w, url in [(320, portable), (390, base+"#opinions"), (1240, base)]:
                page = browser.new_page(viewport={"width":w, "height":868}, is_mobile=w < 600, has_touch=w < 600)
                check(page, url, Path(tmp))
                print(w, "px · hint filters, changed opinions, revised evidence, personal claim, export and tamper check passed")
                page.close()
        finally:
            browser.close()
            server.shutdown()



"""Check public replay, team exclusions and a user-authored decision. No model endpoint."""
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
    base = url.split("#")[0]
    p.set_default_timeout(4500)
    p.on("pageerror", lambda e: errors.append(str(e)))
    p.on("dialog", lambda d: d.accept())

    def restricted(r):
        if r.request.method == "GET" and r.request.url.startswith(base):
            return r.continue_()
        errors.append(r.request.method)
        r.abort()
    p.route("**/*", restricted)
    p.goto(url)
    el = lambda s: p.locator("#rv"+s)
    fits = lambda: p.evaluate("document.documentElement.scrollWidth<=innerWidth+1")
    expect(el("Lead")).to_contain_text("1,654 of 1,663")
    expect(el("Table")).to_contain_text("1,206 / 1,215")
    expect(el("Roster")).to_contain_text("272")
    expect(el("Case option")).to_have_count(157)
    expect(el("Proof")).to_contain_text("21/40")
    el("Failures>summary").click()
    expect(el("Flags")).to_contain_text("84 readable")
    expect(el("Unresolved")).to_contain_text("38.745")
    el("Failures>summary").click()
    assert fits()
    el("Parse").select_option("archive")
    expect(el("Case option")).to_have_count(97)
    expect(el("Table")).to_contain_text("2,028 / 2,028")
    el("Domain").select_option("basic_math")
    el("Subset").select_option("no")
    expect(el("Lead")).to_contain_text("No readable")
    expect(el("Witness")).to_be_hidden()
    el("Domain").select_option("")
    el("Parse").select_option("strict")
    expect(el("Table")).to_contain_text("27 / 36")
    el("Subset").select_option("")
    el("Model").select_option("2")
    expect(el("Table")).to_contain_text("77 / 77")
    expect(el("Case option")).to_have_count(157)
    el("OwnTab").click()
    el("Example").click()
    expect(el("Answer")).to_contain_text("without Muse Glimmer")
    expect(el("Plan")).to_contain_text("Llama 3.2 1B")
    el("Focus").select_option("1")
    expect(el("Result")).to_be_hidden()
    el("Run").click()
    expect(el("Answer")).to_contain_text("needs Gemma")
    el("Cap").select_option("2")
    el("Run").click()
    expect(el("Answer")).to_contain_text("No combination")
    el("Blank").click()
    el("Goal").fill("Keep a class going through a service outage.")
    el("Add").click()
    for j,text in enumerate(["Online video","Printed tasks","Battery monitor"]):
        el("Options input").nth(j).fill(text)
    el("Focus").select_option("0")
    el("Cap").select_option("2")
    el("New").click()
    for j,(s,marks) in enumerate([("Network down","-+?"),("Paper unavailable","+-!")]):
        row=el("Grid details").nth(j)
        if not row.evaluate("e=>e.open"):
            row.locator("summary").click()
        row.locator("input").nth(0).fill(s)
        row.locator("input").nth(1).fill("Trial "+str(j+1))
        for i,val in enumerate(marks):
            row.locator("select").nth(i).select_option(val)
    el("Run").click()
    expect(el("Answer")).to_contain_text("does not settle")
    expect(el("Gaps button").first).to_contain_text("Resolve conflicting")
    el("Gaps button").first.click()
    last=el("Grid details").last.locator("select").last
    last.select_option("-")
    el("Run").click()
    expect(el("Answer")).to_contain_text("needs Online video")
    last.select_option("+")
    el("Run").click()
    expect(el("Plan")).to_contain_text("Printed tasks + Battery monitor")
    assert fits()
    with tempfile.TemporaryDirectory() as d:
        with p.expect_download() as download:
            el("Save").click()
        path=Path(d)/"review.json"
        download.value.save_as(path)
        doc=json.loads(path.read_bytes())
        assert doc["data"]["situations"][1]["scores"]==["+","-","+"]
        el("Goal").fill("A different objective")
        expect(el("Grid select").first).to_have_value("?")
        el("Upload").set_input_files(path)
        expect(el("Plan")).to_contain_text("Printed tasks + Battery monitor")
        doc["data"]["situations"][0]["scores"][0]="bogus"
        path.write_text(json.dumps(doc))
        el("Upload").set_input_files(path)
        expect(el("Error")).to_contain_text("Could not load")
        expect(el("Goal")).to_have_value("Keep a class going through a service outage.")
    notes=el("Grid details").last.locator("input").last
    notes.evaluate("""e => {e.value='界'.repeat(171000);e.dispatchEvent(new Event('input'))}""")
    el("Run").click()
    el("Save").click()
    expect(el("Error")).to_contain_text("Shorten the notes")
    assert not errors, errors
    print(p.viewport_size["width"],"px · public replay, parser, filters, team choice, new evidence, custom save + restore passed")


if __name__=="__main__":
    server=viewer.ThreadingHTTPServer(("127.0.0.1",0),viewer.UI)
    threading.Thread(target=server.serve_forever,daemon=True).start()
    try:
        with sync_playwright() as pw:
            b=pw.chromium.launch(channel="chrome",headless=True)
            for width in (320,390,1240):
                p=b.new_page(viewport={"width":width,"height":880},is_mobile=width<500,has_touch=width<500)
                exercise(p, (ROOT.parent/"outputs"/"Challenge-an-answer.html").as_uri() if width==320
                         else f"http://127.0.0.1:{server.server_port}/#review")
                p.close()
            b.close()
    finally:
        server.shutdown()
        server.server_close()

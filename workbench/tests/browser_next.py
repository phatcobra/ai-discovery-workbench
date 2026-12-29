"""Exercise dynamic plans, reports and custom measurements without requests."""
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
    f = lambda s: p.locator("#nc"+s)
    if url.endswith("/"):
        p.click("#learnSolve")
        p.click("#psNextCheck")
    expect(f("Now")).to_contain_text("Is hub B open?")
    expect(f("Counts b")).to_have_text(["6","7","10"])
    expect(f("Explain")).to_contain_text("6,208,428 random plans")
    f("Yes").click()
    expect(f("Now")).to_contain_text("Is hub E open?")
    f("One").click()
    expect(f("Now")).to_contain_text("Passed the simulation")
    expect(f("Now")).to_contain_text("S → C → E → T")
    f("Choice").select_option("3")
    expect(f("Witness")).to_contain_text("This route works.")
    expect(f("Now")).to_contain_text("S → C → E → T")
    f("Two").click()
    expect(f("Now")).to_contain_text("Failed the simulation")
    assert f("Steps .ncFalse").count()==2
    f("Copied").click()
    expect(f("Now")).to_contain_text("2 wrong reports from 1 source")
    expect(f("Now")).to_contain_text("Passed the simulation")
    f("Errors").select_option("2")
    expect(f("Counts b")).to_have_text(["9","11","16"])
    f("Two").click()
    expect(f("Now")).to_contain_text("Passed the simulation")
    f("Three").click()
    expect(f("Now")).to_contain_text("Failed the simulation")
    f("Replay summary").click()
    expect(f("PairResult")).to_contain_text("recovered 88")
    expect(f("PairResult")).to_contain_text("215 open")
    f("Errors").select_option("1")
    f("Two").click()
    with p.expect_download() as saved:
        f("Save").click()
    def load(raw):
        f("Open").set_input_files({"name":"a.json","mimeType":"application/json","buffer":raw})
    raw=saved.value.path().read_bytes()
    f("Kits").click()
    expect(f("Counts b")).to_have_text(["4","5","5"])
    f("Errors").select_option("0")
    expect(f("Counts b")).to_have_text(["2","2","2"])
    load(raw)
    expect(f("Now")).to_contain_text("Failed the simulation")
    f("Compare summary").click()
    expect(f("Models")).to_contain_text("all 22")
    expect(f("Models")).to_contain_text("3 working trios")
    f("Failure summary").click()
    expect(f("Stress")).to_contain_text("88 failed")
    assert fits()
    f("Pressure").click()
    expect(p.locator("#osLead")).to_contain_text("97 wrong")
    expect(p.locator("#osLead")).to_contain_text("6 wrong after")
    expect(p.locator("#osFailure option")).to_have_count(6)
    p.select_option("#osTurn","authority")
    expect(p.locator("#osFailure option")).to_have_count(23)
    p.select_option("#osReader","archive")
    expect(p.locator("#osFailure option")).to_have_count(18)
    p.select_option("#osTurn","first")
    expect(p.locator("#osFailure")).to_be_disabled()
    assert fits()
    el("NextTab").click()
    p.click("#duoBox>summary")
    p.fill("#duoLimit","4")
    expect(p.locator("#duoBudget")).to_contain_text("15 adaptive")
    p.click("#duoSetup>summary")
    p.locator("#duoNames input").first.fill("Printer")
    p.locator("#duoNames input").nth(3).fill("Desk")
    p.click("#duoGo")
    expect(p.locator("#duoLive")).to_contain_text("Printer")
    for i in range(10):
        p.fill("#duoSource",f"Source {i}")
        p.click("#duoOpen")
        if i==0:
            p.fill("#duoSource","source 0")
            p.click("#duoOpen")
            expect(p.locator("#duoProblem")).to_contain_text("new original source")
    expect(p.locator("#duoLive")).to_contain_text("Printer + Desk")
    with p.expect_download() as pr_saved:
        p.click("#duoSave")
    p.click("#duoDefault")
    p.locator("#duoLoad").set_input_files(pr_saved.value.path())
    expect(p.locator("#duoLive")).to_contain_text("Printer + Desk")
    assert fits()
    f("Own").click()
    el("Blank").click()
    el("Goal").fill("Get a working classroom")
    for j, name in enumerate(["Main room","Backup room"]):
        el("Options input").nth(j).fill(name)
    el("Cap").select_option("2")
    el("New").click()
    for j,(s,marks) in enumerate([("East outage","-+"),("West outage","+-")]):
        row=el("Grid details").nth(j)
        if not row.evaluate("e=>e.open"):
            row.locator("summary").click()
        row.locator("input").nth(0).fill(s)
        row.locator("input").nth(1).fill("Test "+str(j+1))
        for i,val in enumerate(marks):
            row.locator("select").nth(i).select_option(val)
    el("Run").click()
    el("Measure").click()
    f("Inputs input").fill("Is the east power light off?")
    f("Build").click()
    expect(f("Error")).to_contain_text("Mark yes")
    f("Inputs select").first.select_option("1")
    f("Inputs select").last.select_option("0")
    f("Build").click()
    expect(f("Counts b")).to_have_text(["3","3","3"])
    f("Yes").click()
    expect(f("Error")).to_contain_text("source")
    def record(choice,src,parent="new"):
        f("Source").fill(src)
        if f("Parent").is_visible():
            f("Parent").select_option(parent)
        f(choice).click()
    record("Skip","Locked")
    expect(f("Now")).to_contain_text("No guaranteed choice")
    f("Undo").click()
    record("Yes","Meter 1")
    record("Yes","METER 1")
    expect(f("Error")).to_contain_text("fresh observation")
    record("Yes","Copied on a screenshot","0")
    expect(f("Ask")).to_be_visible()
    expect(f("Now")).to_contain_text("At most 2")
    f("Undo").click()
    record("No","Meter 2")
    expect(f("Now")).to_contain_text("At most 1")
    assert fits()
    with p.expect_download() as saved:
        f("Save").click()
    raw=saved.value.path().read_bytes()
    f("Route").click()
    load(raw)
    expect(f("Now")).to_contain_text("At most 1")
    record("Yes","Meter 3")
    expect(f("Now")).to_contain_text("Backup room")
    expect(f("Witness")).to_contain_text("Fails in every")
    f("Choice").select_option("1")
    expect(f("Witness")).to_contain_text("Works across")
    bad=json.loads(raw)
    bad["events"][1]["q"]=3
    load(json.dumps(bad).encode())
    expect(f("Error")).to_contain_text("Cannot read")
    expect(f("Now")).to_contain_text("Backup room")
    f("Edit").click()
    f("Inputs input").fill("Changed fact")
    expect(f("Inputs select").first).to_have_value("")
    assert fits()
    assert not errors, errors
    print(p.viewport_size["width"],"px · checks, false reports, custom inputs, conflict, source audit, restore and refusal passed")


if __name__=="__main__":
    server=viewer.ThreadingHTTPServer(("127.0.0.1",0),viewer.UI)
    threading.Thread(target=server.serve_forever,daemon=True).start()
    try:
        with sync_playwright() as pw:
            b=pw.chromium.launch(channel="chrome",headless=True)
            for width in (320,390,1240):
                p=b.new_page(viewport={"width":width,"height":880},is_mobile=width<500,has_touch=width<500)
                exercise(p, (ROOT.parent/"outputs"/"What-to-check-next.html").as_uri() if width==320
                         else f"http://127.0.0.1:{server.server_port}/"+("#checks" if width==1240 else ""))
                p.close()
            b.close()
    finally:
        server.shutdown()
        server.server_close()

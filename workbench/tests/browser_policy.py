"""Run the offline policy editor with real browser events and no model requests."""
import json
import sys
import tempfile
import threading
from pathlib import Path

from playwright.sync_api import expect, sync_playwright

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0,str(ROOT))
import viewer


def exercise(p,url,folder):
    p.set_default_timeout(5000)
    errors=[]
    p.on("pageerror",lambda e: errors.append(str(e)))
    p.on("dialog",lambda d: d.accept())
    def block(r):
        if r.request.method=="GET" and r.request.url.startswith(url.split("#")[0]):
            return r.continue_()
        errors.append(r.request.method)
        return r.abort()
    p.route("**/*",block)
    p.goto(url)
    el=lambda key:p.locator("#ap"+key)
    def fits():
        assert p.evaluate("document.documentElement.scrollWidth <= innerWidth+1")
    if url.endswith("/"):
        p.click("#learnSolve")
        p.click("#psGrow")
        p.click("#psExample")
        p.click("#psBegin")
        p.click("#psToAction")
        expect(el("From")).to_contain_text("No outcome")
        assert "24 guests" in el("Goal").input_value()
        assert el("Actions details").count()>=2
        expect(el("Results")).to_be_hidden()
        el("Return").click()
        expect(p.locator("#psWork")).to_be_visible()
        p.click("#psHome")
        p.click("#psAction")
        el("Example").click()
        el("Trial>summary").click()
        el("Draft").click()
        assert "6 → Deliver" in p.input_value("#psMore")
        p.click("#psNext")
        expect(p.locator("#psRound")).to_contain_text("Round 2")
        candidate=p.locator(".psCard").filter(has_text="6 → Deliver").first
        expect(candidate).to_have_attribute("data-check","unknown")
        expect(p.locator(".psCard[data-check=pass]")).to_have_count(0)
        p.click("#psHome")
        p.click("#psAction")
    expect(el("Headline")).to_contain_text("5 min")
    expect(el("Scores")).to_contain_text("6 min")
    assert el("Outcome option").count()==4
    for j in range(4):
        el("Outcome").select_option(str(j))
        el("Path button").click()
        expect(el("Path")).to_contain_text(f"Target reached · {j+2} min")
        el("Back").click()
    el("Worst").click()
    expect(el("Path")).to_contain_text("Target reached · 5 min")
    el("Pick").select_option("1")
    expect(el("Path")).to_contain_text("Target reached · 6 min")
    el("Remove").select_option("2")
    expect(el("Claim")).to_contain_text("without")
    el("Use").click()
    expect(el("Path")).to_contain_text("reserved")
    el("Study>summary").click()
    expect(el("Sweep")).to_contain_text("195 of 4,320")
    el("Filter").select_option("usual")
    expect(el("Variant")).to_contain_text("2639")
    el("Prev").click()
    el("Filter").select_option("mix")
    fits()
    el("LoadVariant").click()
    expect(el("Headline")).to_contain_text("5.5 min")
    expect(el("Scores")).to_contain_text("No guarantee")
    el("Remove").select_option("2")
    expect(el("Claim")).to_contain_text("needs this step")
    el("Edit>summary").click()
    el("Limit").fill("10")
    expect(el("Results")).to_be_hidden()
    el("Run").click()
    expect(el("Headline")).to_contain_text("No guaranteed plan")
    expect(el("Play")).to_be_hidden()
    el("Blank").click()
    el("Goal").fill("Finish two prints <b>today</b>")
    el("Unit").fill("ticks")
    el("Limit").fill("4")
    el("ReadCost").fill("1")
    def fillrow(row,values):
        fields=row.locator("input:not([type=checkbox])")
        assert fields.count()==len(values)
        for i,v in enumerate(values):
            fields.nth(i).fill(str(v))
    fillrow(el("Stocks>div").nth(0),["Blank sheets",2,0,2])
    el("MoreStock").click()
    fillrow(el("Stocks>div").nth(1),["Prints",0,2,2])
    first=el("Actions details").first
    first.locator("summary").click()
    fillrow(first,["Print one",2,1,0,0,1])
    el("MoreAction").click()
    second=el("Actions details").nth(1)
    second.locator("input[type=checkbox]").nth(1).check()
    fillrow(second,["Print the pair",1,2,0,0,0,2,1])
    el("Run").click()
    expect(el("Headline")).to_contain_text("4 ticks")
    expect(el("Headline")).to_contain_text("<b>today</b>")
    assert el("Headline b").count()==0
    expect(el("Worst")).to_be_disabled()
    expect(el("Path")).to_contain_text("Print one × 2")
    el("Remove").select_option("0")
    expect(el("Claim")).to_contain_text("needs this step")
    with p.expect_download() as download:
        el("Save").click()
    file=folder/"policy.json"
    download.value.save_as(file)
    el("Edit>summary").click()
    first.locator("summary").click()
    first.locator("input[type=checkbox]").first.check()
    el("Run").click()
    expect(el("Headline")).to_contain_text("No guaranteed plan")
    el("File").set_input_files(file)
    expect(el("Saved")).to_contain_text("Recalculated")
    expect(el("Headline")).to_contain_text("4 ticks")
    v=json.loads(file.read_text("utf8"))
    v["summary"]["best"]=1
    file.write_text(json.dumps(v),encoding="utf8")
    el("File").set_input_files(file)
    expect(el("Issue")).to_contain_text("Cannot verify")
    expect(el("Headline")).to_contain_text("4 ticks")
    fits()
    el("Remove").select_option("0")
    el("Pressure").click()
    expect(p.locator("#pfKey")).to_have_value("N")
    p.click("#pfBuild")
    prompts=p.locator("#pfDetails textarea")
    for i in range(2):
        text=prompts.nth(i).input_value()
        assert "today" not in text and "Step 1 " not in text and "Step 2 " in text
        assert "Exhaustive" not in text and ["YES.","NO."][i] in text
    fits()
    assert not errors,errors
    print(p.viewport_size["width"],"px example, path, batch comparison, custom policy, exclusion, save, tamper and pressure passed")


if __name__=="__main__":
    server=viewer.ThreadingHTTPServer(("127.0.0.1",0),viewer.UI)
    threading.Thread(target=server.serve_forever,daemon=True).start()
    try:
        base=f"http://127.0.0.1:{server.server_port}/"
        with sync_playwright() as pw,tempfile.TemporaryDirectory() as folder:
            browser=pw.chromium.launch(channel="chrome",headless=True)
            for width,url in [(320,(ROOT.parent/"outputs"/"Plan-for-surprises.html").as_uri()),(390,base),(1240,base+"#policy")]:
                p=browser.new_page(viewport={"width":width,"height":920},has_touch=width<500,is_mobile=width<500)
                exercise(p,url,Path(folder))
                p.close()
            browser.close()
    finally:
        server.shutdown()
        server.server_close()

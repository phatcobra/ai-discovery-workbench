"""Complete mobile workflow and conservation of recorded results. Never contacts a provider."""
import json
import sys
import tempfile
import threading
from pathlib import Path

from playwright.sync_api import expect, sync_playwright

ROOT=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(ROOT))
import viewer


def exercise(p,url,preview=None):
    p.set_default_timeout(6500)
    errors=[]
    p.on("pageerror",lambda e:errors.append(str(e)))
    def route(r):
        if r.request.method=="GET" and r.request.url.startswith(url.split("#")[0]):
            return r.continue_()
        errors.append(r.request.method)
        r.abort()
    p.route("**/*",route)
    p.goto(url)
    if url.endswith("/"):p.click("#learnFamilies")
    el=p.locator
    expect(el("#fmLead")).to_be_visible()
    record=json.loads((ROOT/"family-corrected.json").read_bytes())
    assert el("#fmRank .fmRail").count()==9
    if preview:p.screenshot(path=str(preview))
    assert p.evaluate("document.documentElement.scrollWidth<=innerWidth+1")
    p.get_by_text("Build a team from saved answers",exact=True).click()
    p.click("#fmFew")
    assert 0<el("#fmTeamList input:checked").count()<=9
    p.click("#fmAll")
    assert el("#fmTeamList input:checked").count()==9
    el("#fmTeamList input").first.uncheck()
    expect(el("#fmCustom")).to_contain_text("8 selected")
    for measure in ["patterns","exclusive","assisted","codes"]:
        p.select_option("#fmMeasure",measure)
        numbers=list(map(int,el("#fmRank strong:nth-child(2)").all_text_contents()))
        assert numbers==sorted([record["scores"][k][measure] for k in record["plan"]["models"]],reverse=True)
    for t in ["stock","news","routes"]:
        p.select_option("#fmTask",t)
        assert el("#fmWhich").input_value()==t
        for k in [*record["plan"]["models"],"relay","solo","pool"]:
            p.select_option("#fmWho",k)
            if k!="solo":p.select_option("#fmSources","all")
            for c in el("#fmScenario option").all_text_contents():
                p.select_option("#fmScenario",c)
                assert p.inner_text("#fmChoice").startswith(("Keep ","Switch ","The usual plan"))
    p.select_option("#fmWho","relay")
    p.click("#fmTrace > summary")
    el("#fmHistory summary").first.click()
    assert record["runs"]["relay"]["routes"][0]["prompt"] in el("#fmHistory pre").first.text_content()
    p.click("#fmVerify")
    expect(el("#fmStatus")).to_contain_text("Matched",timeout=15000)
    with tempfile.TemporaryDirectory() as folder:
        with p.expect_download() as file:p.click("#fmDownload")
        path=Path(folder)/"family.json"
        file.value.save_as(path)
        assert json.loads(path.read_bytes())==record
    p.click("#fmChoose")
    expect(el("#selLead")).to_contain_text("195")
    if preview:
        p.evaluate("scrollTo(0,0)")
        p.screenshot(path=str(Path(preview).with_name("Switching-results.png")))
    p.click("#selExample")
    p.click("#selRun")
    expect(el("#selOutput")).to_contain_text("Selector choice")
    p.click("#sBack")
    p.click("#sCheckClaimOpen")
    p.click("#ccExample")
    expect(el("#ccVerdict")).to_have_text("YES")
    p.click("#ccClear")
    p.fill("#ccLeft","(19 + 8) / 2");p.fill("#ccRight","13.5")
    p.select_option("#ccOp","=")
    p.fill("#ccUnit","minutes");p.fill("#ccSource","Two recorded trials")
    p.select_option("#ccYes","YES");p.select_option("#ccNo","NO")
    p.click("#ccCheck")
    expect(el("#ccVerdict")).to_have_text("YES")
    p.fill("#ccLeft","1/0");p.click("#ccCheck")
    expect(el("#ccVerdict")).to_have_text("UNKNOWN")
    assert p.evaluate("document.documentElement.scrollWidth<=innerWidth+1")
    assert not errors,errors
    print(p.viewport_size["width"],"px passed. Model ranks, every switch, audit, export, selector and claim check.")

def main():
    server=viewer.ThreadingHTTPServer(("127.0.0.1",0),viewer.UI)
    threading.Thread(target=server.serve_forever,daemon=True).start()
    home=f"http://127.0.0.1:{server.server_port}/"
    try:
        with sync_playwright() as pw:
            b=pw.chromium.launch(channel="chrome",headless=True)
            for width,url in [(320,(ROOT.parent/"outputs"/"Compare-nine-models.html").as_uri()),(390,home),(1240,home+"#families")]:
                p=b.new_page(viewport={"width": width,"height": 930},has_touch=width<500,is_mobile=width<500)
                exercise(p,url)
                p.close()
            b.close()
    finally:
        server.shutdown();server.server_close()

if __name__=="__main__":main()

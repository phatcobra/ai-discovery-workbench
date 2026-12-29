"""End-to-end checks of the recorded experiment. Never submit a model request."""
import json
import sys
import tempfile
import threading
from pathlib import Path

from playwright.sync_api import expect, sync_playwright

ROOT=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(ROOT))
import viewer


def exercise(page,url,preview=None):
    page.set_default_timeout(8000)
    errors=[]
    def route(req):
        if req.request.method=="GET" and req.request.url.startswith(url.split("#")[0]):
            return req.continue_()
        errors.append(req.request.method)
        req.abort()
    page.route("**/*",route)
    page.on("pageerror",lambda e:errors.append(str(e)))
    page.goto(url)
    if url.endswith("/"):
        page.click("#learnTransfer")
    el=page.locator
    expect(el("#trAnswer")).to_be_visible()
    assert "6,142" in page.inner_text("#trScores")
    assert "11,520" in page.inner_text("#trSize")
    assert page.inner_text("#trOnlyCount")=="87"
    assert page.inner_text("#trReverseCount")=="119"
    if preview:page.screenshot(path=str(preview))
    page.click("#trOnly")
    assert "OF 87" in page.inner_text("#trAt").upper()
    assert el("#trChosen .trHit").count()==1
    page.click("#trNext")
    page.click("#trPrev")
    page.click("#trReverse")
    assert el("#trChosen .trMiss").count()==1
    page.select_option("#trKind","novel")
    assert "1,129" in page.inner_text("#trAt")
    page.get_by_text("See the same unusual choice win and lose",exact=True).click()
    page.click("#trKitchenWin")
    assert "P024 / 1" in page.inner_text("#trAt") and "Grain 23" in page.inner_text("#trFacts")
    assert "Nut bars" in el("#trChosen .trHit").inner_text()
    page.click("#trKitchenLoss")
    assert "P024 / 10" in page.inner_text("#trAt") and "Nuts 16" in page.inner_text("#trFacts")
    assert "Nut bars" in el("#trChosen .trMiss").inner_text()
    page.select_option("#trDomain","all")
    page.get_by_text("Compare with one method",exact=True).click()
    for j in range(1,5):
        page.select_option("#trAgainst",str(j))
        assert "points" in page.inner_text("#trBand")
    for family in el("#trDomain option").all_text_contents()[1:-1]:
        page.select_option("#trDomain",family)
        assert "1,920" in page.inner_text("#trPossible")
    page.click("#trInspect")
    assert "58" in page.inner_text("#trScores")
    page.get_by_text("See the frozen search rule",exact=True).click()
    assert "Guests" in page.inner_text("#trTree")
    page.get_by_text("How the simulator checked this",exact=True).click()
    assert "seat" in page.inner_text("#trAssume")
    page.click("#trVerify")
    expect(el("#trStatus")).to_contain_text("11,616")
    with tempfile.TemporaryDirectory() as folder:
        with page.expect_download() as data:
            page.click("#trExport")
        path=Path(folder)/"report.json"
        data.value.save_as(path)
        assert json.loads(path.read_bytes())==json.loads((ROOT/"transfer-results.json").read_bytes())
        page.click("#qpOpen")
        pressure=json.loads((ROOT/"transfer-pressure.json").read_bytes())
        assert el("#qpChoice option").count()==6
        for i,c in enumerate(pressure["plan"]["cases"]):
            page.select_option("#qpChoice",str(i))
            assert c[2]==page.inner_text("#qpFacts")
            assert c[4] in page.inner_text("#qpKey")
            for arm in ("ordinary","prompted"):
                assert pressure["summary"][arm]["cases"][i]["pattern"] in page.inner_text("#qpAnswers")
        page.get_by_text("Read exact requests and replies",exact=True).click()
        assert el("#qpRaw details").count()==4
        el("#qpRaw summary").first.click()
        assert pressure["plan"]["cases"][-1][2] in page.inner_text("#qpRaw")
        with page.expect_download() as data:
            page.click("#qpExport")
        data.value.save_as(path)
        assert json.loads(path.read_bytes())==pressure
        page.click("#qpBack")
    assert page.evaluate("document.documentElement.scrollWidth<=innerWidth+1")
    page.click("#sBack")
    page.click("#sPersonalOpen")
    page.click("#psTransfer")
    expect(el("#trAnswer")).to_be_visible()
    assert not errors,errors
    print("Passed",page.viewport_size["width"],"pixels. Results, filters, decisions, all comparisons, replay, export and return.")

def main():
    server=viewer.ThreadingHTTPServer(("127.0.0.1",0),viewer.UI)
    threading.Thread(target=server.serve_forever,daemon=True).start()
    home=f"http://127.0.0.1:{server.server_port}/"
    file=(ROOT.parent/"outputs"/"New-problems.html").as_uri()
    try:
        with sync_playwright() as pw:
            browser=pw.chromium.launch(channel="chrome",headless=True)
            for url,width in ((home+"#transfer",390),(file,320),(home,412)):
                p=browser.new_page(viewport={"width": width,"height": 890},is_mobile=True,has_touch=True)
                exercise(p,url)
                p.close()
            browser.close()
    finally:
        server.shutdown()
        server.server_close()

if __name__=="__main__":main()

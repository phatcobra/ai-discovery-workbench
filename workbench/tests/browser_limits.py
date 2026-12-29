"""Local browser acceptance test. No interface may make a provider request."""
import json
import sys
import threading
from pathlib import Path
from tempfile import TemporaryDirectory

from playwright.sync_api import expect, sync_playwright

ROOT=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(ROOT))
import viewer


def exercise(page,url,tmp):
    errors=[]
    base=url.split("#")[0]
    def allow(route):
        if route.request.method=="GET" and route.request.url.startswith(base):
            return route.continue_()
        errors.append(route.request.method)
        return route.abort()
    page.set_default_timeout(7000)
    page.on("dialog",lambda d:d.accept())
    page.on("pageerror",lambda e:errors.append(str(e)))
    page.route("**/*",allow)
    page.goto(url)
    e=page.locator
    def fits():
        assert page.evaluate("document.documentElement.scrollWidth<=innerWidth+1")
    expect(e("#lmBars b")).to_have_text(["0 / 8","3 / 8","6 / 8"])
    expect(e("#lmPick option")).to_have_count(24)
    expect(e("#lmFollow")).to_contain_text("only success among these 3 methods in 7 cases")
    e("#lmFollow summary").first.click()
    expect(e("#lmFollow")).to_contain_text("M005 worked in 5")
    e("#lmFollow summary").first.click()
    fits()
    e("#lmPrior > summary").click()
    expect(e("#lmMiss option")).to_have_count(177)
    for category in ("needs","no guarantee"):
        option=e("#lmMiss option").filter(has_text=category).first
        e("#lmMiss").select_option(option.get_attribute("value"))
        e("#lmMissOpen").click()
        expect(e("#lmPrior")).to_contain_text("The smallest budget" if category=="needs" else "through 60 units")
    e("#lmPrior > summary").click()
    for i in (0,2,3,4,5,6,7,1):
        e("#lmTask").select_option(str(i))
        e("#lmWalk").click()
        expect(e("#lmResult")).to_contain_text(f"Challenge {i+1} of 8")
        if i in (3,5):
            expect(e("#lmResult .lmVerdict")).to_contain_text("No guaranteed solution")
        elif i in (1,4,7):
            expect(e("#lmResult .lmVerdict")).to_contain_text("A check can")
        fits()
    expect(e("#lmResult .rwChoice")).to_have_count(4)
    for branch in range(4):
        e("#lmResult .rwChoice").nth(branch).click()
        expect(e("#lmResult .rwFinish")).to_be_visible()
        e("#lmResult .rwRestart").click()
    with page.expect_download() as pending:
        e("#lmResult .lmDownload").click()
    file=tmp/"audit.json"
    pending.value.save_as(file)
    result=json.loads(file.read_bytes())
    assert result["calculation"]["fixed"]["wins"]=="0"
    assert result["calculation"]["feedback"]["best"]==8
    assert "cuff" not in json.dumps(result["calculation"]).lower()
    e("#lmMine").click()
    page.fill("#apGoal","My professor says this needs 60 minutes. Test it.")
    page.fill("#apUnit","minutes")
    page.fill("#apLimit","10")
    for box,values in [("#apStocks > div",["Cards",0,8,12]),("#apActions details",["Make one",1,0,1])]:
        fields=e(box).first.locator("input:not([type=checkbox])")
        for i,v in enumerate(values):
            fields.nth(i).fill(str(v))
    page.click("#apBlind")
    page.click("#lmSetup .lmCheck")
    expect(e("#lmSetup .lmCounts")).to_contain_text("1 successful fixed")
    expect(e("#lmSetup .rwStep")).to_have_count(8)
    expect(e("#lmSetup .lmVerdict")).to_contain_text("A fixed plan works")
    fits()
    page.click("#lmSetup summary:text('Test an AI')")
    which=page.viewport_size["width"]%3==2
    e("#lmSetup .lmPressure").nth(int(which)).click()
    expect(e("#pfKey")).to_have_value("N" if which else "Y")
    q=e("#pfQuestion").input_value()
    assert "at most "+("7" if which else "8")+"?" in q
    page.click("#pfBuild")
    for sel in ["#pfClean","#pfDetails textarea"]:
        for prompt in e(sel).all():
            text=prompt.input_value()
            assert q in text
            assert all(s not in text for s in ("professor","Exact worst-case","Exhaustive search","Cards","Make one"))
    fits()
    assert not errors,errors
    print(page.viewport_size["width"],"px, 8 challenges, 4 branches, 24 comparisons, misses, export, 8-step custom problem and blind pressure handoff passed")


if __name__=="__main__":
    with viewer.ThreadingHTTPServer(("127.0.0.1",0),viewer.UI) as server,sync_playwright() as pw,TemporaryDirectory() as tmp:
        threading.Thread(target=server.serve_forever,daemon=True).start()
        try:
            base=f"http://127.0.0.1:{server.server_port}/#limits"
            offline=(ROOT.parent/"outputs"/"Every-affordable-route.html").as_uri()
            browser=pw.chromium.launch(channel="chrome",headless=True)
            for width,url in [(320,offline),(390,base),(1240,base)]:
                page=browser.new_page(viewport={"width":width,"height":920},is_mobile=width<500,has_touch=width<500)
                exercise(page,url,Path(tmp))
                page.close()
            browser.close()
        finally:
            server.shutdown()

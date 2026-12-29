"""Test anonymous search and the exact calculator with remote calls blocked."""
import json
import sys
import threading
from pathlib import Path

from playwright.sync_api import expect, sync_playwright

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
import viewer


def exercise(page,url):
    faults=[]
    page.set_default_timeout(7000)
    page.on("pageerror", lambda e:faults.append(str(e)))
    page.on("dialog", lambda d:d.accept())
    def block(route):
        r=route.request
        if r.method=="GET" and r.url.startswith(url.split("#")[0]) and "/api/discovery" not in r.url:
            return route.continue_()
        faults.append(r.method)
        route.abort()
    page.route("**/*",block)
    page.goto(url)
    get=lambda key:page.locator("#res"+key)
    fits=lambda:page.evaluate("document.documentElement.scrollWidth <= innerWidth+1")
    if url.endswith("#recheck"):
        page.locator("#rcShowRescue").click()
    expect(get("Wins")).to_be_visible()
    expect(get("Wins")).to_contain_text("21 of 25")
    expect(get("Chart")).to_contain_text("30 misses")
    get("Votes").locator("summary").click()
    expect(get("VoteCounts")).to_contain_text("358 of 2,043")
    expect(get("VoteCounts")).to_contain_text("right 22 times")
    assert page.evaluate("""[...document.querySelectorAll('#rcRescue [id]')].every(e=>document.querySelectorAll('#'+e.id).length===1)""")
    get("Why").locator("summary").click()
    expect(get("Why")).to_contain_text("1, 3, 4 and 6")
    get("More").locator("summary").click()
    expect(get("Table").locator(".resEntry")).to_have_count(25)
    assert fits()
    get("Own").click()
    get("Run").click()
    expect(get("Fit")).to_contain_text("8 of 258")
    expect(get("Details")).to_be_hidden()
    expect(get("Outcome")).to_be_hidden()
    get("Yes").click()
    expect(get("Outcome")).to_contain_text("1 of 8")
    expect(get("Rules").locator(".resEntry").first).to_contain_text("gaps allowed")
    assert fits()
    with page.expect_download() as download:
        get("Download").click()
    doc=json.loads(Path(download.value.path()).read_bytes())
    assert len(doc["run"]["trials"])==258 and doc["result"]["right"]==1
    get("Probe").fill("")
    expect(get("RunPanel")).to_be_hidden()
    get("Run").click()
    expect(get("Fit")).to_contain_text("001")
    get("Unknown").click()
    expect(get("Outcome")).to_contain_text("No grade")
    get("Rows").fill("0 1\n0 0")
    get("Run").click()
    expect(get("Err")).to_contain_text("Opposite")
    get("Rows").fill("0 0\n1 0\n00 0\n11 0\n01 1\n10 1\n101 0\n010 0")
    get("Run").click()
    expect(get("Fit")).to_contain_text("No rule")
    expect(get("Challenge")).to_be_hidden()
    get("Alpha").select_option("012")
    get("Rows").fill("0 0\n1 0\n2 1\n12 1\n21 0\n22 1\n02 1")
    get("Probe").fill("102")
    get("Run").click()
    expect(get("Fit")).to_contain_text("1 of 986")
    get("No").click()
    expect(get("Outcome")).to_contain_text("0 of 1")
    expect(get("Rules")).to_contain_text("2 at the end")
    assert fits()
    get("TabResults").click()
    get("ToMath").click()
    get("Check").click()
    expect(get("Numbers")).to_contain_text("-6.5408859e+20")
    expect(get("Numbers")).to_contain_text("+5.4280477e-9")
    for i in range(1,4):
        get("Witness").select_option(str(i))
        get("Check").click()
        expect(get("Numbers")).to_contain_text("Entered answer · miss")
        expect(get("Numbers")).to_contain_text("Fraction search · pass")
        assert fits()
    get("Coeffs").fill("-5 2")
    get("Claim").fill("5/2")
    expect(get("Numbers")).to_be_empty()
    get("Check").click()
    expect(get("Numbers")).to_contain_text("Entered answer · pass")
    expect(get("Numbers")).not_to_contain_text("Reconstructed")
    get("Claim").fill("1/0")
    get("Check").click()
    expect(get("MathErr")).to_contain_text("denominator")
    expect(get("Numbers")).to_be_empty()
    get("Witness").select_option("sqrt")
    get("Check").click()
    expect(get("Numbers")).to_contain_text("Entered answer · miss")
    get("Claim").fill("1.41421356237")
    get("Check").click()
    expect(get("Numbers")).to_contain_text("Entered answer · pass")
    get("Coeffs").fill("9 -6 1")
    get("Claim").fill("3")
    get("Check").click()
    expect(get("Numbers")).to_contain_text("No answer found")
    expect(get("Numbers")).to_contain_text("Entered answer · pass")
    assert fits() and not faults,faults
    print(page.viewport_size["width"],"px · anonymous trial, export, test exceptions and exact checker passed")

if __name__=="__main__":
    with viewer.ThreadingHTTPServer(("127.0.0.1",0),viewer.UI) as server,sync_playwright() as pw:
        threading.Thread(target=server.serve_forever,daemon=True).start()
        try:
            browser=pw.chromium.launch(channel="chrome",headless=True)
            base=f"http://127.0.0.1:{server.server_port}/"
            for width,url in [(320,(ROOT.parent/"outputs"/"Find-a-rule.html").as_uri()),
                              (390,base+"#rescue"),(1240,base+"#recheck")]:
                page=browser.new_page(viewport={"width": width,"height": 880},
                                      is_mobile=width<500,has_touch=width<500)
                exercise(page,url)
                page.close()
            browser.close()
        finally:
            server.shutdown()







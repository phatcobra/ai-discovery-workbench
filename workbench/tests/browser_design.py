"""Phone layout, user-authored plans, exact evidence gates and offline replay."""
import json
import sys
import tempfile
import threading
from pathlib import Path

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
import viewer


def check(browser, url, width, temp):
    page=browser.new_page(viewport={"width":width,"height":790},is_mobile=True,has_touch=True)
    page.set_default_timeout(5500)
    errors,external=[],[]
    page.on("pageerror",lambda e:errors.append(str(e)))
    def restrict(route):
        if route.request.method=="GET" and route.request.url.startswith(url.split("#")[0]):
            return route.continue_()
        external.append(route.request.url)
        route.abort()
    page.route("**/*",restrict)
    page.goto(url)
    def click(name):page.click("#ds"+name)
    def fill(name,value):page.fill("#ds"+name,value)
    def content(name):return page.inner_text("#ds"+name)
    def fits():assert page.evaluate("document.documentElement.scrollWidth<=innerWidth+1")
    def record(value,source):
        fill("Value",value);fill("Source",source);click("Record")
        page.locator("#dsForm").wait_for(state="hidden")
    page.click("#sDesignOpen")
    fits()
    click("Demo")
    page.locator("#dsConditional").wait_for()
    assert "14 observations" in content("Summary")
    page.click("#dsConditional summary")
    assert "180" in content("Map") and "240" in content("Map")
    assert "No alternative" in content("Verdict")
    fits()
    click("New")
    page.once("dialog",lambda dialog:dialog.accept())
    click("Clear")
    fill("Task","Reduce food waste at the end of the day.")
    fill("Test","Weigh leftovers at 6 pm. Use the same menu and the same number of orders.")
    fill("Name","Leftovers (kg)");fill("Target","0.35")
    fill("Cases","Weekday\nWeekend")
    boxes=page.locator("#dsAxes .dsOption")
    for i,(name,choices) in enumerate([("Preparation","One batch\nSmall batches\nBy order"),("Sale","Full price\nEnd-of-day discount")]):
        boxes.nth(i).locator("input").first.fill(name)
        boxes.nth(i).locator("textarea").fill(choices)
    boxes.first.locator('[type="checkbox"]').check()
    click("Preview");page.locator("#dsReview").wait_for()
    page.select_option("#dsBanA","0.2");page.select_option("#dsBanB","1.1")
    click("Ban");page.locator("#dsSpace",has_text="3 allowed").wait_for()
    fits()
    click("Start");page.locator("#dsWork").wait_for()
    assert "3 allowed" in content("Summary") and "2 excluded" in content("Summary")
    assert "No alternative" in content("Verdict")
    assert "By order → End-of-day discount" not in content("Picks")
    assert page.locator("#dsPicks button").count()==3
    page.locator("#dsPicks button").first.click()
    first=content("Plan")
    fill("Value","0.35");click("Record")
    page.locator("#dsError").wait_for()
    assert "source" in content("Error")
    record("0.35","Scale run 1")
    assert "Incomplete 1" in content("Counts")
    page.locator("#dsPicks button").first.click()
    assert page.input_value("#dsScenario")=="1"
    assert content("Plan")==first
    record("0.30","Scale run 2")
    assert "1 alternative passed" in content("Verdict")
    page.select_option("#dsFilter","pass")
    assert page.locator("#dsRows button").count()==1
    page.locator("#dsRows button").first.click()
    page.select_option("#dsScenario","1")
    record("0.3500000000000001","<img src=x onerror=alert(1)>")
    assert "Conflicting results 1" in content("Counts") and "No alternative" in content("Verdict")
    page.select_option("#dsFilter","conflict")
    assert first in content("Rows")
    page.locator("#sDesign summary",has_text="Measurement history").click()
    assert "<img" in content("History") and not page.locator("#dsHistory img").count()
    page.locator("#sDesign summary",has_text="Get a prompt").click()
    assert "0.3500000000000001" in page.input_value("#dsExpand") and "<img" not in page.input_value("#dsExpand")
    fits()
    with page.expect_download() as handle:click("Save")
    path=Path(temp)/("custom"+str(width)+".json")
    handle.value.save_as(path)
    assert len(json.loads(path.read_bytes())["entries"])==3
    click("New")
    fill("Target","0.40");click("Preview")
    page.locator("#dsSpace",has_text="3 allowed").wait_for()
    click("Start");page.locator("#dsWork").wait_for()
    assert "0 observations" in content("Summary")
    page.once("dialog",lambda dialog:dialog.accept());click("New")
    page.locator("#dsImport summary").click()
    bad=json.loads(path.read_bytes());bad["entries"].pop()
    fake=Path(temp)/"truncated.json";fake.write_text(json.dumps(bad),encoding="utf8")
    page.once("dialog",lambda dialog:dialog.accept())
    page.set_input_files("#dsFile",fake)
    page.locator("#dsError",has_text="Cannot open").wait_for()
    page.once("dialog",lambda dialog:dialog.accept())
    page.set_input_files("#dsFile",path)
    page.locator("#dsWork").wait_for()
    assert "Conflicting results 1" in content("Counts")
    assert "3 observations" in content("Summary")
    fits()
    assert not errors and not external,(errors,external)
    print(width,"px, personal choices, pair exclusion, missing/pass/conflict, safe rendering, reset, download and replay OK")
    page.close()


def main():
    desk=viewer.ThreadingHTTPServer(("127.0.0.1",0),viewer.UI)
    threading.Thread(target=desk.serve_forever,daemon=True).start()
    try:
        with sync_playwright() as pw,tempfile.TemporaryDirectory() as tmp:
            browser=pw.chromium.launch(channel="chrome",headless=True)
            check(browser,f"http://127.0.0.1:{desk.server_port}/#search",390,tmp)
            check(browser,(ROOT.parent/"outputs"/"Find-different-solutions.html").as_uri(),320,tmp)
            browser.close()
    finally:
        desk.shutdown();desk.server_close()


if __name__=="__main__":main()

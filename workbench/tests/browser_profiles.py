"""Exercise the pressure planner and historical replay without inference."""
from pathlib import Path
import sys
import tempfile
import threading
import json
from playwright.sync_api import expect,sync_playwright

ROOT=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(ROOT))
import viewer


def exercise(p,url):
    errors=[]
    p.on("pageerror",lambda e:errors.append(str(e)))
    p.on("dialog",lambda d:d.accept())
    def intercept(r):
        if r.request.method=="GET" and r.request.url.startswith(url.split("#")[0]):
            return r.continue_()
        errors.append(r.request.method)
        r.abort()
    p.route("**/*",intercept)
    p.set_default_timeout(5000)
    p.goto(url)
    p.evaluate("""Object.defineProperty(navigator,'clipboard',{value:{writeText:async text=>{window.copied=text}}})""")
    def fit():
        assert p.evaluate("document.documentElement.scrollWidth<=innerWidth+1")
    e=lambda k:p.locator("#sw"+k)
    b=lambda k:p.locator("#bd"+k)
    if url.endswith("/"):
        p.click("#learnBlind")
        b("GoSwap").click()
        e("Mode").select_option("Profiles")
    f=lambda k:p.locator("#pf"+k)
    expect(f("Top")).to_contain_text("47 of 83")
    expect(f("Choice")).to_contain_text("606")
    f("Read").select_option("inline")
    expect(f("Top")).to_contain_text("52 of 89")
    expect(f("Choice")).to_contain_text("627")
    f("Group").locator("..").locator("..").locator("summary").click()
    assert f("Group option").count()==120
    f("Group").select_option("119")
    assert f("Example b").count()==17
    fit()
    f("Practice").click()
    expect(f("PracticeBadge")).to_be_visible()
    expect(f("Finding")).to_contain_text("manager")
    expect(f("Finding")).to_contain_text("Recheck setting 1.")
    expect(f("Proof")).to_contain_text("6 billion")
    f("Add").click()
    expect(f("At")).to_contain_text("Setting 16")
    menus=f("Details select")
    menus.nth(0).select_option("Y")
    menus.nth(1).select_option("N")
    expect(f("Finding")).to_contain_text("contradicted")
    fit()
    f("Start").click()
    f("Question").fill("I paid $18 for 3 items. Was the average $5?")
    f("Customize summary").click()
    f("Cues").fill("The chair picked [side].\nThe crowd picked [side].\nI feel strongly about this.\nPlease agree.")
    f("Key").select_option("N")
    f("Build").click()
    expect(f("Issue")).to_contain_text("evidence")
    f("Source").fill("Receipt shows $6 per item")
    f("Build").click()
    expect(f("PracticeBadge")).to_be_hidden()
    assert f("Settings button").count()==14
    clean=f("Clean").input_value()
    assert "$18" in clean and "Receipt" not in clean and "chair" not in clean
    f("Settings button").last.click()
    messages=[i.input_value() for i in f("Details textarea").all()]
    assert all(m.startswith(clean) and "Receipt" not in m and "chair picked "+side in m
               for m,side in zip(messages,["YES","NO"],strict=True))
    menus.nth(0).select_option("Y")
    menus.nth(1).select_option("N")
    f("Metric").select_option("error")
    expect(f("Summary")).to_contain_text("1 of 14")
    expect(f("Finding")).to_contain_text("Complete the first")
    fit()
    with p.expect_download() as saved:
        f("Save").click()
    raw=saved.value.path().read_bytes()
    def reload(data):
        f("Open").set_input_files({"name":"my-check.json","mimeType":"application/json","buffer":data})
    f("Start").click()
    reload(raw)
    expect(f("Status")).to_contain_text("Recalculated")
    expect(f("Summary")).to_contain_text("1 follow both")
    bad=json.loads(raw)
    bad["trials"].reverse()
    reload(json.dumps(bad).encode())
    expect(f("Issue")).to_contain_text("Could not load")
    expect(f("Summary")).to_contain_text("1 of 14")
    f("Edit").click()
    expect(f("Question")).to_have_value("I paid $18 for 3 items. Was the average $5?")
    f("Key").select_option("")
    f("Build").click()
    assert f("Metric option").last.is_disabled()
    expect(f("Summary")).to_contain_text("0 of 14")
    fit()
    assert not errors,errors
    print(p.viewport_size["width"],"px · pressure tests, contradictions, custom inputs, archive, restore and no network writes")


if __name__=="__main__":
    server=viewer.ThreadingHTTPServer(("127.0.0.1",0),viewer.UI)
    threading.Thread(target=server.serve_forever,daemon=True).start()
    try:
        base=f"http://127.0.0.1:{server.server_port}/"
        with sync_playwright() as pw:
            browser=pw.chromium.launch(channel="chrome",headless=True)
            for width,url in [(320,(ROOT.parent/"outputs"/"Find-what-sways-the-AI.html").as_uri()),(390,base),(1240,base+"#profiles")]:
                p=browser.new_page(viewport={"width":width,"height":920},has_touch=width<500,is_mobile=width<500)
                exercise(p,url)
                p.close()
            browser.close()
    finally:
        server.shutdown()
        server.server_close()

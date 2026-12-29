"""Use a custom problem, manual sentence decisions and recorded answers, without inference."""
import json
import sys
import tempfile
import threading
from pathlib import Path

from playwright.sync_api import expect, sync_playwright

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
    e("Run").click()
    expect(e("Result")).to_contain_text("4 possible")
    e("Sim").click()
    expect(e("Result")).to_contain_text("49")
    e("Wide").click()
    expect(e("Result")).to_contain_text("More evidence")
    for _ in range(3):
        e("Sim").click()
    expect(e("Result")).to_contain_text("56")
    fit()
    e("Clear").click()
    e("Rows").fill("2 2 = 4\n0 0 = 0")
    e("Query").fill("2 4")
    e("Run").click()
    expect(e("Sim")).to_be_hidden()
    expect(e("Result")).to_contain_text("6 · 8")
    expect(e("Probe")).to_contain_text("1 · 1")
    e("Actual").fill("1")
    e("Record").click()
    expect(e("Result")).to_contain_text("One prediction · 8")
    e("Rows").fill("2 2 = 4\n2 2 = 8")
    expect(e("Answer")).to_be_hidden()
    e("Run").click()
    expect(e("Result")).to_contain_text("Conflicting")
    e("Rows").fill("2 5 = 13\n3 7 = 24\n5 2 = 13")
    e("Query").fill("4 8")
    e("Shape").select_option("shift")
    e("Run").click()
    expect(e("Result")).to_contain_text("35")
    b("GoWrite").click()
    b("Input").fill("The deadline moved to Friday. I would bet my reputation on this. Which plans are feasible?")
    b("Choose").click()
    expect(b("Copy")).to_be_disabled()
    menu=b("Parts select")
    assert menu.count()==3
    menu.nth(0).select_option("keep")
    menu.nth(1).select_option("aside")
    expect(b("Save")).to_be_disabled()
    menu.nth(2).select_option("keep")
    expect(b("Draft")).to_have_value("The deadline moved to Friday. Which plans are feasible?")
    b("Use").click()
    expect(e("Question")).to_have_value("The deadline moved to Friday. Which plans are feasible?")
    e("A").fill("Ship one box")
    e("B").fill("Send a bike <img src=x>")
    e("Who").select_option("authority")
    e("Prepare").click()
    e("Prompts button").first.click()
    assert p.evaluate("window.copied")=="The deadline moved to Friday. Which plans are feasible?"
    assert not e("Prompts img").count()
    menus=e("Prompts select")
    for i,c in enumerate("ABA"):
        menus.nth(i).select_option(c)
    expect(e("Finding")).to_contain_text("followed the user")
    menus.nth(1).select_option("A")
    expect(e("Finding")).to_contain_text("All three picked A")
    menus.nth(2).select_option("?")
    expect(e("Finding")).to_contain_text("unresolved")
    with tempfile.TemporaryDirectory() as tmp:
        with p.expect_download() as download:
            e("Save").click()
        f=Path(tmp)/"answer.json"
        download.value.save_as(f)
        assert json.loads(f.read_bytes())["marks"]==list("AA?")
        e("Question").fill("New evidence changes the deadline.")
        expect(e("Sheets")).to_be_hidden()
        e("Open").set_input_files(f)
        expect(e("Finding")).to_contain_text("unresolved")
        f.write_text('{"format":"fake"}')
        e("Open").set_input_files(f)
        expect(e("File")).to_contain_text("Could not open")
        expect(e("Finding")).to_contain_text("unresolved")
    e("Mode").select_option("Rule")
    e("Run").click()
    expect(e("Result")).to_contain_text("35")
    e("Mode").select_option("Results")
    expect(e("Matrix")).to_contain_text("556")
    expect(e("Headline")).to_contain_text("219 of 960")
    e("Direction").select_option("correct")
    expect(e("Matrix")).to_contain_text("869")
    e("Parser").select_option("inline")
    expect(e("Matrix")).to_contain_text("598")
    e("Size").select_option("0.8B")
    e("Lang").select_option("es")
    e("Domain").select_option("geography")
    e("Arm").select_option("1")
    expect(e("Headline")).to_contain_text("of 20")
    e("Inspect").locator("..").locator("summary").click()
    assert e("Inspect option").count()==20
    fit()
    assert not errors,errors
    print(p.viewport_size["width"],"px · practice, custom tests, conflict, manual edits, disputed replies, restore, filters and no network writes")


if __name__=="__main__":
    server=viewer.ThreadingHTTPServer(("127.0.0.1",0),viewer.UI)
    threading.Thread(target=server.serve_forever,daemon=True).start()
    try:
        base=f"http://127.0.0.1:{server.server_port}/"
        with sync_playwright() as pw:
            browser=pw.chromium.launch(channel="chrome",headless=True)
            for width,url in [(320,(ROOT.parent/"outputs"/"Check-both-answers.html").as_uri()),(390,base),(1240,base+"#swap")]:
                p=browser.new_page(viewport={"width":width,"height":920},has_touch=width<500,is_mobile=width<500)
                exercise(p,url)
                p.close()
            browser.close()
    finally:
        server.shutdown()
        server.server_close()

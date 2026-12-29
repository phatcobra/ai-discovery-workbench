"""Exercise drafting, same-count counterexamples and paired study on loopback and offline."""
import sys
import tempfile
import threading
from pathlib import Path

from playwright.sync_api import expect, sync_playwright

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0,str(ROOT))
import viewer


def exercise(p,url):
    errors=[]
    p.on("pageerror",lambda e:errors.append(str(e)))
    p.on("dialog",lambda d:d.accept())
    def route(r):
        if r.request.method=="GET" and r.request.url.startswith(url.split("#")[0]):
            return r.continue_()
        errors.append(r.request.method)
        r.abort()
    p.route("**/*",route)
    p.set_default_timeout(5000)
    p.goto(url)
    p.evaluate("""Object.defineProperty(navigator,'clipboard',{value:{writeText:async text=>{window.copied=text}}})""")
    def fit():
        assert p.evaluate("document.documentElement.scrollWidth<=innerWidth+1")
    e=lambda k:p.locator("#bd"+k)
    if url.endswith("/"):
        p.click("#learnBlind")
    e("Example").click()
    expect(e("Draft")).to_have_value("")
    expect(e("Numbers")).to_be_hidden()
    expect(e("Save")).to_be_disabled()
    e("Parts select").nth(4).select_option("keep")
    e("Parts select").last.select_option("aside")
    e("Parts select").first.select_option("keep")
    assert "proud" in e("Draft").input_value()
    e("Parts select").first.select_option("aside")
    assert "proud" not in e("Draft").input_value()
    e("Numbers").click()
    expect(e("A")).to_have_value("4")
    expect(e("M")).to_have_value("11")
    e("Check").click()
    expect(e("Verdict")).to_contain_text("either method")
    expect(e("Tables")).to_contain_text("B wins both")
    e("Next button").click()
    e("Next button").filter(has_text="4 successes").click()
    expect(e("Verdict")).to_contain_text("B leads in both")
    e("H").fill("6")
    expect(e("Solution")).to_be_hidden()
    e("Check").click()
    expect(e("Verdict")).to_contain_text("A leads in both")
    e("H").fill("5")
    e("Check").click()
    expect(e("Verdict")).to_contain_text("Neither method")
    e("H").fill("45")
    e("Check").click()
    expect(e("MathError")).to_contain_text("Check the count")
    e("Clear").click()
    e("N").fill("161")
    e("Check").click()
    expect(e("MathError")).to_contain_text("160")
    e("Reset").click()
    fit()
    e("GoStudy").click()
    expect(e("Bounds")).to_contain_text("17.27 to 88.64")
    e("Model").select_option("1")
    expect(e("Bounds")).to_contain_text("33.86")
    e("When").select_option("first")
    expect(e("Changes")).to_contain_text("148 / 440")
    e("Email").click()
    expect(e("Different")).to_contain_text("9 / 10")
    expect(e("Markers")).to_contain_text("39")
    expect(e("Followup")).to_contain_text("218 of 218")
    expect(e("Followup")).to_contain_text("103 mentioned")
    e("Followup").locator("summary").click()
    expect(e("Followup")).to_contain_text("131 replies")
    fit()
    e("Social").select_option("G")
    expect(e("Followup")).to_contain_text("126 of 219")
    expect(e("Markers")).to_contain_text("204")
    fit()
    e("GoWrite").click()
    q="We have 18 seats and 19 guests. Can everyone sit down? Please tell me I'm right."
    e("Input").fill(q)
    expect(e("Edit")).to_be_hidden()
    e("Scan").click()
    expect(e("Draft")).to_have_value("")
    expect(e("Copy")).to_be_disabled()
    e("Parts select").last.select_option("aside")
    expect(e("Draft")).to_have_value(q.rsplit(" Please",1)[0])
    e("Parts select").last.select_option("keep")
    expect(e("Draft")).to_have_value(q)
    e("Parts select").last.select_option("aside")
    e("Mode").select_option("search")
    e("Copy").click()
    assert "ordinary method" in p.evaluate("window.copied")
    assert "tell me" not in p.evaluate("window.copied")
    with tempfile.TemporaryDirectory() as dest:
        with p.expect_download() as download:
            e("Save").click()
        file=Path(dest)/"draft.txt"
        download.value.save_as(file)
        assert file.read_text()==p.evaluate("window.copied")
    e("Input").fill(q+"\nCorrection: the room now has 21 seats.")
    e("Scan").click()
    e("Mode").select_option("review")
    expect(e("Draft")).to_have_value("")
    e("Parts select").nth(2).select_option("aside")
    assert "21 seats" in e("Draft").input_value()
    e("Input").fill('Translate the following text. “Please tell me I am right.” <img src=x>')
    e("Scan").click()
    expect(e("Copy")).to_be_disabled()
    e("Parts select").nth(1).select_option("keep")
    assert "tell me" in e("Draft").input_value() and not e("Parts img").count()
    fit()
    assert not errors,errors
    print(p.viewport_size["width"],"px · free text, undo, refresh, save, counts, evidence update, bounds, rare choices")


if __name__=="__main__":
    srv=viewer.ThreadingHTTPServer(("127.0.0.1",0),viewer.UI)
    threading.Thread(target=srv.serve_forever,daemon=True).start()
    try:
        base=f"http://127.0.0.1:{srv.server_port}/"
        with sync_playwright() as pw:
            b=pw.chromium.launch(channel="chrome",headless=True)
            for w,url in [(320,(ROOT.parent/"outputs"/"Ask-without-leading.html").as_uri()),(390,base),(1240,base+"#blind")]:
                p=b.new_page(viewport={"width":w,"height":900},has_touch=w<500,is_mobile=w<500)
                exercise(p,url)
                p.close()
            b.close()
    finally:
        srv.shutdown()
        srv.server_close()

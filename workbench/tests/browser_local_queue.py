"""Exercise two-team schedules with user inputs. Offline."""
import json
import sys
import tempfile
import threading
from pathlib import Path

from playwright.sync_api import expect, sync_playwright

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
import viewer


def check(p, url, folder):
    errors = []
    base = url.split("#")[0]
    p.set_default_timeout(6500)
    p.on("pageerror", lambda e: errors.append(str(e)))
    p.on("dialog", lambda dialog: dialog.accept())

    def offline(route):
        r = route.request
        if r.method == "GET" and r.url.startswith(base):
            return route.continue_()
        errors.append(r.method)
        route.abort()
    p.route("**/*", offline)
    p.goto(url)
    if url.endswith("/"):
        p.click("#navStart")
        p.click("#learnSearch")
        p.click("#sLocalQueue")

    def el(k):
        return p.locator("#lq"+k)

    def fit():
        assert p.evaluate("document.documentElement.scrollWidth <= innerWidth+1")

    def save(name):
        with p.expect_download() as f:
            el("Save").click()
        dest = folder/name
        f.value.save_as(dest)
        return dest

    expect(el("Last")).to_have_text("21s")
    expect(el("Sort")).to_have_text("23s")
    expect(el("Best")).to_contain_text("2 of 792")
    expect(el("Code")).to_have_text("A H B C I D E J F G K L")
    fit()
    el("Trade > summary").click()
    expect(el("Choice")).to_contain_text("22s last start")
    expect(el("Choice")).to_contain_text("109s combined")
    el("Budget").fill("0")
    expect(el("Choice")).to_contain_text("Keep shortest first")
    el("Budget").fill("20")
    expect(el("Choice")).to_contain_text("Use the team order")
    el("Budget").fill("-1")
    expect(el("Choice")).to_contain_text("whole number")
    el("Budget").fill("3")
    fit()
    el("Stats > summary").click()
    expect(el("All")).to_contain_text("56 of 4096")
    expect(el("All")).to_contain_text("2227 / 4096")
    fit()
    el("Extra").click()
    expect(el("Explain")).to_contain_text("exactly one long job? Yes")
    el("Explain details summary").click()
    expect(el("Explain .lqRow")).to_have_count(5)
    fit()
    el("Demo").click()
    el("Edit > summary").click()
    el("Idea").fill("AHBCIDEJFGKL")
    expect(el("Result")).to_be_hidden()
    el("Run").click()
    expect(el("Mine")).to_contain_text("same minimum")
    el("Edit > summary").click()
    el("L").fill("15")
    el("Run").click()
    expect(el("Mine")).to_contain_text("36s")
    expect(el("Last")).to_have_text("33s")
    el("Edit > summary").click()
    el("World").fill("slls lsll")
    el("Idea").fill("ABCDEFGG")
    el("Run").click()
    expect(el("Error")).to_contain_text("exactly once")
    expect(el("Result")).to_be_hidden()
    el("Idea").fill("HGFEDCBA")
    el("Run").click()
    expect(el("Given")).to_contain_text("8 jobs")
    expect(el("Mine")).to_contain_text("HGFEDCBA")
    d = json.loads(save("team.json").read_text(encoding="utf-8"))
    assert d["c"] == {"world":"SLLSLSLL", "short":3, "long":15}
    assert d["all"]["wins"]["plan"] == 256
    assert d["choice"]["seconds"] == 3
    assert d["proposed"]["code"] == "HGFEDCBA"
    assert d["plan"]["extra"] is None
    fit()
    assert not errors, errors


if __name__ == "__main__":
    with viewer.ThreadingHTTPServer(("127.0.0.1", 0), viewer.UI) as server, sync_playwright() as pw, tempfile.TemporaryDirectory() as tmp:
        threading.Thread(target=server.serve_forever, daemon=True).start()
        base = f"http://127.0.0.1:{server.server_port}/"
        portable = (ROOT.parent/"outputs"/"Cut-the-longest-wait.html").as_uri()
        browser = pw.chromium.launch(channel="chrome", headless=True)
        try:
            for w, url in [(320, portable), (390, base+"#teams"), (1240, base)]:
                page = browser.new_page(viewport={"width":w, "height":868}, is_mobile=w < 600, has_touch=w < 600)
                check(page, url, Path(tmp))
                print(w, "px · two-team wait, user order, timing change, saved decision and combined cost passed")
                page.close()
        finally:
            browser.close()
            server.shutdown()





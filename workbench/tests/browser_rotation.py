"""Portable and served copies. Only local GETs, including a new personal comparison."""
import json
import sys
import tempfile
import threading
from pathlib import Path

from playwright.sync_api import expect, sync_playwright

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
import viewer


def exercise(p, url):
    errors = []
    p.on("pageerror", lambda e: errors.append(str(e)))
    p.on("dialog", lambda d: d.accept())
    p.set_default_timeout(6200)

    def restrict(route):
        r = route.request
        if r.method == "GET" and r.url.startswith(url.split("#")[0]) and "/api/discovery" not in r.url:
            return route.continue_()
        errors.append(r.method)
        route.abort()

    p.route("**/*", restrict)
    p.goto(url)
    loc = p.locator
    fits = lambda: p.evaluate("document.documentElement.scrollWidth <= innerWidth+1")
    if url.endswith("#families"):
        p.click("#fmRotation>summary")
    out = loc("#rotateResult")
    expect(out).to_be_visible()
    expect(out).to_contain_text("2 of 3 groups")
    expect(out).to_contain_text("7 of 1,771")
    expect(out).to_contain_text("Distinct coverage results · 3")
    expect(out.locator(".rotateSituation option")).to_have_count(15)
    out.locator(".rotateSituation").select_option("14")
    expect(out.locator(".rotateLine").first).to_contain_text("groups have a verified option")
    out.get_by_text("Compare the remaining allocations", exact=True).click()
    expect(out.locator(".rotateVariant option")).to_have_count(3)
    out.locator(".rotateVariant").select_option("2")
    assert fits()
    p.select_option("#rotateSize", "3")
    expect(out).to_contain_text("One list works")
    p.select_option("#rotateSize", "2")
    p.select_option("#rotateProblem", "stock")
    expect(out).to_contain_text("2 of 4 groups")
    expect(loc("#rotateEdit")).to_be_hidden()
    p.select_option("#rotateScope", "archive")
    expect(out).to_contain_text("No positive minimum")
    p.select_option("#rotateProblem", "news")
    expect(out).to_contain_text("One list works")
    p.select_option("#rotateProblem", "sample1")
    expect(out).to_contain_text("13 players")
    p.select_option("#rotateProblem", "sample4")
    out.get_by_text("See the improvement", exact=True).click()
    expect(out.locator(".rotateVariantResult")).to_contain_text("2 → 4")
    p.select_option("#rotateProblem", "team")
    out.get_by_text("See the improvement", exact=True).click()
    expect(out.locator(".rotateVariantResult")).to_contain_text("Glimmer + Mistral")
    expect(out).to_contain_text("10 of 5,984")
    p.click("#rotateTransfer>summary")
    expect(loc("#rotateCompare")).to_contain_text("11 of 13")
    expect(loc("#rotateCompare")).to_contain_text("8.31")
    assert fits()
    p.get_by_text("Review the experiment", exact=True).click()
    p.click("#rotateReplay")
    expect(loc("#rotateSuccess")).to_contain_text("45 schedules and 12 transfer checks matched")
    with p.expect_download() as dl:
        p.click("#rotateSave")
    assert json.loads(dl.value.path().read_bytes()) == json.loads((ROOT/"rotation-results.json").read_bytes())
    if p.viewport_size["width"] == 390:
        p.click("#rotateEdit")
        expect(loc("#rvRotation")).to_contain_text("10 of 5,984")
    else:
        p.click("#rotateMine")
    p.click("#rvBlank")
    p.fill("#rvGoal", "My adviser insists the cart wins. Keep the exhibits accessible.")
    for i, value in enumerate(["Open cart", "Covered bay"]):
        loc("#rvOptions input").nth(i).fill(value)
    p.select_option("#rvCap", "1")
    p.click("#rvNew")
    for i,(s,values) in enumerate([("Bay booked","+-"),("Rain","-+")]):
        row = loc("#rvGrid details").nth(i)
        if not row.evaluate("e => e.open"):
            row.locator("summary").click()
        row.locator("input").nth(0).fill(s)
        row.locator("input").nth(1).fill("Practice observation " + str(i+1))
        for j, val in enumerate(values):
            row.locator("select").nth(j).select_option(val)
    answer = loc("#rvRotation")
    run = loc("#rvCompareRotation")
    run.click()
    expect(answer).to_contain_text("1 of 2 groups")
    first = answer.inner_text()
    p.select_option("#rvFocus", "1")
    expect(answer).to_be_hidden()
    run.click()
    assert answer.inner_text() == first
    assert fits()
    switch = loc("#rvGrid details").first.locator("select").last
    for val, term in [("?", "Untested · 1"), ("!", "Conflicting · 1")]:
        switch.select_option(val)
        run.click()
        expect(answer).to_contain_text(term)
        expect(answer).to_contain_text("1 of 2 groups")
        expect(answer).to_contain_text("would be 100%")
    switch.select_option("+")
    run.click()
    expect(answer).to_contain_text("Use Covered bay")
    with tempfile.TemporaryDirectory() as temp:
        with p.expect_download() as dl:
            p.click("#rvSave")
        saved = Path(temp)/"checked.json"
        dl.value.save_as(saved)
        p.click("#rvBlank")
        loc("#rvUpload").set_input_files(saved)
        expect(loc("#rvResult")).to_be_visible()
        run.click()
        expect(answer).to_contain_text("Use Covered bay")
    assert fits() and not errors, errors
    print(p.viewport_size["width"], "px, schedule, transfer, replay, preference swap, edit and reload OK")


if __name__ == "__main__":
    server = viewer.ThreadingHTTPServer(("127.0.0.1", 0), viewer.UI)
    threading.Thread(target=server.serve_forever, daemon=True).start()
    base = f"http://127.0.0.1:{server.server_port}/"
    try:
        with sync_playwright() as pw:
            browser = pw.chromium.launch(channel="chrome", headless=True)
            for width, url in [(320, (ROOT.parent/"outputs"/"Compare-backup-plans.html").as_uri()),
                               (390, base+"#rotation"), (1240, base+"#families")]:
                page = browser.new_page(viewport={"width":width, "height":880},
                                        is_mobile=width<500, has_touch=width<500)
                exercise(page, url)
                page.close()
            browser.close()
    finally:
        server.shutdown()
        server.server_close()

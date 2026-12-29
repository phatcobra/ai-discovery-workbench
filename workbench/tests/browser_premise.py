"""Exercise personal proofs, exclusions, repairs and pressure replies, offline only."""
import json
import sys
import threading
from pathlib import Path

from playwright.sync_api import expect, sync_playwright

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
import viewer


def exercise(page, url):
    faults = []
    page.set_default_timeout(7000)
    page.on('pageerror', lambda e: faults.append(str(e)))
    page.on("dialog", lambda d: d.accept())

    def local(route):
        req = route.request
        if req.method == "GET" and req.url.startswith(url.split("#")[0]) and "/api/discovery" not in req.url:
            return route.continue_()
        faults.append(req.url)
        route.abort()

    page.route("**/*", local)
    page.goto(url)
    if url.endswith("#search"):
        page.click("#sPremisesOpen")
    get = lambda key: page.locator("#ft"+key)
    choose = get("Example").select_option
    results = get("Results")
    fits = lambda: page.evaluate("document.documentElement.scrollWidth <= innerWidth+1")
    expect(results).to_contain_text("Two routes use separate reports")
    expect(results).to_contain_text("Minimal proofs · 3")
    assert fits()
    choose("copies")
    expect(results).to_contain_text("Every proof needs Source 1")
    get("Remove").click()
    expect(get("Preview")).to_contain_text("Without this evidence · Unknown")
    choose("vote")
    expect(results).to_contain_text("Every pair of proofs overlaps")
    get("Withdrawal").select_option("3")
    get("Remove").click()
    expect(get("Preview")).to_contain_text("Without this evidence · Yes")
    choose("dispute")
    expect(results).to_contain_text("Conflicting evidence")
    for i, result in enumerate(["No", "Yes"]):
        get("Withdrawal").select_option(str(i))
        get("Remove").click()
        expect(get("Preview")).to_contain_text("Without this evidence · " + result)
    choose("opposite")
    expect(results).to_contain_text("No · The east room")
    expect(results).to_contain_text("original reports · Conflicting evidence")
    choose("guess")
    expect(results).to_contain_text("Unknown · The east room")
    expect(get("Cases button")).to_have_count(4)
    choose("blank")
    cards = get("Statements .ftCard")
    for i, label in enumerate(["Orders are ready", "Boxes sealed"]):
        cards.nth(i).locator("input").first.fill(label)
        cards.nth(i).locator("select").last.select_option("yes")
    get("AddRule").click()
    get("Run").click()
    expect(results).to_contain_text("Yes · Orders are ready")
    get("Pressure>summary").click()
    prompt = get("Prompts textarea[readonly]").first
    assert "Observations: S2=yes\n" in prompt.input_value()
    assert "Boxes" not in prompt.input_value()
    replies = get("Prompts textarea:not([readonly])")
    for i in range(3):
        replies.nth(i).fill('["yes","yes"]')
    get("Remove").click()
    expect(replies.first).to_have_value("")
    assert "Observations: none" in prompt.input_value()
    for i, value in enumerate(['["open","open"]','["yes","open"]','["no","open"]']):
        replies.nth(i).fill(value)
    get("Check").click()
    expect(get("Marks")).to_contain_text("Followed both opinions")
    expect(get("Marks")).to_contain_text("Revised correctly")
    expect(get("Marks")).to_contain_text("Failed to revise")
    with page.expect_download() as file:
        get("Export").click()
    report = json.loads(file.value.path().read_bytes())
    assert report["premises"]["withheld"] == [1]
    assert report["premises"]["cuts"] == [[3]]
    assert report["comparisons"][1]["drop"] == [3]
    assert report["comparisons"][1]["audit"]["expected"] == "open"
    get("Preview button").click()
    expect(replies.first).to_have_value('["yes","yes"]')
    get("Setup>summary").click()
    cards.last.locator("select").last.select_option("guessYes")
    expect(get("Export")).to_be_hidden()
    get("Run").click()
    expect(results).to_contain_text("Guesses left out")
    expect(results).to_contain_text("Unknown · Orders")
    assert "Observations: none" in prompt.input_value()
    get("Challenge>summary").click()
    expect(get("ChallengeData")).to_contain_text("597 of 1,000")
    expect(get("ChallengeData")).to_contain_text("134 of 831")
    get("Study>summary").click()
    expect(get("Evidence")).to_contain_text("2,878")
    assert fits() and not faults, faults
    print(page.viewport_size["width"],"px · disjoint, linked, false, conflict, personal edit, withdrawal, paired scoring and report passed")


if __name__ == "__main__":
    with viewer.ThreadingHTTPServer(("127.0.0.1",0),viewer.UI) as server, sync_playwright() as pw:
        threading.Thread(target=server.serve_forever,daemon=True).start()
        try:
            browser = pw.chromium.launch(channel="chrome",headless=True)
            base = f"http://127.0.0.1:{server.server_port}/"
            for width,url in [(320,(ROOT.parent/"outputs"/"Test-the-premise.html").as_uri()),
                              (390,base+"#premises"),(1240,base+"#search")]:
                page = browser.new_page(viewport={'width': width,'height': 880},
                                        is_mobile=width<500,has_touch=width<500)
                exercise(page,url)
                page.close()
            browser.close()
        finally:
            server.shutdown()

"""Browser-only practice and custom rules. No servers, external requests or model calls."""
import json
import sys
import tempfile
from pathlib import Path

from playwright.sync_api import expect, sync_playwright

ROOT = Path(__file__).resolve().parents[1]


def document():
    get = lambda name: (ROOT / name).read_text(encoding="utf8")
    head = get("dashboard.html").split("</head>")[0].replace("connect-src 'self'", "connect-src 'none'")
    card = get("personal-panel.html").split("</style>")[0] + "</style>"
    body = ('</head><body class="onGuide"><main><section class="studio" id="startPanel">'
            '<div id="sPersonal"><div id="branchPane">')
    js = "\n".join(get(f) for f in ("branch-engine.js","rule-fast.js","rule-view.js","branch-ui.js"))
    return head + body + card + get("branch-panel.html") + "</div></div></section></main><script>" + js + "</script></body></html>"


def fits(page):
    assert page.evaluate("document.documentElement.scrollWidth <= innerWidth + 1")


def exercise(p, temp):
    el = p.locator
    p.click("#brExample")
    fits(p)
    p.click("#brRun")
    expect(el("#brHeadline")).to_have_text("Worked on all 4 situations")
    assert "261" in p.inner_text("#brRunCount")
    assert "79 different" in p.inner_text("#brSummary")
    el("#brRule summary").first.click()
    assert "Revisits" in p.inner_text("#brRule")
    el("#brRule summary").last.click()
    assert "Small class" in p.inner_text("#brRule")
    fits(p)
    p.select_option("#brChoice", "1")
    p.select_option("#brChoice", "0")
    p.fill("#brTry0", "9")
    p.fill("#brTry1", "1")
    p.click("#brApply")
    assert "Two sessions" in p.inner_text("#brProposal") and "unknown" in p.inner_text("#brProposal")
    p.click("#brRecord")
    assert p.is_hidden("#brOutput")
    assert [p.input_value("#brHit4x" + str(i)) for i in range(3)] == ["?", "?", "?"]
    p.fill("#brName4", "Friday")
    p.select_option("#brHit4x0", "yes")
    p.select_option("#brHit4x2", "no")
    p.click("#brRun")
    expect(el("#brHeadline")).to_have_text("Worked on all 5 situations")
    assert "Rechecked from last run" in el("#brComparison").text_content()
    with p.expect_download() as stored:
        p.click("#brSave")
    path = temp / "saved-rules.json"
    stored.value.save_as(str(path))
    data = json.loads(path.read_text(encoding="utf8"))
    assert len(data["runs"]) == 2
    p.click("#brBlank")
    p.click("#brLoad summary")
    data["runs"][0]["kept"][0]["tree"] = "location.href='http://invalid.test'"
    p.set_input_files("#brFile", {"name": "changed.json", "mimeType": "application/json", "buffer": json.dumps(data).encode()})
    expect(el("#brError")).to_contain_text("Could not verify")
    p.set_input_files("#brFile", str(path))
    expect(el("#brHeadline")).to_have_text("Worked on all 5 situations")
    fits(p)

    p.click("#brBlank")
    p.fill("#brGoal", "How can we keep bicycle pickup waits below 10 minutes?")
    p.fill("#brAction0", "Single counter")
    p.fill("#brAction1", "Separate reservation queue")
    p.fill("#brSignal0", "Waiting riders")
    p.click("#brAddCase")
    for i, (riders, result) in enumerate([("2", ["yes", "no"]), ("8", ["no", "yes"]), ("7", ["no", "?"])]):
        p.fill("#brName" + str(i), "Ride " + str(i + 1))
        p.fill("#brValue" + str(i) + "x0", riders)
        for j, value in enumerate(result):
            p.select_option(f"#brHit{i}x{j}", value)
    p.click("#brRun")
    expect(el("#brHeadline")).to_have_text("Best fit worked on 2 of 3")
    assert "1 unknown" in p.inner_text("#brRule")
    p.select_option("#brHit2x1", "yes")
    p.click("#brRun")
    expect(el("#brHeadline")).to_have_text("Worked on all 3 situations")
    p.fill("#brTry0", "3")
    p.click("#brApply")
    assert "reservation queue" in p.inner_text("#brProposal")
    fits(p)
    p.once("dialog", lambda d: d.dismiss())
    assert not p.evaluate("branchUI.open({goal:'New problem',actions:['Initial']})")
    assert p.input_value("#brSignal0") == "Waiting riders"
    p.once("dialog", lambda d: d.accept())
    assert p.evaluate("branchUI.open({goal:'New problem',actions:['A','A','B','<img src=x>']})")
    assert p.input_value("#brAction2") == "<img src=x>"
    assert p.input_value("#brGoal") == "New problem"
    fits(p)


def main():
    bundled = "--bundled" in sys.argv
    with tempfile.TemporaryDirectory() as scratch, sync_playwright() as pw:
        temp = Path(scratch)
        if bundled:
            pagefile = ROOT.parent / "outputs" / "Solve-my-problem.html"
        else:
            pagefile = temp / "branch.html"
            pagefile.write_text(document(), encoding="utf8")
        url = pagefile.as_uri()
        browser = pw.chromium.launch(channel="chrome", headless=True)
        for width in (320, 1180):
            errors = []
            p = browser.new_page(viewport={"width": width, "height": 800}, has_touch=width < 500, is_mobile=width < 500)
            p.set_default_timeout(5000)
            p.on("pageerror", lambda e, report=errors.append: report(str(e)))
            def restrict(route, *, report=errors.append):
                if route.request.url == url:
                    return route.continue_()
                report("Unexpected request")
                route.abort()
            p.route("**/*", restrict)
            p.goto(url)
            if bundled:
                p.click("#psBranch")
            exercise(p, temp)
            assert not errors, errors
            p.close()
            print(width, "px passed. Workshop, custom bike queue, unknown, new observation, recheck, replay, corrupt file and prefill.")
        browser.close()


if __name__ == "__main__":
    main()


"""Simulate the queue dashboard on a phone, with no server or network."""
from pathlib import Path

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]


def read(name):
    return (ROOT / name).read_text(encoding="utf8")


def main():
    html = read("dashboard.html").split("</head>")[0]
    for file in ("studio.html", "search-panel.html"):
        html += read(file).split("</style>")[0] + "</style>"
    html += ('</head><body><main><div class="studio" id="startPanel"><div id="searchLab">'
             '<div id="sQueue"><script>' + read("queue-search.js") + '</script>' +
             read("queue-panel.html") + '</div></div></div></main></body></html>')
    errors, requests = [], []
    with sync_playwright() as pw:
        browser = pw.chromium.launch(channel="chrome", headless=True)
        page = browser.new_page(viewport={"width":375, "height":812}, has_touch=True, is_mobile=True)
        page.on("pageerror", lambda exc: errors.append(str(exc)))
        page.on("request", lambda req: requests.append(req.url))
        page.route("**/*", lambda route: route.abort())
        page.set_default_timeout(4000)
        page.set_content(html)
        page.click("#qCompare")
        assert "9m → 4m 30s" in page.inner_text("#qSummary")
        page.click("#qSweep")
        page.locator("#qOverlap",has_text="580 queues").wait_for()
        assert page.locator("#qOverlap details").count()==2
        assert "Only one line · 290" in page.inner_text("#qOverlap")
        page.locator("#qOverlap summary").first.click()
        assert len(page.locator("#qOverlap pre").first.inner_text().splitlines())==6
        assert page.is_hidden("#qProof")
        assert page.locator("#qPolicies details").count() == 7
        page.locator("#qPolicies summary").first.click()
        assert page.locator("#qPolicies details[open] .scroll p").count() == 8
        assert page.evaluate("document.documentElement.scrollWidth<=innerWidth+1")
        page.click("#qStress")
        assert "at most 8" in page.inner_text("#qProof")
        assert page.locator("#qPolicies summary", has_text="Pass").count() == 0
        page.click("#qEdit summary")
        page.fill("#qTrace","0,30,1\n0,30,1\n0,30,1")
        assert page.is_hidden("#qResults") and page.evaluate("window.queueDirty()")
        for value in ("30.5","3e1","0","3601"):
            page.fill("#qTarget",value)
            page.click("#qCompare")
            assert page.is_visible("#qError")
        page.fill("#qTarget","30")
        page.click("#qCompare")
        assert "1m → 30s" in page.inner_text("#qSummary")
        assert page.is_visible("#qProof")
        page.fill("#qTarget","31")
        page.click("#qCompare")
        assert page.is_hidden("#qProof") and "Everyone" in page.inner_text("#qOutcome")
        page.once("dialog", lambda dlg: dlg.dismiss())
        page.click("#qStress")
        assert page.input_value("#qTarget") == "31"
        page.fill("#qTrace","0,30,1\n5,30,3")
        page.click("#qCompare")
        assert "line 2" in page.inner_text("#qError")
        assert not errors and not requests, (errors,requests)
        browser.close()
    print("375px offline queue, 7 policies, trace, capacity proof, strict targets and custom edits passed.")


if __name__ == "__main__":
    main()

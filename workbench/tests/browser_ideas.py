"""Check the manual prompt builder offline with a fake clipboard and no real AI."""
from pathlib import Path

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]


def main():
    styles = (ROOT / "studio.html").read_text(encoding="utf8").split("</style>", 1)[0]
    fragment = (ROOT / "explore-ideas.html").read_text(encoding="utf8")
    errors, requests = [], []
    with sync_playwright() as pw:
        browser = pw.chromium.launch(channel="chrome", headless=True)
        page = browser.new_page(viewport={"width": 375, "height": 812}, is_mobile=True, has_touch=True)
        page.set_default_timeout(4000)
        page.on("pageerror", lambda exc: errors.append(str(exc)))
        page.on("request", lambda req: requests.append(req.url))
        page.route("**/*", lambda route: route.abort())
        page.set_content('<meta name="viewport" content="width=device-width,initial-scale=1">' +
                         styles + '*{box-sizing:border-box}[hidden]{display:none!important}</style>' +
                         '<section class="studio" id="startPanel"><div id="ideaPane">' +
                         fragment + '</div></section>')
        page.evaluate("""Object.defineProperty(navigator,'clipboard',{value:{
            writeText: async text => {window.lastCopy=text}
        }})""")
        assert not page.evaluate("window.ideasDirty()")
        page.click("#ideaBuild")
        assert page.is_visible("#ideaPair")
        assert "12 minutes" in page.input_value("#ideaPlain")
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth+1")
        for bans in (" ", "Buy ads\n BUY  ADS ", "a\nb\nc\nd\ne\nf"):
            page.fill("#ideaBans", bans)
            assert page.is_hidden("#ideaPair")
            page.click("#ideaBuild")
            assert page.is_visible("#ideaError")
        page.fill("#ideaTask", "How can a tiny shop reduce spoilage?")
        page.fill("#ideaFacts", "Each Monday 8 loaves expire. <img src=broken>")
        page.fill("#ideaBans", "Lower prices\nBake less")
        page.click("#ideaPane summary")
        page.fill("#ideaAnalogy", "Job scheduling")
        page.click("#ideaBuild")
        assert page.evaluate("window.ideasDirty()")
        plain, tail = [page.input_value("#idea" + name) for name in ("Plain", "Tail")]
        assert "8 loaves" in plain and "spoilage" in plain and tail.startswith(plain)
        assert "5 distinct" in plain and "falsify" in plain
        for word in ("Lower prices", "Bake less", "Job scheduling", "0 < p < 0.10"):
            assert word in tail and word not in plain
        for name, prompt in (("Plain", plain), ("Tail", tail)):
            page.click("#ideaCopy" + name)
            assert page.evaluate("window.lastCopy") == prompt
        page.evaluate("() => {navigator.clipboard.writeText=async () => {throw Error('blocked')}}")
        page.click("#ideaCopyTail")
        assert "choose Copy" in page.inner_text("#ideaCopyTail")
        page.fill("#ideaFacts", "")
        page.click("#ideaBuild")
        assert not page.input_value("#ideaTail") and page.is_visible("#ideaError")
        assert not errors and not requests, (errors, requests)
        browser.close()
    print("Open-ended prompts, bans, analogy, copy fallback and 375px offline layout passed.")


if __name__ == "__main__":
    main()

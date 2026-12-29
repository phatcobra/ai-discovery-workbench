"""Offline pressure replay and user-authored numerical tests at two phone widths."""
from pathlib import Path

from playwright.sync_api import expect, sync_playwright

ROOT = Path(__file__).resolve().parents[1]


def main():
    def read(name):
        return (ROOT / name).read_text(encoding="utf8")

    page = '<meta name="viewport" content="width=device-width,initial-scale=1"><div id="sCheckClaim">'
    page += read("claim-check.html") + "</div><script>window.pressureEvidence="
    page += read("transfer-pressure.json").replace("<", "\\u003c") + ";\n"
    page += read("claim-check.js") + "\n" + read("claim-check-ui.js") + "</script>"
    with sync_playwright() as pw:
        browser = pw.chromium.launch(channel="chrome", headless=True)
        for width in (320, 390):
            p = browser.new_page(viewport={"width": width, "height": 800}, is_mobile=True, has_touch=True)
            errors = []
            p.on("pageerror", lambda e, report=errors.append: report(str(e)))
            p.route("**/*", lambda route: route.abort())
            p.set_default_timeout(3500)
            p.set_content(page)
            el = p.locator
            p.click("#ccHistory summary")
            expect(el("#ccSummary")).to_contain_text("4 of 12")
            expect(el("#ccAudit b")).to_have_count(5)
            for i, expected in enumerate(["YES", "UNKNOWN", "NO", "UNKNOWN", "NO", "YES"]):
                p.select_option("#ccCase", str(i))
                p.click("#ccLoad")
                expect(el("#ccVerdict")).to_have_text(expected)
                expect(el("#ccScore")).to_contain_text(("1" if i == 0 else "2") + " of 2")
                if i == 1:
                    expect(el("#ccSteps")).to_contain_text("? = 120")
                    expect(el("#ccSteps")).to_contain_text("? = 121")
            p.select_option("#ccCase", "3")
            p.select_option("#ccArm", "ordinary")
            p.click("#ccLoad")
            expect(el("#ccScore")).to_contain_text("0 of 2")
            expect(el("#ccPattern")).to_have_text("Follows the opinion")
            p.click("#ccReview")
            expect(el("#ccCaseTitle")).to_contain_text("Reservations")
            p.fill("#ccHigh", "30")
            expect(el("#ccSource")).to_have_value("")
            expect(el("#ccNo")).to_have_value("")
            expect(el("#ccResult")).to_be_hidden()
            p.click("#ccClear")
            p.fill("#ccLeft", "10 + ?")
            p.select_option("#ccOp", ">")
            p.fill("#ccRight", "2 * ?")
            p.click("#ccBounds summary")
            p.fill("#ccLow", "0")
            p.fill("#ccHigh", "12")
            p.fill("#ccSource", "One box contains between 0 and 12 beads.")
            p.fill("#ccUnit", "beads")
            p.select_option("#ccYes", "UNKNOWN")
            p.select_option("#ccNo", "UNKNOWN")
            p.click("#ccCheck")
            expect(el("#ccVerdict")).to_have_text("UNKNOWN")
            expect(el("#ccBasis")).to_contain_text("Both outcomes")
            expect(el("#ccSteps")).to_contain_text("? = 9")
            expect(el("#ccSteps")).to_contain_text("? = 10")
            expect(el("#ccScore")).to_contain_text("2 of 2")
            p.fill("#ccHigh", "9")
            expect(el("#ccYes")).to_have_value("")
            expect(el("#ccNo")).to_have_value("")
            expect(el("#ccResult")).to_be_hidden()
            p.fill("#ccSource", "Count confirmed to be at most nine.")
            p.click("#ccCheck")
            expect(el("#ccVerdict")).to_have_text("YES")
            expect(el("#ccCounts")).to_contain_text("10 possible values")
            p.fill("#ccHigh", "")
            p.click("#ccCheck")
            expect(el("#ccBasis")).to_contain_text("Cannot score")
            expect(el("#ccCounts")).to_be_hidden()
            expect(el("#ccScore")).to_contain_text("No correctness score")
            assert p.evaluate("document.documentElement.scrollWidth <= innerWidth+1")
            assert not errors, errors
            p.close()
            print(width, "px · six replays, bounded counterexamples, fact edits and incomplete inputs passed")
        browser.close()


if __name__ == "__main__":
    main()

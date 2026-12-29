"""Standalone offline mobile check for the selector. No servers or network requests."""
import json
from pathlib import Path
from playwright.sync_api import sync_playwright,expect

ROOT=Path(__file__).resolve().parents[1]
def read(name):
    return (ROOT/name).read_text(encoding="utf8")

def main():
    html='<meta name="viewport" content="width=device-width,initial-scale=1"><div id="sChoose">'
    html+=read("selector-panel.html")+"</div><script>"
    html+=read("branch-engine.js")+read("selector.js")+";window.selectorEvidence="+read("selector-summary.json")+";\n"+read("selector-ui.js")+"</script>"
    with sync_playwright() as pw:
        browser=pw.chromium.launch(channel="chrome",headless=True)
        for width in [320,390]:
            p=browser.new_page(viewport=dict(width=width,height=800),is_mobile=True,has_touch=True)
            errors=[]
            p.on("pageerror",lambda e, report=errors.append: report(str(e)))
            p.route("**/*",lambda route:route.abort())
            p.set_default_timeout(3000)
            p.set_content(html)
            expect(p.locator("#selLead")).to_contain_text("195")
            p.select_option("#selFamily","0")
            expect(p.locator("#selDenom")).to_contain_text("1,920")
            p.click("#selExample")
            p.click("#selRun")
            expect(p.locator("#selOutput")).to_contain_text("Selector choice")
            p.click("#selClear")
            for key,text in {"Field0":"Tasks","Field1":"Helpers","Act0":"Print","Act1":"Write","Act2":"Draw"}.items():
                p.fill("#sel"+key,text)
            for i,values in enumerate(((10,1,"YNN"),(20,2,"NYN")),1):
                for j,v in enumerate(values[:2]):
                    p.fill(f"#selObs{i}x{j}",str(v))
                for j,v in enumerate(values[2]):
                    p.select_option(f"#selObs{i}y{j}",v)
            p.fill("#selNewx0","17");p.fill("#selNewx1","2")
            p.click("#selRun")
            expect(p.locator("#selOutput")).to_contain_text("Selector choice")
            p.select_option("#selObs2y0","")
            expect(p.locator("#selOutput")).to_be_hidden()
            p.click("#selRun")
            expect(p.locator("#selError")).to_contain_text("unknown outcome")
            p.fill("#selThird","Supply")
            expect(p.locator("#selNewx2")).to_be_visible()
            assert p.evaluate("document.documentElement.scrollWidth<=innerWidth+1")
            assert not errors,errors
            print(width,"selector demo and custom entry, unknown rejection and third signal passed")
            p.close()
        browser.close()
if __name__=="__main__":main()

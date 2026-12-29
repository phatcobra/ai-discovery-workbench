"""Exercise a deliberate wait and an actual fault recovery in Chrome without contacting a model."""
import json

from browser_views import open_report, run_views
from playwright.sync_api import expect


def exercise(page,url):
    faults = open_report(page, url)
    get=lambda key:page.locator("#recoverTick"+key)
    fits=lambda:page.evaluate("document.documentElement.scrollWidth <= innerWidth+1")
    if url.endswith("#facts"):
        page.locator("#poOpen").click()
    get("Panel").locator(":scope > summary").click()
    get("Guess").select_option(index=1)
    get("Try").click()
    expect(get("Finding")).to_contain_text("5 more cases")
    expect(get("Trade")).to_contain_text("D2 from 5 to 13")
    expect(get("Trade")).to_contain_text("A1 from 5 to 4")
    assert fits()
    get("Play").locator(":scope > summary").click()
    get("Test").click()
    expect(get("Path")).to_contain_text("At time 9")
    expect(get("Path").locator(".poTrack span")).to_have_count(40)
    assert fits()
    get("Method").select_option("early")
    get("Test").click()
    expect(get("Path")).to_contain_text("misses the deadline")
    def export():
        with page.expect_download() as event:
            get("Save").click()
        return event.value.path().read_bytes()
    first=export()
    assert b"Always start early" not in first and b"guess" not in first.lower()
    doc=json.loads(first)
    assert doc["recoveries"]["best"][13]["at"]==9 and doc["recoveries"]["best"][13]["extra"]==13
    get("Guess").select_option(index=2)
    get("Run").click()
    assert export()==first
    get("Short").click()
    expect(get("Finding")).to_contain_text("Starting early")
    expect(get("Bars")).to_contain_text("71")
    get("Ft").click()
    expect(get("Bars")).to_contain_text("98")
    get("Edit").click()
    get("End").fill("54")
    expect(get("Result")).to_be_hidden()
    get("Run").click()
    expect(get("Error")).to_contain_text("No plan fits")
    get("Jobs").fill("0:1 1:1\n0:1")
    get("End").fill("4")
    get("Run").click()
    expect(get("Finding")).to_contain_text("finish by 4")
    custom=json.loads(export())
    assert custom["jobs"]==[[[0,1],[1,1]],[[0,1]]]
    get("Review").locator("summary").click()
    expect(get("Study")).to_contain_text("3,000")
    expect(get("Study")).to_contain_text("2913")
    get("ExtraDemo").click(timeout=20000)
    expect(get("Finding")).to_contain_text("1 more case overall",timeout=20000)
    expect(get("Trade")).to_contain_text("A3 from 0 to 4")
    get("Edit").click()
    get("Import").click()
    expect(get("Result")).to_be_hidden()
    expect(get("End")).to_have_value("55")
    get("Jobs").fill("0:2 bad")
    get("Run").click()
    expect(get("Error")).to_contain_text("job line 1")
    assert fits() and not faults,faults
    print(page.viewport_size["width"],"px · wait, loss, interactive repair, changed costs, blinded exports and custom schedule passed")


if __name__ == "__main__":
    run_views(exercise, "Find-a-hidden-option.html", "#options", "#facts")

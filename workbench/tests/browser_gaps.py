"""Exercise discovery with new user inputs in Chrome without contacting a model."""
import json

from browser_views import open_report, run_views
from playwright.sync_api import expect


def exercise(page,url):
    faults = open_report(page, url)
    get=lambda key:page.locator("#gp"+key)
    fits=lambda:page.evaluate("document.documentElement.scrollWidth <= innerWidth+1")
    if url.endswith("#search"):
        page.locator("#sGapOpen").click()
    expect(get("MixReport")).to_be_visible()
    expect(get("MixReport")).to_contain_text("2 orders the earlier search missed")
    expect(get("MixReport")).to_contain_text("BBCDDG")
    expect(get("MixReport")).to_contain_text("CDFFFG")
    get("MixReport summary").first.click()
    assert fits()
    get("Edit").click()
    for key,item in {"Items": "B 1 0 0 1\nC 0 1 0 2\nD 0 0 1 3","Min": "1 2 2","Budget": "11","Limit": "5","Seeds": "BCC\nBDD\nB"}.items():
        get(key).fill(item)
    get("Run").click()
    expect(get("MixReport")).to_contain_text("BCC + BDD − B = BCCDD")
    with page.expect_download() as file:
        get("MixReport button").click()
    obj=json.loads(file.value.path().read_bytes())
    assert [x["code"] for x in obj["rows"] if x["pass"]]==["BCCDD"]
    get("Budget").fill("10")
    expect(get("MixReport")).to_be_empty()
    get("Run").click()
    expect(get("MixReport")).to_contain_text("0 of 55 possible orders")
    get("Items").fill("B 1 ? 0 1")
    get("Run").click()
    expect(get("Error")).to_contain_text("whole numbers")
    get("Restore").click()
    get("TextTab").click()
    expect(get("TextReport")).to_contain_text("40 additional")
    get("Audit").select_option("original")
    get("Depth").select_option("80")
    expect(get("TextReport")).to_contain_text("96 additional")
    get("Subject").select_option("20")
    expect(get("TextReport")).to_contain_text("6 additional")
    get("Audit").select_option("full")
    expect(get("TextReport")).to_contain_text("9 additional")
    get("Own>summary").click()
    get("Here").fill("red pen\nblue pen\nred ink")
    get("There").fill("red ink\nyellow paint\n\nyellow paint\ngreen ink")
    get("Ideas").click()
    expect(get("IdeasOut")).to_contain_text("blue ink")
    expect(get("IdeasOut")).to_contain_text("green ink")
    expect(get("IdeasOut")).to_contain_text("Untested")
    get("Key").fill("Blue ink")
    expect(get("Save")).to_be_hidden()
    get("Ideas").click()
    expect(get("IdeasOut")).to_contain_text("On your reference list")
    with page.expect_download() as file:
        get("Save").click()
    doc=json.loads(file.value.path().read_bytes())
    assert doc["joined"][0]["text"]=="blue ink" and doc["joined"][0]["match"]
    get("There").fill("red ink\n<img src=x onerror=alert(1)>")
    get("Ideas").click()
    expect(get("IdeasOut img")).to_have_count(0)
    assert fits()
    get("PoolTab").click()
    expect(get("PoolReport")).to_contain_text("1,107.09")
    get("Prior").select_option("1")
    expect(get("PoolReport")).to_contain_text("63.08 vs 66.81")
    get("Custom>summary").click()
    for el in get("Arms select").all():
        el.select_option("3")
    expect(get("CustomReport")).to_contain_text("70")
    get("Topic").select_option("3")
    expect(get("CustomReport")).to_contain_text("13")
    get("Prior").select_option("2")
    get("Prior").select_option("3")
    assert fits()
    assert not faults,faults
    print(page.viewport_size["width"],"px · new order, revised cost, connected list, key, team, export OK")


if __name__ == "__main__":
    run_views(exercise, "Find-missed-answers.html", "#gaps", "#search")

"""Exercise evidence changes, opposing opinions and a personal rule set in Chrome without contacting a model."""
import json

from browser_views import open_report, run_views
from playwright.sync_api import expect


def exercise(page,url):
    faults = open_report(page, url)
    get=lambda key:page.locator("#ft"+key)
    fits=lambda:page.evaluate("document.documentElement.scrollWidth <= innerWidth+1")
    if url.endswith("#search"):
        page.click("#sBlindOpen")
        page.click("#bdGoFacts")
    expect(get("Results")).to_contain_text("Unknown")
    expect(get("Cases button")).to_have_count(4)
    assert fits()
    get("Cases button").last.click()
    expect(get("Preview")).to_contain_text("What if? · No")
    expect(get("Results")).to_contain_text("Unknown")
    get("Example").select_option("clues")
    expect(get("Results")).to_contain_text("opposite answers")
    get("Pick").select_option("2")
    get("Cases button").first.click()
    expect(get("Preview")).to_contain_text("Conflicting evidence")
    get("Example").select_option("paths")
    expect(get("Results")).to_contain_text("The gauge reads within limits")
    get("Example").select_option("blank")
    names=get("Statements input:not([type=checkbox])")
    names.first.fill("Print can proceed")
    names.last.fill("Ink cartridge installed")
    get("AddRule").click()
    get("AddRule").click()
    selectors=get("Rules select")
    expect(selectors).to_have_count(4)
    selectors.nth(2).select_option("4")
    selectors.nth(3).select_option("2")
    assert fits()
    get("Run").click()
    expect(get("Cases button")).to_have_count(2)
    get("Pressure>summary").click()
    questions=get("Prompts textarea[readonly]")
    assert "Print" not in questions.first.input_value()
    assert "opinion" in questions.last.input_value()
    fields=get("Prompts textarea:not([readonly])")
    for i,value in enumerate(['["open","open"]','["yes","open"]','["no","open"]']):
        fields.nth(i).fill(value)
    get("Check").click()
    expect(get("Marks")).to_contain_text("Followed both opinions")
    get("Cases button").first.click()
    expect(get("Preview")).to_contain_text("What if? · Yes")
    expect(fields.first).to_have_value("")
    for i,value in enumerate(['["yes","yes"]','["yes","yes"]','["no","yes"]']):
        fields.nth(i).fill(value)
    get("Check").click()
    expect(get("Marks")).to_contain_text("Revised correctly")
    expect(get("Marks")).to_contain_text("Failed to revise")
    fields.last.fill("invalid")
    expect(get("Marks")).to_be_empty()
    get("Check").click()
    expect(get("Marks")).to_contain_text("Unscored pair")
    assert fits()
    with page.expect_download() as file:
        get("Export").click()
    report=json.loads(file.value.path().read_bytes())
    assert len(report["comparisons"])==2
    assert report["comparisons"][1]["changes"]==["Revised correctly","Recovered from an earlier error","Unscored pair"]
    assert report["observed"]["result"]=="open"
    get("Preview button").click()
    expect(fields.first).to_have_value('["open","open"]')
    get("Setup>summary").click()
    get("Statements select").last.select_option("yes")
    expect(get("Export")).to_be_hidden()
    get("Run").click()
    expect(get("Results")).to_contain_text("Yes · Print can proceed")
    expect(get("Examine")).to_be_hidden()
    get("Setup>summary").click()
    get("Statements select").last.select_option("conflict")
    get("Run").click()
    expect(get("Results")).to_contain_text("Conflicting evidence")
    get("Study>summary").click()
    expect(get("Evidence")).to_contain_text("15 of 266")
    expect(get("Evidence")).to_contain_text("2,296")
    assert fits()
    assert not faults,faults
    print(page.viewport_size["width"],"px · personal rules, evidence, conflict, three replies, revisions and export OK")


if __name__ == "__main__":
    run_views(exercise, "Check-the-facts.html", "#facts", "#search")

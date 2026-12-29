"""Personal searches on two phone-sized screens. No inference or dashboard writes."""
import json
import sys
import tempfile
import threading
from pathlib import Path

from playwright.sync_api import expect, sync_playwright

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
import viewer


def fit(p):
    assert p.evaluate("document.documentElement.scrollWidth <= innerWidth"), p.url


def review(card, vote, minutes, source):
    card.locator('summary').filter(has_text="Record").first.click()
    fields = card.locator(".psReading")
    fields.first.select_option(vote)
    fields.last.fill(minutes)
    card.locator(".psSource").fill(source)
    card.locator(".psRecord").click()


def save(p, selector, path):
    with p.expect_download() as transfer:
        p.click(selector)
    transfer.value.save_as(str(path))


def exercise(p, folder):
    el = p.locator
    el("#psOpen").wait_for()
    fit(p)
    p.click("#psOpen")
    p.fill("#psGoal", "How could we cut rehearsal setup time?")
    p.select_option("#psMode", "own")
    p.fill("#psFacts", "Do not move instruments while people are playing.")
    p.fill("#psBaseline", "Set up every stand after the break")
    p.fill("#psSeeds", "Stage stands in pairs\nCatalogue the cases")
    p.click("#psVary summary")
    p.fill("#psContexts", "During the lunch break")
    p.fill(".psName", "Did everyone have a stand?")
    p.click("#psAddCheck")
    el(".psType").last.select_option("<=")
    el(".psName").last.fill("Minutes")
    el(".psTarget").last.fill("8")
    fit(p)
    p.click("#psBegin")
    expect(el("#psHeadline")).to_contain_text("No alternative")
    assert not el(".psCard[data-check=pass]").count()
    card = el(".psCard").filter(has=p.get_by_text("Stage stands in pairs", exact=True))
    review(card, "yes", "11", "Private dry run")
    expect(card).to_have_attribute("data-check", "fail")
    p.click("#psChallenge summary")
    assert p.input_value("#psRequest") == ""
    for field in el("#psReleaseLines input").all():
        field.check()
    p.click("#psReleaseUse")
    assert "11" not in p.input_value("#psRequest") and "Stage stands" not in p.input_value("#psRequest")
    el("#psHistory").check()
    assert "11" in p.input_value("#psRequest") and "Private dry run" not in p.input_value("#psRequest")
    el("#psHistory").uncheck()
    assert "11" not in p.input_value("#psRequest")
    assert "Minutes" in p.inner_text("#psNextInfo")
    reject = el(".psCard").filter(has=p.get_by_text("Catalogue the cases", exact=True))
    reject.get_by_text("Exclude this idea", exact=True).click()
    reject.locator("input[maxlength='300']").fill("The cases are shared.")
    reject.get_by_text("Exclude and keep a record", exact=True).click()
    expect(reject).to_have_attribute("data-check", "blocked")
    card.locator(".psRevise").click()
    assert p.input_value("#psMore") == "Stage stands in pairs"
    new = "Stage stands by section before the rehearsal"
    p.fill("#psMore", new)
    p.click("#psNext")
    expect(el("#psRound")).to_contain_text("Round 2")
    changed = el(".psCard").filter(has=p.get_by_text(new, exact=True))
    expect(changed).to_have_attribute("data-check","unknown")
    review(changed, "yes", "8", "Count and timer, first rehearsal")
    expect(changed).to_have_attribute("data-check","pass")
    review(changed, "no", "7", "One missing stand in a second trial")
    expect(changed).to_have_attribute("data-check","mixed")
    p.select_option("#psFilter","pass")
    assert el(".psCard").count()==0
    p.select_option("#psFilter","fail")
    expect(el(".psCard[data-check=mixed]")).to_have_count(1)
    fit(p)
    search = folder / "search.json"
    save(p, "#psSave", search)
    p.click("#psRestart")
    p.get_by_text("Reopen my saved search",exact=True).click()
    bad = json.loads(search.read_text(encoding="utf-8"))
    bad["rules"]["checks"][1]["target"]="11"
    p.set_input_files("#psRead",{"name": "edited.json","mimeType": "application/json","buffer": json.dumps(bad).encode()})
    expect(el("#psError")).to_contain_text("Cannot reopen")
    p.set_input_files("#psRead",str(search))
    expect(changed).to_have_attribute("data-check","mixed")
    p.select_option("#psFilter","blocked")
    expect(reject).to_have_attribute("data-check","blocked")
    p.click("#psAmend")
    expect(el("#psGoal")).to_have_value("How could we cut rehearsal setup time?")
    el(".psTarget").last.fill("10")
    p.click("#psBegin")
    expect(el("#psRound")).to_contain_text("Round 1")
    expect(el(".psCard[data-check=blocked]")).to_have_count(0)
    save(p, "#psSave", search)
    p.click("#psHome")
    p.click("#psWords")
    p.fill("#psGoal","Short label for a lunch sign")
    p.fill("#psBaseline","Tasty hot soup today")
    p.fill(".psName", "3")
    p.click("#psAddCheck")
    el(".psType").last.select_option("avoids")
    el(".psName").last.fill("Tasty")
    p.click("#psBegin")
    expect(el(".psCard[data-check=fail]")).to_have_count(1)
    p.click("#psNext")
    expect(el(".psCard[data-check=pass]")).to_contain_text("hot soup today")
    fit(p)
    p.get_by_text("Keep a copy in this browser",exact=True).click()
    p.click("#psKeep")
    expect(el("#psSaveNote")).to_contain_text("Saved here")
    p.reload()
    if p.url.startswith("http") and not p.url.endswith("#solve"):
        p.click("#learnSolve")
    p.click("#psResume")
    expect(el(".psCard[data-check=pass]")).to_contain_text("hot soup today")
    p.click("#psHome")
    p.once("dialog",lambda dialog:dialog.accept())
    p.click("#psRemove")
    expect(el("#psStored")).to_be_hidden()
    p.click("#psNumbers")
    for field,value in {"Title": "Water for volunteers","Metric0": "Cost","Target0": "18","Metric1": "Litres",
                            "Target1": "7","Item0": "Small","Max0": "4","Value0_0": "3","Value0_1": "2",
                            "Item1": "Large","Max1": "2","Value1_0": "5","Value1_1": "4"}.items():
        p.fill("#np"+field, value)
    fit(p)
    p.click("#npRun")
    expect(el("#npResults h3").first).to_contain_text("Cost = 10")
    p.click("[data-np-block='0']")
    expect(el("#npResults h3").first).to_contain_text("Cost = 11")
    p.fill("#npTarget0","9")
    p.click("#npRun")
    expect(el("#npResults h3").first).to_contain_text("No mix fits")
    plan=folder/"mix.json"
    save(p,"#npSave",plan)
    p.click("#npBlank")
    p.click("#npLoad summary")
    p.set_input_files("#npFile",str(plan))
    expect(el("#npResults h3").first).to_contain_text("No mix fits")
    fit(p)


def main():
    server=viewer.ThreadingHTTPServer(("127.0.0.1",0),viewer.UI)
    threading.Thread(target=server.serve_forever,daemon=True).start()
    home=f"http://127.0.0.1:{server.server_port}/"
    offline=(ROOT.parent/"outputs"/"Solve-my-problem.html").as_uri()
    try:
        with sync_playwright() as pw, tempfile.TemporaryDirectory() as tmp:
            browser=pw.chromium.launch(channel="chrome",headless=True)
            for url,width in ((home+"#solve",390),(offline,320)):
                errors=[]
                p=browser.new_page(viewport={"width": width,"height": 830},has_touch=True,is_mobile=True)
                def limit(route, *, errors=errors):
                    if route.request.method=="GET" and (route.request.url==offline or route.request.url.startswith(home)):
                        return route.continue_()
                    errors.append(route.request.method)
                    route.abort()
                p.route("**/*",limit)
                p.on("pageerror",lambda e, report=errors.append: report(str(e)))
                p.set_default_timeout(4500)
                p.goto(url)
                exercise(p,Path(tmp))
                assert not errors,errors
                print(width, "px passed. Own observations, exclusion, revision, conflict, save, tamper, restore, edit, wording, quantities.")
                p.close()
            browser.close()
    finally:
        server.shutdown()
        server.server_close()


if __name__=="__main__":
    main()

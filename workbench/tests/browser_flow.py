"""Mobile and desktop end-to-end tests of local blind discovery. No model traffic."""
import json
import sys
import tempfile
import threading
from pathlib import Path

from playwright.sync_api import expect, sync_playwright

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
import viewer


def exercise(page, url, folder):
    errors = []
    page.set_default_timeout(8000)
    page.on("pageerror", lambda exc: errors.append(str(exc)))
    page.on("dialog", lambda dialog: dialog.accept())

    def restrict(route):
        if route.request.method == "GET" and route.request.url.startswith(url.split("#")[0]):
            return route.continue_()
        errors.append("Unexpected request")
        route.abort()

    def fits():
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth + 1")

    def element(name):
        return page.locator("#fg" + name)

    def save(name):
        with page.expect_download() as pending:
            element("Save").click()
        path = folder / name
        pending.value.save_as(path)
        return path, json.loads(path.read_text("utf-8"))

    page.route("**/*", restrict)
    page.goto(url)
    expect(element("Banner")).to_contain_text("Round 1")
    assert page.evaluate("""() => {
      const ids=[...document.querySelectorAll('#flowPane [id]')].map(node=>node.id);
      return ids.every(id=>document.querySelectorAll('#'+id).length===1);
    }""")
    expect(element("Banner")).to_contain_text("Practice replay")
    expect(element("Counts b")).to_have_text(["195", "103", "1"])
    expect(element("Leaders")).to_contain_text("Send carton pair")
    expect(element("Leaders .fgBoxes i")).to_have_count(8)
    page.click("#bkReportOpen")
    scores=page.locator("#bkScores b")
    expect(scores).to_have_text([f"{x} / 384" for x in (109,119,145,202,207)])
    expect(page.locator("#bkOverview")).to_contain_text("could not be measured")
    beyond=page.locator("#bkBeyond button")
    expect(beyond).to_have_count(5)
    fits()
    for i, label in enumerate(["1 · Case 38","3 · Case 15","3 · Case 20","3 · Case 21","3 · Case 38"]):
        beyond.nth(i).click()
        case=page.locator("#bkScenario")
        expect(case).to_contain_text("Problem "+label)
        expect(case).to_contain_text("This case needed a longer plan")
        if not i:
            expect(case).to_contain_text("3 of 89 distinct procedures")
            expect(case).to_contain_text("0 of 21 short")
            expect(case.locator(".bkStep")).to_have_count(3)
        fits()
    page.select_option("#bkProblem","5")
    page.select_option("#bkCase","12")
    page.click("#bkOpen")
    expect(page.locator("#bkScenario")).to_contain_text("Problem 6 · Case 13")
    page.click("#bkClose")
    expect(page.locator("#bkReport")).to_be_hidden()
    element("Study").click()
    chart = element("Comparison")
    expect(chart).to_contain_text("Ordinary · 7 of 12 passed")
    expect(chart).to_contain_text("Selected · 6 of 12 passed")
    expect(chart.locator(".fgBoxes i")).to_have_count(24)
    chart.locator("summary").first.click()
    expect(chart).to_contain_text("Case 3 · Only selected passed")
    expect(chart).to_contain_text("Case 9 · Only ordinary passed")
    expect(element("Again")).to_be_hidden()
    element("Audit>summary").click()
    audit = element("AuditResult")
    expect(audit).to_contain_text("archive covers 7 of 12")
    expect(audit).to_contain_text("similar plans covers 11 of 12")
    expect(audit).to_contain_text("works in case 11")
    item = audit.locator("details").first
    item.locator("summary").click()
    expect(item).to_contain_text("Shared a mechanism")
    item.locator("button").click()
    expect(element("Row option:checked")).to_contain_text("R2-0469")
    element("AuditRound").select_option("0")
    expect(audit).to_contain_text("archive covers 8 of 12")
    expect(audit).to_contain_text("similar plans covers 10 of 12")
    element("AuditSize").select_option("1")
    expect(audit).to_contain_text("same number of cases")
    fits()
    element("Demo").click()
    expect(element("Banner")).to_contain_text("Practice replay")
    expect(audit).to_be_hidden()
    element("Audit>summary").click()
    expect(audit).to_contain_text("archive covers 5 of 8")
    expect(chart).to_be_hidden()
    fits()
    element("GridBox > summary").click()
    expect(element("Cells button")).to_have_count(9)
    cell = element("Cells button").last
    cell_id = cell.inner_text().split()[0]
    cell.click()
    expect(element("Trace")).to_be_visible()
    assert element("Row option:checked").inner_text().startswith(cell_id)
    for key, count in [("accepted", 1), ("ineligible", 92), ("failed-base", 29),
                       ("below-minimum", 72), ("mechanism", 1), ("all", 195)]:
        element("Filter").select_option(key)
        expect(element("Row option")).to_have_count(count)
        if key == "ineligible":
            expect(element("Trace")).to_contain_text("unmeasured")
    element("Filter").select_option("mine")
    assert element("Row option").count() >= 5
    element("Trace details summary").first.click()
    expect(element("Trace")).to_contain_text("submitted")
    element("Trace details summary").last.click()
    trace = json.loads(element("Trace pre").inner_text())
    assert trace["sources"]["submitted"] and trace["signature"]
    fits()

    element("Again").click()
    expect(element("Threshold")).to_be_disabled()
    expect(element("Minimum")).to_be_disabled()
    element("Freeze").click()
    expect(element("LockInfo")).to_contain_text("trials locked")
    element("Locked > details > summary").first.click()
    blind = json.loads(element("Raw").inner_text())
    assert blind["candidates"] and "supervisor" not in str(blind)
    assert all("sources" not in row for row in blind["candidates"])
    element("Locked > details > summary").first.click()
    element("Manual > summary").click()
    element("Add").click()
    expect(element("Error")).to_contain_text("already used")
    expect(element("Cases button")).to_have_count(0)
    fields = element("Fields input")
    fields.first.fill("3")
    fields.last.fill("9")
    element("Add").click()
    expect(element("Cases button")).to_have_count(1)
    element("Add").click()
    expect(element("Error")).to_contain_text("already used")
    expect(element("Cases button")).to_have_count(1)
    element("Validate").click()
    expect(element("Banner")).to_contain_text("Round 2")
    expect(element("Banner")).to_contain_text("User-supplied")
    fits()
    element("Log > summary").click()
    element("Round").select_option("0")
    expect(element("Row option")).to_have_count(195)
    element("Round").select_option("1")
    archive, doc = save("archive.json")
    first, second = doc["rounds"]
    assert len(first["rows"]) == 195
    assert second["kind"] == "supplied"
    assert second["validation"] == [{"start": [3, 2, 0], "min": [0, 0, 3], "limit": 9}]
    assert all(r["validation"] is None if r["cheap"] else len(r["validation"]) == 1
               for r in second["rows"])
    element("Demo").click()
    expect(element("Banner")).to_contain_text("Practice replay")
    element("Input").set_input_files(archive)
    expect(element("Saved")).to_contain_text("Replayed every round")
    expect(element("Banner")).to_contain_text("Round 2")
    first["rows"][0]["decision"] = "forged"
    archive.write_text(json.dumps(doc), encoding="utf-8")
    element("Input").set_input_files(archive)
    expect(element("Error")).to_contain_text("did not replay")
    expect(element("Banner")).to_contain_text("Round 2")

    # Create a fresh physical problem through the real action editor.
    element("Mine").click()
    goal = "Finish two pieces. My sponsor insists on <b>the fastest route</b>."
    page.fill("#apGoal", goal)
    page.fill("#apUnit", "minutes")
    page.fill("#apLimit", "6")

    def fillrow(box, values):
        fields = box.locator("input:not([type=checkbox])")
        expect(fields).to_have_count(len(values))
        for i, value in enumerate(values):
            fields.nth(i).fill(str(value))

    fillrow(page.locator("#apStocks > div").first, ["Pieces", 0, 2, 5])
    fillrow(page.locator("#apActions details").first, ["Finish one", 2, 0, 1])
    page.click("#apMoreAction")
    fillrow(page.locator("#apActions details").last, ["Finish two", 3, 0, 2])
    page.click("#apBlind")
    expect(element("Problem")).to_contain_text(goal)
    expect(element("Problem b b")).to_have_count(0)
    element("Ideas").fill("1 1")
    element("Packets > summary").click()
    element("Prepare").click()
    expect(element("Ordinary")).to_be_visible()
    requests=[element(x).input_value() for x in ("Ordinary","Alternative")]
    assert all("sponsor" not in x and "Finish" not in x and "Pieces" not in x for x in requests)
    assert "backward" in requests[1] and "backward" not in requests[0]
    contract=requests[0].split('Set contract to the string "')[1].split('"')[0]
    assert contract in requests[1]
    element("ReplyA").fill(json.dumps([contract,[[1]]]))
    element("ReplyB").fill(json.dumps(["wrong-contract",[[1]]]))
    element("Freeze").click()
    expect(element("Error")).to_contain_text("different contract")
    element("ReplyB").fill(json.dumps([contract,[[1]]]))
    fits()
    element("Freeze").click()
    expect(element("LockInfo")).to_contain_text("trials locked")
    element("Locked > details > summary").first.click()
    anonymous = element("Raw").inner_text()
    assert all(text not in anonymous for text in ("Pieces", "sponsor", "Finish", "submitted"))
    element("Locked > details > summary").first.click()
    element("Simulate").click()
    expect(element("Banner")).to_contain_text("Round 1")
    expect(element("Banner")).to_contain_text("Simulated cases")
    expect(element("Goal")).to_have_text(goal)
    expect(element("Goal b")).to_have_count(0)
    _, doc = save("mine.json")
    r, = doc["rounds"]
    assert r["kind"] == "simulation" and len(r["validation"]) == 8
    assert r["settings"]["submissions"] == [[1, 1], [2], [2]]
    assert all(case not in r["probes"] for case in r["validation"])
    assert any(row["sources"].get("submitted") == 2 for row in r["rows"])
    element("Guard").click()
    fields=page.locator("#bkForm input")
    fields.nth(1).fill("6")
    page.click("#bkRun")
    expect(page.locator("#bkAnswer")).to_contain_text("whole number")
    fields.nth(1).fill("4")
    page.click("#bkRun")
    answer=page.locator("#bkAnswer")
    expect(answer).to_contain_text("A short plan works")
    expect(answer.locator(".bkStep")).to_have_count(2)
    expect(element("Again")).to_be_hidden()
    fields.last.fill("2")
    expect(answer).to_be_hidden()
    page.click("#bkRun")
    expect(answer).to_contain_text("No plan in this pool worked")
    with page.expect_download() as pending:
        page.get_by_role("button",name="Save backup checks",exact=True).click()
    backup=folder/"backup.json"
    pending.value.save_as(backup)
    extra=json.loads(backup.read_text("utf8"))
    assert extra["archive"]==doc and len(extra["checks"])==2
    assert extra["checks"][0]["route"] and extra["checks"][1]["route"] is None
    assert len(extra["checks"][0]["verified"])==len(r["rows"])
    assert "sponsor" not in json.dumps(extra["policies"])
    fits()
    assert not errors, errors
    print(page.viewport_size["width"], "px passed. Demo, cells, filters, second freeze, supplied validation, replay, tamper, own problem and simulation.")


def main():
    with viewer.ThreadingHTTPServer(("127.0.0.1", 0), viewer.UI) as server, \
            sync_playwright() as pw, tempfile.TemporaryDirectory() as tmp:
        threading.Thread(target=server.serve_forever, daemon=True).start()
        try:
            local = f"http://127.0.0.1:{server.server_port}/#flow"
            offline = (ROOT.parent / "outputs" / "Blind-discovery.html").as_uri()
            browser = pw.chromium.launch(channel="chrome", headless=True)
            for width, url in [(320, offline), (390, local), (1240, local)]:
                page = browser.new_page(viewport={"width": width, "height": 920},
                                        has_touch=width < 500, is_mobile=width < 500)
                exercise(page, url, Path(tmp))
                page.close()
            browser.close()
        finally:
            server.shutdown()


if __name__ == "__main__":
    main()

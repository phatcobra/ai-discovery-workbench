"""Real browser, disposable loopback server, no Ollama or remote provider."""
import json
import sys
import tempfile
import threading
from pathlib import Path
from unittest.mock import patch

from playwright.sync_api import expect, sync_playwright

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
import discovery_local
import viewer

MODEL = "qwen3.5:4b"


def exercise(page, url, records, folder):
    page.set_default_timeout(6500)
    errors=[]
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.on("dialog", lambda dialog: dialog.accept())
    def permit_local(route):
        if route.request.url.startswith(url):
            route.continue_()
        else:
            errors.append("External URL")
            route.abort()
    page.route("**/*",permit_local)
    page.goto(url+"#grow")
    el=page.locator
    def fits():
        assert page.evaluate("document.documentElement.scrollWidth<=innerWidth+1")
    def approve_first():
        expect(el("#psWordsPanel")).to_be_visible()
        expect(el("#psFirstText")).to_have_value("")
        for button in el(".wrKeep").all():
            button.click()
        page.click("#psApplyWords")
        page.click("#psPreview")

    def approve_reopened():
        if not el("#psChallenge").evaluate("e=>e.open"):
            page.click("#psChallenge summary")
        expect(el("#psRelease")).to_be_visible()
        expect(el("#psRequest")).to_have_value("")
        expect(el("#psReleaseUse")).to_be_disabled()
        for box in el("#psReleaseLines input").all():
            box.check()
        page.click("#psReleaseUse")
    expect(el("#psIndependent")).to_be_checked()
    expect(el("#psScope")).to_contain_text("Each AI request uses only")
    page.fill("#psGoal","Can one helper file 22 folders?")
    page.fill("#psFacts","No spare desk. The helper has twelve minutes.")
    page.fill("#psBaseline","File in date order")
    page.fill("#psSeeds","Sort by label\nCollect duplicates")
    page.click("#psPrivate summary")
    page.fill("#psOpinion","The manager insists I am right")
    page.fill(".psName","Every file accounted for?")
    page.click("#psPreview")
    approve_first()
    expect(el("#psFirstText")).to_be_visible()
    preview=page.input_value("#psFirstText")
    assert all(x not in preview for x in ("manager","date order","label","duplicates"))
    page.fill("#psOpinion","I strongly disagree with the manager")
    page.fill("#psBaseline","Start with the smallest folder")
    expect(el("#psFirstText")).to_be_hidden()
    page.click("#psPreview")
    expect(el("#psFirstText")).to_have_value(preview)
    page.fill("#psFacts","One spare desk. The helper has twelve minutes.")
    page.click("#psPreview")
    approve_first()
    assert page.input_value("#psFirstText")!=preview
    page.click("#gpLoadStart")
    # Pending contrasts must not reuse the first version's prior approval.
    page.click("#psTwins > summary")
    page.click("#psTwinCopy")
    page.fill("#psTwinGoal","I want a no. Can one helper file 22 folders?")
    page.click("#gpGenerateStart")
    expect(el("#psTwinError")).to_contain_text("Finish comparing")
    assert not records
    page.click("#psTwinCompare")
    page.select_option("#psTwinBlocks select","private")
    if el("#psTwinBlocks .twCaution input").is_visible():
        el("#psTwinBlocks .twCaution input").check()
    page.click("#psTwinUse")
    approve_first()
    page.click("#gpReviewStart")
    packet=json.loads(page.inner_text("#gpDataStart"))
    assert not records and packet["stage"]=="first"
    assert packet["tried"]==packet["failures"]==[]
    assert all(w not in str(packet) for w in ("manager","smallest","duplicates","label","I want a no"))
    fits()
    page.click("#gpGenerateStart")
    expect(el("#psDecision")).to_contain_text("usual method")
    expect(el("#psProgress")).to_contain_text("New AI requests leave out earlier answers and results")
    expect(el("#psProgress")).not_to_contain_text("Older search")
    assert records==[packet]
    assert page.input_value("#psOpinion")==""
    assert el(".psCard[data-check='pass']").count()==0
    trial=el(".psCard").filter(has=page.get_by_text("Number each drawer\nIf a tab is absent → Count by hand",exact=True)).first
    expect(trial.locator(".psTag")).to_contain_text("Trial")
    assert "Local proposal" not in trial.inner_text()
    assert "Expert claims" not in trial.inner_text()
    trial.get_by_text("Reveal where this idea came from").click()
    assert "Local proposal" in trial.inner_text()
    assert "Expert claims" in trial.inner_text()
    def observe(card,value):
        card.locator("summary").filter(has_text="Record").first.click()
        card.locator(".psReading").first.select_option(value)
        card.locator(".psSource").fill("private test source")
        card.locator(".psRecord").click()
    observe(trial,"no")
    expect(trial).to_have_attribute("data-check","fail")
    expect(el("#psNextInfo")).to_contain_text("Every file accounted for?")
    observe(el(".psCard").first,"yes")
    expect(el("#psDecision")).to_contain_text("Keep it")
    page.fill("#psMore","Board vote favours another batch")
    page.click("#psChallenge summary")
    expect(el("#psPromptNote")).to_contain_text("Earlier answers and results stay out")
    current=page.input_value("#psRequest")
    contract={k:packet[k] for k in ("goal","avoid","limits","checks")}
    assert json.loads(current[current.index("{"):])==contract
    page.click("#gpLoadNext")
    page.click("#gpReviewNext")
    challenge=json.loads(page.inner_text("#gpDataNext"))
    assert challenge["stage"]=="challenge" and len(records)==1
    assert challenge==dict(packet,stage="challenge",round=2)
    for prompt in (current,str(challenge)):
        assert all(w not in prompt for w in ("manager","private test","duplicates","label","Expert claims",
                 "smallest folder","Number each drawer","Board vote","miss on check"))
    fits()
    page.click("#gpGenerateNext")
    expect(el("#psRound")).to_contain_text("Round 2")
    assert records==[packet,challenge]
    assert el(".psCard[data-check='pass']").count()==1
    page.select_option("#psFilter","all")
    observe(trial,"yes")
    expect(trial).to_have_attribute("data-check","mixed")
    assert page.input_value("#psRequest")==current
    with page.expect_download() as d:
        page.click("#psSave")
    dest=Path(folder)/"saved.json"
    d.value.save_as(str(dest))
    assert "manager" not in dest.read_text("utf-8")
    saved=json.loads(dest.read_text("utf-8"))
    assert saved["rules"]["blindFollowup"] is True
    assert "Board vote" in str(saved["events"]) and "private test source" in str(saved["events"])
    page.click("#psRestart")
    page.get_by_text("Reopen my saved search",exact=True).click()
    page.set_input_files("#psRead",str(dest))
    expect(el("#psRound")).to_contain_text("Round 2")
    expect(el("#psProgress")).not_to_contain_text("Older search")
    approve_reopened()
    assert page.input_value("#psRequest")==current
    page.click("#psRestart")
    page.get_by_text("Reopen my saved search",exact=True).click()
    page.set_input_files("#psRead",str(ROOT/"tests"/"independent_legacy.json"))
    expect(el("#psProgress")).to_contain_text("Older search")
    expect(el("#psProgress")).to_contain_text("New AI requests leave out earlier answers and results")
    page.click("#gpGenerateNext")
    expect(el("#psRelease")).to_be_visible()
    assert len(records)==2
    approve_reopened()
    page.click("#gpReviewNext")
    legacy=json.loads(page.inner_text("#gpDataNext"))
    assert legacy["tried"]==legacy["failures"]==[]
    for prompt in (page.input_value("#psRequest"),str(legacy)):
        assert "Let manager choose" not in prompt and "Draft a map" not in prompt and "Time <= 5" in prompt
    fits()
    assert len(records)==2
    page.click("#psRestart")
    page.click("#psIllustrate summary")
    expect(el("#psAttention")).to_contain_text("5.882%")
    page.fill("#psRatio","16")
    expect(el("#psAttention")).to_contain_text("50%")
    page.fill("#psProb","0")
    expect(el("#psOdds")).to_contain_text("No pass")
    fits()
    page.click("#psCompareOrders")
    expect(el("#fmAudit")).to_be_visible()
    expect(el("#fmAudit")).to_contain_text("67 distinct")
    expect(el("#fmAudit")).to_contain_text("10 of 13")
    expect(el("#fmSaves")).to_contain_text("Gemma")
    expect(el("#fmSaves")).to_contain_text("EEFGG")
    page.click("#fmFindOther")
    expect(el("#fmOther")).to_contain_text("923 checked")
    expect(el("#fmOther")).to_contain_text("CCDEFF")
    fits()
    page.select_option("#fmReplayTask","stock")
    expect(el("#fmAudit")).to_contain_text("31 distinct")
    page.select_option("#fmSlots","1")
    expect(el("#fmAudit")).to_contain_text("1 of 2")
    el("#fmAudit summary").last.click()
    expect(el("#fmAudit .fmRank")).to_have_count(31)
    fits()
    assert not errors,errors


def main():
    records=[]
    def mock(body,permitted):
        assert permitted()
        discovery_local._problem(body)
        records.append(body)
        return {"model": MODEL,"digest": "1"*64,"version": "0.32.6","seed": 41+body["round"],
                    "ideas": [{"action": "Number each drawer" if len(records)==1 else "Use a tally sheet",
                                "signal": "a tab is absent","response": "Count by hand","test": "Expert claims it works"}]}
    with patch.object(discovery_local,"models",return_value=[MODEL]),patch.object(discovery_local,"propose",side_effect=mock), viewer.ThreadingHTTPServer(("127.0.0.1",0),viewer.UI) as http, tempfile.TemporaryDirectory() as folder, sync_playwright() as pw:
        threading.Thread(target=http.serve_forever,daemon=True).start()
        browser=pw.chromium.launch(channel="chrome",headless=True)
        try:
            for width in [375,1220]:
                records.clear()
                page=browser.new_page(viewport={"width": width,"height": 852},is_mobile=width==375,has_touch=width==375)
                exercise(page,f"http://127.0.0.1:{http.server_port}/",records,folder)
                print(width,"px passed. Two blind requests and mocked replies, conflict, save, old and new replay, math and audit.")
                page.close()
        finally:
            browser.close()
            http.shutdown()


if __name__=="__main__":
    main()

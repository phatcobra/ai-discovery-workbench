"""Disposable dashboard and real client behavior. Mock provider only. No paid access."""
import json
import sys
import tempfile
import threading
from pathlib import Path
from unittest.mock import patch

from playwright.sync_api import expect, sync_playwright

ROOT=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(ROOT))
import discovery_local
import viewer
from modal_trial import SOURCE


def run():
    http=viewer.ThreadingHTTPServer(("127.0.0.1",0),viewer.UI)
    threading.Thread(target=http.serve_forever,daemon=True).start()
    url=f"http://127.0.0.1:{http.server_port}/"
    records=[]
    def fake(body,permitted):
        assert permitted()
        discovery_local._problem(body)
        records.append(body)
        return {"model": body["model"],"digest": "a"*64,"seed": 41+body["round"],"version": "0.0.1",
         "ideas": [{"action": "Place a marked tray under each chair","signal": "a tray is empty","response": "Offer the spare tray","test": "Inspect all trays for gaps"}]}
    try:
        with patch.object(discovery_local,"models",return_value=[SOURCE["model"]]),patch.object(discovery_local,"propose",side_effect=fake),sync_playwright() as pw,tempfile.TemporaryDirectory() as scratch:
            browser=pw.chromium.launch(channel="chrome",headless=True)
            for width in [375,1220]:
                p=browser.new_page(viewport={"width": width,"height": 832},is_mobile=width==375,has_touch=width==375)
                errors=[]
                p.on("pageerror",lambda e, report=errors.append: report(str(e)))
                p.route("**/*",lambda route:route.continue_() if route.request.url.startswith(url) else route.abort())
                p.set_default_timeout(15000)
                p.goto(url+"#grow")
                L=p.locator
                p.click("#psDemo summary")
                p.click("#psReplayModal")
                expect(L(".psCard").filter(has_text="Modal replay")).to_have_count(3)
                expect(L("#psProgress")).to_contain_text("Original mode")
                expect(L(".psCard[data-check=pass]")).to_have_count(0)
                p.once("dialog",lambda d:d.accept())
                p.click("#psRestart")
                p.click("#psExample")
                assert p.input_value("#psMode")=="grow"
                # Replay the original, measurement-sharing version of the protocol.
                p.uncheck("#psIndependent")
                expect(L("#psScope")).to_contain_text("Original mode shares your usual answer")
                p.click("#gpLoadStart")
                p.once("dialog",lambda dialog:dialog.dismiss())
                n=len(records)
                p.click("#gpGenerateStart")
                p.wait_for_timeout(130)
                assert len(records)==n
                p.once("dialog",lambda dialog:dialog.accept())
                p.click("#gpGenerateStart")
                expect(L("#psHeadline")).to_be_visible()
                expect(L("#psHeadline")).to_contain_text("No alternative")
                assert len(records)==n+1 and records[-1]["round"]==1
                assert len(records[-1]["checks"])==2
                assert p.evaluate("document.documentElement.scrollWidth<=innerWidth+1")
                tested=L(".psCard").filter(has_text="Place a marked tray").first
                expect(tested).to_have_attribute("data-check","unknown")
                tested.locator("summary").filter(has_text="See how").click()
                expect(tested).to_contain_text("Yes · a tray is empty")
                tested.get_by_text("Record a result",exact=True).click()
                tested.locator(".psReading").first.fill("8")
                tested.locator(".psReading").last.select_option("yes")
                tested.locator(".psSource").fill("Private fixture note")
                tested.locator(".psRecord").click()
                expect(tested).to_have_attribute("data-check","fail")
                second=L(".psCard").filter(has=p.get_by_text("Put four kits on each table",exact=True))
                second.get_by_text("Record a result",exact=True).click()
                second.locator(".psReading").first.fill("5")
                second.locator(".psReading").last.select_option("yes")
                second.locator(".psSource").fill("Fixture only")
                second.locator(".psRecord").click()
                expect(second).to_have_attribute("data-check","pass")
                p.click("#psNext")
                expect(L("#psRound")).to_contain_text("Round 2")
                expect(L("#psHeadline")).to_contain_text("1 alternative passed")
                assert L(".psCard[data-check=pass]").count()==0
                assert L(".psCard").filter(has_text="Repair").count()>=1
                assert p.evaluate("document.documentElement.scrollWidth<=innerWidth+1")
                p.click("#gpLoadNext")
                p.once("dialog",lambda dialog:dialog.accept())
                p.click("#gpGenerateNext")
                expect(L("#psRound")).to_contain_text("Round 3")
                assert "Private fixture note" not in json.dumps(records[-1]) and "measured 8" in str(records[-1]["failures"])
                with p.expect_download() as d:p.click("#psSave")
                dest=Path(scratch)/"replay.json";d.value.save_as(str(dest))
                p.click("#psRestart")
                p.get_by_text("Reopen my saved search",exact=True).click()
                p.set_input_files("#psRead",str(dest))
                expect(L("#psRound")).to_contain_text("Round 3")
                assert len(records)==n+2
                expect(L("#psProgress")).to_contain_text("Original mode")
                p.get_by_text("Learn when to use each plan",exact=True).click()
                p.click("#psLearn")
                expect(L("#brGoal")).to_have_value(records[-1]["goal"])
                assert not errors,errors
                print(width,"px passed. Approval, model mock, revision, failure feedback, retained successes, replay and transfer.")
                p.close()
            browser.close()
    finally:
        http.shutdown();http.server_close()
if __name__=="__main__":run()

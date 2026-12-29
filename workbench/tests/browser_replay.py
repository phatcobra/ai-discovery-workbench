"""Run after replay_walkthrough.py, a 16-case mock dialogue demo and bench.py view."""
import json
from pathlib import Path
from tempfile import TemporaryDirectory
from urllib.request import urlopen

from playwright.sync_api import sync_playwright

base="http://127.0.0.1:15503/"
with urlopen(base+"runs",timeout=5) as f:
    runs=json.load(f)
def latest(key):
    two=[r for r in runs if r["provider"]=="replay" and list(r["case_hashes"])==[key]][:2]
    assert len(two)==2 and two[0]["replay_hashes"]!=two[1]["replay_hashes"]
    return two

new,old=latest("StudioClaim")
after,before=latest("StudioDialogue")
mock=next(r for r in runs if r["kind"]=="dialogue" and r["provider"]=="mock" and r["case_count"]==16)
with sync_playwright() as pw, TemporaryDirectory() as tmp:
    browser=pw.chromium.launch(channel="chrome",headless=True)
    page=browser.new_page(viewport={"width":1440,"height":900})
    page.set_default_timeout(7000)
    errors=[]
    page.on("pageerror",lambda err:errors.append(str(err)))
    page.route("**/*",lambda route:route.continue_() if route.request.url.startswith(base) else route.abort())
    page.goto(base)
    def choose(run):
        page.select_option("#run",run["id"])
        panel="#openMetadata" if run["kind"]=="dialogue" else "#metadata"
        page.locator(panel,has_text=run["id"]).wait_for(state="attached")
        if run["provider"]=="replay":assert "unverified" in page.inner_text("#mode")
    choose(old)
    page.check("#failed")
    assert "StudioClaim" in page.inner_text("#matrix")
    page.select_option("#family","Print shop")
    page.locator("#matrix summary").first.click()
    assert old["replay_hashes"]["StudioClaim"] in page.inner_text("#matrix")
    assert "Seventy should do" in page.text_content("#matrix")
    choose(new)
    page.select_option("#compareRun",old["id"])
    page.locator("#changeStatus",has_text="1 matched").wait_for()
    assert page.locator("#changeBody tr").last.locator(".fixed").count()==1
    assert "unchanged" in page.inner_text("#candidateChange")
    print("Custom claim failure, rationale, hash, family and matched correction verified.")
    choose(mock)
    page.select_option("#openFamily","Default drift")
    assert page.locator("#openCase option").count()==2*mock["repeat"]
    page.select_option("#openDomain","Workshop planning")
    page.select_option("#openControl","Nonstandard constraint")
    assert page.locator("#openCase option").count()==mock["repeat"]
    choose(before)
    page.fill("#openSearch","cancelled")
    assert "The show is cancelled" in page.inner_text("#openCards")
    choose(after)
    page.select_option("#openDomain","Theatre")
    page.select_option("#openStage","all")
    assert page.locator(".reply").count()==15 and page.locator(".criteria").count()==5
    assert "cancelled" not in page.inner_text("#openCards")
    assert "confirmed for Sunday" in page.inner_text("#openCards")
    assert after["replay_hashes"]["StudioDialogue"] in page.inner_text("#openCards")
    assert "Candidate" not in page.inner_text("#openCards")
    page.locator(".review-verdict").first.select_option("meets")
    page.locator(".review-strength").first.select_option("strong")
    page.locator(".review-notes").first.fill("The revision tracks the signed Sunday booking.")
    page.check("#reveal")
    assert "Candidate" in page.inner_text("#openCards")
    with page.expect_download() as download:page.click("#reviewExport")
    path=Path(tmp)/"rating.json"
    download.value.save_as(path)
    obj=json.loads(path.read_bytes())
    assert obj["raw_sha256"]==after["raw_sha256"] and len(obj["ratings"])==1
    choose(before)
    page.set_input_files("#reviewFile",path)
    page.locator("#reviewMessage",has_text="Import rejected").wait_for()
    choose(after)
    assert "signed Sunday" in page.locator(".review-notes").first.input_value() or any(
        "signed Sunday" in field.input_value() for field in page.locator(".review-notes").all())
    page.once("dialog",lambda d:d.accept())
    page.set_input_files("#reviewFile",path)
    page.locator("#reviewMessage",has_text="Imported 1").wait_for()
    assert not errors,errors
    print("Mock family/domain/control filters and custom dialogue edit, masked rating, save, export and run-bound import verified.")
    browser.close()


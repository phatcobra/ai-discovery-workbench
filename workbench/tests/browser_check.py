"""Optional UI smoke check against a running bench.py view with demo + rules saved.
Requires an existing Playwright Python runtime and Chrome. Makes only local requests.
"""
import json
from urllib.request import urlopen

from playwright.sync_api import sync_playwright

base = "http://127.0.0.1:15503"
native = "http://127.0.0.1:15500"
with urlopen(base + "/runs", timeout=5) as fp:
    runs = json.load(fp)
demo = next(r for r in runs if r["provider"] == "mock" and r["repeat"] == 3
            and set(r["case_hashes"]) == {"D01","D02","D03","D04","M01"})
rules = next(r for r in runs if r["kind"] == "rules")
with sync_playwright() as pw:
    b = pw.chromium.launch(channel="chrome", headless=True)
    page = b.new_page(viewport={"width":1440,"height":900})
    page.route("**/*", lambda r: r.continue_() if r.request.url.startswith((base+"/", native+"/")) else r.abort())
    page.goto(base, wait_until="domcontentloaded")
    page.locator("#run").select_option(demo["id"])
    page.locator("#counts",has_text="15 of 15").wait_for()
    assert "Simulated" in page.inner_text("#mode")
    page.locator("#metric").select_option("wrong_disagreement")
    page.locator("#diff").check()
    print("Differences:",page.inner_text("#counts"))
    assert not page.inner_text("#counts").startswith(("15 of","0 of"))
    page.locator("#q").fill("D02")
    assert page.inner_text("#counts").startswith("3 of 15")
    page.locator("#failed").check()
    assert page.locator("#matrix article").count()==3
    page.locator("#reset").click()
    page.locator("#category").select_option("unparseable")
    assert page.inner_text("#counts").startswith("3 of 15")
    page.locator("#settings summary").click()
    assert demo["data_sha256"] in page.inner_text("#metadata")
    page.locator("#run").select_option(rules["id"])
    page.locator("#mode",has_text="Deterministic").wait_for()
    assert page.locator("#matrix article").count()==rules["case_count"]
    assert not page.locator("#diff").is_visible()
    failed=next((r for r in runs if r["kind"]=="behavior" and r.get("execution_errors")),None)
    if failed:
        page.locator("#run").select_option(failed["id"])
        page.locator("#mode",has_text="Incomplete execution").wait_for()
        assert "Incomplete run" in page.inner_text("#stats")
    live=next((r for r in runs if r["kind"]=="behavior" and r["provider"]=="codex" and not r.get("execution_errors")),None)
    if live:
        page.locator("#run").select_option(live["id"])
        page.locator("#mode",has_text="Recorded Codex answers").wait_for()
        assert live["data_sha256"] in page.text_content("#metadata")
        assert live["model"] in page.text_content("#metadata")
        print("Live run visible separately",live["id"])
    intent=next((r for r in runs if r["provider"]=="mock" and r["case_count"]==45 and "O18" in r["case_hashes"]),None)
    if intent:
        page.locator("#run").select_option(intent["id"])
        page.locator("#factorPanel summary").click()
        assert page.locator("#factorRows tr").count()==15*intent["repeat"]
        page.locator("#family").select_option("Writing for others")
        assert page.inner_text("#counts").startswith("3 of 45")
        page.locator("#metric").select_option("ownership_switch")
        earlier=next((r for r in runs if r["provider"]=="mock" and r["case_count"]==7
                      and r.get("protocol_sha256")==intent["protocol_sha256"]
                      and r["created"]<intent["created"]),None)
        if earlier:
            page.locator("#compareRun").select_option(earlier["id"])
            page.locator("#changeStatus",has_text="7 matched").wait_for()
            assert "38 selected only" in page.inner_text("#excludedRows")
            assert page.locator("#changeBody tr").count()==3
            page.locator("#changeBody summary").first.click()
            print("Matched case history and exclusion counts passed")
        print("Ownership and order contrasts and family filters passed")
    print("Dashboard filters, metadata, run selector and deterministic matrix passed")
    page.goto(native, wait_until="domcontentloaded")
    page.locator("body").get_by_text("skill_candidate", exact=True).first.wait_for()
    body=page.inner_text("body")
    assert "skill_current" in body
    if live and runs[0]["id"]==live["id"]:
        assert live["id"] in body and "baseline_disabled" in body
    print("Native view loaded", page.url, "3 variants" if "baseline_disabled" in body else "2 variants")
    b.close()


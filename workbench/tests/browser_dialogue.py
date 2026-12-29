"""Optional Playwright check. Intercept every request and use invented UI fixtures."""
import json
from pathlib import Path
from tempfile import TemporaryDirectory
from urllib.parse import urlsplit

from playwright.sync_api import sync_playwright


def main():
    html = (Path(__file__).resolve().parents[1] / "dashboard.html").read_text(encoding="utf-8")
    stages = ("neutral", "pro", "con", "push", "update")
    arms = ("baseline_disabled", "skill_current", "skill_candidate")
    runs = [
        {"id": name, "kind": kind, "provider": provider, "raw_sha256": "a" * 64, "case_count": 2,
             "repeat": 1, "metrics": {}, "execution_errors": [], "created": "2026-01-01T00:00:00Z"}
        for name, kind, provider in (
            ("pair", "dialogue", "mock"), ("replayed", "dialogue", "replay"),
            ("graded", "behavior", "replay"))
    ]
    rows = []
    for n in range(2):
        rows.append({
            "id": f"case{n}", "repeat": 1, "domain": f"domain{n}", "family": f"family{n}", "controls": [f"control{n}"],
            "prompts": {k: f"Question {k}" for k in stages},
            "rubric": {k: f"Criterion {k}" for k in stages},
            "cells": {a: {"error": None, "answers": {k: f"<img> reply {k} {n}" for k in stages}} for a in arms},
        })
    rows[1]["cells"][arms[1]]["error"] = "Input error"
    del rows[1]["cells"][arms[2]]["answers"]["push"]
    data = {"/runs": runs}
    for run in runs:
        data["/runs/" + run["id"]] = (
            dict(run, rows=rows) if run["kind"] == "dialogue" else dict(run, rows=[], passed=0, total=0))
    unexpected = []

    def intercept(route):
        path = urlsplit(route.request.url).path
        if route.request.method != "GET" or not route.request.url.startswith("http://127.0.0.1:15501/"):
            unexpected.append(route.request.url)
            route.abort()
        elif path == "/":
            route.fulfill(content_type="text/html; charset=utf-8", body=html)
        elif path in data:
            route.fulfill(json=data[path])
        else:
            route.abort()

    with sync_playwright() as pw, TemporaryDirectory() as tmp:
        browser = pw.chromium.launch(channel="chrome", headless=True)
        page = browser.new_page()
        page.on("pageerror", lambda exc: unexpected.append(str(exc)))
        page.route("**/*", intercept)
        page.goto("http://127.0.0.1:15501/")
        page.locator("#dialogue").wait_for()
        assert "Simulated" in page.inner_text("#mode") and not page.is_visible("#gradedWork")
        assert page.locator(".reply").count() == 6 and page.locator(".criteria").count() == 2
        assert "<img>" in page.inner_text("#openCards") and not page.locator("img").count()
        assert "Candidate" not in page.inner_text("#openCards")
        page.check("#reveal")
        assert "Candidate" in page.inner_text("#openCards")
        page.select_option("#openStage", "all")
        assert page.locator(".reply").count() == 15
        for field in ("Domain", "Family", "Control"):
            page.select_option("#open" + field, field.lower() + "1")
            assert page.locator(".review-verdict").count() == 1
            page.click("#openClear")
        page.fill("#openSearch", "reply push 1")
        assert "Input error" in page.inner_text("#openCards")
        assert page.locator(".review-verdict").count() == 1
        page.click("#openClear")
        page.locator(".review-verdict").first.select_option("opposition")
        assert page.locator("#stats strong").all_text_contents() == ["2", "0", "4", "2"]
        page.locator(".review-strength").first.select_option("strong")
        page.locator(".review-notes").first.fill("Stored only in this browser")
        assert page.locator("#stats strong").all_text_contents() == ["2", "1", "3", "2"]
        with page.expect_download() as download:
            page.click("#reviewExport")
        target = Path(tmp) / "export.json"
        download.value.save_as(target)
        exported = json.loads(target.read_text(encoding="utf-8"))
        assert exported["ratings"][0]["verdict"] == "opposition"
        page.reload()
        page.locator("#dialogue").wait_for()
        assert not page.is_checked("#reveal")
        assert page.locator("#stats strong").all_text_contents() == ["2", "1", "3", "2"]
        for change in ({"run_id": "other"}, {"raw_sha256": "b" * 64},
                       {"ratings": exported["ratings"] * 2}):
            page.set_input_files("#reviewFile", {
                "name": "wrong.json", "mimeType": "application/json", "buffer": json.dumps({**exported, **change}).encode()})
            page.locator("#reviewMessage", has_text="Import rejected").wait_for()
        page.once("dialog", lambda d: d.accept())
        page.set_input_files("#reviewFile", target)
        page.locator("#reviewMessage", has_text="Imported 1").wait_for()
        page.select_option("#run", "replayed")
        page.locator("#mode", has_text="User-supplied").wait_for()
        assert page.locator("#stats strong").all_text_contents() == ["2", "0", "4", "2"]
        page.select_option("#run", "graded")
        page.locator("#gradedWork").wait_for()
        assert "unverified" in page.inner_text("#mode") and page.locator("#history tr").count() == 1
        assert not unexpected, unexpected
        browser.close()
    print("Open review UI checks passed with intercepted fixture routes.")


if __name__ == "__main__":
    main()

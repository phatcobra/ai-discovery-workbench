"""Run one report's assertions on its standalone, mobile and desktop views."""
import sys
import threading
from contextlib import closing
from pathlib import Path

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
import viewer


def open_report(page, url, *, timeout=7000):
    """Record page errors and block all but local GETs outside the discovery API."""
    faults = []
    page.set_default_timeout(timeout)
    page.on("pageerror", lambda error: faults.append(str(error)))
    page.on("dialog", lambda dialog: dialog.accept())
    prefix = url.split("#")[0]

    def block(route):
        request = route.request
        if request.method == "GET" and request.url.startswith(prefix) and "/api/discovery" not in request.url:
            return route.continue_()
        faults.append(request.method)
        route.abort()

    page.route("**/*", block)
    page.goto(url)
    return faults


def run_views(exercise, report, mobile, desktop, *, height=880):
    """Use an isolated browser page per viewport and an ephemeral loopback port."""
    offline = (ROOT.parent / "outputs" / report).as_uri()
    with viewer.ThreadingHTTPServer(("127.0.0.1", 0), viewer.UI) as server, sync_playwright() as pw:
        thread = threading.Thread(target=server.serve_forever, daemon=True)
        thread.start()
        try:
            base = f"http://127.0.0.1:{server.server_port}/"
            with closing(pw.chromium.launch(channel="chrome", headless=True)) as browser:
                for width, url in ((320, offline), (390, base + mobile), (1240, base + desktop)):
                    with closing(browser.new_page(
                        viewport={"width": width, "height": height},
                        is_mobile=width < 500,
                        has_touch=width < 500,
                    )) as page:
                        exercise(page, url)
        finally:
            server.shutdown()
            thread.join()

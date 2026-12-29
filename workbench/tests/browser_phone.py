"""Disposable two-browser pairing test. The only listeners are on IPv4 loopback.
The generated cert is for an example private address. This test browser alone
allows that localhost mismatch. test_studio.py separately pins the fingerprint.
"""
import sys
import threading
from pathlib import Path
from unittest.mock import patch

from playwright.sync_api import sync_playwright

sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
import phone
import phone_tail
import phone_tls
import trusted_phone
import viewer


def main():
    factory=phone.PhoneServer
    def loopback(address,handler):
        return factory(("127.0.0.1",0),handler)
    desk=viewer.ThreadingHTTPServer(("127.0.0.1",0),viewer.UI)
    root="http://127.0.0.1:"+str(desk.server_port)+"/"
    threading.Thread(target=desk.serve_forever,daemon=True).start()
    try:
        with patch.object(phone_tls,"addresses",return_value=["192.168.7.18"]), \
             patch.object(phone,"PhoneServer",side_effect=loopback),sync_playwright() as pw:
            b=pw.chromium.launch(channel="chrome",headless=True)
            pc=b.new_page()
            pc.set_default_timeout(10000)
            pc.route("**/*",lambda r:r.continue_() if r.request.url.startswith(root) else r.abort())
            pc.goto(root)
            pc.click("#navPhone")
            pc.click("#phoneOpen")
            pc.locator("#pairDigits").wait_for()
            digits=pc.inner_text("#pairDigits").replace(" ","")
            assert len(digits)==10 and not pc.is_checked("#phoneLive")
            assert len(pc.inner_text("#phoneFingerprint"))==95
            s=viewer.phone.server
            assert s.server_address[0]=="127.0.0.1"
            s.authority="127.0.0.1:"+str(s.server_port)
            mobile="https://"+s.authority+"/"
            page=b.new_page(viewport={"width":375,"height":812},has_touch=True,is_mobile=True,ignore_https_errors=True)
            page.set_default_timeout(10000)
            page.route("**/*",lambda r:r.continue_() if r.request.url.startswith(mobile) else r.abort())
            page.goto(mobile)
            assert page.locator("#navTests").count()==0
            page.fill("input",digits)
            page.click("button")
            page.locator("#learnNext").wait_for()
            assert "Offline mode" in page.inner_text("#learnAccess")
            assert page.is_hidden("#resultsPanel")
            page.click("#learnNext")
            assert "Order four more" in page.inner_text("#learnReply")
            page.click("#navTests")
            assert page.is_hidden("#navPhone") and page.is_hidden("header a")
            assert page.locator("#runProvider option[value=codex]").count()==0
            assert page.locator("#testId").is_visible()
            page.click("#navCandidate")
            assert page.input_value("#candidateBody")
            page.click("#navRun")
            assert page.is_visible("#startRun")
            page.click("#navResults")
            assert page.is_visible("#run")
            pc.locator("#phoneStatus",has_text="Connected").wait_for()
            pc.click("#phoneClose")
            pc.locator("#phoneStatus",has_text="Off").wait_for()
            assert not viewer.phone.status()["active"]
            print("PC pairing, single-use login, HTTPS cookie, 375px phone, offline limits and disconnect passed on loopback.")
            device="100.64.1.3"
            peer=phone_tail.Peer("100.64.1.2",device,1,"demo")
            with patch.object(phone_tail,"candidates",return_value=[{"ip": device,"os": "iOS"}]), \
                 patch.object(trusted_phone,"available_domain",return_value="demo.example.ts.net"), \
                 patch.object(trusted_phone,"context",side_effect=lambda name,p:phone_tls.tail_context(p)) as issue, \
                 patch.object(phone_tail,"select",return_value=peer), \
                 patch.object(phone_tail.Peer,"matches",side_effect=lambda source:source in (device,"127.0.0.1")), \
                 patch.object(factory,"verify_request",side_effect=lambda request,client:client[0]=="127.0.0.1"):
                pc.get_by_text("Connect away from home with Tailscale").click()
                pc.click("#tailFind")
                pc.select_option("#tailPeer",device)
                assert not pc.is_checked("#useTrusted")
                pc.check("#useTrusted")
                pc.once("dialog",lambda dialog:dialog.dismiss())
                pc.click("#tailOpen")
                issue.assert_not_called()
                pc.once("dialog",lambda dialog:dialog.accept())
                pc.click("#tailOpen")
                pc.locator("#phoneScope",has_text="Tailscale").wait_for()
                issue.assert_called_once_with("demo.example.ts.net",peer)
                assert "demo.example.ts.net" in pc.inner_text("#phoneUrl")
                assert not pc.inner_text("#pairDigits")
                s=viewer.phone.server
                assert s.server_address[0]=="127.0.0.1" and s.peer is peer
                s.authority="127.0.0.1:"+str(s.server_port)
                mobile="https://"+s.authority+"/"
                page.goto(mobile)
                page.get_by_text("Connect to dashboard").click()
                page.locator("#learnNext").wait_for()
                assert page.evaluate("document.documentElement.scrollWidth<=innerWidth+1")
                page.click("#learnSolve")
                page.click("#psOpen")
                page.fill("#psGoal","Why do the rehearsal lights flicker?")
                page.select_option("#psMode","cause")
                page.fill(".psName","Does the fault follow a particular cue?")
                page.click("#psBegin")
                page.locator("#psHeadline",has_text="No alternative").wait_for()
                assert page.locator(".psCard[data-check=unknown]").count()==4
                page.click("#psNext")
                page.locator("#psRound",has_text="Round 2").wait_for()
                print("Paired phone opened a custom cause investigation and ran two rounds offline.")
                page.click("#navTests")
                assert page.locator("#runProvider option[value=codex]").count()==0
                assert page.locator("#testId").is_visible()
                pc.locator("#phoneStatus",has_text="Connected").wait_for()
                page.once("dialog",lambda dialog:dialog.accept())
                page.get_by_role("button",name="Disconnect",exact=True).click()
                page.get_by_text("Disconnected. You can close this tab.").wait_for()
                assert not viewer.phone.status()["active"]
                print("Mocked Tailscale identity, offline-only paired dashboard and mobile disconnect passed.")
            b.close()
    finally:
        viewer.phone.close()
        desk.shutdown()
        desk.server_close()

if __name__=="__main__":main()


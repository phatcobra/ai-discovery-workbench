"""Synthetic, single-reply smoke check. Default CLI verifies the fixed request offline."""
import json
import sys
import time
from hashlib import sha256
from pathlib import Path

import discovery_local as dl
import modal_trial as base
import ollama_local as ollama

HERE=Path(__file__).resolve().parent
OUT=HERE/".lab"/"growth-one-v1"
MODEL=base.SOURCE["model"]
BODY={"model": MODEL,"round": 1,"goal": "How can one volunteer get craft kits to all 24 guests within six minutes?",
          "limits": "Six tables seat four guests each. Kits may be placed before guests arrive. Handing out one kit takes the volunteer 30 seconds. No extra staff.",
          "checks": ["Minutes until everyone has a kit <= 6","Did each guest get exactly one kit?"],"avoid": [],
          "tried": ["Hand one kit to each guest at the entrance","Put four kits on each table","Let guests pick up their own kits","a table has too few kits"],
          "failures": [],"confirm": True}
REQUEST=dl.chat_request(base.SOURCE,BODY)
APP="private-ideas-smoke-one"
def digest(value):
    return sha256(json.dumps(value,sort_keys=True,ensure_ascii=False,separators=(",",":")).encode()).hexdigest()

def record(name,doc):
    OUT.mkdir(exist_ok=True,parents=True)
    with (OUT/(name+".json")).open("x",encoding="utf8") as f:
        json.dump(doc,f,indent=2,ensure_ascii=False,allow_nan=False)

def collect(where,raw,elapsed):
    reply=ollama.parse_reply(base.SOURCE,raw)
    record(where+"-raw",{"reply": reply,"seconds": round(elapsed,3),"request": digest(REQUEST)})
    if reply["done_reason"]!="stop" or not ollama._local(raw) or not ollama._local(raw["message"]):
        raise ValueError("Incomplete model output.")
    ideas=dl._ideas(reply["text"],BODY)
    if not ideas:raise ValueError("No new ideas")
    return {"ideas": ideas,"model": MODEL,"seed": 42,"version": base.SOURCE["version"],"digest": base.SOURCE["digest"]}

def local():
    """One click on the actual UI and one real HTTP call. No retry on failure."""
    import threading

    import viewer
    from playwright.sync_api import sync_playwright
    profile=ollama.profile(MODEL)
    if not (all((profile[k] == base.SOURCE[k] for k in ('model', 'digest', 'version', 'think')))):
        raise ValueError('Model identity or settings changed')
    if not (dl.chat_request(profile, BODY) == REQUEST):
        raise ValueError('Request differs from the recorded protocol')
    old=ollama._request
    def observe(path,body=None):
        if path!="/api/chat":return old(path,body)
        if body!=REQUEST:raise ValueError("Unexpected input.")
        record("local-start",{"request": digest(REQUEST)})
        start=time.monotonic()
        raw=old(path,body)
        collect("local",raw,time.monotonic()-start)
        return raw
    with viewer.ThreadingHTTPServer(("127.0.0.1",0),viewer.UI) as server:
        threading.Thread(target=server.serve_forever,daemon=True).start()
        url=f"http://127.0.0.1:{server.server_port}/"
        try:
            with sync_playwright() as pw:
                browser=pw.chromium.launch(channel="chrome",headless=True)
                page=browser.new_page(viewport={"width": 390,"height": 844},is_mobile=True,has_touch=True)
                page.route("**/*",lambda route:route.continue_() if route.request.url.startswith(url) else route.abort())
                page.set_default_timeout(12000)
                page.goto(url+"#grow")
                page.click("#psExample")
                # This historical protocol includes comparison plans in the initial request.
                if page.locator("#psIndependent").count():
                    page.uncheck("#psIndependent")
                page.click("#gpLoadStart")
                page.select_option("#gpModelStart",MODEL)
                page.once("dialog",lambda d:d.accept() if MODEL in d.message else d.dismiss())
                ollama._request=observe
                with page.expect_response(url+"api/discovery/generate",timeout=630000) as sent:
                    page.click("#gpGenerateStart")
                response=sent.value
                if response.request.post_data_json!=BODY:raise ValueError("UI sent different data")
                if not response.ok:raise ValueError("Generation unavailable. Inspect local ledger.")
                batch=response.json()
                record("local",batch)
                page.locator("#psHeadline").wait_for()
                if not (page.locator('.psCard[data-check=pass]').count() == 0):
                    raise ValueError('Unexpected pass before verification')
                print("One local reply through dashboard.",len(batch["ideas"]),"proposals. No real-world credit.")
                browser.close()
        finally:
            ollama._request=old
            server.shutdown()

def remote():
    import modal
    if modal.__version__!="1.6.4":raise ValueError("Modal client mismatch")
    if not (OUT/"local-start.json").exists():raise ValueError("Check local run first")
    record("modal-start",{"request": digest(REQUEST),"limit_seconds": 300,"app": APP,"image": base.IMAGE})
    image=modal.Image.from_registry(base.IMAGE,setup_dockerfile_commands=["ENTRYPOINT []"])
    app=modal.App(APP)
    with app.run():
        box=None
        try:
            box=modal.Sandbox.create("/bin/ollama","serve",app=app,image=image,gpu="L4",
                timeout=300,cpu=(2,2),memory=(8192,8192),
                env={"OLLAMA_HOST":"127.0.0.1:11434","OLLAMA_NO_CLOUD":"1","OLLAMA_NUM_PARALLEL":"1"})
            backend=base.Remote(box)
            backend.setup()
            backend.check_model()
            record("modal-call",{"request": digest(REQUEST)})
            start=time.monotonic()
            raw=backend.rpc("/api/chat",REQUEST)
            batch=collect("modal",raw,time.monotonic()-start)
            backend.check_model(running=True)
            record("modal",batch)
            print("One Modal reply.",len(batch["ideas"]),"proposals. Checked Qwen digest and GPU residency.",flush=True)
        finally:
            if box is not None:
                box.terminate(wait=True)
                record("terminated",{"confirmed": True})
                print("Sandbox terminated.",flush=True)

if __name__=="__main__":
    h=digest(REQUEST)
    print("Fixed synthetic input SHA-256",h,flush=True)
    if len(sys.argv)>1:
        if h!="c80a9988cd92091e134de3d0f48fc562139f0daee8e5d78858ff0e86956b7832" or sys.flags.optimize:raise SystemExit("Request changed.")
        try:
            if sys.argv[1:]==["--one-local"]:local()
            elif sys.argv[1:]==["--one-paid-modal"]:remote()
            else:raise SystemExit("Unexpected option.")
        except Exception as e:
            print("Stopped.",type(e).__name__,"No retries.",flush=True)
            sys.exit(1)
